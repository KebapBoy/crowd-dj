import { fail, redirect } from "@sveltejs/kit"
import {
    accounts,
    catalog,
    engine,
    events,
    inboxes,
    playing,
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
    hostSession,
    leftSession,
    mayChange,
    mayCreateProfile,
    memberSession,
    openSession,
} from "#lib/server/guards.ts"
import type { PlayerProblem, SkipResult } from "#lib/server/engine.ts"
import { normalizeName } from "#lib/server/profiles.ts"
import { limitsOf } from "#lib/server/sessions.ts"
import type { WishProblem } from "#lib/server/wishes.ts"
import { accountName, problemMessage } from "#lib/playing-messages.ts"
import { LINKS_MAX } from "#lib/spotify-links.ts"
import { m } from "#lib/paraglide/messages.js"
import type { Session } from "#lib/server/db/schema.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ params, locals, url }) => {
    const session = await openSession(params.id)
    await sessions.touch(session.id)
    // The first visit joins; after leaving, or while in another session, only joining on purpose
    // does (and leaves the other one)
    if (locals.profile && (await sessions.join(session.id, locals.profile.id)))
        sessionChanged(session.id)
    const membership = locals.profile
        ? await sessions.membership(session.id, locals.profile.id)
        : null
    const member = membership === "member"
    const elsewhere = locals.profile && !member ? await sessions.current(locals.profile.id) : null

    const host = await accounts.get(session.hostId)
    const player = await accounts.player(session.hostId)
    const isHost = locals.account?.id === session.hostId
    const profile = locals.profile
    return {
        session: {
            id: session.id,
            hostName: accountName(host),
            playingName: accountName(player ?? host),
            joinUrl: `${url.origin}/s/${session.id}`,
            origin: url.host,
            mode: session.mode,
            repeats: session.repeats,
            ...limitsOf(session),
        },
        isHost,
        profile,
        /** Whether the profile is in the session; false after it left or before it joined. */
        member,
        /** Whether the profile left the session (and may join again). */
        left: membership === "left",
        /** The other session the visitor is in, which joining this one leaves. */
        elsewhere: elsewhere && {
            id: elsewhere.id,
            hostName: accountName(await accounts.get(elsewhere.hostId)),
        },
        playing: await playing.view(session, { profileId: profile?.id ?? null, isHost, member }),
        members: member ? await sessions.members(session.id) : [],
        wishes: member && profile ? await wishes.list(session.id, profile.id) : [],
        pool: member && profile ? await pools.list(profile.id) : [],
        /** Tracks the visitor added to an inbox that are not in their pool yet. */
        poolWaiting: member && profile ? await inboxes.waiting(profile.id) : [],
        /** The invitation to the host's inbox, which members add to in the Spotify app. */
        inboxInvite: member ? ((await inboxes.ofHost(session.hostId))?.inviteUrl ?? null) : null,
        /** Whether tracks the visitor adds to an inbox reach their pool. */
        spotifyLinked: !!profile?.spotifyUserId,
    }
}

const wishMessages: Record<WishProblem, () => string> = {
    mode: m.wish_mode_pool_only,
    openLimit: m.wish_open_limit,
    sessionLimit: m.wish_session_limit,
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
async function skipFailure(session: Session, result: Exclude<SkipResult, "ok">) {
    if (result === "gone") return fail(409, { error: m.skip_gone() })
    if (result === "paused") return fail(409, { error: m.skip_paused() })
    return playerFailure(session, result)
}

/** Tells about a problem of the playing account with a request. */
async function playerFailure(session: Session, problem: PlayerProblem) {
    const player = (await accounts.player(session.hostId)) ?? (await accounts.get(session.hostId))
    return fail(problem === "busy" ? 503 : 502, {
        error: problemMessage(problem, accountName(player)),
    })
}

/** The track IDs a form sent (`track`, once or more), or null when one is not valid. */
function trackIds(form: FormData): string[] | null {
    const ids = form.getAll("track")
    if (ids.length === 0 || ids.length > LINKS_MAX || !ids.every(isSpotifyId)) return null
    return [...new Set(ids)]
}

export const actions: Actions = {
    /** A visitor without a profile picks a name and joins; one who left joins again. */
    join: async ({ params, request, locals, cookies, getClientAddress }) => {
        const session = await openSession(params.id)
        if (locals.profile) {
            // Joining may leave another session, which reloads its pages too
            if (!mayChange(locals.profile.id)) return fail(429, { error: m.session_too_many() })
            // In one session at a time: joining this one leaves the other
            const left = await sessions.enter(session.id, locals.profile.id)
            for (const other of left) await leftSession(other, locals.account?.id ?? null)
            sessionChanged(session.id)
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
     * A participant leaves: no more turns until they open the session again. The host's leaving
     * ends the session when they say so (`end=true`) or when nobody is left.
     */
    leave: async ({ params, request, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        const end = (await request.formData()).get("end") === "true"
        await sessions.leave(session.id, profile.id)
        await leftSession(session, locals.account?.id ?? null, { end })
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
        return playerFailure(session, result)
    },
    /** Skips the track that plays: the host any time, a participant their own when allowed. */
    skip: async ({ params, request, locals }) => {
        const session = await openSession(params.id)
        const id = playId(await request.formData())
        if (!id) return fail(400, { error: m.error_request() })
        const isHost = session.hostId === locals.account?.id
        const profile = isHost ? locals.profile : (await memberSession(params.id, locals)).profile
        const current = await skips.current(session.id, id)
        if (!current) return fail(409, { error: m.skip_gone() })
        if (
            !isHost &&
            !(session.skipVoting && session.skipOwn && current.profileId === profile?.id)
        )
            return fail(403, { error: m.error_request() })
        if (!mayChange(profile?.id ?? session.hostId))
            return fail(429, { error: m.session_too_many() })
        if (!skipRateLimit([`session:${session.id}`]))
            return fail(429, { error: m.skip_too_many() })
        const result = await engine.skip(session.id, id)
        if (result !== "ok") return skipFailure(session, result)
    },
    /** A participant votes to skip the track that plays (`on`), or takes the vote back. */
    vote: async ({ params, request, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (!session.skipVoting) return fail(409, { error: m.skip_voting_off() })
        // The host skips directly
        if (session.hostId === locals.account?.id) return fail(403, { error: m.error_request() })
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
            if (result !== "gone" && result !== "paused") return playerFailure(session, result)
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
    unpool: async ({ params, request, locals }) => {
        const { session, profile } = await memberSession(params.id, locals)
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        const ids = trackIds(await request.formData())
        if (ids?.length !== 1) return fail(400, { error: m.error_request() })
        await pools.remove(profile.id, ids[0])
        sessionChanged(session.id)
    },
}
