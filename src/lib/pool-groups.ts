import type { PlaylistView } from "#lib/server/playlists.ts"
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

/** The tracks of the linked playlist, shown as one entry. */
export interface PoolPlaylist extends PlaylistView {
    /** Its tracks in the pool, newest first. */
    entries: PoolEntry[]
}

export type PoolItem =
    | { kind: "track"; entry: PoolEntry }
    | { kind: "album"; album: PoolAlbum }
    | { kind: "playlist"; playlist: PoolPlaylist }

/**
 * Groups a pool (newest first) for showing it: the tracks of the linked playlist become one entry
 * and so do the tracks of an album added as a whole, each where the newest of them is. A track of
 * the playlist belongs to the playlist, not to an album. The album's name, cover and artists come
 * from its tracks, so nothing more from Spotify has to be kept.
 */
export function groupPool(pool: PoolEntry[], linked: PlaylistView | null = null): PoolItem[] {
    const items: PoolItem[] = []
    const albums = new Map<string, PoolAlbum>()
    let fromPlaylist: PoolPlaylist | null = null
    for (const entry of pool) {
        if (linked && entry.inPlaylist) {
            if (!fromPlaylist) {
                fromPlaylist = { ...linked, entries: [] }
                items.push({ kind: "playlist", playlist: fromPlaylist })
            }
            fromPlaylist.entries.push(entry)
            continue
        }
        const id = entry.albumId
        if (!id) {
            items.push({ kind: "track", entry })
            continue
        }
        let album = albums.get(id)
        if (!album) {
            const all = pool.filter(
                (other) => other.albumId === id && !(linked && other.inPlaylist),
            )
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
