import type { PoolEntry } from "#lib/server/pools.ts"
import { spotifyUrl } from "./spotify-links"

/** Tracks of an album that was added to the pool as a whole, shown as one entry. */
export interface PoolAlbum {
    /** Spotify's ID of the album. */
    id: string
    name: string
    /** The artists of every track of it, in the order of the first; empty when none is on all. */
    artists: string[]
    coverUrl: string | null
    spotifyUrl: string
    /** Its tracks in the pool, newest first. */
    entries: PoolEntry[]
}

export type PoolItem = { kind: "track"; entry: PoolEntry } | { kind: "album"; album: PoolAlbum }

/**
 * Groups a pool (newest first) for showing it: the tracks of an album added as a whole become one
 * entry, where the newest of them is. The album's name, cover and artists come from its tracks, so
 * nothing more from Spotify has to be kept.
 */
export function groupPool(pool: PoolEntry[]): PoolItem[] {
    const items: PoolItem[] = []
    const albums = new Map<string, PoolAlbum>()
    for (const entry of pool) {
        const id = entry.albumId
        if (!id) {
            items.push({ kind: "track", entry })
            continue
        }
        let album = albums.get(id)
        if (!album) {
            const all = pool.filter((other) => other.albumId === id)
            const first = all[0].track
            album = {
                id,
                name: first.album,
                artists: first.artists.filter((artist) =>
                    all.every((other) => other.track.artists.includes(artist)),
                ),
                coverUrl: all.find((other) => other.track.coverUrl)?.track.coverUrl ?? null,
                spotifyUrl: spotifyUrl("album", id),
                entries: [],
            }
            albums.set(id, album)
            items.push({ kind: "album", album })
        }
        album.entries.push(entry)
    }
    return items
}
