import { sessions } from "#lib/server/app.ts"
import { currentSession, hostChoice } from "#lib/server/guards.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
    // Holds the session the visitor is in, whose id lets anyone in: never kept by a cache
    setHeaders({ "cache-control": "private, no-store" })
    const hosting = locals.account ? await sessions.openOfHost(locals.account.id) : null
    const current = await currentSession(locals.profile)
    return {
        host: await hostChoice(locals),
        /**
         * The session the visitor is in, or else the host's own open session: the start page leads
         * there first, since everyone is in one session at a time.
         */
        current:
            current || hosting
                ? {
                      id: current?.id ?? hosting!.id,
                      hostName: current?.hostName ?? "",
                      own: (current?.id ?? hosting!.id) === hosting?.id,
                  }
                : null,
    }
}
