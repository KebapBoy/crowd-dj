import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm"
import { trackView, type TrackView } from "./catalog"
import type { Database } from "./db/open"
import { inboxItem, poolItem, track, wish } from "./db/schema"

export interface PoolEntry {
    track: TrackView
    addedAt: Date
    /** Whether it came from an inbox playlist and is still in it, as added by this person. */
    inInbox: boolean
    /** The album it was added with as a whole, which the pool shows as one entry; else null. */
    albumId: string | null
}

export function createPools({ db, now = () => new Date() }: { db: Database; now?: () => Date }) {
    /**
     * Puts tracks into the pool as the newest, the first one newest of all, in one statement, so an
     * album never ends up half added. A track already in it counts as added again and belongs to
     * the album it comes with now, or to none.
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
                })),
            )
            .onConflictDoUpdate({
                target: [poolItem.profileId, poolItem.trackId],
                set: { addedAt: sql`excluded.added_at`, albumId: sql`excluded.album_id` },
            })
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
         * Takes tracks out of the pool: one, or the ones an album entry shows. Their open wishes go
         * too, since a wish is a mark on a track of the pool.
         */
        async remove(profileId: string, trackIds: string[]) {
            if (trackIds.length === 0) return
            await db.batch([
                db
                    .delete(poolItem)
                    .where(
                        and(eq(poolItem.profileId, profileId), inArray(poolItem.trackId, trackIds)),
                    ),
                db
                    .delete(wish)
                    .where(
                        and(
                            eq(wish.profileId, profileId),
                            inArray(wish.trackId, trackIds),
                            isNull(wish.playedAt),
                        ),
                    ),
            ])
        },

        /** The profile's pool, newest first. */
        async list(profileId: string): Promise<PoolEntry[]> {
            const rows = await db
                .select({
                    track,
                    addedAt: poolItem.addedAt,
                    albumId: poolItem.albumId,
                    inInbox: sql<number>`exists (select 1 from ${inboxItem}
                        where ${inboxItem.importedTo} = ${poolItem.profileId}
                            and ${inboxItem.trackId} = ${poolItem.trackId})`,
                })
                .from(poolItem)
                .innerJoin(track, eq(track.id, poolItem.trackId))
                .where(eq(poolItem.profileId, profileId))
                .orderBy(desc(poolItem.addedAt))
            return rows.map((row) => ({
                track: trackView(row.track),
                addedAt: row.addedAt,
                inInbox: !!row.inInbox,
                albumId: row.albumId,
            }))
        },
    }
}

export type Pools = ReturnType<typeof createPools>
