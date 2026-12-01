import { error, redirect } from "@sveltejs/kit"
import { accounts, inboxes, LOGIN_COOKIE, OAUTH_COOKIE, oauthClient } from "#lib/server/app.ts"
import { ownScopes, startAuthorization } from "#lib/server/auth.ts"
import { errorSummary } from "#lib/server/errors.ts"
import { createInbox, hostSession, playerChanged } from "#lib/server/guards.ts"
import { exchangeCode, getProfile, SpotifyError } from "#lib/server/spotify/oauth.ts"
import { m } from "#lib/paraglide/messages.js"
import type { PageServerLoad } from "./$types"

/** Spotify sends the browser back here after a host signed in or connected their player. */
export const load: PageServerLoad = async ({ url, cookies, locals }) => {
    const [purpose, expectedState, sessionId] = (cookies.get(OAUTH_COOKIE) ?? "").split(":")
    cookies.delete(OAUTH_COOKIE, { path: "/auth" })

    const state = url.searchParams.get("state")
    if (!expectedState || state !== expectedState) error(400, m.auth_state_mismatch())
    if (url.searchParams.get("error")) error(400, m.auth_cancelled())
    const code = url.searchParams.get("code")
    if (!code) error(400, m.auth_cancelled())
    const host = locals.account
    const own = purpose === "playback" || purpose === "inbox"
    if ((purpose === "player" || purpose === "playerInbox" || own) && !host)
        error(401, m.sign_in_required())

    let tokens, profile
    try {
        tokens = await exchangeCode(oauthClient, code, `${url.origin}/auth/callback`)
        profile = await getProfile(tokens.accessToken)
    } catch (cause) {
        // 403 from GET /me: the account is not on the Spotify app's allowlist. "My profile" says so
        // where the sign-in and the player are; the other purposes use accounts that are on it
        if (cause instanceof SpotifyError && cause.status === 403) {
            if (purpose === "signin") redirect(303, "/profile?refused=signin#spotify")
            if (purpose === "player") redirect(303, "/profile?refused=player#player")
            error(403, m.auth_not_allowlisted())
        }
        console.error("Spotify sign-in failed:", errorSummary(cause))
        error(502, m.auth_failed())
    }

    if (purpose === "player" && host) {
        // Usually the host forgot to pick "Not you?" in Spotify's dialog
        const problem = await accounts.connectPlayer(host.id, tokens, profile)
        if (problem === "self") error(409, m.auth_player_is_self())
        if (problem === "taken") error(409, m.auth_player_taken())
        if (problem) error(409, m.auth_player_is_host())
        await playerChanged(host.id)
        redirect(303, "/profile#player")
    }

    // The player allows inbox playlists too, and one is created in its account right away
    if (purpose === "playerInbox" && host) {
        const player = await accounts.player(host.id)
        if (!player) error(409, m.error_request())
        // The browser is signed in to another account at spotify.com, e.g. the host's own
        if (profile.id !== player.id) error(409, m.auth_player_inbox_not_player())
        if (await accounts.connectPlayer(host.id, tokens, profile)) error(409, m.error_request())
        if (sessionId) {
            const session = await hostSession(sessionId, locals)
            await createInbox(host.id, session.id, player.id)
            redirect(303, `/s/${session.id}/settings`)
        }
        await createInbox(host.id, null, player.id)
        redirect(303, "/profile#inbox")
    }

    // The host's own account allows more: playing, or inbox playlists (one is created right away)
    if (own && host) {
        // The browser is signed in to another account at spotify.com, e.g. the player
        if (profile.id !== host.id) error(409, m.auth_playback_not_self())
        // A player plays for its host and does not sign in itself
        if (!(await accounts.saveAuthorization(tokens, profile))) error(409, m.auth_is_player())
        if (purpose === "inbox" && sessionId) {
            const session = await hostSession(sessionId, locals)
            await createInbox(host.id, session.id)
            redirect(303, `/s/${session.id}/settings`)
        }
        if (purpose === "inbox") {
            await createInbox(host.id, null)
            redirect(303, "/profile#inbox")
        }
        // Also the second step of a sign-in, so not to the player
        redirect(303, "/profile")
    }

    // A sign-in asks for no scope, so a host whose own account plays or holds inboxes goes on to
    // Spotify once more for those scopes, which Spotify grants without asking again. Should that
    // fail, "My profile" offers to allow them again
    const existing = await accounts.get(profile.id)
    const scopes = ownScopes({
        playback: !!existing?.allowsPlayback && !(await accounts.player(profile.id)),
        inbox: !!existing?.allowsInbox && (await inboxes.hasAny(profile.id)),
    })
    if (!(await accounts.saveAuthorization(tokens, profile))) error(409, m.auth_is_player())

    const previous = cookies.get(LOGIN_COOKIE)
    if (previous) await accounts.deleteLogin(previous)
    const login = await accounts.createLogin(profile.id)
    cookies.set(LOGIN_COOKIE, login.token, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        expires: login.expiresAt,
    })
    if (scopes.length > 0)
        startAuthorization(url, cookies, "playback", { showDialog: false, scopes })
    redirect(303, "/profile")
}
