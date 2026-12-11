import { beforeEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase } from "./db/migrate"
import { openDatabase, type Database } from "./db/open"
import {
    play,
    playlist,
    playlistItem,
    poolItem,
    profile,
    skipVote,
    spotifyAccount,
    track,
    wish,
} from "./db/schema"
import { createProfiles } from "./profiles"
import { createRetention, KEEP_MS, UNUSED_MS, REFRESH_PER_ROUND, TRACK_MISSES } from "./retention"
import { createSessions } from "./sessions"
import type { SpotifyTrack } from "./spotify/api"

const start = new Date("2026-12-04T12:00:00Z")
let db: Database
let now: Date
let sessions: ReturnType<typeof createSessions>
let profileId: string
const lookup = vi.fn<(accountId: string, trackIds: string[]) => Promise<(SpotifyTrack | null)[]>>()

const later = (ms: number) => (now = new Date(start.getTime() + ms))
const retention = () => createRetention({ db, api: { tracks: lookup }, now: () => now })

async function addTrack(id: string, fetchedAt = now) {
    await db
        .insert(track)
        .values({ id, title: id, artists: ["A"], album: "B", durationMs: 1000, fetchedAt })
}

const tracks = async () =>
    (await db.select({ id: track.id, title: track.title }).from(track)).map((row) => row.title)

beforeEach(async () => {
    db = openDatabase("file::memory:")
    await migrateDatabase(db)
    now = start
    lookup.mockReset()
    await db
        .insert(spotifyAccount)
        .values({ id: "host", refreshToken: "x", scope: "", authorizedAt: now, createdAt: now })
    sessions = createSessions({ db, now: () => now })
    profileId = (await createProfiles({ db, now: () => now }).create("Alex")).profile.id
})

describe("expiry", () => {
    it("deletes the history of sessions a while after they ended, and tracks nothing uses", async () => {
        const { id } = await sessions.start("host")
        for (const trackId of ["wished", "played", "pooled", "unused"]) await addTrack(trackId)
        await db.insert(wish).values({
            id: "w",
            sessionId: id,
            profileId,
            trackId: "wished",
            createdAt: now,
        })
        await db.insert(play).values({ id: "p", sessionId: id, trackId: "played", queuedAt: now })
        await db.insert(poolItem).values({ profileId, trackId: "pooled", addedAt: now })

        // An open session keeps its history, however old
        later(KEEP_MS + 1000)
        await retention().expire()
        expect(await tracks()).toEqual(["wished", "played", "pooled"])

        await sessions.end(id)
        await retention().expire()
        expect(await db.select().from(play)).toHaveLength(1)

        later(2 * KEEP_MS + 2000)
        await retention().expire()
        expect(await db.select().from(play)).toEqual([])
        expect(await db.select().from(wish)).toEqual([])
        expect(await tracks()).toEqual(["pooled"])
    })

    it("keeps tracks looked up recently, used or not", async () => {
        await addTrack("fresh")
        later(KEEP_MS - 1000)
        await retention().expire()
        expect(await tracks()).toEqual(["fresh"])
    })
})

describe("profiles", () => {
    const names = async () => (await db.select().from(profile)).map((row) => row.name).sort()

    it("go after long without use, but not while they are in an open session", async () => {
        const profiles = createProfiles({ db, now: () => now })
        const { profile: sam } = await profiles.create("Sam")
        const { profile: kim } = await profiles.create("Kim")
        const { id } = await sessions.start("host")
        await sessions.join(id, sam.id)
        later(UNUSED_MS - 1000)
        await profiles.seen(kim.id)
        later(UNUSED_MS + 1000)
        await sessions.touch(id)
        await retention().expire()
        expect(await names()).toEqual(["Kim", "Sam"])
        await sessions.end(id)
        await retention().expire()
        expect(await names()).toEqual(["Kim"])
    })

    it("can be deleted with all that is theirs, unless they host an open session", async () => {
        const profiles = createProfiles({ db, now: () => now })
        const { id } = await sessions.start("host")
        await sessions.join(id, profileId)
        await sessions.claim(id, profileId)
        await addTrack("song")
        await db.insert(poolItem).values({ profileId, trackId: "song", addedAt: now })
        await db
            .insert(wish)
            .values({ id: "w", sessionId: id, profileId, trackId: "song", createdAt: now })
        await db.insert(play).values({
            id: "p",
            sessionId: id,
            trackId: "song",
            profileId,
            wishId: "w",
            queuedAt: now,
        })
        await db.insert(skipVote).values({ playId: "p", profileId, createdAt: now })
        expect(await profiles.remove(profileId)).toBe(false)
        await sessions.end(id)
        expect(await profiles.remove(profileId)).toBe(true)
        for (const table of [poolItem, wish, skipVote])
            expect(await db.select().from(table)).toEqual([])
        expect(await db.select().from(play)).toMatchObject([{ profileId: null, wishId: null }])
        expect((await sessions.get(id))?.hostProfileId).toBeNull()
    })
})

describe("host accounts", () => {
    it("go a year after the last sign-in, unless a session is open", async () => {
        const profiles = createProfiles({ db, now: () => now })
        const { id } = await sessions.start("host")
        later(UNUSED_MS + 1000)
        await profiles.seen(profileId)
        await retention().expire()
        expect(await db.select().from(spotifyAccount)).toHaveLength(1)
        await sessions.end(id)
        await retention().expire()
        expect(await db.select().from(spotifyAccount)).toEqual([])
    })
})

describe("linked playlists", () => {
    it("keep the tracks used, and lose name and cover that nobody looked at for a while", async () => {
        await addTrack("song")
        await db.insert(playlist).values({
            profileId,
            playlistId: "list",
            name: "Road trip",
            coverUrl: "https://i.example.com/cover",
            snapshotId: "v1",
            syncedAt: now,
            linkedAt: now,
        })
        await db.insert(playlistItem).values({ profileId, trackId: "song", addedAt: now })
        later(KEEP_MS - 1000)
        await retention().expire()
        expect(await db.select().from(playlist)).toMatchObject([{ name: "Road trip" }])
        later(KEEP_MS + 1000)
        await retention().expire()
        // The next look reads it again, so the snapshot goes too
        expect(await db.select().from(playlist)).toMatchObject([
            { playlistId: "list", name: null, coverUrl: null, snapshotId: null },
        ])
        expect(await tracks()).toEqual(["song"])
    })
})

describe("looking tracks up again", () => {
    async function pooled(...ids: string[]) {
        for (const trackId of ids) {
            await addTrack(trackId, start)
            await db.insert(poolItem).values({ profileId, trackId, addedAt: start })
        }
    }

    it("waits for an open session and takes a few old, used tracks", async () => {
        const ids = Array.from({ length: REFRESH_PER_ROUND + 2 }, (_, i) => `track${i}`)
        await pooled(...ids)
        await addTrack("unused", start)
        later(KEEP_MS + 1000)
        const current = retention()
        expect(await current.refresh()).toEqual([])
        expect(lookup).not.toHaveBeenCalled()

        await sessions.start("host")
        lookup.mockImplementation(async (_, trackIds) =>
            trackIds.map((id) => ({
                // Spotify may answer with another ID for the same track
                id: "other",
                title: `new ${id}`,
                artists: ["A"],
                album: "B",
                albumId: null,
                artistIds: [],
                coverUrl: null,
                durationMs: 1000,
            })),
        )
        await current.refresh()
        // One request for the whole round
        expect(lookup).toHaveBeenCalledTimes(1)
        expect(lookup.mock.calls[0][1]).toHaveLength(REFRESH_PER_ROUND)
        await current.refresh()
        expect(lookup).toHaveBeenCalledTimes(2)
        expect(lookup.mock.calls[1][1]).toHaveLength(2)
        expect(await tracks()).toEqual([...ids.map((id) => `new ${id}`), "unused"])
    })

    it("takes a track out of the pools once Spotify repeatedly does not know it", async () => {
        await pooled("gone")
        later(KEEP_MS + 1000)
        const { id } = await sessions.start("host")
        lookup.mockImplementation(async (_, trackIds) => trackIds.map(() => null))
        const current = retention()
        for (let miss = 1; miss < TRACK_MISSES; miss++) expect(await current.refresh()).toEqual([])
        expect(await db.select().from(poolItem)).toHaveLength(1)
        expect(await current.refresh()).toEqual([id])
        expect(await db.select().from(poolItem)).toEqual([])
    })

    it("takes a track out of the mirror of a linked playlist too", async () => {
        await pooled("gone")
        await db.insert(playlistItem).values({ profileId, trackId: "gone", addedAt: start })
        later(KEEP_MS + 1000)
        await sessions.start("host")
        lookup.mockImplementation(async (_, trackIds) => trackIds.map(() => null))
        const current = retention()
        for (let miss = 0; miss < TRACK_MISSES; miss++) await current.refresh()
        expect(await db.select().from(playlistItem)).toEqual([])
        expect(await db.select().from(poolItem)).toEqual([])
    })
})
