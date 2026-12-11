import { and, eq, isNull, sql } from "drizzle-orm"
import type { Database } from "./db/open"
import { session, spotifyAccount, track } from "./db/schema"
import type { SpotifyApi } from "./spotify/api"

const DAY_MS = 24 * 60 * 60 * 1000
/** How long data from Spotify and what happened in an ended session are kept. */
export const KEEP_MS = 30 * DAY_MS
/** A profile no browser used, or a host account nobody signed in with, for this long is deleted. */
export const UNUSED_MS = 365 * DAY_MS
/** Tracks looked up again per round (a minute): few, since the quota is shared. */
export const REFRESH_PER_ROUND = 5
/** Lookups in a row that must not find a track before it counts as gone from Spotify. */
export const TRACK_MISSES = 3

export type RetentionApi = Pick<SpotifyApi, "tracks">

/**
 * Spotify's terms do not allow keeping their content indefinitely, and what is displayed should be
 * current: what nothing uses any more is deleted after a while, and what is still used is looked up
 * again.
 */
export function createRetention({
    db,
    api,
    now = () => new Date(),
}: {
    db: Database
    api: RetentionApi
    now?: () => Date
}) {
    const cutoff = () => now().getTime() - KEEP_MS
    /** Something refers to the track: a pool, a linked playlist, a wish or a play. */
    const used = sql`(
        exists (select 1 from pool_item where pool_item.track_id = track.id)
        or exists (select 1 from wish where wish.track_id = track.id)
        or exists (select 1 from play where play.track_id = track.id)
        or exists (select 1 from playlist_item where playlist_item.track_id = track.id)
    )`
    /** Lookups in a row that did not find a track. */
    const misses = new Map<string, number>()
    /** Whose turn it is to lend their sign-in, so one that fails does not stop the others. */
    let turn = 0

    /** The track is gone from Spotify: nobody can hear it any more. */
    async function drop(trackId: string) {
        await db.batch([
            db.run(sql`delete from pool_item where track_id = ${trackId}`),
            db.run(sql`delete from playlist_item where track_id = ${trackId}`),
            db.run(sql`delete from wish where track_id = ${trackId} and played_at is null`),
            // What played keeps the row until the session's history goes
            db.update(track).set({ fetchedAt: now() }).where(eq(track.id, trackId)),
        ])
    }

    return {
        /**
         * Deletes host accounts nobody signed in with for long (not while one has an open session),
         * with their sessions; the names and covers of linked playlists nobody looked at for a
         * while (the next look reads them again); profiles unused for long (not while they are in an open
         * session or host one); the wishes and plays (with their votes) of sessions that ended a while ago, then the tracks
         * nothing uses that have not been looked up for as long.
         */
        async expire() {
            const old = sql`select id from session where ended_at < ${cutoff()}`
            const unused = now().getTime() - UNUSED_MS
            const accounts = sql`
                select a.id from spotify_account a where a.authorized_at < ${unused}
                and not exists (
                    select 1 from session s where s.host_id = a.id and s.ended_at is null
                )`
            await db.batch([
                db.run(sql`delete from spotify_account where id in (${accounts})`),
                // Spotify's content is not kept for long: the next look reads it again
                db.run(sql`
                    update playlist set name = null, cover_url = null, snapshot_id = null
                    where coalesce(synced_at, linked_at) < ${cutoff()}`),
                db.run(sql`
                    delete from profile
                    where coalesce(last_seen_at, created_at) < ${unused}
                    and not exists (
                        select 1 from session_member m join session s on s.id = m.session_id
                        where m.profile_id = profile.id and m.left_at is null
                            and s.ended_at is null
                    )
                    and not exists (
                        select 1 from session s
                        where s.host_profile_id = profile.id and s.ended_at is null
                    )`),
                db.run(sql`delete from play where session_id in (${old})`),
                db.run(sql`delete from wish where session_id in (${old})`),
                db.run(sql`delete from track where fetched_at < ${cutoff()} and not ${used}`),
            ])
        },

        /**
         * Looks up a few of the used tracks that were looked up longest ago, while a session is open,
         * with the sign-in of one of their hosts. Returns the open sessions when a track turned out
         * to be gone, since their pages change; else none.
         */
        async refresh(): Promise<string[]> {
            const open = await db
                .select({ id: session.id, hostId: session.hostId })
                .from(session)
                .innerJoin(spotifyAccount, eq(spotifyAccount.id, session.hostId))
                .where(and(isNull(session.endedAt), isNull(spotifyAccount.revokedAt)))
            if (open.length === 0) return []
            const stale = await db.all<{ id: string }>(sql`
                select id from track where fetched_at < ${cutoff()} and ${used}
                order by fetched_at limit ${REFRESH_PER_ROUND}`)
            const { hostId } = open[turn++ % open.length]
            let gone = false
            if (stale.length === 0) return []
            // One request for the round; a failure (a rate limit, a sign-in) ends it
            const results = await api.tracks(
                hostId,
                stale.map((row) => row.id),
            )
            for (const [index, { id }] of stale.entries()) {
                const found = results[index]
                if (found) {
                    misses.delete(id)
                    // Under the ID it is known by here, even when Spotify answers with another
                    const { title, artists, album, albumId, artistIds, coverUrl, durationMs } =
                        found
                    await db
                        .update(track)
                        .set({
                            title,
                            artists,
                            album,
                            albumId,
                            artistIds,
                            coverUrl,
                            durationMs,
                            fetchedAt: now(),
                        })
                        .where(eq(track.id, id))
                    continue
                }
                const count = (misses.get(id) ?? 0) + 1
                if (count < TRACK_MISSES) {
                    misses.set(id, count)
                    continue
                }
                misses.delete(id)
                await drop(id)
                gone = true
            }
            return gone ? open.map((row) => row.id) : []
        },
    }
}

export type Retention = ReturnType<typeof createRetention>
