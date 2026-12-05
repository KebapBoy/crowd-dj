import { beforeEach, describe, expect, it } from "vitest"
import { migrateDatabase } from "./db/migrate"
import { openDatabase, type Database } from "./db/open"
import { play, poolItem, session as sessionTable, spotifyAccount, track } from "./db/schema"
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

describe("who may skip", () => {
    /** A session that plays a track of the host's profile, then one of a guest's. */
    async function setup() {
        const sessions = createSessions({ db, now: () => now })
        const { id } = await sessions.start("host")
        const profiles = createProfiles({ db, now: () => now })
        const hostProfile = (await profiles.create("Hosting")).profile.id
        const guest = (await profiles.create("Guest")).profile.id
        await sessions.join(id, hostProfile)
        await sessions.join(id, guest)
        // Both added something, so both may vote
        await db.insert(track).values({
            id: "t",
            title: "t",
            artists: ["Artist"],
            album: "Album",
            durationMs: 1000,
            fetchedAt: now,
        })
        await db.insert(poolItem).values([
            { profileId: hostProfile, trackId: "t", addedAt: now },
            { profileId: guest, trackId: "t", addedAt: now },
        ])
        await sessions.setPlayback(id, "playing")
        const live: Live = {
            problem: null,
            device: "Speaker",
            trackId: "t",
            isPlaying: true,
            progressMs: 0,
            durationMs: 1000,
            at: now,
        }
        const playing = createPlayingView({
            db,
            picker: createPicker({ db }),
            skips: createSkips({ db, present: () => new Set([hostProfile, guest]) }),
            live: () => live,
            now: () => now,
        })
        const startPlay = async (profileId: string) => {
            await db.delete(play)
            await db.insert(play).values({
                id: `p-${profileId}`,
                sessionId: id,
                trackId: "t",
                profileId,
                queuedAt: now,
                startedAt: new Date(now.getTime() + 1000),
            })
        }
        const view = async (profileId: string, isHost: boolean) => {
            const session = (await sessions.get(id))!
            return (await playing.view(session, { profileId, isHost, member: true })).current!
        }
        return { id, hostProfile, guest, startPlay, view }
    }

    it("lets the host skip nothing while skip voting is off", async () => {
        const { hostProfile, guest, startPlay, view } = await setup()
        for (const owner of [hostProfile, guest]) {
            await startPlay(owner)
            expect(await view(hostProfile, true)).toMatchObject({ canSkip: false, votes: null })
        }
    })

    it("lets the host skip their own track only with voting and own tracks on, others only vote", async () => {
        const { hostProfile, guest, startPlay, view } = await setup()
        await db.update(sessionTable).set({ skipVoting: true, skipOwn: true })
        await startPlay(hostProfile)
        expect(await view(hostProfile, true)).toMatchObject({ canSkip: true, votes: null })
        expect(await view(guest, false)).toMatchObject({ canSkip: false })

        // A track of someone else: the host votes like everyone
        await startPlay(guest)
        const asHost = await view(hostProfile, true)
        expect(asHost.canSkip).toBe(false)
        expect(asHost.votes).toMatchObject({ blocked: null })
        expect(await view(guest, false)).toMatchObject({ canSkip: true })

        // Own tracks off: the host votes on their own track as well
        await db.update(sessionTable).set({ skipOwn: false })
        await startPlay(hostProfile)
        expect(await view(hostProfile, true)).toMatchObject({ canSkip: false })
    })

    it("counts the vote of the host like any other", async () => {
        const { id, hostProfile, guest, startPlay } = await setup()
        await db.update(sessionTable).set({ skipVoting: true, skipOwn: false })
        await startPlay(guest)
        const skips = createSkips({
            db,
            present: () => new Set([hostProfile, guest]),
            now: () => now,
        })
        const session = (await createSessions({ db }).get(id))!
        expect(await skips.vote(session, `p-${guest}`, hostProfile, true)).toBe("ok")
        // One vote is never enough, the host's neither
        expect(await skips.reached(session, `p-${guest}`)).toBe(false)
        expect(await skips.vote(session, `p-${guest}`, guest, true)).toBe("ok")
        expect(await skips.reached(session, `p-${guest}`)).toBe(true)
        // Without skip voting nothing counts, the host's vote neither
        await db.update(sessionTable).set({ skipVoting: false })
        expect(await skips.reached((await createSessions({ db }).get(id))!, `p-${guest}`)).toBe(
            false,
        )
    })
})
