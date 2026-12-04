import { beforeEach, describe, expect, it } from "vitest"
import { migrateDatabase } from "./db/migrate"
import { openDatabase, type Database } from "./db/open"
import { play, spotifyAccount, track } from "./db/schema"
import { createPicker } from "./picker"
import { createPlayingView } from "./playing"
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
