import { beforeEach, describe, expect, it } from "vitest"
import { migrateDatabase } from "./db/migrate"
import { openDatabase, type Database } from "./db/open"
import { play, spotifyAccount, track } from "./db/schema"
import type { Live } from "./engine"
import { createPicker } from "./picker"
import { createPlayingView } from "./playing"
import { createProfiles } from "./profiles"
import { createSessions } from "./sessions"
import { createSkips } from "./skips"

let db: Database
const now = new Date("2026-12-04T12:00:00Z")

beforeEach(async () => {
    db = openDatabase("file::memory:")
    await migrateDatabase(db)
    await db
        .insert(spotifyAccount)
        .values({ id: "host", refreshToken: "x", scope: "", authorizedAt: now, createdAt: now })
})

describe("the track that plays", () => {
    it("is the one that started and has not ended", async () => {
        const { id } = await createSessions({ db, now: () => now }).start("host")
        const playing = createPlayingView({
            db,
            picker: createPicker({ db }),
            skips: createSkips({ db, present: () => new Set() }),
            live: () => null,
        })
        for (const trackId of ["played", "current", "queued"])
            await db.insert(track).values({
                id: trackId,
                title: trackId,
                artists: ["Artist"],
                album: "Album",
                durationMs: 1000,
                fetchedAt: now,
            })
        const row = (trackId: string) => ({ id: trackId, sessionId: id, trackId, queuedAt: now })
        await db
            .insert(play)
            .values([{ ...row("played"), startedAt: now, endedAt: now }, row("queued")])
        expect(await playing.track(id)).toBeNull()
        await db.insert(play).values({ ...row("current"), startedAt: now })
        expect((await playing.track(id))?.title).toBe("current")
    })
})

describe("what the page shows of the player", () => {
    it("tells only the host which device plays", async () => {
        const { id } = await createSessions({ db, now: () => now }).start("host")
        const sessions = createSessions({ db, now: () => now })
        await db.insert(track).values({
            id: "current",
            title: "current",
            artists: ["Artist"],
            album: "Album",
            durationMs: 1000,
            fetchedAt: now,
        })
        await db
            .insert(play)
            .values({ id: "p", sessionId: id, trackId: "current", queuedAt: now, startedAt: now })
        await sessions.setPlayback(id, "playing")
        const live: Live = {
            problem: null,
            device: "Speaker",
            trackId: "current",
            isPlaying: true,
            progressMs: 0,
            durationMs: 1000,
            at: now,
        }
        const playing = createPlayingView({
            db,
            picker: createPicker({ db }),
            skips: createSkips({ db, present: () => new Set() }),
            live: () => live,
            now: () => now,
        })
        const session = (await sessions.get(id))!
        const guest = (await createProfiles({ db, now: () => now }).create("Guest")).profile.id
        const view = (isHost: boolean) =>
            playing.view(session, { profileId: guest, isHost, member: true })
        expect((await view(true)).device).toBe("Speaker")
        expect((await view(false)).device).toBeNull()
    })
})
