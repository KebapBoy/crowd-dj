import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm"
import { trackView, type TrackView } from "./catalog"
import type { Database } from "./db/open"
import { poolItem, track, wish } from "./db/schema"

export interface PoolEntry {
    track: TrackView
    addedAt: Date
    /**
     * Whether it is in the person's linked playlist: the pool shows it with the playlist, and it
     * leaves the pool only through the playlist, not here.
     */
    inPlaylist: boolean
    /** The album it was added with as a whole, which the pool shows as one entry; else null. */
    albumId: string | null
}

export function createPools({ db, now = () => new Date() }: { db: Database; now?: () => Date }) {
    /**
     * Puts tracks into the pool as the newest, the first one newest of all, in one statement, so an
     * album never ends up half added. A track already in it counts as added again and belongs to
     * the album it comes with now, or to none. Added by hand, it stays in the pool even when it
     * leaves the linked playlist.
     */
    async function put(profileId: string, trackIds: string[], albumId: string | null) {
        const ids = [...new Set(trackIds)]
        if (ids.length === 0) return
        const at = now().getTime()
        await db
            .insert(poolItem)
            .values(
                ids.map((trackId, i) => ({
                    profileId,
                    trackId,
                    addedAt: new Date(at - i),
                    albumId,
                    manual: true,
                })),
            )
            .onConflictDoUpdate({
                target: [poolItem.profileId, poolItem.trackId],
                set: {
                    addedAt: sql`excluded.added_at`,
                    albumId: sql`excluded.album_id`,
                    manual: true,
                },
            })
    }

    /**
     * Takes tracks out of the pool, with their open wishes, since a wish is a mark on a track of
     * the pool. With `byHand`, tracks of the linked playlist stay: they leave with the playlist.
     */
    async function drop(profileId: string, trackIds: string[], byHand: boolean) {
        if (trackIds.length === 0) return
        // One batch, so a track is never left in the pool without its wish, or the other way round
        const free = (column: unknown) =>
            byHand
                ? sql`not exists (select 1 from playlist_item i
                    where i.profile_id = ${profileId} and i.track_id = ${column})`
                : sql`1`
        await db.batch([
            db
                .delete(wish)
                .where(
                    and(
                        eq(wish.profileId, profileId),
                        inArray(wish.trackId, trackIds),
                        isNull(wish.playedAt),
                        free(sql.raw("wish.track_id")),
                    ),
                ),
            db
                .delete(poolItem)
                .where(
                    and(
                        eq(poolItem.profileId, profileId),
                        inArray(poolItem.trackId, trackIds),
                        free(sql.raw("pool_item.track_id")),
                    ),
                ),
        ])
    }

    return {
        /**
         * Adds cached tracks to a profile's pool, each on its own. A track already in it counts as
         * added again, as the newest, and it leaves the album it was added with. Of several tracks
         * added at once (a pasted playlist), the first counts as the newest.
         */
        add(profileId: string, trackIds: string[]) {
            return put(profileId, trackIds, null)
        },

        /**
         * Adds an album's cached tracks, in the album's order, as one entry of the pool; each track
         * still plays on its own. Adding it again makes it the newest and takes in tracks that were
         * added on their own meanwhile. An album of one track is just that track.
         */
        addAlbum(profileId: string, albumId: string, trackIds: string[]) {
            return put(profileId, trackIds, new Set(trackIds).size > 1 ? albumId : null)
        },

        /**
         * Takes tracks out of the pool on the person's say: one, or the ones an album entry shows.
         * Tracks of the linked playlist stay; they are removed in Spotify.
         */
        remove(profileId: string, trackIds: string[]) {
            return drop(profileId, trackIds, true)
        },

        /** Takes tracks out of the pool whatever they are (the linked playlist's sync does). */
        removeAny(profileId: string, trackIds: string[]) {
            return drop(profileId, trackIds, false)
        },

        /** The profile's pool, newest first. */
        async list(profileId: string): Promise<PoolEntry[]> {
            const rows = await db
                .select({
                    track,
                    addedAt: poolItem.addedAt,
                    albumId: poolItem.albumId,
                    inPlaylist: sql<number>`exists (select 1 from playlist_item i
                        where i.profile_id = ${poolItem.profileId}
                            and i.track_id = ${poolItem.trackId})`,
                })
                .from(poolItem)
                .innerJoin(track, eq(track.id, poolItem.trackId))
                .where(eq(poolItem.profileId, profileId))
                .orderBy(desc(poolItem.addedAt))
            return rows.map((row) => ({
                track: trackView(row.track),
                addedAt: row.addedAt,
                inPlaylist: !!row.inPlaylist,
                albumId: row.albumId,
            }))
        },
    }
}

export type Pools = ReturnType<typeof createPools>
