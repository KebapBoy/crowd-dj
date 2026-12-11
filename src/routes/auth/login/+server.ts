import { authReturn, startAuthorization } from "#lib/server/auth.ts"
import type { RequestHandler } from "./$types"

/**
 * Sign-in of a host through Spotify, with the account that plays their sessions; `?to=host` comes
 * back to the steps of hosting.
 */
export const GET: RequestHandler = ({ url, cookies }) =>
    startAuthorization(url, cookies, "signin", { returnTo: authReturn(url) })
