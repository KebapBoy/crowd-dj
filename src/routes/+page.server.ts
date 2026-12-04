import { currentSessionSummary, startsAtOnce } from "#lib/server/guards.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
    // Holds the session the visitor is in, whose id lets anyone in: never kept by a cache
    setHeaders({ "cache-control": "private, no-store" })
    return {
        startsAtOnce: await startsAtOnce(locals),
        /**
         * The session the visitor is in or hosts: the start page leads there, and joining and
         * hosting are disabled meanwhile.
         */
        current: await currentSessionSummary(locals),
    }
}
