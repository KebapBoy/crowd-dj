import { beforeEach, describe, expect, it, vi } from "vitest"
import { createCatalog } from "./catalog"
import { migrateDatabase } from "./db/migrate"
import { openDatabase, type Database } from "./db/open"
import { spotifyAccount, wish } from "./db/schema"
import { createPools } from "./pools"
import { createProfiles } from "./profiles"
import { createSessions } from "./sessions"
import type { SpotifyApi, SpotifyTrack } from "./spotify/api"
import { createWishes } from "./wishes"

const ID = (n: number) => `${"t".repeat(19)}${String(n).padStart(3, "0")}`
const spotifyTrack = (n: number): SpotifyTrack => ({
    id: ID(n),
    title: `Track ${n}`,
    artists: ["Band"],
    album: "Album",
    albumId: null,
    artistIds: [],
    coverUrl: null,
    durationMs: 1000,
})

let db: Database
let now: Date
let api: { [K in "search" | "tracks" | "album" | "artistAlbums"]: ReturnType<typeof vi.fn> }
let catalog: ReturnType<typeof createCatalog>

beforeEach(async () => {
    db = openDatabase("file::memory:")
    await migrateDatabase(db)
    now = new Date("2026-11-20T12:00:00Z")
    api = {
        search: vi.fn(),
        tracks: vi.fn(async (_account: string, ids: string[]) =>
            ids.map((id) => (id === ID(99) ? null : spotifyTrack(Number(id.slice(-3))))),
        ),
        album: vi.fn(),
        artistAlbums: vi.fn(),
    }
    catalog = createCatalog({ db, api: api as unknown as SpotifyApi, now: () => now })
})

describe("catalog", () => {
    it("looks tracks up once, keeps their order and leaves out unknown ones", async () => {
        const tracks = await catalog.tracks("host", [ID(2), ID(99), ID(1), ID(2), "nonsense"])
        expect(tracks.map((track) => track.title)).toEqual(["Track 2", "Track 1"])
        expect(tracks[0].spotifyUrl).toBe(`https://open.spotify.com/track/${ID(2)}`)
        expect(api.tracks).toHaveBeenCalledTimes(1)
        expect(api.tracks).toHaveBeenCalledWith("host", [ID(2), ID(99), ID(1)])
        await catalog.tracks("host", [ID(1), ID(2)])
        expect(api.tracks).toHaveBeenCalledTimes(1)
    })

    it("looks up more than 100 tracks in several requests", async () => {
        const ids = Array.from({ length: 120 }, (_, i) => ID(i + 200))
        const charge = vi.fn()
        expect(await catalog.tracks("host", ids, charge)).toHaveLength(120)
        expect(charge).toHaveBeenCalledWith(120)
        expect(api.tracks.mock.calls.map((call) => call[1].length)).toEqual([100, 20])
    })

    it("charges only lookups and asks for unknown IDs only once in a while", async () => {
        const charge = vi.fn()
        await catalog.tracks("host", [ID(1), ID(99)], charge)
        expect(charge).toHaveBeenLastCalledWith(2)
        await catalog.tracks("host", [ID(1), ID(99), ID(2)], charge)
        expect(charge).toHaveBeenLastCalledWith(1)
        expect(api.tracks).toHaveBeenCalledTimes(2)
        expect(api.tracks).toHaveBeenLastCalledWith("host", [ID(2)])
        now = new Date(now.getTime() + 61 * 60 * 1000)
        await catalog.tracks("host", [ID(99)], charge)
        expect(api.tracks).toHaveBeenCalledTimes(3)
    })

    it("keeps the tracks found before a lookup failed", async () => {
        api.tracks.mockImplementation(async (_account: string, ids: string[]) => {
            if (ids.includes(ID(105))) throw new Error("timeout")
            return ids.map((id) => spotifyTrack(Number(id.slice(-3))))
        })
        const ids = Array.from({ length: 120 }, (_, i) => ID(i + 1))
        await expect(catalog.tracks("host", ids)).rejects.toThrow()
        api.tracks.mockClear()
        expect(await catalog.tracks("host", ids.slice(0, 100))).toHaveLength(100)
        expect(api.tracks).not.toHaveBeenCalled()
    })

    it("reuses search results for a while and caches their tracks", async () => {
        api.search.mockResolvedValue({ tracks: [spotifyTrack(5)], albums: [], artists: [] })
        await catalog.search("host", "Band", "track")
        await catalog.search("host", "band", "track")
        expect(api.search).toHaveBeenCalledTimes(1)
        expect(api.search).toHaveBeenCalledWith("host", "Band", "track")
        // Another type is another request
        await catalog.search("host", "band", "album")
        expect(api.search).toHaveBeenCalledTimes(2)
        expect(await catalog.tracks("host", [ID(5)])).toHaveLength(1)
        expect(api.tracks).not.toHaveBeenCalled()
        now = new Date(now.getTime() + 11 * 60 * 1000)
        await catalog.search("host", "band", "track")
        expect(api.search).toHaveBeenCalledTimes(3)
    })

    it("reuses albums and artists for a while and charges only real calls", async () => {
        const album = {
            id: ID(50),
            name: "Album",
            artists: ["Band"],
            coverUrl: null,
            year: null,
            releaseDate: null,
            type: "album" as const,
        }
        api.album.mockResolvedValue({ album, tracks: [spotifyTrack(6)] })
        api.search.mockResolvedValue({ tracks: [], albums: [], artists: [] })
        api.artistAlbums.mockResolvedValue([album])
        const charge = vi.fn()

        const first = await catalog.album("host", ID(50), charge)
        expect(await catalog.album("host", ID(50), charge)).toEqual(first)
        expect(first?.tracks.map((track) => track.title)).toEqual(["Track 6"])
        expect(api.album).toHaveBeenCalledTimes(1)
        await catalog.artist("host", ID(51), "Band", charge)
        await catalog.artist("host", ID(51), "Band", charge)
        // Another spelling of the name searches again, the releases stay cached
        await catalog.artist("host", ID(51), "BAND", charge)
        await catalog.artist("host", ID(51), "Other", charge)
        expect(api.artistAlbums).toHaveBeenCalledTimes(1)
        expect(api.search).toHaveBeenCalledTimes(2)
        expect(charge.mock.calls).toEqual([[2], [2], [1], [1]])

        // Malformed IDs cost nothing
        expect(await catalog.album("host", "../me", charge)).toBeNull()
        expect(charge).toHaveBeenCalledTimes(4)
        expect(await catalog.artist("host", "../me", "Band", charge)).toBeNull()
        expect(charge).toHaveBeenCalledTimes(4)

        now = new Date(now.getTime() + 11 * 60 * 1000)
        await catalog.album("host", ID(50), charge)
        expect(api.album).toHaveBeenCalledTimes(2)
    })
})

describe("artist page", () => {
    const ARTIST = ID(60)
    const by = (n: number, artistIds: string[]): SpotifyTrack => ({
        ...spotifyTrack(n),
        albumId: ID(70),
        artistIds,
    })
    const release = (n: number, releaseDate: string) => ({
        id: ID(n),
        name: `Release ${n}`,
        artists: ["Band"],
        coverUrl: null,
        year: releaseDate.slice(0, 4),
        releaseDate,
        type: "album" as const,
    })

    it("keeps the first 10 tracks of the search that are by the artist, in order", async () => {
        // 12 by the artist, with two by others in between
        const found = [
            ...Array.from({ length: 5 }, (_, i) => by(i + 1, [ARTIST])),
            by(30, [ID(61)]),
            by(31, [ID(61), ARTIST]),
            ...Array.from({ length: 7 }, (_, i) => by(i + 6, [ARTIST])),
        ]
        api.search.mockResolvedValue({ tracks: found, albums: [], artists: [] })
        api.artistAlbums.mockResolvedValue([release(50, "2024-01-01")])
        const charge = vi.fn()
        const page = await catalog.artist("host", ARTIST, 'The "Band"', charge)
        expect(api.search).toHaveBeenCalledWith("host", 'artist:"The Band"', "track")
        expect(page?.tracks.map((track) => track.id)).toEqual(
            [1, 2, 3, 4, 5, 31, 6, 7, 8, 9].map(ID),
        )
        expect(page?.tracks[0]).toMatchObject({ albumId: ID(70), artistIds: [ARTIST] })
        expect(page?.albums.map((item) => item.id)).toEqual([ID(50)])
        expect(charge.mock.calls).toEqual([[2], [1]])
        // The tracks were cached
        expect(await catalog.tracks("host", [ID(1)])).toHaveLength(1)
        expect(api.tracks).not.toHaveBeenCalled()
        // Cached answers are free
        await catalog.artist("host", ARTIST, 'The "Band"', charge)
        expect(api.search).toHaveBeenCalledTimes(1)
        expect(charge).toHaveBeenCalledTimes(2)
    })

    it("knows no artist when Spotify does not", async () => {
        api.search.mockResolvedValue({ tracks: [], albums: [], artists: [] })
        api.artistAlbums.mockResolvedValue(null)
        expect(await catalog.artist("host", ARTIST, "Nobody")).toBeNull()
    })
})

describe("pools and wishes", () => {
    let pools: ReturnType<typeof createPools>
    let wishes: ReturnType<typeof createWishes>
    let sessions: ReturnType<typeof createSessions>
    let alex: string
    let sam: string

    beforeEach(async () => {
        pools = createPools({ db, now: () => now })
        wishes = createWishes({ db, now: () => now })
        sessions = createSessions({ db, now: () => now })
        const profiles = createProfiles({ db, now: () => now })
        alex = (await profiles.create("Alex")).profile.id
        sam = (await profiles.create("Sam")).profile.id
        await db.insert(spotifyAccount).values({
            id: "host",
            refreshToken: "x",
            scope: "",
            authorizedAt: now,
            createdAt: now,
        })
        await catalog.tracks("host", [1, 2, 3, 4].map(ID))
    })

    it("keeps a pool newest first; adding a track again makes it the newest", async () => {
        await pools.add(alex, [ID(1), ID(2)])
        now = new Date(now.getTime() + 1000)
        await pools.add(alex, [ID(3)])
        expect((await pools.list(alex)).map((entry) => entry.track.id)).toEqual([
            ID(3),
            ID(1),
            ID(2),
        ])
        now = new Date(now.getTime() + 1000)
        await pools.add(alex, [ID(2)])
        await pools.remove(alex, [ID(1)])
        expect((await pools.list(alex)).map((entry) => entry.track.id)).toEqual([ID(2), ID(3)])
        expect(await pools.list(sam)).toEqual([])
    })

    it("takes each track once per session, and wishes taken back count for nothing", async () => {
        const session = await sessions.start("host")
        expect(await wishes.add(session, alex, ID(1))).toBeNull()
        expect(await wishes.add(session, sam, ID(1))).toBe("taken")
        expect(await wishes.add(session, alex, ID(2))).toBeNull()

        // Played, also before the engine recorded the play
        await db.update(wish).set({ playedAt: now })
        expect(await wishes.add(session, sam, ID(1))).toBe("taken")
        expect(await wishes.add(session, alex, ID(3))).toBeNull()

        // Open wishes can be taken back, played ones cannot
        const list = await wishes.list(session.id, alex)
        expect(list.map((item) => item.track.id)).toEqual([ID(1), ID(2), ID(3)])
        const withdrawn = await Promise.all(
            list.map((item) => wishes.withdraw(session.id, alex, item.id)),
        )
        expect(withdrawn).toEqual([false, false, true])
        expect(await wishes.add(session, sam, ID(3))).toBeNull()
    })

    it("puts a wished track into the pool, and takes its open wish with it out of the pool", async () => {
        const session = await sessions.start("host")
        const poolOf = async (id: string) => (await pools.list(id)).map((entry) => entry.track.id)
        await pools.add(alex, [ID(1)])
        now = new Date(now.getTime() + 1000)
        await pools.add(alex, [ID(2)])
        now = new Date(now.getTime() + 1000)
        // Already in the pool: keeps its place; new: the newest
        expect(await wishes.add(session, alex, ID(1))).toBeNull()
        expect(await wishes.add(session, alex, ID(3))).toBeNull()
        expect(await poolOf(alex)).toEqual([ID(3), ID(2), ID(1)])
        // Not wished: not into the pool
        expect(await wishes.add(session, sam, ID(3))).toBe("taken")
        expect(await poolOf(sam)).toEqual([])

        // Taking a wish back leaves the track in the pool
        const [first] = await wishes.list(session.id, alex)
        await wishes.withdraw(session.id, alex, first.id)
        expect(await poolOf(alex)).toEqual([ID(3), ID(2), ID(1)])

        // Out of the pool, the open wish goes too; a played one stays
        await db.update(wish).set({ playedAt: now })
        expect(await wishes.add(session, alex, ID(2))).toBeNull()
        await pools.remove(alex, [ID(2), ID(3)])
        expect((await wishes.list(session.id, alex)).map((item) => item.track.id)).toEqual([ID(3)])
        expect(await poolOf(alex)).toEqual([ID(1)])
    })

    it("takes one of concurrent wishes of the same track", async () => {
        const session = await sessions.start("host")
        const results = await Promise.all([alex, sam].map((id) => wishes.add(session, id, ID(1))))
        expect(results.filter((result) => result === null)).toHaveLength(1)
    })
})
