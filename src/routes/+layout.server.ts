import type { LayoutServerLoad } from "./$types"

/**
 * The participant profile for the header, and the host's sign-in when it needs renewing, for the
 * banner on every page.
 */
export const load: LayoutServerLoad = ({ locals }) => {
    const host = locals.account
    const renewal =
        host && host.tokenStatus !== "ok"
            ? {
                  name: host.displayName ?? host.id,
                  status: host.tokenStatus,
                  expiresAt: host.tokenExpiresAt,
              }
            : null
    return { profile: locals.profile, renewal }
}
