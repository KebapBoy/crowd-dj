import { fail } from "@sveltejs/kit"
import { events, inboxes, sessionChanged, sessions } from "#lib/server/app.ts"
import {
    chosenOwner,
    createInbox,
    hostSession,
    inboxAllowed,
    inboxOwners,
} from "#lib/server/guards.ts"
import { parseSettings, type SettingsProblem } from "#lib/server/sessions.ts"
import { m } from "#lib/paraglide/messages.js"
import type { Actions, PageServerLoad } from "./$types"

/** The host's page for a session's settings and its own inbox (others get the guard's 403). */
export const load: PageServerLoad = async ({ params, locals }) => {
    const session = await hostSession(params.id, locals)
    // The host, as hostSession made sure
    const owners = await inboxOwners(locals.account!)
    const inbox = await inboxes.forSession(session.id)
    return {
        session: { id: session.id },
        sessionInbox: inbox && { ...inbox, allowed: inboxAllowed(inbox, owners) },
        inboxOwners: owners,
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
    /**
     * The host creates the session's own inbox in the account they chose, once it allows that (else
     * `/auth/allow-inbox`).
     */
    createInbox: async ({ params, request, locals }) => {
        const session = await hostSession(params.id, locals)
        const owner = await chosenOwner(locals.account!, await request.formData())
        if (owner === undefined) return fail(409, { error: m.error_request() })
        await createInbox(session.hostId, session.id, owner)
        events.publish(session.id)
    },
    inboxInvite: async ({ params, request, locals }) => {
        const session = await hostSession(params.id, locals)
        const form = await request.formData()
        const inbox = await inboxes.forSession(session.id)
        if (!inbox || form.get("inbox") !== inbox.id) return fail(409, { error: m.error_request() })
        if (!(await inboxes.setInvite(session.hostId, inbox.id, form.get("invite"))))
            return fail(400, { inviteInvalid: true })
        events.publish(session.id)
    },
    inboxForget: async ({ params, request, locals }) => {
        const session = await hostSession(params.id, locals)
        const inbox = await inboxes.forSession(session.id)
        if (!inbox || (await request.formData()).get("inbox") !== inbox.id)
            return fail(409, { error: m.error_request() })
        await inboxes.forget(session.hostId, inbox.id)
        events.publish(session.id)
    },
}
