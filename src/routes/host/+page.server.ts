import { error, fail, redirect } from "@sveltejs/kit"
import { accounts, sessions } from "#lib/server/app.ts"
import { currentSession, leftSession } from "#lib/server/guards.ts"
import { m } from "#lib/paraglide/messages.js"
import type { Actions, PageServerLoad } from "./$types"

/**
 * Hosting in steps: signing in with Spotify (`signin`), where the music plays (`player`), starting
 * the session (`start`). The sign-in steps at Spotify come back here (`?to=host`).
 */
export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
    setHeaders({ "cache-control": "private, no-store" })
    const host = locals.account
    const refused = url.searchParams.get("refused")
    const step = !host ? "signin" : url.searchParams.get("step") === "start" ? "start" : "player"
    const hosting = host ? await sessions.openOfHost(host.id) : null
    const current = await currentSession(locals.profile)
    return {
        step,
        account: host,
        player: host ? await accounts.player(host.id) : null,
        /** The host's open session, if one runs. */
        hosting: hosting?.id ?? null,
        /** Another session the host is in, which starting their own leaves. */
        elsewhere: current && current.id !== hosting?.id ? current : null,
        refused: refused === "signin" || refused === "player" ? refused : null,
    }
}

export const actions: Actions = {
    /** Starts the host's session (or opens the one that runs) and joins it, leaving any other. */
    start: async ({ locals }) => {
        const host = locals.account
        if (!host) error(401, m.sign_in_required())
        // The session plays through the player, else the host: that sign-in has to work
        const playing = (await accounts.player(host.id)) ?? host
        if (playing.tokenStatus === "expired" || playing.tokenStatus === "revoked")
            return fail(409, {
                startError: m.session_start_expired({ name: playing.displayName ?? playing.id }),
            })
        const session = await sessions.start(host.id)
        if (locals.profile) {
            const left = await sessions.enter(session.id, locals.profile.id)
            for (const other of left) await leftSession(other, host.id)
        }
        redirect(303, `/s/${session.id}`)
    },
}
