import { fail, redirect } from "@sveltejs/kit"
import { joinCodes, sessions } from "#lib/server/app.ts"
import { currentSessionSummary, mayTryCode, triedWrongCode } from "#lib/server/guards.ts"
import { sessionIdOf } from "#lib/session-links.ts"
import type { Actions, PageServerLoad } from "./$types"

/**
 * Joining in steps: which session (by QR code or join code), then the session page shows it and
 * joins on purpose, with a name first while the browser has no profile; so a scanned link and a
 * typed code end up the same way. Someone in a session has to leave it first.
 */
export const load: PageServerLoad = async ({ locals, setHeaders }) => {
    // Holds the session the visitor is in, whose id lets anyone in: never kept by a cache
    setHeaders({ "cache-control": "private, no-store" })
    return { current: await currentSessionSummary(locals) }
}

export const actions: Actions = {
    /**
     * Goes to the session of a join code (valid while an invitation shows it), or of a pasted or
     * scanned join link.
     */
    find: async ({ request, getClientAddress }) => {
        const value = (await request.formData()).get("code")
        if (typeof value !== "string" || value.length > 200) return fail(400, { unknown: true })
        if (!mayTryCode(getClientAddress)) return fail(429, { tooMany: true })
        const id = sessionIdOf(value) ?? joinCodes.find(value)
        const session = id && (await sessions.get(id))
        if (!session || session.endedAt) {
            triedWrongCode(getClientAddress)
            return fail(400, { unknown: true })
        }
        redirect(303, `/s/${session.id}`)
    },
}
