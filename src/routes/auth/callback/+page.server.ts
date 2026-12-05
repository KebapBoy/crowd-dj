import { error, redirect } from "@sveltejs/kit"
import { accounts, inboxes, LOGIN_COOKIE, OAUTH_COOKIE, oauthClient } from "#lib/server/app.ts"
import { hostScopes, startAuthorization, type AuthReturn } from "#lib/server/auth.ts"
import { errorSummary } from "#lib/server/errors.ts"
import { createInbox } from "#lib/server/guards.ts"
import { allowsInbox, exchangeCode, getProfile, SpotifyError } from "#lib/server/spotify/oauth.ts"
import { m } from "#lib/paraglide/messages.js"
import type { PageServerLoad } from "./$types"

/** Spotify sends the browser back here after a host signed in or allowed more. */
export const load: PageServerLoad = async ({ url, cookies, locals }) => {
    const [purpose, expectedState, back] = (cookies.get(OAUTH_COOKIE) ?? "").split(":")
    // Where the step started: "My profile" or the steps of hosting
    const returnTo: AuthReturn = back === "host" ? "host" : "profile"
    const toHost = returnTo === "host"
    cookies.delete(OAUTH_COOKIE, { path: "/auth" })

    const state = url.searchParams.get("state")
    if (!expectedState || state !== expectedState) error(400, m.auth_state_mismatch())
    // A step that no longer exists (started before an update) is not taken for a sign-in
    if (purpose !== "signin" && purpose !== "scopes" && purpose !== "inbox")
        error(400, m.auth_state_mismatch())
    if (url.searchParams.get("error")) error(400, m.auth_cancelled())
    const code = url.searchParams.get("code")
    if (!code) error(400, m.auth_cancelled())
    const host = locals.account
    // Allowing more is for the account this browser is signed in with
    const more = purpose === "scopes" || purpose === "inbox"
    if (more && !host) error(401, m.sign_in_required())

    let tokens, profile
    try {
        tokens = await exchangeCode(oauthClient, code, `${url.origin}/auth/callback`)
        profile = await getProfile(tokens.accessToken)
    } catch (cause) {
        // 403 from GET /me: the account is not on the Spotify app's allowlist. The steps of hosting
        // and "My profile" say so where the sign-in is; the other purposes use accounts on it
        if (cause instanceof SpotifyError && cause.status === 403) {
            if (purpose === "signin")
                // "My profile" has the sign-in only for someone signed in
                redirect(
                    303,
                    toHost || !host ? "/host?refused=signin" : "/profile?refused=signin#spotify",
                )
            error(403, m.auth_not_allowlisted())
        }
        console.error("Spotify sign-in failed:", errorSummary(cause))
        error(502, m.auth_failed())
    }

    // The host's account allows more: what it used before, or inbox playlists (one is created
    // right away)
    if (more && host) {
        // The browser is signed in to another account at spotify.com
        if (profile.id !== host.id) error(409, m.auth_not_self())
        await accounts.saveAuthorization(tokens, profile)
        if (purpose === "inbox") {
            await createInbox(host.id)
            redirect(303, "/profile#inbox")
        }
        redirect(303, toHost ? "/host" : "/profile")
    }

    // A sign-in asks for playback only, so a host whose account holds an inbox goes on to Spotify
    // once more for its scopes, which Spotify grants without asking again. Should that fail, "My
    // profile" offers to allow them again
    const rescope = !allowsInbox(tokens.scope) && (await inboxes.has(profile.id))
    await accounts.saveAuthorization(tokens, profile)

    const previous = cookies.get(LOGIN_COOKIE)
    if (previous) await accounts.deleteLogin(previous)
    const login = await accounts.createLogin(profile.id)
    cookies.set(LOGIN_COOKIE, login.token, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        expires: login.expiresAt,
    })
    if (rescope)
        startAuthorization(url, cookies, "scopes", {
            showDialog: false,
            scopes: hostScopes({ inbox: true }),
            returnTo,
        })
    redirect(303, toHost ? "/host" : "/profile")
}
