import { error, fail, redirect } from "@sveltejs/kit"
import {
    accounts,
    inboxes,
    LOGIN_COOKIE,
    pools,
    poolsChanged,
    PROFILE_COOKIE,
    profiles,
    sessionChanged,
    sessions,
    setProfileCookie,
} from "#lib/server/app.ts"
import type { AccountView } from "#lib/server/accounts.ts"
import { isSpotifyId } from "#lib/server/catalog.ts"
import {
    createInbox,
    currentSession,
    mayChange,
    mayCreateProfile,
    hostChanged,
} from "#lib/server/guards.ts"
import { normalizeName, parseSpotifyUser } from "#lib/server/profiles.ts"
import { LINKS_MAX } from "#lib/spotify-links.ts"
import { m } from "#lib/paraglide/messages.js"
import type { Actions, PageServerLoad } from "./$types"

function requireHost(locals: App.Locals) {
    if (!locals.account) error(401, m.sign_in_required())
    return locals.account
}

/** What a signed-in host manages here: their account and their inbox. */
async function hosting(host: AccountView) {
    const inbox = await inboxes.ofHost(host.id)
    return { account: host, inbox }
}

export const load: PageServerLoad = async ({ locals, cookies, url, setHeaders }) => {
    // The page holds the personal link and the host's inbox: never kept by a cache
    setHeaders({ "cache-control": "private, no-store" })
    // Nothing to show before joining or hosting made a profile: the start page leads there
    if (!locals.profile && !locals.account) redirect(303, "/")
    const token = cookies.get(PROFILE_COOKIE)
    // Spotify refused an account that is not on the app's allowlist (`/auth/callback`)
    const refused = url.searchParams.get("refused")
    return {
        profile: locals.profile,
        // The cookie's token moves the profile to another device
        deviceLink: locals.profile && token ? `${url.origin}/p/${token}` : null,
        pool: locals.profile ? await pools.list(locals.profile.id) : [],
        /** Tracks the person added to an inbox that are not in their pool yet. */
        poolWaiting: locals.profile ? await inboxes.waiting(locals.profile.id) : [],
        current: await currentSession(locals),
        refused: refused === "signin" ? refused : null,
        hosting: locals.account ? await hosting(locals.account) : null,
    }
}

export const actions: Actions = {
    save: async ({ request, locals, cookies, getClientAddress }) => {
        const name = normalizeName((await request.formData()).get("name"))
        if (!name) return fail(400, { invalid: true })
        if (locals.profile) {
            await profiles.rename(locals.profile.id, name)
            return { saved: true }
        }
        if (!mayCreateProfile(getClientAddress)) return fail(429, { tooManyProfiles: true })
        const { token } = await profiles.create(name)
        setProfileCookie(cookies, token)
        return { saved: true }
    },
    /** Links the profile to the Spotify user of a pasted profile link, for inbox playlists. */
    linkSpotify: async ({ request, locals }) => {
        // Signed in with Spotify: linked to the account (hooks.server.ts)
        if (!locals.profile || locals.account) return fail(409, { error: m.error_request() })
        if (!mayChange(locals.profile.id)) return fail(429, { error: m.session_too_many() })
        const userId = parseSpotifyUser((await request.formData()).get("spotify"))
        if (!userId) return fail(400, { spotifyInvalid: true })
        if (!(await profiles.linkSpotify(locals.profile.id, userId)))
            return fail(409, { error: m.profile_spotify_taken() })
        await poolsChanged(await inboxes.importFor(userId))
    },
    unlinkSpotify: async ({ locals }) => {
        if (!locals.profile || locals.account) return fail(409, { error: m.error_request() })
        await profiles.unlinkSpotify(locals.profile.id)
    },
    /** Takes tracks out of the pool: one, or the ones an album entry shows. */
    unpool: async ({ request, locals }) => {
        const ids = (await request.formData()).getAll("track")
        if (
            !locals.profile ||
            ids.length === 0 ||
            ids.length > LINKS_MAX ||
            !ids.every(isSpotifyId)
        )
            return fail(400, { error: m.error_request() })
        if (!mayChange(locals.profile.id)) return fail(429, { error: m.session_too_many() })
        await pools.remove(locals.profile.id, ids)
        // What plays next in the session the profile is in may change, its wishes too
        await poolsChanged([locals.profile.id])
    },
    /**
     * Deletes this browser's profile with its pool. A browser signed in with Spotify is signed out,
     * or it would get a new profile right away; the Spotify connection stays.
     */
    deleteProfile: async ({ locals, cookies }) => {
        const { profile, account } = locals
        if (!profile) error(400, m.error_request())
        if (!mayChange(profile.id)) return fail(429, { error: m.session_too_many() })
        const hosting = () => fail(409, { error: m.profile_delete_hosting() })
        if (account && (await sessions.openOfHost(account.id))) return hosting()
        const joined = await sessions.openWith([profile.id])
        if (!(await profiles.remove(profile.id))) return hosting()
        const login = cookies.get(LOGIN_COOKIE)
        if (login) await accounts.deleteLogin(login)
        cookies.delete(LOGIN_COOKIE, { path: "/" })
        cookies.delete(PROFILE_COOKIE, { path: "/" })
        for (const id of joined) sessionChanged(id)
        redirect(303, "/")
    },
    /** Deletes the host's Spotify connection; the profile and its pool stay. */
    deleteAccount: async ({ locals, cookies }) => {
        const host = requireHost(locals)
        await accounts.removeHost(host.id)
        // No profile keeps getting the inbox tracks of an account that is gone
        await profiles.releaseAccount(host.id)
        cookies.delete(LOGIN_COOKIE, { path: "/" })
        redirect(303, "/profile")
    },
    /** Creates the host's inbox, once their account allows that (else `/auth/allow-inbox`). */
    createInbox: async ({ locals }) => {
        const host = requireHost(locals)
        if (!host.allowsInbox) return fail(409, { error: m.error_request() })
        await createInbox(host.id)
    },
    inboxInvite: async ({ request, locals }) => {
        const host = requireHost(locals)
        const form = await request.formData()
        const inbox = await inboxes.ofHost(host.id)
        if (!inbox || form.get("inbox") !== inbox.id) return fail(409, { error: m.error_request() })
        if (!(await inboxes.setInvite(host.id, inbox.id, form.get("invite"))))
            return fail(400, { inviteInvalid: true })
        await hostChanged(host.id)
    },
    inboxForget: async ({ request, locals }) => {
        const host = requireHost(locals)
        const inbox = (await request.formData()).get("inbox")
        if (typeof inbox !== "string") return fail(400, { error: m.error_request() })
        await inboxes.forget(host.id, inbox)
        await hostChanged(host.id)
    },
}
