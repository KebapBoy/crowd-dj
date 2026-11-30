import { error, fail, redirect } from "@sveltejs/kit"
import { accounts, inboxes, LOGIN_COOKIE, profiles } from "#lib/server/app.ts"
import {
    chosenOwner,
    createInbox,
    inboxAllowed,
    inboxOwners,
    playerChanged,
} from "#lib/server/guards.ts"
import { m } from "#lib/paraglide/messages.js"
import type { Actions, PageServerLoad } from "./$types"

function requireHost(locals: App.Locals) {
    if (!locals.account) error(401, m.sign_in_required())
    return locals.account
}

export const load: PageServerLoad = async ({ locals }) => {
    if (!locals.account) return { host: null, player: null, inbox: null }
    const owners = await inboxOwners(locals.account)
    const inbox = await inboxes.lasting(locals.account.id)
    return {
        host: locals.account,
        player: await accounts.player(locals.account.id),
        inbox: inbox && { ...inbox, allowed: inboxAllowed(inbox, owners) },
        inboxOwners: owners,
        /** Whether disconnecting or swapping the player makes crowd-dj forget an inbox. */
        playerHoldsInbox: await inboxes.hasAny(locals.account.id, { inPlayer: true }),
    }
}

export const actions: Actions = {
    removePlayer: async ({ locals }) => {
        const host = requireHost(locals)
        await accounts.removePlayer(host.id)
        await playerChanged(host.id)
    },
    deleteAccount: async ({ locals, cookies }) => {
        const host = requireHost(locals)
        await accounts.removeHost(host.id)
        // No profile keeps getting the inbox tracks of an account that is gone
        await profiles.releaseAccount(host.id)
        cookies.delete(LOGIN_COOKIE, { path: "/" })
        redirect(303, "/")
    },
    /**
     * Creates the host's lasting inbox in the account they chose, once it allows that (else
     * `/auth/allow-inbox`).
     */
    createInbox: async ({ request, locals }) => {
        const host = requireHost(locals)
        const owner = await chosenOwner(host, await request.formData())
        if (owner === undefined) return fail(409, { error: m.error_request() })
        await createInbox(host.id, null, owner)
    },
    inboxInvite: async ({ request, locals }) => {
        const host = requireHost(locals)
        const form = await request.formData()
        const inbox = await inboxes.lasting(host.id)
        if (!inbox || form.get("inbox") !== inbox.id) return fail(409, { error: m.error_request() })
        if (!(await inboxes.setInvite(host.id, inbox.id, form.get("invite"))))
            return fail(400, { inviteInvalid: true })
    },
    inboxForget: async ({ request, locals }) => {
        const host = requireHost(locals)
        const inbox = (await request.formData()).get("inbox")
        if (typeof inbox !== "string") return fail(400, { error: m.error_request() })
        await inboxes.forget(host.id, inbox)
    },
}
