import { beforeEach, describe, expect, it } from "vitest"
import { migrateDatabase } from "./db/migrate"
import { openDatabase, type Database } from "./db/open"
import { spotifyAccount } from "./db/schema"
import { createProfiles } from "./profiles"
import { createSessions, IDLE_LIMIT_MS, limitsOf, parseSettings } from "./sessions"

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

    it("stores settings and keeps the vote thresholds while voting is off", async () => {
        const { id } = await sessions.start("host")
        const parsed = parseSettings(
            form({
                mode: "pool_only",
                anonymous: "on",
                repeats: "on",
                limits: "on",
                maxOpenWishes: "3",
                maxPoolSize: "",
            }),
        )
        if (!("settings" in parsed)) throw new Error("settings expected")
        await sessions.updateSettings(id, parsed.settings)
        expect(await sessions.get(id)).toMatchObject({
            mode: "pool_only",
            anonymous: true,
            repeats: true,
            limits: true,
            maxOpenWishes: 3,
            maxPoolSize: null,
            skipOwn: true,
            skipVoting: false,
            skipVotes: 2,
            skipPercent: 50,
        })
    })

    it("keeps the limits while their switch is off, and only counts them while it is on", async () => {
        const { id } = await sessions.start("host")
        const save = async (fields: Record<string, string>) => {
            const parsed = parseSettings(form({ mode: "wishes_first", ...fields }))
            if (!("settings" in parsed)) throw new Error("settings expected")
            await sessions.updateSettings(id, parsed.settings)
            return (await sessions.get(id))!
        }
        const on = await save({ limits: "on", maxOpenWishes: "2", maxPoolSize: "10" })
        expect(limitsOf(on)).toEqual({ maxOpenWishes: 2, maxSessionWishes: null, maxPoolSize: 10 })
        const off = await save({})
        expect(off).toMatchObject({ limits: false, maxOpenWishes: 2, maxPoolSize: 10 })
        expect(limitsOf(off)).toEqual({
            maxOpenWishes: null,
            maxSessionWishes: null,
            maxPoolSize: null,
        })
        expect(
            limitsOf(await save({ limits: "on", maxOpenWishes: "2", maxPoolSize: "10" })),
        ).toEqual(limitsOf(on))
    })
})

describe("parseSettings", () => {
    it("rejects values that are not allowed", () => {
        expect(parseSettings(form({ mode: "loud" }))).toEqual({ problem: "mode" })
        expect(
            parseSettings(form({ mode: "pool_only", limits: "on", maxOpenWishes: "0" })),
        ).toEqual({
            problem: "limit",
        })
        expect(
            parseSettings(form({ mode: "pool_only", limits: "on", maxPoolSize: "2.5" })),
        ).toEqual({
            problem: "limit",
        })
        expect(
            parseSettings(
                form({ mode: "pool_only", skipVoting: "on", skipVotes: "2", skipPercent: "101" }),
            ),
        ).toEqual({ problem: "skipPercent" })
        expect(parseSettings(form({}))).toEqual({ problem: "mode" })
        for (const value of ["1e2", "-1", "1000"])
            expect(
                parseSettings(form({ mode: "pool_only", limits: "on", maxPoolSize: value })),
            ).toEqual({
                problem: "limit",
            })
    })

    it("takes the limits only while their switch is on", () => {
        const parsed = parseSettings(
            form({
                mode: "pool_only",
                maxOpenWishes: "3",
                maxSessionWishes: "4",
                maxPoolSize: "5",
            }),
        )
        if (!("settings" in parsed)) throw new Error("settings expected")
        expect(parsed.settings.limits).toBe(false)
        expect(parsed.settings).not.toHaveProperty("maxOpenWishes")
        expect(parsed.settings).not.toHaveProperty("maxPoolSize")
        expect(
            parseSettings(form({ mode: "pool_only", limits: "on", maxOpenWishes: "3" })),
        ).toMatchObject({
            settings: { maxOpenWishes: 3, maxSessionWishes: null, maxPoolSize: null },
        })
    })

    it("takes skipping own tracks only while voting is on", () => {
        const off = parseSettings(form({ mode: "pool_only", skipOwn: "on" }))
        if (!("settings" in off)) throw new Error("settings expected")
        expect(off.settings).not.toHaveProperty("skipOwn")
        const base = { mode: "pool_only", skipVoting: "on", skipVotes: "2", skipPercent: "50" }
        expect(parseSettings(form({ ...base, skipOwn: "on" }))).toMatchObject({
            settings: { skipOwn: true },
        })
        expect(parseSettings(form(base))).toMatchObject({ settings: { skipOwn: false } })
    })

    it("takes the vote thresholds while voting is on", () => {
        expect(
            parseSettings(
                form({
                    mode: "wishes_first",
                    skipVoting: "on",
                    skipVotes: " 3 ",
                    skipPercent: "40",
                }),
            ),
        ).toMatchObject({ settings: { skipVoting: true, skipVotes: 3, skipPercent: 40 } })
    })
})
