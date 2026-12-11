import { and, eq, sql } from "drizzle-orm"
import { spotifyUrl } from "../spotify-links"
import type { Catalog } from "./catalog"
import type { Database } from "./db/open"
import { playlist, playlistItem, type Playlist } from "./db/schema"
import { errorSummary } from "./errors"
import type { Pools } from "./pools"
import type { PlaylistEntry, SpotifyApi } from "./spotify/api"
import { SpotifyError } from "./spotify/oauth"

/** How often the playlists of people in an open session are looked at. */
export const PLAYLIST_SYNC_MS = 60 * 1000
/** Items of a playlist read at most (20 requests); a longer one is mirrored only this far. */
export const PLAYLIST_ITEMS_MAX = 2000

/** What pages see of a linked playlist. */
export interface PlaylistView {
    /** Spotify's ID of the playlist. */
    id: string
    spotifyUrl: string
    /** Null until it was read for the first time (and after a long time unseen). */
    name: string | null
    coverUrl: string | null
    /** When it was last looked at; null before the first time. */
    syncedAt: Date | null
    /** Spotify does not let crowd-dj read it (private or gone): the last state read stays. */
    unreadable: boolean
}

export type PlaylistsApi = Pick<SpotifyApi, "playlist" | "playlistItems">

const view = (row: Playlist): PlaylistView => ({
    id: row.playlistId,
    spotifyUrl: spotifyUrl("playlist", row.playlistId),
    name: row.name,
    coverUrl: row.coverUrl,
    syncedAt: row.syncedAt,
    unreadable: !!row.unreadableAt,
})

/**
 * The playlist a profile linked: one per profile, mirrored into its pool. While the profile is in
 * an open session, every minute one cheap request says whether the playlist changed; only then
 * are its items read, with the sign-in of the session's host (public playlists need no more than
 * a token). The pool then holds exactly the playlist's tracks plus what was added by hand:
 * tracks new in the playlist come in as added when Spotify says, tracks gone from it leave
 * unless they were also added by hand.
 */
export function createPlaylists({
    db,
    api,
    catalog,
    pools,
    now = () => new Date(),
}: {
    db: Database
    api: PlaylistsApi
    catalog: Pick<Catalog, "keep">
    pools: Pick<Pools, "removeAny">
    now?: () => Date
}) {
    let syncing: Promise<Set<string>> | null = null
    /** Looks at a profile's playlist running now, so two callers share one. */
    const running = new Map<string, Promise<boolean>>()
    /** The last failure per profile, logged once until it changes or the playlist works again. */
    const failures = new Map<string, string>()

    const rowOf = (profileId: string) =>
        db.query.playlist.findFirst({ where: eq(playlist.profileId, profileId) })

    /** The host of the open session the profile is in, if any. */
    async function hostOf(profileId: string): Promise<string | null> {
        const [row] = await db.all<{ hostId: string }>(sql`
            select s.host_id as hostId from session_member m
            join session s on s.id = m.session_id
            join spotify_account a on a.id = s.host_id
            where m.profile_id = ${profileId} and m.left_at is null and s.ended_at is null
                and a.revoked_at is null
            order by s.created_at desc limit 1`)
        return row?.hostId ?? null
    }

    /** All items of the playlist, or null when it cannot be read (any more). */
    async function readAll(hostId: string, playlistId: string): Promise<PlaylistEntry[] | null> {
        const entries: PlaylistEntry[] = []
        let offset: number | null = 0
        while (offset !== null && offset < PLAYLIST_ITEMS_MAX) {
            const page = await api.playlistItems(hostId, playlistId, offset)
            if (!page) return null
            entries.push(...page.items)
            offset = page.next
        }
        return entries
    }

    /** Makes the mirror equal to what the playlist holds now. */
    async function apply(
        row: Playlist,
        entries: PlaylistEntry[],
        info: { snapshotId: string; name: string; coverUrl: string | null },
    ) {
        const { profileId } = row
        // Unlinked or replaced while it was read: what was read belongs to no pool any more
        if ((await rowOf(profileId))?.playlistId !== row.playlistId) return
        await catalog.keep(entries.map((entry) => entry.track))
        // A track added twice counts once, as added the last time
        const added = new Map<string, Date>()
        for (const entry of entries) {
            const seen = added.get(entry.track.id)
            if (!seen || seen < entry.addedAt) added.set(entry.track.id, entry.addedAt)
        }
        const before = await db
            .select({ trackId: playlistItem.trackId })
            .from(playlistItem)
            .where(eq(playlistItem.profileId, profileId))
        const gone = before.map((item) => item.trackId).filter((id) => !added.has(id))
        // What is only in the pool because of the playlist leaves with it, with its open wishes,
        // as when the person takes a track out. Before the mirror changes: should this stop in
        // between, the next look finds the same tracks gone and does it again
        const leaving =
            gone.length === 0
                ? []
                : await db.all<{ trackId: string }>(sql`
                    select track_id as trackId from pool_item
                    where profile_id = ${profileId} and manual = 0
                        and track_id in (${sql.join(
                            gone.map((id) => sql`${id}`),
                            sql`, `,
                        )})`)
        await pools.removeAny(
            profileId,
            leaving.map((item) => item.trackId),
        )
        const values = JSON.stringify(
            [...added].map(([trackId, addedAt]) => ({ t: trackId, a: addedAt.getTime() })),
        )
        // Every write only while this playlist is still the linked one: the profile may have
        // unlinked it or linked another while it was read
        const stillLinked = sql`exists (select 1 from playlist where profile_id = ${profileId}
            and playlist_id = ${row.playlistId})`
        // One batch: the mirror and its version change together
        await db.batch([
            db
                .update(playlist)
                .set({
                    name: info.name || null,
                    coverUrl: info.coverUrl,
                    snapshotId: info.snapshotId,
                    syncedAt: now(),
                    unreadableAt: null,
                })
                .where(
                    and(eq(playlist.profileId, profileId), eq(playlist.playlistId, row.playlistId)),
                ),
            ...(gone.length > 0
                ? [
                      db.run(sql`delete from playlist_item where profile_id = ${profileId}
                        and track_id in (${sql.join(
                            gone.map((id) => sql`${id}`),
                            sql`, `,
                        )}) and ${stillLinked}`),
                  ]
                : []),
            ...(added.size > 0
                ? [
                      db.run(sql`insert into playlist_item (profile_id, track_id, added_at)
                        select ${profileId}, json_extract(value, '$.t'), json_extract(value, '$.a')
                        from json_each(${values}) where ${stillLinked}
                        on conflict (profile_id, track_id) do update set added_at = excluded.added_at`),
                      // Also what is there already (an earlier look that stopped half way): a
                      // track by hand keeps its place and stays a track by hand
                      db.run(sql`insert into pool_item (profile_id, track_id, added_at, manual)
                        select ${profileId}, json_extract(value, '$.t'), json_extract(value, '$.a'), 0
                        from json_each(${values}) where ${stillLinked}
                        on conflict do nothing`),
                  ]
                : []),
        ])
    }

    /** Spotify does not let crowd-dj read the playlist; what was read last stays. */
    async function unreadable(row: Playlist): Promise<boolean> {
        if (row.unreadableAt) return false
        await db
            .update(playlist)
            .set({ unreadableAt: now() })
            .where(eq(playlist.profileId, row.profileId))
        return true
    }

    /** Looks at the profile's playlist; true when something its pages or pool show changed. */
    async function check(profileId: string, hostId: string): Promise<boolean> {
        const row = await rowOf(profileId)
        if (!row) return false
        const info = await api.playlist(hostId, row.playlistId)
        if (!info) return unreadable(row)
        if (info.snapshotId !== row.snapshotId) {
            const entries = await readAll(hostId, row.playlistId)
            if (!entries) return unreadable(row)
            await apply(row, entries, info)
            return true
        }
        const name = info.name || null
        await db
            .update(playlist)
            .set({ name, coverUrl: info.coverUrl, syncedAt: now(), unreadableAt: null })
            .where(eq(playlist.profileId, profileId))
        return !!row.unreadableAt || row.name !== name || row.coverUrl !== info.coverUrl
    }

    function look(profileId: string, hostId: string): Promise<boolean> {
        let looking = running.get(profileId)
        if (!looking) {
            looking = check(profileId, hostId).finally(() => running.delete(profileId))
            running.set(profileId, looking)
        }
        return looking
    }

    /** Logs a failure once per profile and kind, not every minute. */
    function failed(profileId: string, error: unknown) {
        const summary = errorSummary(error)
        if (failures.get(profileId) !== summary) console.error(`Playlist of ${profileId}:`, summary)
        failures.set(profileId, summary)
    }

    async function syncOpen(): Promise<Set<string>> {
        const changed = new Set<string>()
        // One host per profile: it is in one open session at a time
        const rows = await db.all<{ profileId: string; hostId: string }>(sql`
            select p.profile_id as profileId, s.host_id as hostId from playlist p
            join session_member m on m.profile_id = p.profile_id and m.left_at is null
            join session s on s.id = m.session_id and s.ended_at is null
            join spotify_account a on a.id = s.host_id and a.revoked_at is null
            group by p.profile_id`)
        for (const { profileId, hostId } of rows) {
            try {
                if (await look(profileId, hostId)) changed.add(profileId)
                failures.delete(profileId)
            } catch (error) {
                failed(profileId, error)
                // Spotify asked to wait: the other looks would only be turned away
                if (error instanceof SpotifyError && error.status === 429) break
            }
        }
        return changed
    }

    /**
     * Takes the playlist's tracks out of the pool, except those also added by hand, and forgets
     * the playlist.
     */
    async function unlink(profileId: string) {
        const leaving = await db.all<{ trackId: string }>(sql`
            select i.track_id as trackId from playlist_item i
            join pool_item p on p.profile_id = i.profile_id and p.track_id = i.track_id
            where i.profile_id = ${profileId} and p.manual = 0`)
        await pools.removeAny(
            profileId,
            leaving.map((item) => item.trackId),
        )
        await db.batch([
            db.delete(playlistItem).where(eq(playlistItem.profileId, profileId)),
            db.delete(playlist).where(eq(playlist.profileId, profileId)),
        ])
    }

    return {
        /** The playlist the profile linked, if any. */
        async of(profileId: string): Promise<PlaylistView | null> {
            const row = await rowOf(profileId)
            return row ? view(row) : null
        },

        /**
         * Links the playlist, in place of the one the profile had (whose tracks leave the pool, but
         * those added by hand). False when it is the one already linked. Nothing is read yet: see
         * `syncProfile`.
         */
        async link(profileId: string, playlistId: string): Promise<boolean> {
            const existing = await rowOf(profileId)
            if (existing?.playlistId === playlistId) return false
            if (existing) await unlink(profileId)
            await db
                .insert(playlist)
                .values({ profileId, playlistId, linkedAt: now() })
                .onConflictDoNothing()
            return true
        },

        unlink,

        /**
         * Looks at the profile's playlist now, when the profile is in an open session (else it is
         * looked at when it joins one). Failures are logged and left to the next look. True when
         * something changed.
         */
        async syncProfile(profileId: string): Promise<boolean> {
            if (!(await rowOf(profileId))) return false
            const hostId = await hostOf(profileId)
            if (!hostId) return false
            try {
                const changed = await look(profileId, hostId)
                failures.delete(profileId)
                return changed
            } catch (error) {
                failed(profileId, error)
                return false
            }
        },

        /**
         * Looks at the playlists of everyone in an open session. One round at a time: a round that
         * is still running is shared. Returns the profiles whose pool or playlist changed.
         */
        syncOpen(): Promise<Set<string>> {
            syncing ??= syncOpen().finally(() => (syncing = null))
            return syncing
        },
    }
}

export type Playlists = ReturnType<typeof createPlaylists>
