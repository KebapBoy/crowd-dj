import { error } from "@sveltejs/kit"
import { inboxes } from "#lib/server/app.ts"
import { authReturn, playerScopes, startAuthorization } from "#lib/server/auth.ts"
import { m } from "#lib/paraglide/messages.js"
import type { PageServerLoad } from "./$types"

/**
 * A signed-in host connects (or swaps) their player: its tokens are stored, nobody signs in. A
 * player that holds an inbox keeps allowing it when it is connected again (to renew it).
 */
export const load: PageServerLoad = async ({ url, cookies, locals }) => {
    if (!locals.account) error(401, m.sign_in_required())
    const inbox = await inboxes.has(locals.account.id, { inPlayer: true })
    return startAuthorization(url, cookies, "player", {
        scopes: playerScopes({ inbox }),
        returnTo: authReturn(url),
    })
}
