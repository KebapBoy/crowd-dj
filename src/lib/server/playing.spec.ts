import { beforeEach, describe, expect, it } from "vitest"
import { migrateDatabase } from "./db/migrate"
import { openDatabase, type Database } from "./db/open"
import { play, session as sessionTable, spotifyAccount, track } from "./db/schema"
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

describe("whose turn it is", () => {
    it("names the one a track plays for, hides others in an anonymous session but never from themselves", async () => {
        const sessions = createSessions({ db, now: () => now })
        const { id } = await sessions.start("host")
        const profiles = createProfiles({ db, now: () => now })
        const ana = (await profiles.create("Ana")).profile.id
        const ben = (await profiles.create("Ben")).profile.id
        for (const trackId of ["current", "queued"])
            await db.insert(track).values({
                id: trackId,
                title: trackId,
                artists: ["Artist"],
                album: "Album",
                durationMs: 1000,
                fetchedAt: now,
            })
        await db.insert(play).values([
            {
                id: "p1",
                sessionId: id,
                trackId: "current",
                profileId: ana,
                queuedAt: now,
                startedAt: now,
            },
            { id: "p2", sessionId: id, trackId: "queued", profileId: ben, queuedAt: now },
        ])
        const playing = createPlayingView({
            db,
            picker: createPicker({ db }),
            skips: createSkips({ db, present: () => new Set() }),
            live: () => null,
            now: () => now,
        })
        const view = async (profileId: string) =>
            playing.view((await sessions.get(id))!, { profileId, isHost: false, member: true })

        let anaView = await view(ana)
        expect(anaView.current).toMatchObject({ by: "Ana", mine: true })
        expect(anaView.next).toMatchObject({ by: "Ben", mine: false })

        await db.update(sessionTable).set({ anonymous: true })
        anaView = await view(ana)
        expect(anaView.current).toMatchObject({ by: "Ana", mine: true })
        expect(anaView.next).toMatchObject({ by: null, mine: false })
        expect((await view(ben)).current).toMatchObject({ by: null, mine: false })
        expect((await view(ben)).next).toMatchObject({ by: "Ben", mine: true })
    })
})
