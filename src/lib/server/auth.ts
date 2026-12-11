import { redirect, type Cookies } from "@sveltejs/kit"
import { OAUTH_COOKIE, oauthClient } from "./app"
import { randomToken } from "./crypto"
import { authorizeUrl, PLAYBACK_SCOPES } from "./spotify/oauth"

/** Why the browser goes to Spotify: a host signs in with the account that plays. */
export type AuthPurpose = "signin"

/**
 * Where the browser goes after Spotify: "My profile", or the steps of hosting (`/host`) when it
 * started there. A fixed set, so the `to` of a link cannot send anyone elsewhere.
 */
export type AuthReturn = "profile" | "host"

/** The return of a link to a sign-in step (`?to=host`); "My profile" otherwise. */
export function authReturn(url: URL): AuthReturn {
    return url.searchParams.get("to") === "host" ? "host" : "profile"
}

/**
 * Remembers the purpose, a random state and where to return in a cookie and sends the browser to
 * Spotify. The state is base64url, so `:` separates them.
 */
export function startAuthorization(
    url: URL,
    cookies: Cookies,
    purpose: AuthPurpose,
    { returnTo = "profile" }: { returnTo?: AuthReturn } = {},
): never {
    const state = randomToken()
    cookies.set(OAUTH_COOKIE, `${purpose}:${state}:${returnTo}`, {
        path: "/auth",
        httpOnly: true,
        sameSite: "lax",
        maxAge: 10 * 60,
    })
    redirect(
        303,
        authorizeUrl(oauthClient, {
            redirectUri: `${url.origin}/auth/callback`,
            state,
            scopes: PLAYBACK_SCOPES,
            // Shows which account signs in (with "Not you?"), so the host picks the account that
            // is to play rather than whichever spotify.com is signed in to
            showDialog: true,
        }),
        { external: ["https://accounts.spotify.com"] },
    )
}
