import { error, fail, redirect } from "@sveltejs/kit"
import {
    accounts,
    inboxes,
    LOGIN_COOKIE,
    pools,
    poolsChanged,
    PROFILE_COOKIE,
    profiles,
    sessions,
    setProfileCookie,
} from "#lib/server/app.ts"
import type { AccountView } from "#lib/server/accounts.ts"
import { isSpotifyId } from "#lib/server/catalog.ts"
import {
    chosenOwner,
    createInbox,
    inboxAllowed,
    inboxOwners,
    mayChange,
    mayCreateProfile,
    hostChanged,
} from "#lib/server/guards.ts"
import { normalizeName, parseSpotifyUser } from "#lib/server/profiles.ts"
import { accountName } from "#lib/playing-messages.ts"
import { m } from "#lib/paraglide/messages.js"
import type { Actions, PageServerLoad } from "./$types"

function requireHost(locals: App.Locals) {
    if (!locals.account) error(401, m.sign_in_required())
    return locals.account
}

/** What a signed-in host manages here: their player and their inbox. */
async function hosting(host: AccountView) {
    const owners = await inboxOwners(host)
    const inbox = await inboxes.ofHost(host.id)
    return {
        account: host,
        player: await accounts.player(host.id),
        inbox: inbox && { ...inbox, allowed: inboxAllowed(inbox, owners) },
        inboxOwners: owners,
        /** Whether disconnecting or swapping the player makes crowd-dj forget an inbox. */
        playerHoldsInbox: await inboxes.has(host.id, { inPlayer: true }),
    }
}

export const load: PageServerLoad = async ({ locals, cookies, url, setHeaders }) => {
    // The page holds the personal link and the host's player and inbox: never kept by a cache
    setHeaders({ "cache-control": "private, no-store" })
    const token = cookies.get(PROFILE_COOKIE)
    // Spotify refused an account that is not on the app's allowlist (`/auth/callback`)
    const refused = url.searchParams.get("refused")
    return {
        profile: locals.profile,
        // Signed in with Spotify: the name follows the account (hooks.server.ts)
        nameFromSpotify: locals.account !== null,
        // The cookie's token moves the profile to another device
        deviceLink: locals.profile && token ? `${url.origin}/p/${token}` : null,
        pool: locals.profile ? await pools.list(locals.profile.id) : [],
        /** Tracks the person added to an inbox that are not in their pool yet. */
        poolWaiting: locals.profile ? await inboxes.waiting(locals.profile.id) : [],
        joined: await Promise.all(
            (locals.profile ? await sessions.openOf(locals.profile.id) : []).map(
                async ({ id, hostId }) => ({
                    id,
                    hostName: accountName(await accounts.get(hostId)),
                }),
            ),
        ),
        refused: refused === "signin" || refused === "player" ? refused : null,
        hosting: locals.account ? await hosting(locals.account) : null,
    }
}

export const actions: Actions = {
    save: async ({ request, locals, cookies, getClientAddress }) => {
        if (locals.account) return fail(409, { error: m.error_request() })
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
    unpool: async ({ request, locals }) => {
        const trackId = (await request.formData()).get("track")
        if (!locals.profile || !isSpotifyId(trackId)) return fail(400, { error: m.error_request() })
        await pools.remove(locals.profile.id, trackId)
    },
    removePlayer: async ({ locals }) => {
        const host = requireHost(locals)
        await accounts.removePlayer(host.id)
        await hostChanged(host.id)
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
    /**
     * Creates the host's inbox in the account they chose, once it allows that (else
     * `/auth/allow-inbox`).
     */
    createInbox: async ({ request, locals }) => {
        const host = requireHost(locals)
        const owner = await chosenOwner(host, await request.formData())
        if (owner === undefined) return fail(409, { error: m.error_request() })
        await createInbox(host.id, owner)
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
