import { fail, redirect } from "@sveltejs/kit"
import { joinCodes, profiles, sessions, setProfileCookie } from "#lib/server/app.ts"
import { currentSession, mayCreateProfile, mayTryCode, triedWrongCode } from "#lib/server/guards.ts"
import { normalizeName } from "#lib/server/profiles.ts"
import { sessionIdOf } from "#lib/session-links.ts"
import type { Actions, PageServerLoad } from "./$types"

/**
 * Joining in steps: who you are (`who`), then which session (`find`, by QR code or join code). The
 * session page itself does the joining, so a scanned link and a typed code end up the same way.
 */
export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
    // Holds the session the visitor is in, whose id lets anyone in: never kept by a cache
    setHeaders({ "cache-control": "private, no-store" })
    const step = locals.profile && url.searchParams.get("step") === "find" ? "find" : "who"
    return {
        step,
        profile: locals.profile,
        // Signed in with Spotify: the name follows the account (hooks.server.ts)
        nameFromSpotify: locals.account !== null,
        current: await currentSession(locals.profile),
    }
}

export const actions: Actions = {
    /** Picks the name (a new profile) or changes it, then goes on to finding the session. */
    name: async ({ request, locals, cookies, getClientAddress }) => {
        if (locals.account) redirect(303, "/join?step=find")
        const name = normalizeName((await request.formData()).get("name"))
        if (!name) return fail(400, { invalidName: true })
        if (locals.profile) await profiles.rename(locals.profile.id, name)
        else {
            if (!mayCreateProfile(getClientAddress)) return fail(429, { tooManyProfiles: true })
            const { token } = await profiles.create(name)
            setProfileCookie(cookies, token)
        }
        redirect(303, "/join?step=find")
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
