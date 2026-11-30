import { error, json } from "@sveltejs/kit"
import { catalog } from "#lib/server/app.ts"
import { isSpotifyId } from "#lib/server/catalog.ts"
import { QUERY_MAX_LENGTH } from "#lib/limits.ts"
import { catalogCall, memberSession } from "#lib/server/guards.ts"
import { m } from "#lib/paraglide/messages.js"
import type { RequestHandler } from "./$types"

/** `?name=`: an artist's popular tracks and newest albums and EPs, with the host's token. */
export const GET: RequestHandler = async ({ params, url, locals }) => {
    const { session, profile } = await memberSession(params.id, locals)
    const name = (url.searchParams.get("name") ?? "").trim()
    if (!isSpotifyId(params.artistId) || !name || name.length > QUERY_MAX_LENGTH)
        error(400, m.error_request())
    const page = await catalogCall(session, profile.id, (charge) =>
        catalog.artist(session.hostId, params.artistId, name, charge),
    )
    if (!page) error(404, m.catalog_not_found())
    return json(page)
}
