import { fail, redirect } from "@sveltejs/kit"
import { joinCodes, profiles, sessions, setProfileCookie } from "#lib/server/app.ts"
import {
    currentSessionSummary,
    mayCreateProfile,
    mayTryCode,
    triedWrongCode,
} from "#lib/server/guards.ts"
import { normalizeName } from "#lib/server/profiles.ts"
import { sessionIdOf } from "#lib/session-links.ts"
import type { Actions, PageServerLoad } from "./$types"

/**
 * Joining in steps: who you are (`who`, only without a profile; a name changes on "My profile"),
 * then which session (`find`, by QR code or join code). The session page itself does the joining,
 * so a scanned link and a typed code end up the same way. Someone in a session has to leave it
 * first.
 */
export const load: PageServerLoad = async ({ locals, setHeaders }) => {
    // Holds the session the visitor is in, whose id lets anyone in: never kept by a cache
    setHeaders({ "cache-control": "private, no-store" })
    return {
        step: locals.profile ? "find" : "who",
        current: await currentSessionSummary(locals),
    }
}

export const actions: Actions = {
    /** Picks the name (a new profile, or the one made meanwhile gets it), then goes on. */
    name: async ({ request, locals, cookies, getClientAddress }) => {
        if (locals.account) redirect(303, "/join")
        const name = normalizeName((await request.formData()).get("name"))
        if (!name) return fail(400, { invalidName: true })
        if (locals.profile) await profiles.rename(locals.profile.id, name)
        else {
            if (!mayCreateProfile(getClientAddress)) return fail(429, { tooManyProfiles: true })
            const { token } = await profiles.create(name)
            setProfileCookie(cookies, token)
        }
        redirect(303, "/join")
    },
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
