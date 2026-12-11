import { invalidateAll } from "$app/navigation"
import type { PoolEntry } from "#lib/server/pools.ts"
import type { WishView } from "#lib/server/wishes.ts"

/** Changes close together reload the data once; spread, so not every page asks at once. */
const RELOAD_DELAY_MS = 300
const RELOAD_SPREAD_MS = 700

/**
 * Live updates of a session page: the server says when something changed, and the page reloads its
 * data. An open page also keeps the session from ending as idle. Call it while a component is
 * initialized; it runs while `enabled()` is true (once the visitor has joined).
 */
export function keepLive(sessionId: () => string, enabled: () => boolean) {
    $effect(() => {
        if (!enabled()) return
        let timer: ReturnType<typeof setTimeout> | undefined
        const source = new EventSource(`/s/${sessionId()}/events`)
        source.addEventListener("change", () => {
            clearTimeout(timer)
            timer = setTimeout(
                () => invalidateAll(),
                RELOAD_DELAY_MS + Math.random() * RELOAD_SPREAD_MS,
            )
        })
        // After the phone slept, the connection may have missed changes
        const visible = () => {
            if (document.visibilityState === "visible") invalidateAll()
        }
        document.addEventListener("visibilitychange", visible)
        return () => {
            clearTimeout(timer)
            source.close()
            document.removeEventListener("visibilitychange", visible)
        }
    })
}

/** What the buttons under a track need to know about the person in the session. */
export interface TrackStates {
    readonly poolIds: Set<string>
    /** The tracks of the pool that are in the linked playlist, which cannot be taken out here. */
    readonly playlistIds: Set<string>
    /** The albums in the pool as a whole, each with the IDs of its tracks there. */
    readonly poolAlbums: Map<string, string[]>
    /**
     * The person's wish for each track: open until it has played. Where tracks may repeat, only
     * open ones, since a track that played can be wished again.
     */
    readonly wishes: Map<string, { id: string; played: boolean }>
}

/** Derives the states of tracks from a session page's data (`repeats`, `wishes`, `pool`). */
export function trackStates(
    get: () => {
        repeats: boolean
        wishes: WishView[]
        pool: Pick<PoolEntry, "track" | "albumId" | "inPlaylist">[]
    },
): TrackStates {
    // Rebuilt from the data at every change, never mutated: plain collections are enough
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const poolIds = $derived(new Set(get().pool.map((entry) => entry.track.id)))
    const playlistIds = $derived(
        // eslint-disable-next-line svelte/prefer-svelte-reactivity
        new Set(
            get()
                .pool.filter((entry) => entry.inPlaylist)
                .map((entry) => entry.track.id),
        ),
    )
    const poolAlbums = $derived.by(() => {
        // eslint-disable-next-line svelte/prefer-svelte-reactivity
        const albums = new Map<string, string[]>()
        // A track of the playlist is shown with the playlist, not with its album
        for (const { albumId, track, inPlaylist } of get().pool)
            if (albumId && !inPlaylist)
                albums.set(albumId, [...(albums.get(albumId) ?? []), track.id])
        return albums
    })
    const wishes = $derived(
        // eslint-disable-next-line svelte/prefer-svelte-reactivity
        new Map(
            get()
                .wishes.filter((wish) => !get().repeats || !wish.playedAt)
                .map((wish) => [wish.track.id, { id: wish.id, played: !!wish.playedAt }]),
        ),
    )
    return {
        get poolIds() {
            return poolIds
        },
        get playlistIds() {
            return playlistIds
        },
        get poolAlbums() {
            return poolAlbums
        },
        get wishes() {
            return wishes
        },
    }
}
