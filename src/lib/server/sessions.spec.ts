import { beforeEach, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { migrateDatabase } from "./db/migrate"
import { openDatabase, type Database } from "./db/open"
import { profile as profileTable, spotifyAccount } from "./db/schema"
import { createProfiles } from "./profiles"
import { createSessions, IDLE_LIMIT_MS, readSettings } from "./sessions"

let db: Database
let now: Date
let sessions: ReturnType<typeof createSessions>
let profiles: ReturnType<typeof createProfiles>

async function addHost(id: string) {
    await db.insert(spotifyAccount).values({
        id,
        refreshToken: "x",
        scope: "",
        authorizedAt: now,
        createdAt: now,
    })
}

function form(values: Record<string, string>) {
    const data = new FormData()
    for (const [key, value] of Object.entries(values)) data.set(key, value)
    return data
}

beforeEach(async () => {
    db = openDatabase("file::memory:")
    await migrateDatabase(db)
    now = new Date("2026-11-19T12:00:00Z")
    sessions = createSessions({ db, now: () => now })
    profiles = createProfiles({ db, now: () => now })
    await addHost("host")
})

describe("sessions", () => {
    it("keeps one open session per host", async () => {
        const first = await sessions.start("host")
        expect(await sessions.start("host")).toEqual(first)
        await sessions.end(first.id)
        const ended = await sessions.get(first.id)
        expect(ended?.endReason).toBe("host")
        const second = await sessions.start("host")
        expect(second.id).not.toBe(first.id)
    })

    it("lets concurrent starts of one host share a session", async () => {
        const [a, b] = await Promise.all([sessions.start("host"), sessions.start("host")])
        expect(a.id).toBe(b.id)
    })

    it("ends a session after a while without a sign of life", async () => {
        const { id } = await sessions.start("host")
        now = new Date(now.getTime() + IDLE_LIMIT_MS - 1000)
        await sessions.touch(id)
        now = new Date(now.getTime() + IDLE_LIMIT_MS - 1000)
        expect((await sessions.get(id))?.endedAt).toBeNull()
        now = new Date(now.getTime() + 2000)
        await sessions.endIdle()
        expect((await sessions.get(id))?.endReason).toBe("idle")
    })

    it("treats an idle session as ended before the periodic check ran", async () => {
        const { id } = await sessions.start("host")
        now = new Date(now.getTime() + IDLE_LIMIT_MS + 1000)
        expect((await sessions.get(id))?.endReason).toBe("idle")
        expect((await sessions.start("host")).id).not.toBe(id)
    })

    it("does not offer a session of the host that just ended as idle", async () => {
        await sessions.start("host")
        now = new Date(now.getTime() + IDLE_LIMIT_MS + 1000)
        expect(await sessions.openOfHost("host")).toBeNull()
    })

    it("lists members once each, in the order they joined", async () => {
        const { id } = await sessions.start("host")
        const alex = await profiles.create("Alex")
        now = new Date(now.getTime() + 1000)
        const sam = await profiles.create("Sam")
        await sessions.join(id, alex.profile.id)
        now = new Date(now.getTime() + 1000)
        await sessions.join(id, sam.profile.id)
        await sessions.join(id, alex.profile.id)
        const member = ({ id, name }: { id: string; name: string }) => ({ id, name })
        expect(await sessions.members(id)).toEqual([member(alex.profile), member(sam.profile)])
    })

    it("finds the open sessions profiles are in", async () => {
        const { id } = await sessions.start("host")
        const alex = await profiles.create("Alex")
        const sam = await profiles.create("Sam")
        await sessions.join(id, alex.profile.id)
        await sessions.join(id, sam.profile.id)
        await sessions.leave(id, sam.profile.id)
        expect(await sessions.openWith([alex.profile.id, sam.profile.id])).toEqual([id])
        expect(await sessions.openWith([sam.profile.id])).toEqual([])
        await sessions.end(id)
        expect(await sessions.openWith([alex.profile.id])).toEqual([])
    })

    it("keeps a profile in one session at a time", async () => {
        await addHost("other")
        const alex = await profiles.create("Alex")
        const first = await sessions.start("host")
        now = new Date(now.getTime() + 1000)
        const second = await sessions.start("other")
        expect(await sessions.join(first.id, alex.profile.id)).toBe(true)
        // A visit to another session does not join it ...
        expect(await sessions.join(second.id, alex.profile.id)).toBe(false)
        expect(await sessions.membership(second.id, alex.profile.id)).toBeNull()
        expect(await sessions.current(alex.profile.id)).toMatchObject({
            id: first.id,
            hostId: "host",
        })
        // ... and neither does joining on purpose, until it left the first one
        expect(await sessions.enter(second.id, alex.profile.id)).toBe(false)
        expect(await sessions.membership(first.id, alex.profile.id)).toBe("member")
        expect(await sessions.membership(second.id, alex.profile.id)).toBeNull()
        await sessions.leave(first.id, alex.profile.id)
        expect(await sessions.enter(second.id, alex.profile.id)).toBe(true)
        expect(await sessions.current(alex.profile.id)).toMatchObject({
            id: second.id,
            hostId: "other",
        })
        // Going back to the first one needs leaving again
        expect(await sessions.enter(first.id, alex.profile.id)).toBe(false)
        expect(await sessions.membership(first.id, alex.profile.id)).toBe("left")
        // An ended session does not keep anyone out of another
        await sessions.end(second.id)
        expect(await sessions.current(alex.profile.id)).toBeNull()
        expect(await sessions.enter(first.id, alex.profile.id)).toBe(true)
        expect(await sessions.current("nobody")).toBeNull()
    })

    it("never lets the profile of the host leave", async () => {
        const { id } = await sessions.start("host")
        const alex = await profiles.create("Alex")
        const sam = await profiles.create("Sam")
        // Only a member is remembered, and the first one stays
        await sessions.claim(id, alex.profile.id)
        expect((await sessions.get(id))?.hostProfileId).toBeNull()
        await sessions.join(id, alex.profile.id)
        await sessions.join(id, sam.profile.id)
        await sessions.claim(id, alex.profile.id)
        await sessions.claim(id, sam.profile.id)
        expect((await sessions.get(id))?.hostProfileId).toBe(alex.profile.id)
        expect(await sessions.leave(id, alex.profile.id)).toBe(false)
        expect(await sessions.membership(id, alex.profile.id)).toBe("member")
        expect(await sessions.leave(id, sam.profile.id)).toBe(true)
    })

    it("names the host by the profile the session started with", async () => {
        const { id } = await sessions.start("host")
        const alex = await profiles.create("Alex")
        expect(await sessions.hostProfileName(id)).toBeNull()
        await sessions.join(id, alex.profile.id)
        await sessions.claim(id, alex.profile.id)
        expect(await sessions.hostProfileName(id)).toBe("Alex")
        await profiles.rename(alex.profile.id, "Alexandra")
        expect(await sessions.hostProfileName(id)).toBe("Alexandra")
        expect(await sessions.hostProfileName("unknown")).toBeNull()
    })

    it("starts a session with the host's settings and keeps those of a running one", async () => {
        const settings = { anonymous: true, repeats: true, skipVoting: true, skipOwn: false }
        const { id } = await sessions.start("host", settings)
        expect(await sessions.get(id)).toMatchObject(settings)
        const again = await sessions.start("host", {
            anonymous: false,
            repeats: false,
            skipVoting: false,
            skipOwn: false,
        })
        expect(again).toMatchObject({ id, ...settings })
    })
})

describe("saved settings", () => {
    it("keeps a profile's settings for its next sessions", async () => {
        const { profile } = await profiles.create("Alex")
        expect(await sessions.defaults(profile.id)).toBeNull()
        const settings = { anonymous: true, repeats: false, skipVoting: true, skipOwn: true }
        await sessions.saveDefaults(profile.id, settings)
        expect(await sessions.defaults(profile.id)).toEqual(settings)
    })

    it("offers none that no longer answer every question", async () => {
        const { profile: alex } = await profiles.create("Alex")
        await db
            .update(profileTable)
            .set({ sessionDefaults: { anonymous: true, repeats: "yes" } })
            .where(eq(profileTable.id, alex.id))
        expect(await sessions.defaults(alex.id)).toBeNull()
        await db
            .update(profileTable)
            .set({ sessionDefaults: { anonymous: false, repeats: true, skipVoting: false } })
            .where(eq(profileTable.id, alex.id))
        expect(await sessions.defaults(alex.id)).toEqual({
            anonymous: false,
            repeats: true,
            skipVoting: false,
            skipOwn: false,
        })
    })
})

describe("readSettings", () => {
    it("asks the questions in order and counts no answer after a missing one", () => {
        expect(readSettings(form({}))).toEqual({ answers: {}, next: "anonymous" })
        expect(readSettings(new URLSearchParams("anonymous=yes&skipVoting=no"))).toEqual({
            answers: { anonymous: true },
            next: "repeats",
        })
        expect(readSettings(new URLSearchParams("anonymous=on"))).toEqual({
            answers: {},
            next: "anonymous",
        })
    })

    it("asks about skipping one's own tracks only with skip voting", () => {
        expect(readSettings(form({ anonymous: "no", repeats: "yes", skipVoting: "no" }))).toEqual({
            answers: { anonymous: false, repeats: true, skipVoting: false },
            next: null,
            settings: { anonymous: false, repeats: true, skipVoting: false, skipOwn: false },
        })
        const voting = { anonymous: "no", repeats: "no", skipVoting: "yes" }
        expect(readSettings(form(voting))).toMatchObject({ next: "skipOwn" })
        expect(readSettings(form({ ...voting, skipOwn: "yes" }))).toMatchObject({
            next: null,
            settings: { skipVoting: true, skipOwn: true },
        })
    })
})
