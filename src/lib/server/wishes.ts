import { and, asc, eq, isNull, sql } from "drizzle-orm"
import { trackView, type TrackView } from "./catalog"
import { randomId } from "./crypto"
import type { Database } from "./db/open"
import { play, track, wish, type Session } from "./db/schema"

/** Why a wish was not taken. */
export type WishProblem = "taken" | "played"

export interface WishView {
    id: string
    track: TrackView
    createdAt: Date
    playedAt: Date | null
}

export function createWishes({ db, now = () => new Date() }: { db: Database; now?: () => Date }) {
    const ofProfile = (sessionId: string, profileId: string) =>
        and(eq(wish.sessionId, sessionId), eq(wish.profileId, profileId))

    return {
        /**
         * Wishes a cached track in a session: it plays in one of the profile's next turns, before
         * the rest of their pool. A track wished goes into the pool too, where it was not yet, so a
         * wish is a mark on a track of the pool. A track has at most one open wish in a session,
         * and cannot be wished after it played there, unless the session lets tracks repeat.
         */
        async add(
            session: Session,
            profileId: string,
            trackId: string,
        ): Promise<WishProblem | null> {
            const id = randomId()
            // Checking and inserting in one statement (a transaction would hold the database's
            // only connection across awaits). Where tracks play once, a wish played before counts
            // too: the engine marks it a moment before it records the play
            const [result] = await db.batch([
                db.run(sql`
                    insert into wish (id, session_id, profile_id, track_id, anonymous, created_at)
                    select ${id}, ${session.id}, ${profileId}, ${trackId},
                        (select anonymous from session where id = ${session.id}), ${now().getTime()}
                    where ${session.repeats ? 1 : 0} or (
                        not exists (select 1 from play
                            where session_id = ${session.id} and track_id = ${trackId})
                        and not exists (select 1 from wish
                            where session_id = ${session.id} and track_id = ${trackId}))
                    on conflict do nothing`),
                // Into the pool only with the wish, and where it is already, it keeps its place
                db.run(sql`
                    insert into pool_item (profile_id, track_id, added_at)
                    select ${profileId}, ${trackId}, ${now().getTime()}
                    where exists (select 1 from wish where id = ${id})
                    on conflict do nothing`),
            ])
            if (result.rowsAffected > 0) return null
            // Not inserted: the track is wished or has played already
            if (session.repeats) return "taken"
            const played = await db.query.play.findFirst({
                columns: { id: true },
                where: and(eq(play.sessionId, session.id), eq(play.trackId, trackId)),
            })
            return played ? "played" : "taken"
        },

        /**
         * Takes back an open wish of the profile; the track stays in the pool. False when there was
         * none (played meanwhile).
         */
        async withdraw(sessionId: string, profileId: string, wishId: string): Promise<boolean> {
            const result = await db
                .delete(wish)
                .where(
                    and(
                        ofProfile(sessionId, profileId),
                        eq(wish.id, wishId),
                        isNull(wish.playedAt),
                    ),
                )
            return result.rowsAffected > 0
        },

        /** The profile's wishes in the session, in the order they were made. */
        async list(sessionId: string, profileId: string): Promise<WishView[]> {
            const rows = await db
                .select({ wish, track })
                .from(wish)
                .innerJoin(track, eq(track.id, wish.trackId))
                .where(ofProfile(sessionId, profileId))
                .orderBy(asc(wish.createdAt))
            return rows.map((row) => ({
                id: row.wish.id,
                track: trackView(row.track),
                createdAt: row.wish.createdAt,
                playedAt: row.wish.playedAt,
            }))
        },
    }
}

export type Wishes = ReturnType<typeof createWishes>
