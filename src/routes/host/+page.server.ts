import { error, fail, redirect } from "@sveltejs/kit"
import { readyToPlay } from "#lib/server/accounts.ts"
import { profiles, sessions, setProfileCookie } from "#lib/server/app.ts"
import { currentSessionSummary, mayCreateProfile, syncPlaylistNow } from "#lib/server/guards.ts"
import { normalizeName } from "#lib/server/profiles.ts"
import {
    readSettings,
    settingsQuestions,
    type SessionSettings,
    type SettingsQuestion,
} from "#lib/server/sessions.ts"
import { m } from "#lib/paraglide/messages.js"
import type { Actions, PageServerLoad } from "./$types"

/**
 * Hosting in steps: signing in with the Spotify account the music plays through, the visitor's own
 * or another one such as the speaker's (`signin`, also when the account that is signed in has to
 * sign in again to play), whether to use the settings the person saved (`saved`, only when they
 * saved some), the session's settings one question at a time (named after the setting), starting
 * the session (`start`). The answers so far are in the address (`saved=yes|no`, one `yes|no` per
 * setting), so each step is a link and nothing is stored before the start. The sign-in at Spotify
 * comes back here (`?to=host`).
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
    const defaults = locals.profile ? await sessions.defaults(locals.profile.id) : null
    const savedParam = url.searchParams.get("saved")
    /** Whether the saved settings are used (`yes`), not (`no`), or not asked yet (null). */
    const saved = defaults && (savedParam === "yes" || savedParam === "no") ? savedParam : null
    const read = readSettings(url.searchParams)
    const used = saved === "yes" ? defaults : null
    const answers: Partial<SessionSettings> = used ?? read.answers
    const next = used ? null : read.next
    // A running session is there to open, whatever plays it, with the settings it has
    const step: "signin" | "saved" | SettingsQuestion | "start" =
        signedOut || !(hosting || (host && readyToPlay(host)))
            ? "signin"
            : hosting
              ? "start"
              : defaults && !saved
                ? "saved"
                : (next ?? "start")
    return {
        step,
        defaults,
        saved,
        /** The answers given so far, in the order they were asked. */
        answers,
        /** The questions about the session's settings, as far as the answers tell. */
        questions: used ? [] : settingsQuestions(answers),
        host,
        /** The host's open session, if one runs. */
        hosting: hosting?.id ?? null,
        elsewhere,
        signedOut,
        refused,
    }
}

/**
 * Starts the host's session with the settings answered in the steps (or opens the one that runs)
 * and joins it; not while in another session. With `save`, a session that starts keeps its settings
 * as the host's profile's own for the next time.
 */
async function start(locals: App.Locals, settings: SessionSettings | null, save = false) {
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
    let session = running
    if (!session) {
        // Without all the answers, the steps ask for the rest
        if (!settings) redirect(303, "/host")
        session = await sessions.start(host.id, settings)
    }
    if (locals.profile && !(await sessions.enter(session.id, locals.profile.id))) {
        // Joined another session meanwhile: no session starts
        if (!running) await sessions.end(session.id)
        return inAnother()
    }
    if (!running && locals.profile) {
        await sessions.claim(session.id, locals.profile.id)
        if (save && settings) await sessions.saveDefaults(locals.profile.id, settings)
    }
    // The host's own playlist is read from now on: look at it right away
    if (locals.profile) await syncPlaylistNow(locals.profile.id)
    redirect(303, `/s/${session.id}`)
}

export const actions: Actions = {
    start: async ({ locals, request }) => {
        const form = await request.formData()
        const read = readSettings(form)
        return start(locals, read.next ? null : read.settings, form.has("saveDefaults"))
    },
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
}
