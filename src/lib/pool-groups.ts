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
    /** Its tracks in this part of the pool, newest first. */
    entries: PoolEntry[]
}

export type PoolItem = { kind: "track"; entry: PoolEntry } | { kind: "album"; album: PoolAlbum }

/**
 * Groups a pool (newest first) for showing it, split at a session's pool limit: the tracks counted,
 * and the rest. In each part, the tracks of an album added as a whole become one entry, where the
 * newest of them is; an album the limit cuts through is an entry in both parts, each with its own
 * tracks. The album's name, cover and artists come from its tracks, so nothing more from Spotify
 * has to be kept.
 */
export function groupPool(
    pool: PoolEntry[],
    limit: number | null,
): { counted: PoolItem[]; rest: PoolItem[] } {
    const albums = new Map<string, PoolEntry[]>()
    for (const entry of pool)
        if (entry.albumId) albums.set(entry.albumId, [...(albums.get(entry.albumId) ?? []), entry])

    function group(entries: PoolEntry[]): PoolItem[] {
        const items: PoolItem[] = []
        const shown = new Map<string, PoolAlbum>()
        for (const entry of entries) {
            const id = entry.albumId
            if (!id) {
                items.push({ kind: "track", entry })
                continue
            }
            let album = shown.get(id)
            if (!album) {
                const all = albums.get(id) ?? [entry]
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
                shown.set(id, album)
                items.push({ kind: "album", album })
            }
            album.entries.push(entry)
        }
        return items
    }

    return limit === null
        ? { counted: group(pool), rest: [] }
        : { counted: group(pool.slice(0, limit)), rest: group(pool.slice(limit)) }
}
