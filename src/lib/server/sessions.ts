import { and, asc, desc, eq, exists, inArray, isNull, lt, notExists, sql } from "drizzle-orm"
import { randomId } from "./crypto"
import type { Database } from "./db/open"
import {
    profile,
    session,
    sessionMember,
    type Playback,
    type Session,
    type SessionMode,
} from "./db/schema"

/** A session without a sign of life for this long ends by itself. */
export const IDLE_LIMIT_MS = 30 * 60 * 1000
/** Visits closer together than this do not write the session's activity again. */
const TOUCH_INTERVAL_MS = 60 * 1000

export const SESSION_MODES: readonly SessionMode[] = ["wishes_first", "pool_only", "wishes_only"]

/** What the host sets per session. */
export type SessionSettings = Pick<
    Session,
    | "mode"
    | "anonymous"
    | "repeats"
    | "limits"
    | "maxOpenWishes"
    | "maxSessionWishes"
    | "maxPoolSize"
    | "skipOwn"
    | "skipVoting"
    | "skipVotes"
    | "skipPercent"
>

/** The limits per person, each with its value or null. */
type Limits = Pick<Session, "maxOpenWishes" | "maxSessionWishes" | "maxPoolSize">

/** What a switch keeps stored while it is off. */
type Kept = keyof Limits | "skipOwn" | "skipVotes" | "skipPercent"

/**
 * Settings as the form sends them: the limits only while their switch is on, the vote settings only
 * while skip voting is on; the others keep their stored values.
 */
export type SettingsUpdate = Omit<SessionSettings, Kept> & Partial<Pick<SessionSettings, Kept>>

/** The limits per person that count: none while their switch is off (the values stay stored). */
export function limitsOf(session: Pick<Session, "limits"> & Limits): Limits {
    return session.limits
        ? {
              maxOpenWishes: session.maxOpenWishes,
              maxSessionWishes: session.maxSessionWishes,
              maxPoolSize: session.maxPoolSize,
          }
        : { maxOpenWishes: null, maxSessionWishes: null, maxPoolSize: null }
}

/** A setting the form sent with a value that is not allowed. */
export type SettingsProblem = "mode" | "limit" | "skipVotes" | "skipPercent"

/** Largest value of a limit (wishes, pool size) or of the votes needed to skip. */
export const LIMIT_MAX = 999

function integerIn(value: FormDataEntryValue | null, min: number, max: number): number | null {
    if (typeof value !== "string" || !/^\d+$/.test(value.trim())) return null
    const number = Number(value)
    return number >= min && number <= max ? number : null
}

/** An optional limit: empty means none. Undefined when the value is not allowed. */
function limit(value: FormDataEntryValue | null): number | null | undefined {
    if (value === null || (typeof value === "string" && value.trim() === "")) return null
    return integerIn(value, 1, LIMIT_MAX) ?? undefined
}

/** Reads the settings form of a session (checkboxes are on when present). */
export function parseSettings(
    form: FormData,
): { settings: SettingsUpdate } | { problem: SettingsProblem } {
    const mode = form.get("mode")
    if (!SESSION_MODES.includes(mode as SessionMode)) return { problem: "mode" }
    // The limits only count while their switch is on (the inputs are not sent otherwise); the
    // stored ones are kept while it is off
    const limits = form.has("limits")
    let values: Partial<Limits> = {}
    if (limits) {
        const [maxOpenWishes, maxSessionWishes, maxPoolSize] = [
            form.get("maxOpenWishes"),
            form.get("maxSessionWishes"),
            form.get("maxPoolSize"),
        ].map(limit)
        if (
            maxOpenWishes === undefined ||
            maxSessionWishes === undefined ||
            maxPoolSize === undefined
        )
            return { problem: "limit" }
        values = { maxOpenWishes, maxSessionWishes, maxPoolSize }
    }
    const skipVoting = form.has("skipVoting")
    const skipVotes = integerIn(form.get("skipVotes"), 1, LIMIT_MAX)
    const skipPercent = integerIn(form.get("skipPercent"), 1, 100)
    // The vote settings only count while voting is on; keep the stored ones otherwise
    if (skipVoting && skipVotes === null) return { problem: "skipVotes" }
    if (skipVoting && skipPercent === null) return { problem: "skipPercent" }
    return {
        settings: {
            mode: mode as SessionMode,
            anonymous: form.has("anonymous"),
            repeats: form.has("repeats"),
            limits,
            ...values,
            skipVoting,
            ...(skipVoting && { skipOwn: form.has("skipOwn") }),
            ...(skipVotes !== null && { skipVotes }),
            ...(skipPercent !== null && { skipPercent }),
        },
    }
}

export function createSessions({ db, now = () => new Date() }: { db: Database; now?: () => Date }) {
    const idleSince = () => new Date(now().getTime() - IDLE_LIMIT_MS)

    const open = (sessionId: string) => and(eq(session.id, sessionId), isNull(session.endedAt))

    /** The profile's membership while it is in the session (has not left). */
    const member = (sessionId: string, profileId: string) =>
        and(
            eq(sessionMember.sessionId, sessionId),
            eq(sessionMember.profileId, profileId),
            isNull(sessionMember.leftAt),
        )

    /** Open sessions without a sign of life for too long; a visit meanwhile keeps them open. */
    const idle = () => and(isNull(session.endedAt), lt(session.activeAt, idleSince()))

    /**
     * Inserts a membership unless the profile is in another open session: it is in one at a time.
     * One statement, so two requests at once cannot join two sessions.
     */
    const insertMember = (sessionId: string, profileId: string) => sql`
        insert into session_member (session_id, profile_id, joined_at)
        select ${sessionId}, ${profileId}, ${now().getTime()}
        where not exists (
            select 1 from session_member m
            join session s on s.id = m.session_id
            where m.profile_id = ${profileId} and m.session_id != ${sessionId}
                and m.left_at is null and s.ended_at is null
        )`

    async function end(sessionId: string, reason: "host" | "idle") {
        await db
            .update(session)
            .set({ endedAt: now(), endReason: reason })
            .where(reason === "idle" ? and(eq(session.id, sessionId), idle()) : open(sessionId))
    }

    /** Ends the open sessions that had no sign of life for too long. */
    async function endIdle() {
        await db.update(session).set({ endedAt: now(), endReason: "idle" }).where(idle())
    }

    /** The session, ended first if it has been idle for too long. */
    async function get(sessionId: string): Promise<Session | null> {
        const row = await db.query.session.findFirst({ where: eq(session.id, sessionId) })
        if (!row || row.endedAt || row.activeAt >= idleSince()) return row ?? null
        await end(sessionId, "idle")
        return (await db.query.session.findFirst({ where: eq(session.id, sessionId) })) ?? null
    }

    /** The host's open session; null when it has none or it just ended as idle. */
    async function openOfHost(hostId: string): Promise<Session | null> {
        const row = await db.query.session.findFirst({
            where: and(eq(session.hostId, hostId), isNull(session.endedAt)),
        })
        const current = row && (await get(row.id))
        return current && !current.endedAt ? current : null
    }

    return {
        get,
        endIdle,
        openOfHost,

        /** The host's open session, or a new one with the default settings. */
        async start(hostId: string): Promise<Session> {
            const existing = await openOfHost(hostId)
            if (existing) return existing
            const at = now()
            // A concurrent start of the same host loses on the unique index and gets the other one
            const [row] = await db
                .insert(session)
                .values({ id: randomId(), hostId, createdAt: at, activeAt: at })
                .onConflictDoNothing()
                .returning()
            return row ?? (await openOfHost(hostId))!
        },

        /** Records a sign of life, so the session does not end as idle. */
        async touch(sessionId: string) {
            const at = now()
            await db
                .update(session)
                .set({ activeAt: at })
                .where(
                    and(
                        open(sessionId),
                        lt(session.activeAt, new Date(at.getTime() - TOUCH_INTERVAL_MS)),
                    ),
                )
        },

        async updateSettings(sessionId: string, settings: SettingsUpdate) {
            await db.update(session).set(settings).where(open(sessionId))
        },

        /** Ends the session on the host's request; the join link stops working. */
        async end(sessionId: string) {
            await end(sessionId, "host")
        },

        /** What the engine does in the session (see `engine.ts`). */
        async setPlayback(sessionId: string, playback: Playback) {
            await db.update(session).set({ playback }).where(open(sessionId))
        },

        /** Open sessions whose engine plays. */
        async playing(): Promise<Session[]> {
            return db
                .select()
                .from(session)
                .where(and(isNull(session.endedAt), eq(session.playback, "playing")))
        },

        /**
         * Joins the profile to the session on its first visit; true when it was not in it yet. One
         * that left stays out (see `enter`), and so does one that is in another open session.
         */
        async join(sessionId: string, profileId: string): Promise<boolean> {
            const result = await db.run(sql`${insertMember(sessionId, profileId)}
                on conflict do nothing`)
            return result.rowsAffected > 0
        },

        /**
         * Joins on purpose, also after leaving; the profile's turns start again. False when it is
         * in another open session, which it has to leave first.
         */
        async enter(sessionId: string, profileId: string): Promise<boolean> {
            const result = await db.run(sql`${insertMember(sessionId, profileId)}
                on conflict (session_id, profile_id)
                do update set joined_at = excluded.joined_at, left_at = null`)
            return result.rowsAffected > 0
        },

        /**
         * Remembers the profile the host started their session with; the first one stays. Only a
         * member counts.
         */
        async claim(sessionId: string, profileId: string) {
            await db
                .update(session)
                .set({ hostProfileId: profileId })
                .where(
                    and(
                        open(sessionId),
                        isNull(session.hostProfileId),
                        exists(
                            db
                                .select({ id: sessionMember.profileId })
                                .from(sessionMember)
                                .where(member(sessionId, profileId)),
                        ),
                    ),
                )
        },

        /**
         * Leaves the session: the profile's turns end and its open wishes no longer play (they come
         * back when it joins again). Visits no longer join it; only `rejoin` does.
         * False when nothing was left; the profile of the host never leaves (see `claim`).
         */
        async leave(sessionId: string, profileId: string): Promise<boolean> {
            const hosted = db
                .select({ id: session.id })
                .from(session)
                .where(and(eq(session.id, sessionId), eq(session.hostProfileId, profileId)))
            const result = await db
                .update(sessionMember)
                .set({ leftAt: now() })
                .where(and(member(sessionId, profileId), notExists(hosted)))
            return result.rowsAffected > 0
        },

        /** Whether the profile is in the session, left it, or never joined. */
        async membership(sessionId: string, profileId: string): Promise<"member" | "left" | null> {
            const row = await db.query.sessionMember.findFirst({
                columns: { leftAt: true },
                where: and(
                    eq(sessionMember.sessionId, sessionId),
                    eq(sessionMember.profileId, profileId),
                ),
            })
            return row ? (row.leftAt ? "left" : "member") : null
        },

        /** The open sessions these profiles are in (have not left). */
        async openWith(profileIds: string[]): Promise<string[]> {
            if (profileIds.length === 0) return []
            const rows = await db
                .selectDistinct({ id: session.id })
                .from(sessionMember)
                .innerJoin(session, eq(session.id, sessionMember.sessionId))
                .where(
                    and(
                        inArray(sessionMember.profileId, profileIds),
                        isNull(sessionMember.leftAt),
                        isNull(session.endedAt),
                    ),
                )
            return rows.map((row) => row.id)
        },

        /**
         * The open session the profile is in (has not left); a profile is in one at a time (see
         * `join`), and of ones joined before that rule, the newest.
         */
        async current(
            profileId: string,
        ): Promise<Pick<Session, "id" | "hostId" | "hostProfileId"> | null> {
            const [row] = await db
                .select({
                    id: session.id,
                    hostId: session.hostId,
                    hostProfileId: session.hostProfileId,
                })
                .from(sessionMember)
                .innerJoin(session, eq(session.id, sessionMember.sessionId))
                .where(
                    and(
                        eq(sessionMember.profileId, profileId),
                        isNull(sessionMember.leftAt),
                        isNull(session.endedAt),
                    ),
                )
                .orderBy(desc(session.createdAt))
                .limit(1)
            return row ?? null
        },

        /** The name of the profile the host started the session with, if there is one. */
        async hostProfileName(sessionId: string): Promise<string | null> {
            const [row] = await db
                .select({ name: profile.name })
                .from(session)
                .innerJoin(profile, eq(profile.id, session.hostProfileId))
                .where(eq(session.id, sessionId))
            return row?.name ?? null
        },

        /** Everyone in the session, in the order they came. */
        async members(sessionId: string): Promise<{ id: string; name: string }[]> {
            return db
                .select({ id: profile.id, name: profile.name })
                .from(sessionMember)
                .innerJoin(profile, eq(profile.id, sessionMember.profileId))
                .where(and(eq(sessionMember.sessionId, sessionId), isNull(sessionMember.leftAt)))
                .orderBy(asc(sessionMember.joinedAt), asc(profile.name))
        },
    }
}

export type Sessions = ReturnType<typeof createSessions>
