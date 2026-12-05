import { createHash } from "node:crypto"
import { and, asc, eq, isNull } from "drizzle-orm"
import type { Database } from "./db/open"
import { play, poolItem, sessionMember, wish, type Session } from "./db/schema"

/** The track that plays next, and for whom. */
export interface NextTrack {
    profileId: string
    trackId: string
    /** The wish it fulfils; null for a track from the pool. */
    wishId: string | null
    /** Whether the wish was made while the session was anonymous (false for a pool track). */
    anonymous: boolean
}

/**
 * A stable random order: the same pool gives the same pick until a track plays or the pool
 * changes, so "up next" does not jump around on every reload.
 */
function rank(seed: string, trackId: string) {
    return createHash("sha256").update(`${seed}\n${trackId}`).digest("hex")
}

export function createPicker({ db }: { db: Database }) {
    return {
        /**
         * The next track, in turns per person: whoever has waited longest for a track of theirs
         * comes first, newcomers in the order they joined. Everyone who joined counts until they
         * leave. Whoever's turn it is gets their oldest open wish, else a random track from their
         * pool; someone with neither is passed over. So wishing more never brings more turns, only
         * decides what plays in one's own. A track plays once in a session, and a track someone's
         * next turn plays is not taken from a pool. Where tracks may repeat, a pool gives one of its tracks that played
         * least often so far, and a wish waits while its track plays or is queued: never the same
         * track twice in a row, since the engine tells what plays apart by the track.
         */
        async next(session: Session): Promise<NextTrack | null> {
            const members = await db
                .select({ profileId: sessionMember.profileId })
                .from(sessionMember)
                .where(and(eq(sessionMember.sessionId, session.id), isNull(sessionMember.leftAt)))
                .orderBy(asc(sessionMember.joinedAt), asc(sessionMember.profileId))
            if (members.length === 0) return null
            const plays = await db
                .select({
                    trackId: play.trackId,
                    profileId: play.profileId,
                    at: play.queuedAt,
                    endedAt: play.endedAt,
                })
                .from(play)
                .where(eq(play.sessionId, session.id))
                .orderBy(asc(play.queuedAt))
            const times = new Map<string, number>()
            for (const row of plays) times.set(row.trackId, (times.get(row.trackId) ?? 0) + 1)
            // Where tracks repeat, only what plays or is queued (and the track before) is left out
            const recent = new Set(plays.filter((row) => !row.endedAt).map((row) => row.trackId))
            if (plays.length > 0) recent.add(plays[plays.length - 1].trackId)
            const blocked = (trackId: string) =>
                session.repeats ? recent.has(trackId) : times.has(trackId)
            const lastTurn = new Map<string, number>()
            for (const row of plays)
                if (row.profileId)
                    lastTurn.set(
                        row.profileId,
                        Math.max(lastTurn.get(row.profileId) ?? 0, row.at.getTime()),
                    )
            // Stable sort: equal turns keep the order of joining
            const order = members
                .map((member) => member.profileId)
                .sort((a, b) => (lastTurn.get(a) ?? -1) - (lastTurn.get(b) ?? -1))

            const wishes = await db
                .select({
                    id: wish.id,
                    profileId: wish.profileId,
                    trackId: wish.trackId,
                    playedAt: wish.playedAt,
                    anonymous: wish.anonymous,
                })
                .from(wish)
                .where(eq(wish.sessionId, session.id))
                .orderBy(asc(wish.createdAt))
            // What each member's next turn plays: their oldest open wish that may play now
            const nextWishes = new Map(
                order.flatMap((profileId) => {
                    const open = wishes.find(
                        (row) =>
                            row.profileId === profileId && !row.playedAt && !blocked(row.trackId),
                    )
                    return open ? [[profileId, open] as const] : []
                }),
            )
            // Pools leave out only those, so nobody holds back someone else's tracks by wishing
            // them; a later wish a pool plays first counts as fulfilled (see the engine). Where
            // tracks play once, a wish handed over counts too, a moment before its play is recorded
            const wished = new Set([
                ...[...nextWishes.values()].map((row) => row.trackId),
                ...(session.repeats ? [] : wishes.filter((row) => row.playedAt)).map(
                    (row) => row.trackId,
                ),
            ])
            for (const profileId of order) {
                const open = nextWishes.get(profileId)
                if (open)
                    return {
                        profileId,
                        trackId: open.trackId,
                        wishId: open.id,
                        anonymous: open.anonymous,
                    }
                const pool = await db
                    .select({ trackId: poolItem.trackId })
                    .from(poolItem)
                    .where(eq(poolItem.profileId, profileId))
                const candidates = pool
                    .map((row) => row.trackId)
                    .filter((trackId) => !blocked(trackId) && !wished.has(trackId))
                if (candidates.length === 0) continue
                const seed = `${session.id}\n${profileId}\n${plays.length}`
                const ranked = candidates.map((trackId) => ({
                    trackId,
                    times: times.get(trackId) ?? 0,
                    rank: rank(seed, trackId),
                }))
                ranked.sort((a, b) => a.times - b.times || (a.rank < b.rank ? -1 : 1))
                return { profileId, trackId: ranked[0].trackId, wishId: null, anonymous: false }
            }
            return null
        },
    }
}

export type Picker = ReturnType<typeof createPicker>
