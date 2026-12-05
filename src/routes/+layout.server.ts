import { currentSession } from "#lib/server/guards.ts"
import type { LayoutServerLoad } from "./$types"

/**
 * The participant profile and the session the visitor is in for the header, and the host's sign-in
 * when it needs renewing, for the banner on every page.
 */
export const load: LayoutServerLoad = async ({ locals, url }) => {
    // Read on purpose: the session changes with joining, leaving and ending it, and this makes the
    // header load again at every navigation (actions and live updates invalidate everything)
    void url.pathname
    const host = locals.account
    const renewal =
        host && host.tokenStatus !== "ok"
            ? {
                  name: host.displayName ?? host.id,
                  status: host.tokenStatus,
                  expiresAt: host.tokenExpiresAt,
              }
            : null
    return { profile: locals.profile, renewal, current: await currentSession(locals) }
}
