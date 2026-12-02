import { error, json } from "@sveltejs/kit"
import { joinCodes, sessions } from "#lib/server/app.ts"
import { isHolder } from "#lib/server/join-codes.ts"
import { openSession } from "#lib/server/guards.ts"
import { m } from "#lib/paraglide/messages.js"
import type { RequestHandler } from "./$types"

/**
 * An invitation of the session opened, is still open (`{ holder }`, again and again), or closed
 * (`{ holder, closed: true }`): the session's join code is valid only in the meantime. For its
 * members and its host.
 */
export const POST: RequestHandler = async ({ params, locals, request }) => {
    const session = await openSession(params.id)
    const isHost = locals.account?.id === session.hostId
    const member =
        locals.profile && (await sessions.membership(session.id, locals.profile.id)) === "member"
    if (!isHost && !member) error(403, m.error_request())
    const body: unknown = await request.json().catch(() => null)
    const { holder, closed } = (body ?? {}) as Record<string, unknown>
    if (!isHolder(holder)) error(400, m.error_request())
    // Each person counts with a few open invitations at most (`join-codes.ts`)
    const caller = locals.profile?.id ?? `account:${locals.account!.id}`
    if (closed === true) {
        joinCodes.hide(session.id, caller, holder)
        return new Response(null, { status: 204 })
    }
    const code = joinCodes.show(session.id, caller, holder)
    if (!code) error(429, m.session_too_many())
    return json({ code })
}
