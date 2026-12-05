import { fail } from "@sveltejs/kit"
import { sessionChanged, sessions } from "#lib/server/app.ts"
import { hostSession, sessionHostName } from "#lib/server/guards.ts"
import { parseSettings, type SettingsProblem } from "#lib/server/sessions.ts"
import { m } from "#lib/paraglide/messages.js"
import type { Actions, PageServerLoad } from "./$types"

/** The host's page for a session's settings (others get the guard's 403). */
export const load: PageServerLoad = async ({ params, locals }) => {
    const session = await hostSession(params.id, locals)
    return {
        session: { id: session.id, hostName: await sessionHostName(session) },
        settings: {
            mode: session.mode,
            anonymous: session.anonymous,
            repeats: session.repeats,
            limits: session.limits,
            maxOpenWishes: session.maxOpenWishes,
            maxSessionWishes: session.maxSessionWishes,
            maxPoolSize: session.maxPoolSize,
            skipOwn: session.skipOwn,
            skipVoting: session.skipVoting,
            skipVotes: session.skipVotes,
            skipPercent: session.skipPercent,
        },
    }
}

const settingsMessages: Record<SettingsProblem, () => string> = {
    mode: m.error_request,
    limit: m.session_settings_limit,
    skipVotes: m.session_settings_votes,
    skipPercent: m.session_settings_percent,
}

export const actions: Actions = {
    settings: async ({ params, request, locals }) => {
        const session = await hostSession(params.id, locals)
        const parsed = parseSettings(await request.formData())
        if ("problem" in parsed)
            return fail(400, { settingsError: settingsMessages[parsed.problem]() })
        await sessions.updateSettings(session.id, parsed.settings)
        sessionChanged(session.id)
    },
}
