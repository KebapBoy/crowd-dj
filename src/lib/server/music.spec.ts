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

const ID = (n: number) => `${"t".repeat(20)}${String(n).padStart(2, "0")}`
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
let api: { [K in "search" | "track" | "album" | "artistAlbums"]: ReturnType<typeof vi.fn> }
let catalog: ReturnType<typeof createCatalog>

beforeEach(async () => {
    db = openDatabase("file::memory:")
    await migrateDatabase(db)
    now = new Date("2026-11-20T12:00:00Z")
    api = {
        search: vi.fn(),
        track: vi.fn(async (_account: string, id: string) =>
            id === ID(99) ? null : spotifyTrack(Number(id.slice(-2))),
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
        expect(api.track).toHaveBeenCalledTimes(3)
        await catalog.tracks("host", [ID(1), ID(2)])
        expect(api.track).toHaveBeenCalledTimes(3)
    })

    it("charges only lookups and asks for unknown IDs only once in a while", async () => {
        const charge = vi.fn()
        await catalog.tracks("host", [ID(1), ID(99)], charge)
        expect(charge).toHaveBeenLastCalledWith(2)
        await catalog.tracks("host", [ID(1), ID(99), ID(2)], charge)
        expect(charge).toHaveBeenLastCalledWith(1)
        expect(api.track).toHaveBeenCalledTimes(3)
        now = new Date(now.getTime() + 61 * 60 * 1000)
        await catalog.tracks("host", [ID(99)], charge)
        expect(api.track).toHaveBeenCalledTimes(4)
    })

    it("keeps the tracks found before a lookup failed", async () => {
        api.track.mockImplementation(async (_account: string, id: string) => {
            if (id === ID(5)) throw new Error("timeout")
            return spotifyTrack(Number(id.slice(-2)))
        })
        await expect(catalog.tracks("host", [1, 2, 3, 4, 5].map(ID))).rejects.toThrow()
        api.track.mockClear()
        expect(await catalog.tracks("host", [1, 2, 3].map(ID))).toHaveLength(3)
        expect(api.track).not.toHaveBeenCalled()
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
        expect(api.track).not.toHaveBeenCalled()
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
        expect(api.track).not.toHaveBeenCalled()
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

    it("takes wishes within the limits and each track once per session", async () => {
        const session = await sessions.start("host")
        await sessions.updateSettings(session.id, {
            ...session,
            limits: true,
            maxOpenWishes: 2,
            maxSessionWishes: 3,
        })
        const limited = (await sessions.get(session.id))!
        expect(await wishes.add(limited, alex, ID(1))).toBeNull()
        expect(await wishes.add(limited, sam, ID(1))).toBe("taken")
        expect(await wishes.add(limited, alex, ID(2))).toBeNull()
        expect(await wishes.add(limited, alex, ID(3))).toBe("openLimit")

        // Played wishes no longer count as open, but still count for the session
        await db.update(wish).set({ playedAt: now })
        // Also before the engine recorded the play
        expect(await wishes.add(limited, sam, ID(1))).toBe("taken")
        expect(await wishes.add(limited, alex, ID(3))).toBeNull()
        expect(await wishes.counts(session.id, alex)).toEqual({ open: 1, total: 3 })
        expect(await wishes.add(limited, alex, ID(4))).toBe("sessionLimit")

        // A withdrawn wish counts for nothing; played ones cannot be withdrawn
        const list = await wishes.list(session.id, alex)
        expect(list.map((item) => item.track.id)).toEqual([ID(1), ID(2), ID(3)])
        for (const item of list) await wishes.withdraw(session.id, alex, item.id)
        expect(await wishes.counts(session.id, alex)).toEqual({ open: 0, total: 2 })
        expect(await wishes.add(limited, alex, ID(4))).toBeNull()
    })

    it("does not let concurrent wishes slip under a limit", async () => {
        const session = await sessions.start("host")
        const limited = { ...session, limits: true, maxOpenWishes: 1 }
        const results = await Promise.all([1, 2, 3, 4].map((n) => wishes.add(limited, alex, ID(n))))
        expect(results.filter((result) => result === null)).toHaveLength(1)
    })

    it("takes no wishes in a session that plays pools only", async () => {
        const session = await sessions.start("host")
        expect(await wishes.add({ ...session, mode: "pool_only" }, alex, ID(1))).toBe("mode")
    })
})
