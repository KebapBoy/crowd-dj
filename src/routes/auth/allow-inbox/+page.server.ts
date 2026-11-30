import { error } from "@sveltejs/kit"
import { accounts } from "#lib/server/app.ts"
import { ownScopes, playerScopes, startAuthorization } from "#lib/server/auth.ts"
import { m } from "#lib/paraglide/messages.js"
import type { PageServerLoad } from "./$types"

/**
 * A signed-in host lets their own account hold inbox playlists, or with `?player=1` their
 * player's, and crowd-dj creates one there: the host's lasting inbox, or one for the session in
 * `?session=`.
 */
export const load: PageServerLoad = async ({ url, cookies, locals }) => {
    if (!locals.account) error(401, m.sign_in_required())
    const sessionId = url.searchParams.get("session") ?? ""
    if (!/^[0-9A-Za-z_-]{0,64}$/.test(sessionId)) error(400, m.error_request())
    if (url.searchParams.get("player") === "1") {
        if (!(await accounts.player(locals.account.id))) error(409, m.error_request())
        return startAuthorization(url, cookies, "playerInbox", {
            scopes: playerScopes({ inbox: true }),
            sessionId,
        })
    }
    return startAuthorization(url, cookies, "inbox", {
        scopes: ownScopes({ playback: locals.account.allowsPlayback, inbox: true }),
        sessionId,
    })
}
