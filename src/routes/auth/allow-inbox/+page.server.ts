import { error } from "@sveltejs/kit"
import { hostScopes, startAuthorization } from "#lib/server/auth.ts"
import { m } from "#lib/paraglide/messages.js"
import type { PageServerLoad } from "./$types"

/** A signed-in host lets their account hold inbox playlists, and crowd-dj creates their inbox. */
export const load: PageServerLoad = ({ url, cookies, locals }) => {
    if (!locals.account) error(401, m.sign_in_required())
    return startAuthorization(url, cookies, "inbox", { scopes: hostScopes({ inbox: true }) })
}
