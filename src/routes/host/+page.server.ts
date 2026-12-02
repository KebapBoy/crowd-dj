import { error, fail, redirect } from "@sveltejs/kit"
import { playbackSettled } from "#lib/server/accounts.ts"
import { accounts, inboxes, sessions } from "#lib/server/app.ts"
import { currentSession, hostChanged, hostChoice, leftSession } from "#lib/server/guards.ts"
import { m } from "#lib/paraglide/messages.js"
import type { Actions, PageServerLoad } from "./$types"

/**
 * Hosting in steps: signing in with Spotify (`signin`), where the music plays (`player`: the host's
 * own account or a player; only while that is not settled), starting the session (`start`). The
 * sign-in steps at Spotify come back here (`?to=host`).
 */
export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
    setHeaders({ "cache-control": "private, no-store" })
    const host = locals.account
    const refused = url.searchParams.get("refused")
    const player = host ? await accounts.player(host.id) : null
    const hosting = host ? await sessions.openOfHost(host.id) : null
    // A running session is there to open, whatever plays it
    const step = !host ? "signin" : hosting || playbackSettled(host, player) ? "start" : "player"
    const current = await currentSession(locals.profile)
    return {
        step,
        account: host,
        player,
        /** Whether choosing the own account forgets an inbox in the player's account. */
        playerHoldsInbox: host ? await inboxes.has(host.id, { inPlayer: true }) : false,
        /** The host's open session, if one runs. */
        hosting: hosting?.id ?? null,
        /** Another session the host is in, which starting their own leaves. */
        elsewhere: current && current.id !== hosting?.id ? current : null,
        refused: refused === "signin" || refused === "player" ? refused : null,
    }
}

/** Starts the host's session (or opens the one that runs) and joins it, leaving any other. */
async function start(locals: App.Locals) {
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
}

export const actions: Actions = {
    /**
     * The host's own account plays: a connected player goes (the page asks first), and an account
     * that does not allow playback yet goes on to Spotify to allow it.
     */
    own: async ({ locals }) => {
        const host = locals.account
        if (!host) error(401, m.sign_in_required())
        await accounts.removePlayer(host.id)
        await hostChanged(host.id)
        redirect(303, host.allowsPlayback ? "/host" : "/auth/allow-playback?to=host")
    },
    start: ({ locals }) => start(locals),
    /** "Host a session" on the start page, when nothing is left to ask; else on to the steps. */
    now: async ({ locals }) => {
        if ((await hostChoice(locals)).does !== "start") redirect(303, "/host")
        return start(locals)
    },
}
