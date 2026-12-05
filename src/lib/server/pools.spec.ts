import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"
import { groupPool } from "../pool-groups"
import { migrateDatabase } from "./db/migrate"
import { openDatabase, type Database } from "./db/open"
import { track } from "./db/schema"
import { createPools } from "./pools"
import { createProfiles } from "./profiles"

const ID = (n: number) => `${"t".repeat(20)}${String(n).padStart(2, "0")}`
const ALBUM = "a".repeat(22)
const OTHER = "b".repeat(22)

let db: Database
let now: Date
let pools: ReturnType<typeof createPools>
let alex: string

/** The pool as [track, album] pairs, newest first. */
const poolOf = async (profileId = alex) =>
    (await pools.list(profileId)).map((entry) => [entry.track.id, entry.albumId])

const later = () => (now = new Date(now.getTime() + 1000))

beforeEach(async () => {
    db = openDatabase("file::memory:")
    await migrateDatabase(db)
    now = new Date("2026-11-20T12:00:00Z")
    pools = createPools({ db, now: () => now })
    alex = (await createProfiles({ db, now: () => now }).create("Alex")).profile.id
    // Tracks 1–3 are on ALBUM (track 2 with a guest), 4 and 5 on OTHER, 6 is a single
    await db.insert(track).values(
        [1, 2, 3, 4, 5, 6].map((n) => ({
            id: ID(n),
            title: `Track ${n}`,
            artists: n === 2 ? ["Band", "Guest"] : n < 4 ? ["Band"] : [`Artist ${n}`],
            album: n < 4 ? "First" : n < 6 ? "Second" : "Single",
            albumId: n < 4 ? ALBUM : n < 6 ? OTHER : "c".repeat(22),
            coverUrl: n < 4 ? "https://i.example.com/first" : null,
            durationMs: 1000,
            fetchedAt: now,
        })),
    )
})

describe("albums in the pool", () => {
    it("adds an album as one entry in its order, each track counting on its own", async () => {
        await pools.add(alex, [ID(6)])
        later()
        await pools.addAlbum(alex, ALBUM, [ID(1), ID(2), ID(3)])
        expect(await poolOf()).toEqual([
            [ID(1), ALBUM],
            [ID(2), ALBUM],
            [ID(3), ALBUM],
            [ID(6), null],
        ])
        const { counted, rest } = groupPool(await pools.list(alex), null)
        expect(rest).toEqual([])
        expect(counted.map((item) => item.kind)).toEqual(["album", "track"])
        const album = counted[0].kind === "album" ? counted[0].album : null
        expect(album).toMatchObject({
            id: ALBUM,
            name: "First",
            // Only the artists on every track
            artists: ["Band"],
            coverUrl: "https://i.example.com/first",
            spotifyUrl: `https://open.spotify.com/album/${ALBUM}`,
        })
        expect(album?.entries.map((entry) => entry.track.id)).toEqual([ID(1), ID(2), ID(3)])
    })

    it("makes an album added again the newest, one entry with all its tracks", async () => {
        await pools.addAlbum(alex, ALBUM, [ID(1), ID(2), ID(3)])
        later()
        await pools.add(alex, [ID(6)])
        // Added on its own, a track leaves the album and is the newest
        later()
        await pools.add(alex, [ID(2)])
        expect(await poolOf()).toEqual([
            [ID(2), null],
            [ID(6), null],
            [ID(1), ALBUM],
            [ID(3), ALBUM],
        ])
        // The album again takes it back
        later()
        await pools.addAlbum(alex, ALBUM, [ID(1), ID(2), ID(3)])
        expect(await poolOf()).toEqual([
            [ID(1), ALBUM],
            [ID(2), ALBUM],
            [ID(3), ALBUM],
            [ID(6), null],
        ])
    })

    it("keeps the rest of an album together when tracks are taken out", async () => {
        await pools.addAlbum(alex, ALBUM, [ID(1), ID(2), ID(3)])
        later()
        await pools.addAlbum(alex, OTHER, [ID(4), ID(5)])
        await pools.remove(alex, [ID(2)])
        expect(await poolOf()).toEqual([
            [ID(4), OTHER],
            [ID(5), OTHER],
            [ID(1), ALBUM],
            [ID(3), ALBUM],
        ])
        // Removing an album entry takes out the tracks it shows
        await pools.remove(alex, [ID(4), ID(5)])
        expect(await poolOf()).toEqual([
            [ID(1), ALBUM],
            [ID(3), ALBUM],
        ])
    })

    it("adds an album of one track as that track", async () => {
        await pools.addAlbum(alex, OTHER, [ID(4)])
        expect(await poolOf()).toEqual([[ID(4), null]])
    })

    it("shows an album the pool limit cuts through in both parts", async () => {
        await pools.addAlbum(alex, ALBUM, [ID(1), ID(2), ID(3)])
        later()
        await pools.add(alex, [ID(6)])
        const { counted, rest } = groupPool(await pools.list(alex), 2)
        const shown = (items: typeof counted) =>
            items.map((item) =>
                item.kind === "album"
                    ? [item.album.id, item.album.entries.map((entry) => entry.track.id)]
                    : item.entry.track.id,
            )
        expect(shown(counted)).toEqual([ID(6), [ALBUM, [ID(1)]]])
        expect(shown(rest)).toEqual([[ALBUM, [ID(2), ID(3)]]])
        // Both parts name the album the same way
        const album = rest[0].kind === "album" ? rest[0].album : null
        expect(album?.artists).toEqual(["Band"])
    })

    it("has no artists for an album when none is on all its tracks", async () => {
        await db
            .update(track)
            .set({ artists: ["Someone else"] })
            .where(eq(track.id, ID(2)))
        await pools.addAlbum(alex, ALBUM, [ID(1), ID(2)])
        const [item] = groupPool(await pools.list(alex), null).counted
        expect(item.kind === "album" && item.album.artists).toEqual([])
    })
})
