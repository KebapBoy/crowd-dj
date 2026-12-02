import { redirect, type Cookies } from "@sveltejs/kit"
import { OAUTH_COOKIE, oauthClient } from "./app"
import { randomToken } from "./crypto"
import { authorizeUrl, INBOX_SCOPES, PLAYBACK_SCOPES } from "./spotify/oauth"

/**
 * Why the browser goes to Spotify: a host signs in (no scope), a signed-in host connects their
 * player (the playback scopes, see `playerScopes`), lets their own account play, sets up an inbox
 * (both with the scopes their own account needs, see `ownScopes`), or sets one up in the player's
 * account (`playerInbox`).
 */
export type AuthPurpose = "signin" | "player" | "playback" | "inbox" | "playerInbox"

/**
 * The scopes a host's own account asks for: Spotify replaces the scopes of an account with those
 * of its latest authorization, so asking for one feature has to ask again for the others it uses.
 */
export function ownScopes({ playback, inbox }: { playback: boolean; inbox: boolean }): string[] {
    return [...(playback ? PLAYBACK_SCOPES : []), ...(inbox ? INBOX_SCOPES : [])]
}

/** The scopes a player asks for: playback, and the inbox scopes while it holds an inbox. */
export function playerScopes({ inbox }: { inbox: boolean }): string[] {
    return [...PLAYBACK_SCOPES, ...(inbox ? INBOX_SCOPES : [])]
}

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
    {
        showDialog = true,
        scopes = [],
        returnTo = "profile",
    }: { showDialog?: boolean; scopes?: readonly string[]; returnTo?: AuthReturn } = {},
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
            scopes,
            // Shows which account signs in (with "Not you?"): after connecting a player, the browser
            // stays signed in to it at spotify.com, and the host's next sign-in would silently be the
            // player. Only right after a sign-in, when spotify.com is signed in to the host, can it
            // be left out
            showDialog,
        }),
        { external: ["https://accounts.spotify.com"] },
    )
}
