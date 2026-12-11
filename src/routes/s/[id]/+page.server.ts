import { error, fail, redirect } from "@sveltejs/kit"
import {
    accounts,
    catalog,
    engine,
    events,
    playing,
    playlists,
    pools,
    profiles,
    sessionChanged,
    sessions,
    setProfileCookie,
    skipRateLimit,
    skips,
    wishes,
} from "#lib/server/app.ts"
import { isSpotifyId } from "#lib/server/catalog.ts"
import {
    catalogCall,
    currentSession,
    currentSessionSummary,
    hostSession,
    linkPlaylist,
    mayChange,
    mayCreateProfile,
    memberSession,
    openSession,
    sessionHostName,
    syncPlaylistNow,
    unlinkPlaylist,
} from "#lib/server/guards.ts"
import type { PlayerProblem, SkipResult } from "#lib/server/engine.ts"
import { normalizeName } from "#lib/server/profiles.ts"
import type { WishProblem } from "#lib/server/wishes.ts"
import { accountName, problemMessage } from "#lib/playing-messages.ts"
import { LINKS_MAX } from "#lib/spotify-links.ts"
import { m } from "#lib/paraglide/messages.js"
import type { Session } from "#lib/server/db/schema.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ params, locals, url }) => {
    const session = await openSession(params.id)
    await sessions.touch(session.id)
    // Nothing joins by itself: a visitor sees the session first and joins on purpose
    const other = await currentSession(locals, session.id)
    const membership = locals.profile
        ? await sessions.membership(session.id, locals.profile.id)
        : null
    const member = membership === "member"

    const members = await sessions.members(session.id)
    const host = await accounts.get(session.hostId)
    const isHost = locals.account?.id === session.hostId
    const profile = locals.profile
    return {
        session: {
            id: session.id,
            hostName: await sessionHostName(session),
            /** The account that plays; only for the host, who alone sees where the session plays. */
            accountName: isHost ? accountName(host) : null,
            joinUrl: `${url.origin}/s/${session.id}`,
            origin: url.host,
            repeats: session.repeats,
            /** What holds in the session, shown before joining it. */
            settings: {
                anonymous: session.anonymous,
                repeats: session.repeats,
                skipVoting: session.skipVoting,
                skipOwn: session.skipOwn,
            },
        },
        isHost,
        /** Whether the host started the session with this profile, signed in now or not. */
        isHostProfile: !!profile && session.hostProfileId === profile.id,
        profile,
        /** Whether the profile is in the session; false after it left or before it joined. */
        member,
        /** Whether the profile left the session (and may join again). */
        left: membership === "left",
        /** The other session the visitor is in, which comes to an end before joining this one. */
        elsewhere: member || !other ? null : await currentSessionSummary(locals, session.id),
        /** What plays and for whom; only for those in the session. */
        playing:
            member || isHost
                ? await playing.view(session, { profileId: profile?.id ?? null, isHost, member })
                : null,
        members: member || isHost ? members : [],
        /** How many are in it; whom only shows to those in it. */
        memberCount: members.length,
        wishes: member && profile ? await wishes.list(session.id, profile.id) : [],
        pool: member && profile ? await pools.list(profile.id) : [],
        /** The public playlist the visitor linked, which their pool mirrors. */
        playlist: member && profile ? await playlists.of(profile.id) : null,
    }
}

const wishMessages: Record<WishProblem, () => string> = {
    taken: m.wish_taken,
    played: m.wish_played_already,
}

/** Spotify device IDs are opaque; these are the characters they have been seen with. */
const DEVICE_ID = /^[0-9A-Za-z_-]{1,100}$/

/** The play a skip or a vote names (a random id). */
function playId(form: FormData): string | null {
    const id = form.get("play")
    return typeof id === "string" && /^[0-9A-Za-z_-]{1,64}$/.test(id) ? id : null
}

/** What to tell when a skip did not happen. */
async function skipFailure(
    session: Session,
    result: Exclude<SkipResult, "ok">,
    locals: App.Locals,
) {
    if (result === "gone") return fail(409, { error: m.skip_gone() })
    if (result === "paused") return fail(409, { error: m.skip_paused() })
    return playerFailure(session, result, locals)
}

/** Tells about a problem of the playing account with a request; only the host learns which. */
async function playerFailure(session: Session, problem: PlayerProblem, locals: App.Locals) {
    const isHost = locals.account?.id === session.hostId
    const account = isHost ? accountName(await accounts.get(session.hostId)) : null
    return fail(problem === "busy" || problem === "quota" ? 503 : 502, {
        error: problemMessage(problem, account),
    })
}

/** The track IDs a form sent (`track`, once or more), or null when one is not valid. */
function trackIds(form: FormData): string[] | null {
    const ids = form.getAll("track")
    if (ids.length === 0 || ids.length > LINKS_MAX || !ids.every(isSpotifyId)) return null
    return [...new Set(ids)]
}

export const actions: Actions = {
    /**
     * A visitor joins after seeing the session, with a name first while the browser has no
     * profile; one who left joins again.
     */
    join: async ({ params, request, locals, cookies, getClientAddress }) => {
        const session = await openSession(params.id)
        const inAnother = () => fail(409, { error: m.session_leave_first_title() })
        if (await currentSession(locals, session.id)) return inAnother()
        if (locals.profile) {
            const membership = await sessions.membership(session.id, locals.profile.id)
            // Sent twice (another tab): in already, and the turns keep their order
            if (membership === "member") return
            if (!mayChange(locals.profile.id)) return fail(429, { error: m.session_too_many() })
            const joined =
                membership === "left"
                    ? await sessions.enter(session.id, locals.profile.id)
                    : await sessions.join(session.id, locals.profile.id)
            // Another request of the same profile may have joined a moment before
            if (!joined && (await sessions.membership(session.id, locals.profile.id)) !== "member")
                return inAnother()
            if (joined) {
                // Their playlist is read from now on: look at it right away
                await syncPlaylistNow(locals.profile.id)
                sessionChanged(session.id)
            }
            return
        }
        const name = normalizeName((await request.formData()).get("name"))
        if (!name) return fail(400, { invalidName: true })
        if (!mayCreateProfile(getClientAddress)) return fail(429, { tooManyProfiles: true })
        const { profile, token } = await profiles.create(name)
        setProfileCookie(cookies, token)
        await sessions.enter(session.id, profile.id)
        sessionChanged(session.id)
    },
    /**
     * A participant leaves: no more turns until they join again. The host cannot leave their own
     * session, only end it.
     */
    leave: async ({ params, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (session.hostId === locals.account?.id) error(403, m.error_request())
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        if (!(await sessions.leave(session.id, profile.id))) error(403, m.error_request())
        sessionChanged(session.id)
        redirect(303, "/")
    },
    end: async ({ params, locals }) => {
        const session = await hostSession(params.id, locals)
        await sessions.end(session.id)
        engine.stop(session.id)
        events.publish(session.id)
        redirect(303, "/")
    },
    /**
     * The host starts the music or resumes it, optionally on a device (`device`); while a track of
     * the session plays, a device moves playback there.
     */
    play: async ({ params, request, locals }) => {
        const session = await hostSession(params.id, locals)
        const device = (await request.formData()).get("device")
        if (device !== null && (typeof device !== "string" || !DEVICE_ID.test(device)))
            return fail(400, { error: m.error_request() })
        const result = await engine.play(session.id, device ?? undefined)
        if (result === "ok" || result === "nothing") return { played: result }
        return playerFailure(session, result, locals)
    },
    /**
     * Skips the track that plays, when it plays for the one asking and the session lets them skip
     * their own; the host has no other right to skip than a participant.
     */
    skip: async ({ params, request, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        const id = playId(await request.formData())
        if (!id) return fail(400, { error: m.error_request() })
        const current = await skips.current(session.id, id)
        if (!current) return fail(409, { error: m.skip_gone() })
        if (!(session.skipVoting && session.skipOwn && current.profileId === profile.id))
            return fail(403, { error: m.error_request() })
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        if (!skipRateLimit([`session:${session.id}`]))
            return fail(429, { error: m.skip_too_many() })
        const result = await engine.skip(session.id, id)
        if (result !== "ok") return skipFailure(session, result, locals)
    },
    /** A participant votes to skip the track that plays (`on`), or takes the vote back. */
    vote: async ({ params, request, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (!session.skipVoting) return fail(409, { error: m.skip_voting_off() })
        if (session.playback !== "playing") return fail(409, { error: m.skip_gone() })
        const form = await request.formData()
        const id = playId(form)
        if (!id) return fail(400, { error: m.error_request() })
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        const on = form.get("on") === "true"
        const voted = await skips.vote(session, id, profile.id, on)
        if (voted === "gone") return fail(409, { error: m.skip_gone() })
        if (voted === "late") return fail(409, { error: m.skip_vote_late() })
        if (voted === "contribute") return fail(409, { error: m.skip_vote_contribute() })
        if (voted !== "ok") return fail(403, { error: m.error_request() })
        if (on && (await skips.reached(session, id))) {
            const result = await engine.skip(session.id, id)
            if (result === "ok") return { skipped: true }
            // Paused in Spotify: the engine skips once it plays again
            if (result !== "gone" && result !== "paused")
                return playerFailure(session, result, locals)
        }
        events.publish(session.id)
        return { skipped: false }
    },
    wish: async ({ params, request, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        const ids = trackIds(await request.formData())
        if (ids?.length !== 1) return fail(400, { error: m.error_request() })
        // Usually cached from the search that showed the track
        const [track] = await catalogCall(session, profile.id, (charge) =>
            catalog.tracks(session.hostId, ids, charge),
        )
        if (!track) return fail(404, { error: m.catalog_not_found() })
        const problem = await wishes.add(session, profile.id, track.id)
        if (problem) return fail(409, { error: wishMessages[problem]() })
        sessionChanged(session.id)
    },
    withdraw: async ({ params, request, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        const wishId = (await request.formData()).get("wish")
        if (typeof wishId !== "string") return fail(400, { error: m.error_request() })
        if (!(await wishes.withdraw(session.id, profile.id, wishId)))
            return fail(409, { error: m.wish_withdraw_played() })
        sessionChanged(session.id)
    },
    pool: async ({ params, request, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        const ids = trackIds(await request.formData())
        if (!ids) return fail(400, { error: m.error_request() })
        const tracks = await catalogCall(session, profile.id, (charge) =>
            catalog.tracks(session.hostId, ids, charge),
        )
        await pools.add(
            profile.id,
            tracks.map((track) => track.id),
        )
        sessionChanged(session.id)
        return { added: tracks.length }
    },
    /**
     * Adds an album (`album`) to the pool as a whole, one entry there. Its tracks come with the
     * album, cached and charged like opening it.
     */
    poolAlbum: async ({ params, request, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        const albumId = (await request.formData()).get("album")
        if (!isSpotifyId(albumId)) return fail(400, { error: m.error_request() })
        const found = await catalogCall(session, profile.id, (charge) =>
            catalog.album(session.hostId, albumId, charge),
        )
        if (!found) return fail(404, { error: m.catalog_not_found() })
        await pools.addAlbum(
            profile.id,
            albumId,
            found.tracks.map((track) => track.id),
        )
        sessionChanged(session.id)
        return { added: found.tracks.length }
    },
    /** Links the public playlist of a pasted link, which the pool then mirrors. */
    linkPlaylist: async ({ params, request, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        if (!(await linkPlaylist(profile.id, (await request.formData()).get("playlist"))))
            return fail(400, { playlistInvalid: true })
        sessionChanged(session.id)
    },
    unlinkPlaylist: async ({ params, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        await unlinkPlaylist(profile.id)
        sessionChanged(session.id)
    },
    /**
     * Takes tracks out of the pool: one, or the ones an album entry shows. The ones of the linked
     * playlist stay: they are removed in Spotify.
     */
    unpool: async ({ params, request, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        const ids = trackIds(await request.formData())
        if (!ids) return fail(400, { error: m.error_request() })
        await pools.remove(profile.id, ids)
        sessionChanged(session.id)
    },
}
