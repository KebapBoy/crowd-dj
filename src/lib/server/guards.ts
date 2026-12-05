import { error, isHttpError } from "@sveltejs/kit"
import {
    accounts,
    actionRateLimit,
    catalogRateLimit,
    codeRateLimit,
    events,
    inboxes,
    playing,
    profileRateLimit,
    sessions,
} from "./app"
import { readyToPlay } from "./accounts"
import { errorSummary } from "./errors"
import { addressKey } from "./rate-limit"
import type { Charge } from "./catalog"
import { SpotifyError } from "./spotify/oauth"
import { m } from "#lib/paraglide/messages.js"
import { accountName } from "#lib/playing-messages.ts"

/** The open session of a link; an unknown or ended one is an error page. */
export async function openSession(id: string) {
    const session = await sessions.get(id)
    if (!session) error(404, m.session_not_found())
    if (session.endedAt) error(410, m.session_ended())
    return session
}

/** The open session, for its host only. */
export async function hostSession(id: string, locals: App.Locals) {
    const session = await openSession(id)
    if (session.hostId !== locals.account?.id) error(403, m.error_request())
    return session
}

/** The open session and the visitor's profile, which is in it (and has not left). */
export async function memberSession(id: string, locals: App.Locals) {
    const session = await openSession(id)
    if (!locals.profile) error(403, m.error_request())
    if ((await sessions.membership(session.id, locals.profile.id)) !== "member")
        error(403, m.error_request())
    return { session, profile: locals.profile }
}

/**
 * A change by a participant (wish, pool, leave): limited per minute, since each one reloads every
 * open page of the session and may make the engine look at the player.
 */
export function mayChange(profileId: string): boolean {
    return actionRateLimit([`profile:${profileId}`])
}

let addressMissingLogged = false

/**
 * The visitor's address as a rate limit key (IPv6 by its /64). Behind a reverse proxy the address
 * comes from the header that `ADDRESS_HEADER` names; when that header is missing, adapter-node
 * throws, and such requests share one address instead of failing.
 */
function clientKey(getClientAddress: () => string): string {
    try {
        return `address:${addressKey(getClientAddress())}`
    } catch (caught) {
        if (!addressMissingLogged) {
            addressMissingLogged = true
            console.warn(
                `No client address (${errorSummary(caught)}); check ADDRESS_HEADER and the reverse proxy`,
            )
        }
        return "address:unknown"
    }
}

/** Whether the visitor may make another profile (`profileRateLimit`). */
export function mayCreateProfile(getClientAddress: () => string): boolean {
    return profileRateLimit([clientKey(getClientAddress)])
}

/**
 * What a wrong join code counts against (`codeRateLimit`): the address, for IPv6 also its /48
 * (a home connection often has a /56 or /48 of /64s to pick from), and everyone.
 */
function codeKeys(getClientAddress: () => string): string[] {
    const address = clientKey(getClientAddress)
    const network = /^address:([^:]*:[^:]*:[^:]*):[^:]*::\/64$/.exec(address)?.[1]
    return [address, ...(network ? [`network:${network}::/48`] : []), "all"]
}

/** Whether the visitor may try a join code: wrong ones are limited (`codeRateLimit`). */
export function mayTryCode(getClientAddress: () => string): boolean {
    return codeRateLimit.allows(codeKeys(getClientAddress))
}

/** The visitor tried a join code that leads nowhere. */
export function triedWrongCode(getClientAddress: () => string) {
    codeRateLimit(codeKeys(getClientAddress))
}

/**
 * Creates the host's inbox in their Spotify account, in the visitor's language; failures turn into
 * errors with a text for them.
 */
export async function createInbox(hostId: string) {
    const playlist = { name: m.inbox_playlist_name(), description: m.inbox_playlist_description() }
    let created
    try {
        created = await inboxes.create(hostId, playlist)
    } catch (caught) {
        console.error(errorSummary(caught))
        if (caught instanceof SpotifyError && caught.invalidGrant)
            error(503, m.catalog_host_signin())
        if (caught instanceof SpotifyError && caught.status === 403)
            error(503, m.inbox_create_refused())
        error(502, m.inbox_create_failed())
    }
    await hostChanged(hostId)
    return created
}

/** The host's inbox changed: the pages of the host's open session show it. */
export async function hostChanged(hostId: string) {
    const session = await sessions.openOfHost(hostId)
    if (session) events.publish(session.id)
}

/**
 * Runs calls to Spotify for a participant of a session: the call charges what it is about to ask
 * Spotify against the limits per minute of the participant, the session, its host and the
 * instance, and failures turn into errors with a text for them.
 */
export async function catalogCall<T>(
    session: { id: string; hostId: string },
    profileId: string,
    call: (charge: Charge) => Promise<T>,
): Promise<T> {
    const charge: Charge = (calls) => {
        const keys = [
            `profile:${profileId}`,
            `session:${session.id}`,
            `host:${session.hostId}`,
            "all",
        ]
        if (calls > 0 && !catalogRateLimit(keys, calls)) error(429, m.catalog_too_many())
    }
    try {
        return await call(charge)
    } catch (caught) {
        if (isHttpError(caught)) throw caught
        console.error(errorSummary(caught))
        if (caught instanceof SpotifyError && caught.invalidGrant)
            error(503, m.catalog_host_signin())
        // In development mode Spotify answers 403 for accounts that are not on the app's allowlist
        if (caught instanceof SpotifyError && caught.status === 403)
            error(503, m.catalog_host_refused())
        if (caught instanceof SpotifyError && caught.status === 429) error(503, m.catalog_busy())
        error(502, m.catalog_failed())
    }
}

/**
 * The name the pages give a session ("Session of …"): the host's profile name, or the name of the
 * account that plays when the host has no profile in it.
 */
export async function sessionHostName(session: { id: string; hostId: string }) {
    return (
        (await sessions.hostProfileName(session.id)) ??
        accountName(await accounts.get(session.hostId))
    )
}

/**
 * The open session the visitor is in, other than `except`: the one their profile is in, or else
 * the one they host, which they cannot leave, only end. While there is one, they can neither join
 * nor host another.
 */
export async function currentSession(locals: App.Locals, except?: string) {
    const joined = locals.profile && (await sessions.current(locals.profile.id))
    const current =
        joined && joined.id !== except
            ? joined
            : locals.account && (await sessions.openOfHost(locals.account.id))
    if (!current || current.id === except) return null
    const signedIn = current.hostId === locals.account?.id
    return {
        id: current.id,
        hostName: await sessionHostName(current),
        /** Whether the visitor hosts it, and whether they are signed in to end it. */
        own: signedIn || (!!locals.profile && current.hostProfileId === locals.profile.id),
        signedIn,
    }
}

/** The names a session's summary shows at most. */
const SUMMARY_NAMES = 3

/**
 * `currentSession` with what the pages show of it: the track that plays, the names of the first
 * others who take part and how many more there are. Others than the visitor and the host, whom the
 * sentence around the names stands for. Only the visitor's own session, so nobody else learns who
 * is in it.
 */
export async function currentSessionSummary(locals: App.Locals, except?: string) {
    const current = await currentSession(locals, except)
    if (!current) return null
    const hostProfileId = (await sessions.get(current.id))?.hostProfileId
    const others = (await sessions.members(current.id)).filter(
        (member) => member.id !== locals.profile?.id && member.id !== hostProfileId,
    )
    return {
        ...current,
        track: await playing.track(current.id),
        names: others.slice(0, SUMMARY_NAMES).map((member) => member.name),
        more: Math.max(0, others.length - SUMMARY_NAMES),
    }
}

export type SessionSummary = NonNullable<Awaited<ReturnType<typeof currentSessionSummary>>>

/**
 * Whether "Host a session" on the start page starts one right away: with nothing left to ask.
 * Otherwise it leads through the steps: signing in with the account the music plays through (again,
 * when its sign-in ended or it does not allow playback yet), or saying that the session the visitor
 * is in comes first.
 */
export async function startsAtOnce(locals: App.Locals) {
    return !!locals.account && readyToPlay(locals.account) && !(await currentSession(locals))
}
