import { error, redirect } from "@sveltejs/kit"
import { accounts, LOGIN_COOKIE, OAUTH_COOKIE, oauthClient } from "#lib/server/app.ts"
import type { AuthReturn } from "#lib/server/auth.ts"
import { errorSummary } from "#lib/server/errors.ts"
import { exchangeCode, getProfile, SpotifyError } from "#lib/server/spotify/oauth.ts"
import { m } from "#lib/paraglide/messages.js"
import type { PageServerLoad } from "./$types"

/** Spotify sends the browser back here after a host signed in. */
export const load: PageServerLoad = async ({ url, cookies, locals }) => {
    const [purpose, expectedState, back] = (cookies.get(OAUTH_COOKIE) ?? "").split(":")
    // Where the step started: "My profile" or the steps of hosting
    const returnTo: AuthReturn = back === "host" ? "host" : "profile"
    const toHost = returnTo === "host"
    cookies.delete(OAUTH_COOKIE, { path: "/auth" })

    const state = url.searchParams.get("state")
    if (!expectedState || state !== expectedState) error(400, m.auth_state_mismatch())
    // A step that no longer exists (started before an update) is not taken for a sign-in
    if (purpose !== "signin") error(400, m.auth_state_mismatch())
    if (url.searchParams.get("error")) error(400, m.auth_cancelled())
    const code = url.searchParams.get("code")
    if (!code) error(400, m.auth_cancelled())
    const host = locals.account

    let tokens, profile
    try {
        tokens = await exchangeCode(oauthClient, code, `${url.origin}/auth/callback`)
        profile = await getProfile(tokens.accessToken)
    } catch (cause) {
        // 403 from GET /me: the account is not on the Spotify app's allowlist. The steps of hosting
        // and "My profile" say so where the sign-in is
        if (cause instanceof SpotifyError && cause.status === 403)
            // "My profile" has the sign-in only for someone signed in
            redirect(
                303,
                toHost || !host ? "/host?refused=signin" : "/profile?refused=signin#spotify",
            )
        console.error("Spotify sign-in failed:", errorSummary(cause))
        error(502, m.auth_failed())
    }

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
    redirect(303, toHost ? "/host" : "/profile")
}
