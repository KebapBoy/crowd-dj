import { redirect } from "@sveltejs/kit"
import { pools, sessions, wishes } from "#lib/server/app.ts"
import { openSession, sessionHostName } from "#lib/server/guards.ts"
import type { PageServerLoad } from "./$types"

/**
 * The page for finding music, for members of the session; everyone else is sent to the session
 * page, where they can join. Wishing and pooling are the session page's form actions.
 */
export const load: PageServerLoad = async ({ params, locals }) => {
    const session = await openSession(params.id)
    const profile = locals.profile
    if (!profile || (await sessions.membership(session.id, profile.id)) !== "member")
        redirect(303, `/s/${session.id}`)
    return {
        session: {
            id: session.id,
            hostName: await sessionHostName(session),
            mode: session.mode,
            repeats: session.repeats,
        },
        wishes: await wishes.list(session.id, profile.id),
        pool: await pools.list(profile.id),
    }
}
