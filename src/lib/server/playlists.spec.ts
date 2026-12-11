import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { groupPool } from "../pool-groups"
import { createCatalog } from "./catalog"
import { migrateDatabase } from "./db/migrate"
import { openDatabase, type Database } from "./db/open"
import { playlist, poolItem, spotifyAccount, wish } from "./db/schema"
import { createPlaylists, type PlaylistsApi } from "./playlists"
import { createPools } from "./pools"
import { createProfiles } from "./profiles"
import { createSessions } from "./sessions"
import { SpotifyError } from "./spotify/oauth"
import type { PlaylistEntry, SpotifyApi, SpotifyTrack } from "./spotify/api"
import { createWishes } from "./wishes"

const ID = (n: number) => `${"t".repeat(20)}${String(n).padStart(2, "0")}`
const LIST = "p".repeat(22)
const OTHER_LIST = "q".repeat(22)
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
/** An item of the fake playlist, added at the given minute of the hour before the tests start. */
const entry = (n: number, minute = n): PlaylistEntry => ({
    track: spotifyTrack(n),
    addedAt: new Date(Date.UTC(2026, 10, 20, 11, minute)),
})

let db: Database
let now: Date
/** What the fake playlists hold, by ID; a missing one cannot be read. */
let lists: Map<string, { snapshot: string; name: string; items: PlaylistEntry[] }>
let api: { [K in keyof PlaylistsApi]: ReturnType<typeof vi.fn> }
let playlists: ReturnType<typeof createPlaylists>
let profiles: ReturnType<typeof createProfiles>
let pools: ReturnType<typeof createPools>
let sessions: ReturnType<typeof createSessions>
let wishes: ReturnType<typeof createWishes>
let alex: string
/** Counts the versions of the fake playlists. */
let versions = 0
let sessionId: string

/** Changes the fake playlist like someone in the Spotify app. */
function setItems(items: PlaylistEntry[], id = LIST, name = "Road trip") {
    lists.set(id, { snapshot: `v${++versions}`, name, items })
}

const poolOf = async (profileId = alex) =>
    (await pools.list(profileId)).map((item) => item.track.id)

const row = async (profileId = alex) =>
    (await db.select().from(playlist).where(eq(playlist.profileId, profileId)))[0]

async function addHost(id: string, revokedAt: Date | null = null) {
    await db.insert(spotifyAccount).values({
        id,
        refreshToken: "x",
        scope: "",
        authorizedAt: now,
        createdAt: now,
        revokedAt,
    })
}

beforeEach(async () => {
    db = openDatabase("file::memory:")
    await migrateDatabase(db)
    now = new Date("2026-11-20T12:00:00Z")
    lists = new Map()
    api = {
        playlist: vi.fn(async (_account: string, id: string) => {
            const found = lists.get(id)
            return found
                ? {
                      snapshotId: found.snapshot,
                      name: found.name,
                      coverUrl: "https://i.example.com/c",
                  }
                : null
        }),
        playlistItems: vi.fn(async (_account: string, id: string, offset: number) => {
            const found = lists.get(id)
            if (!found) return null
            const items = found.items.slice(offset, offset + 2)
            return { items, next: offset + 2 < found.items.length ? offset + 2 : null }
        }),
    }
    const catalog = createCatalog({ db, api: {} as SpotifyApi, now: () => now })
    // The tracks the tests add by hand are cached already, like ones from a search
    await catalog.keep([1, 2, 3, 4, 5, 6].map(spotifyTrack))
    pools = createPools({ db, now: () => now })
    playlists = createPlaylists({
        db,
        api: api as unknown as PlaylistsApi,
        catalog,
        pools,
        now: () => now,
    })
    profiles = createProfiles({ db, now: () => now })
    sessions = createSessions({ db, now: () => now })
    wishes = createWishes({ db, now: () => now })
    await addHost("host")
    alex = (await profiles.create("Alex")).profile.id
    sessionId = (await sessions.start("host")).id
    await sessions.join(sessionId, alex)
})

describe("linking", () => {
    it("holds one playlist per profile and nothing is read before a look", async () => {
        expect(await playlists.link(alex, LIST)).toBe(true)
        expect(await playlists.link(alex, LIST)).toBe(false)
        expect(await playlists.of(alex)).toMatchObject({
            id: LIST,
            spotifyUrl: `https://open.spotify.com/playlist/${LIST}`,
            name: null,
            unreadable: false,
            syncedAt: null,
        })
        expect(api.playlist).not.toHaveBeenCalled()
        expect(await playlists.of((await profiles.create("Ben")).profile.id)).toBeNull()
    })

    it("replaces the playlist and takes its tracks out, except those added by hand", async () => {
        setItems([entry(1), entry(2)])
        await playlists.link(alex, LIST)
        await playlists.syncProfile(alex)
        await pools.add(alex, [ID(2), ID(3)])
        await playlists.link(alex, OTHER_LIST)
        expect(await poolOf()).toEqual([ID(2), ID(3)])
        expect(await db.select().from(poolItem)).toHaveLength(2)
        expect(await playlists.of(alex)).toMatchObject({ id: OTHER_LIST, name: null })
    })

    it("unlinks, taking the open wishes of the tracks that leave with it", async () => {
        setItems([entry(1), entry(2)])
        await playlists.link(alex, LIST)
        await playlists.syncProfile(alex)
        const session = (await sessions.get(sessionId))!
        await wishes.add(session, alex, ID(1))
        await playlists.unlink(alex)
        expect(await poolOf()).toEqual([])
        expect(await db.select().from(wish)).toEqual([])
        expect(await playlists.of(alex)).toBeNull()
    })
})

describe("mirroring", () => {
    it("puts the whole playlist into the pool as added when Spotify says", async () => {
        setItems([entry(1, 5), entry(2, 30), entry(3, 10)])
        await playlists.link(alex, LIST)
        expect(await playlists.syncProfile(alex)).toBe(true)
        expect(await poolOf()).toEqual([ID(2), ID(3), ID(1)])
        expect((await pools.list(alex))[0]).toMatchObject({
            addedAt: new Date(Date.UTC(2026, 10, 20, 11, 30)),
            inPlaylist: true,
        })
        expect(await row()).toMatchObject({
            name: "Road trip",
            syncedAt: now,
            snapshotId: expect.any(String),
        })
        // Read with the sign-in of the session's host, in pages
        expect(api.playlistItems).toHaveBeenCalledWith("host", LIST, 0)
        expect(api.playlistItems).toHaveBeenCalledWith("host", LIST, 2)
    })

    it("drops what it read when the playlist was unlinked or replaced meanwhile", async () => {
        setItems([entry(1), entry(2), entry(3)])
        setItems([entry(4)], OTHER_LIST, "Other")
        await playlists.link(alex, LIST)
        // Unlinked while its second page is read
        api.playlistItems.mockImplementationOnce(async (_account: string, id: string) => {
            await playlists.unlink(alex)
            return { items: lists.get(id)!.items.slice(0, 2), next: 2 }
        })
        await playlists.syncProfile(alex)
        expect(await poolOf()).toEqual([])
        expect(await row()).toBeUndefined()
        // Replaced while it is read: the new one stays as linked, unread
        await playlists.link(alex, LIST)
        api.playlistItems.mockImplementationOnce(async (_account: string, id: string) => {
            await playlists.link(alex, OTHER_LIST)
            return { items: lists.get(id)!.items, next: null }
        })
        await playlists.syncProfile(alex)
        expect(await poolOf()).toEqual([])
        expect(await row()).toMatchObject({ playlistId: OTHER_LIST, snapshotId: null })
        expect(await playlists.syncProfile(alex)).toBe(true)
        expect(await poolOf()).toEqual([ID(4)])
    })

    it("reads the items only when the playlist changed", async () => {
        setItems([entry(1), entry(2)])
        await playlists.link(alex, LIST)
        await playlists.syncProfile(alex)
        api.playlistItems.mockClear()
        expect(await playlists.syncProfile(alex)).toBe(false)
        expect(await playlists.syncOpen()).toEqual(new Set())
        expect(api.playlist).toHaveBeenCalledTimes(3)
        expect(api.playlistItems).not.toHaveBeenCalled()

        setItems([entry(1), entry(2), entry(3)])
        expect(await playlists.syncOpen()).toEqual(new Set([alex]))
        expect(api.playlistItems).toHaveBeenCalled()
        expect(await poolOf()).toEqual([ID(3), ID(2), ID(1)])
    })

    it("takes tracks gone from the playlist out, with their open wishes, unless added by hand", async () => {
        setItems([entry(1), entry(2), entry(3)])
        await playlists.link(alex, LIST)
        await playlists.syncProfile(alex)
        await pools.add(alex, [ID(3)])
        const session = (await sessions.get(sessionId))!
        await wishes.add(session, alex, ID(1))
        await wishes.add(session, alex, ID(3))
        setItems([entry(2)])
        await playlists.syncProfile(alex)
        expect((await poolOf()).sort()).toEqual([ID(2), ID(3)])
        // The wish of the track that left goes with it, the other stays
        expect(await db.select().from(wish)).toMatchObject([{ trackId: ID(3) }])
        // Added by hand, it no longer belongs to the playlist
        expect((await pools.list(alex)).map((item) => item.inPlaylist)).toEqual([false, true])
    })

    it("keeps a track added by hand where it is when it comes into the playlist", async () => {
        await pools.add(alex, [ID(1)])
        setItems([entry(1, 1)])
        await playlists.link(alex, LIST)
        await playlists.syncProfile(alex)
        expect(await pools.list(alex)).toMatchObject([{ addedAt: now, inPlaylist: true }])
        setItems([])
        await playlists.syncProfile(alex)
        expect(await poolOf()).toEqual([ID(1)])
    })

    it("does not take tracks of the playlist out of the pool by hand", async () => {
        setItems([entry(1), entry(2)])
        await playlists.link(alex, LIST)
        await playlists.syncProfile(alex)
        await pools.add(alex, [ID(3)])
        await pools.remove(alex, [ID(1), ID(3)])
        expect((await poolOf()).sort()).toEqual([ID(1), ID(2)])
        const session = (await sessions.get(sessionId))!
        await wishes.add(session, alex, ID(1))
        await pools.remove(alex, [ID(1)])
        expect(await db.select().from(wish)).toHaveLength(1)
    })

    it("counts a track added twice once, as added the last time", async () => {
        setItems([entry(1, 5), entry(1, 20), entry(2, 10)])
        await playlists.link(alex, LIST)
        await playlists.syncProfile(alex)
        expect(await poolOf()).toEqual([ID(1), ID(2)])
    })

    it("shows the playlist as one entry where its newest track is", async () => {
        setItems([entry(1, 10), entry(2, 30)])
        await playlists.link(alex, LIST)
        await playlists.syncProfile(alex)
        now = new Date(now.getTime() + 1000)
        await pools.add(alex, [ID(3)])
        now = new Date(Date.UTC(2026, 10, 20, 11, 20))
        await pools.addAlbum(alex, "a".repeat(22), [ID(4), ID(5)])
        const linked = (await playlists.of(alex))!
        const items = groupPool(await pools.list(alex), linked)
        expect(items.map((item) => item.kind)).toEqual(["track", "playlist", "album"])
        const group = items[1].kind === "playlist" ? items[1].playlist : null
        expect(group?.entries.map((item) => item.track.id)).toEqual([ID(2), ID(1)])
        expect(group).toMatchObject({ name: "Road trip", spotifyUrl: linked.spotifyUrl })
    })
})

describe("who is looked at", () => {
    it("reads playlists only of people in an open session, with the host's sign-in", async () => {
        setItems([entry(1)])
        await playlists.link(alex, LIST)
        const { profile: ben } = await profiles.create("Ben")
        await playlists.link(ben.id, LIST)
        // Ben is in no session yet
        expect(await playlists.syncOpen()).toEqual(new Set([alex]))
        expect(await poolOf(ben.id)).toEqual([])
        expect(await playlists.syncProfile(ben.id)).toBe(false)
        await sessions.join(sessionId, ben.id)
        expect(await playlists.syncProfile(ben.id)).toBe(true)
        expect(await poolOf(ben.id)).toEqual([ID(1)])
        // After leaving or when the session ended, nothing is read
        setItems([entry(1), entry(2)])
        await sessions.leave(sessionId, ben.id)
        expect(await playlists.syncOpen()).toEqual(new Set([alex]))
        expect(await poolOf(ben.id)).toEqual([ID(1)])
        await sessions.end(sessionId)
        api.playlist.mockClear()
        expect(await playlists.syncOpen()).toEqual(new Set())
        expect(api.playlist).not.toHaveBeenCalled()
    })

    it("does not read with a host whose sign-in was revoked", async () => {
        await db.delete(spotifyAccount)
        await db.insert(spotifyAccount).values({
            id: "host",
            refreshToken: "x",
            scope: "",
            authorizedAt: now,
            createdAt: now,
            revokedAt: now,
        })
        setItems([entry(1)])
        await playlists.link(alex, LIST)
        expect(await playlists.syncOpen()).toEqual(new Set())
        expect(api.playlist).not.toHaveBeenCalled()
    })
})

describe("what Spotify does not let crowd-dj read", () => {
    it("is said, and the pool keeps what it had until a later read shows it gone", async () => {
        setItems([entry(1), entry(2)])
        await playlists.link(alex, LIST)
        await playlists.syncProfile(alex)
        lists.delete(LIST)
        expect(await playlists.syncProfile(alex)).toBe(true)
        expect(await playlists.of(alex)).toMatchObject({ unreadable: true, name: "Road trip" })
        expect(await poolOf()).toHaveLength(2)
        // Said once, not changed again every minute
        expect(await playlists.syncProfile(alex)).toBe(false)
        // Public again, with a track less
        setItems([entry(2)], LIST, "Road trip 2")
        expect(await playlists.syncProfile(alex)).toBe(true)
        expect(await playlists.of(alex)).toMatchObject({ unreadable: false, name: "Road trip 2" })
        expect(await poolOf()).toEqual([ID(2)])
    })

    it("is said when it turns unreadable between the request for its version and its items", async () => {
        setItems([entry(1)])
        await playlists.link(alex, LIST)
        api.playlistItems.mockResolvedValueOnce(null)
        await playlists.syncProfile(alex)
        expect(await playlists.of(alex)).toMatchObject({ unreadable: true })
        expect(await poolOf()).toEqual([])
        await playlists.syncProfile(alex)
        expect(await poolOf()).toEqual([ID(1)])
    })

    it("is not meant by a failure: the next look reads it again and nothing is lost", async () => {
        setItems([entry(1), entry(2)])
        await playlists.link(alex, LIST)
        await playlists.syncProfile(alex)
        setItems([entry(2), entry(3)])
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined)
        api.playlistItems.mockRejectedValueOnce(new SpotifyError("Spotify is down", 502))
        expect(await playlists.syncProfile(alex)).toBe(false)
        expect(await poolOf()).toHaveLength(2)
        expect(await poolOf()).toContain(ID(1))
        expect(log).toHaveBeenCalledTimes(1)
        expect(await playlists.syncProfile(alex)).toBe(true)
        expect((await poolOf()).sort()).toEqual([ID(2), ID(3)])
        log.mockRestore()
    })

    it("stops a round when Spotify asks to wait", async () => {
        setItems([entry(1)])
        await playlists.link(alex, LIST)
        const { profile: ben } = await profiles.create("Ben")
        await playlists.link(ben.id, LIST)
        await sessions.join(sessionId, ben.id)
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined)
        api.playlist.mockRejectedValue(new SpotifyError("wait", 429))
        await playlists.syncOpen()
        expect(api.playlist).toHaveBeenCalledTimes(1)
        log.mockRestore()
    })
})
