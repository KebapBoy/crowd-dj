import { error, isHttpError } from "@sveltejs/kit"
import {
    accounts,
    actionRateLimit,
    catalogRateLimit,
    codeRateLimit,
    engine,
    events,
    inboxes,
    profileRateLimit,
    sessionChanged,
    sessions,
} from "./app"
import { playbackSettled, type AccountView } from "./accounts"
import type { InboxOwners } from "./inboxes"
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
 * The profile left the session (on purpose, or by joining another one). When it was the host's
 * own and nobody is left, or the host asked for it (`end`), the session ends for everyone; else its
 * pages show who is still there.
 */
export async function leftSession(
    left: { id: string; hostId: string },
    accountId: string | null,
    { end = false }: { end?: boolean } = {},
) {
    if (left.hostId === accountId && (end || (await sessions.members(left.id)).length === 0)) {
        await sessions.end(left.id)
        engine.stop(left.id)
        events.publish(left.id)
    } else sessionChanged(left.id)
}

/**
 * Creates the host's inbox in their Spotify account or their player's (`ownerId`), in the
 * visitor's language; failures turn into errors with a text for them.
 */
export async function createInbox(hostId: string, ownerId: string | null = null) {
    const playlist = { name: m.inbox_playlist_name(), description: m.inbox_playlist_description() }
    let created
    try {
        created = await inboxes.create(hostId, playlist, ownerId)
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

export async function inboxOwners(host: AccountView): Promise<InboxOwners> {
    const player = await accounts.player(host.id)
    return {
        host: host.allowsInbox,
        player: player && { name: player.displayName ?? player.id, allowed: player.allowsInbox },
    }
}

/**
 * The account a host chose for a new inbox (`owner` in the form: `player` or the host's own):
 * null for the host's own, the player's id, or undefined when that account does not allow inbox
 * playlists yet (`/auth/allow-inbox` asks for that first).
 */
export async function chosenOwner(
    host: AccountView,
    form: FormData,
): Promise<string | null | undefined> {
    if (form.get("owner") !== "player") return host.allowsInbox ? null : undefined
    const player = await accounts.player(host.id)
    return player?.allowsInbox ? player.id : undefined
}

/**
 * The host's player or inbox changed (an inbox in the old player's account is gone with the
 * player): the pages of the host's open session show what is left.
 */
export async function hostChanged(hostId: string) {
    const session = await sessions.openOfHost(hostId)
    if (session) events.publish(session.id)
}

/** Whether the account that holds the inbox still allows crowd-dj to read and change it. */
export function inboxAllowed(inbox: { inPlayer: boolean }, owners: InboxOwners): boolean {
    return inbox.inPlayer ? (owners.player?.allowed ?? false) : owners.host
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

/** The open session the visitor's profile is in, with its host's name, for a way back to it. */
export async function currentSession(profile: { id: string } | null) {
    const current = profile && (await sessions.current(profile.id))
    return current && { id: current.id, hostName: accountName(await accounts.get(current.hostId)) }
}

/**
 * What "Host a session" on the start page does: with nothing left to ask, it opens the signed-in
 * host's running session (`open`) or starts one right away (`start`). Otherwise it leads through
 * the steps (`steps`): to sign in, to pick where the music plays, or to starting, which asks
 * before leaving another session and says when the playing account's sign-in has ended.
 */
export async function hostChoice(locals: App.Locals) {
    const steps = { does: "steps" } as const
    const host = locals.account
    if (!host) return steps
    const running = await sessions.openOfHost(host.id)
    if (running) return { does: "open", session: running.id } as const
    const player = await accounts.player(host.id)
    const { tokenStatus } = player ?? host
    if (!playbackSettled(host, player) || tokenStatus === "expired" || tokenStatus === "revoked")
        return steps
    return (await currentSession(locals.profile)) ? steps : ({ does: "start" } as const)
}
