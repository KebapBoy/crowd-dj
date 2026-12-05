import { error, fail, redirect } from "@sveltejs/kit"
import { readyToPlay } from "#lib/server/accounts.ts"
import { profiles, sessions, setProfileCookie } from "#lib/server/app.ts"
import { currentSessionSummary, mayCreateProfile, startsAtOnce } from "#lib/server/guards.ts"
import { normalizeName } from "#lib/server/profiles.ts"
import { m } from "#lib/paraglide/messages.js"
import type { Actions, PageServerLoad } from "./$types"

/**
 * Hosting in steps: signing in with the Spotify account the music plays through, the visitor's own
 * or another one such as the speaker's (`signin`, also when the account that is signed in has to
 * sign in again to play), starting the session (`start`). The sign-in at Spotify comes back here
 * (`?to=host`).
 */
export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
    setHeaders({ "cache-control": "private, no-store" })
    const host = locals.account
    const refused = url.searchParams.get("refused") === "signin"
    const hosting = host ? await sessions.openOfHost(host.id) : null
    /** Another session the visitor is in, which they have to leave before hosting. */
    const elsewhere = await currentSessionSummary(locals, hosting?.id)
    // Their own session that another account plays, or none that is signed in: they sign in for it
    const signedOut = !!elsewhere?.own && !elsewhere.signedIn
    // A running session is there to open, whatever plays it
    const step = !signedOut && (hosting || (host && readyToPlay(host))) ? "start" : "signin"
    return {
        step,
        host,
        /** The host's open session, if one runs. */
        hosting: hosting?.id ?? null,
        elsewhere,
        signedOut,
        refused,
    }
}

/**
 * Starts the host's session (or opens the one that runs) and joins it; not while in another
 * session.
 */
async function start(locals: App.Locals) {
    const host = locals.account
    if (!host) error(401, m.sign_in_required())
    // The session plays through the host's account: its sign-in has to work
    if (!readyToPlay(host))
        return fail(409, {
            startError: m.session_start_expired({ name: host.displayName ?? host.id }),
        })
    const inAnother = () => fail(409, { startError: m.session_leave_first_title() })
    const current = locals.profile && (await sessions.current(locals.profile.id))
    if (current && current.hostId !== host.id) return inAnother()
    const running = await sessions.openOfHost(host.id)
    const session = running ?? (await sessions.start(host.id))
    if (locals.profile && !(await sessions.enter(session.id, locals.profile.id))) {
        // Joined another session meanwhile: no session starts
        if (!running) await sessions.end(session.id)
        return inAnother()
    }
    if (!running && locals.profile) await sessions.claim(session.id, locals.profile.id)
    redirect(303, `/s/${session.id}`)
}

export const actions: Actions = {
    start: ({ locals }) => start(locals),
    /** The name the host appears as in the session (a new profile, if the browser has none). */
    name: async ({ request, locals, cookies, getClientAddress }) => {
        const name = normalizeName((await request.formData()).get("name"))
        if (!name) return fail(400, { invalidName: true })
        if (locals.profile) await profiles.rename(locals.profile.id, name)
        else {
            if (!mayCreateProfile(getClientAddress)) return fail(429, { tooManyProfiles: true })
            const { token } = await profiles.create(name)
            setProfileCookie(cookies, token)
        }
        return { renamed: true }
    },
    /** "Host a session" on the start page, when nothing is left to ask; else on to the steps. */
    now: async ({ locals }) => {
        if (!(await startsAtOnce(locals))) redirect(303, "/host")
        return start(locals)
    },
}
