import { and, eq, isNotNull, isNull } from "drizzle-orm"
import { trackView, type TrackView } from "./catalog"
import type { Database } from "./db/open"
import { play, profile, track, type Playback, type Session } from "./db/schema"
import type { Live, PlayerProblem } from "./engine"
import type { Picker } from "./picker"
import type { Skips, VoteTally } from "./skips"

/** A track of the session, with whose turn it is. */
export interface SessionTrack {
    track: TrackView
    /**
     * The name of whoever it plays for; null in an anonymous session or for a track that came
     * while the session was anonymous, unless it is one's own: nobody is hidden from themselves.
     */
    by: string | null
    /** Whether it plays for the one looking. */
    mine: boolean
}

/** What a session's page shows of its music. */
export interface PlayingView {
    playback: Playback
    problem: PlayerProblem | null
    /** The device the playing account plays on; only the host is told. */
    device: string | null
    /** The session's track that plays, with where it was when the page loaded. */
    current:
        | (SessionTrack & {
              /** The play, which a skip or a vote names. */
              playId: string
              progressMs: number
              durationMs: number
              isPlaying: boolean
              /**
               * Whether the one looking may skip it right away: their own track, when the session
               * lets them.
               */
              canSkip: boolean
              /** The votes to skip it, while the one looking can vote on it; else null. */
              votes: VoteTally | null
          })
        | null
    /** Spotify plays something that is not from the session (after the queue ran dry, or a pause). */
    elsewhere: boolean
    /** The track that comes next: queued in Spotify already, or the one it would be now. */
    next: (SessionTrack & { queued: boolean }) | null
}

/** Who looks at a session's page, for what they may do with the track that plays. */
export interface Viewer {
    profileId: string | null
    isHost: boolean
    /** Whether the profile is in the session (has not left). */
    member: boolean
}

export function createPlayingView({
    db,
    picker,
    skips,
    live,
    now = () => new Date(),
}: {
    db: Database
    picker: Picker
    skips: Skips
    live: (sessionId: string) => Live | null
    now?: () => Date
}) {
    async function describe(
        session: Session,
        trackId: string,
        profileId: string | null,
        anonymous: boolean,
        viewerId: string | null,
    ): Promise<SessionTrack | null> {
        const [row] = await db
            .select({ track, name: profile.name })
            .from(track)
            .leftJoin(profile, profileId ? eq(profile.id, profileId) : isNull(profile.id))
            .where(eq(track.id, trackId))
            .limit(1)
        if (!row) return null
        const mine = profileId !== null && profileId === viewerId
        return {
            track: trackView(row.track),
            // Switching anonymity off shows nothing that came while it was on; one's own name is
            // no secret from oneself
            by: mine || !(session.anonymous || anonymous) ? (row.name ?? null) : null,
            mine,
        }
    }

    return {
        /** The session's track that plays, without whose turn it is. */
        async track(sessionId: string): Promise<TrackView | null> {
            const [row] = await db
                .select({ track })
                .from(play)
                .innerJoin(track, eq(track.id, play.trackId))
                .where(
                    and(
                        eq(play.sessionId, sessionId),
                        isNotNull(play.startedAt),
                        isNull(play.endedAt),
                    ),
                )
                .limit(1)
            return row ? trackView(row.track) : null
        },

        /** The session's music as a viewer sees it. */
        async view(session: Session, viewer: Viewer): Promise<PlayingView> {
            const viewerId = viewer.profileId
            const rows = await db
                .select()
                .from(play)
                .where(and(eq(play.sessionId, session.id), isNull(play.endedAt)))
            const currentPlay = rows.find((row) => row.startedAt)
            const queuedPlay = rows.find((row) => !row.startedAt)
            const state = session.playback === "playing" ? live(session.id) : null

            let current: PlayingView["current"] = null
            if (currentPlay) {
                const described = await describe(
                    session,
                    currentPlay.trackId,
                    currentPlay.profileId,
                    currentPlay.anonymous,
                    viewerId,
                )
                const known = state?.trackId === currentPlay.trackId
                const durationMs = known ? state.durationMs : 0
                const progressMs = known
                    ? Math.min(
                          durationMs,
                          state.progressMs +
                              (state.isPlaying ? now().getTime() - state.at.getTime() : 0),
                      )
                    : 0
                // Only while it plays: the engine skips nothing otherwise, and a skip would start
                // music paused in Spotify again
                const skippable = session.playback === "playing" && known && state.isPlaying
                // The host is no different from anyone else here
                const canSkip =
                    skippable &&
                    viewer.member &&
                    session.skipVoting &&
                    session.skipOwn &&
                    described?.mine === true
                const canVote = skippable && !canSkip && viewer.member && session.skipVoting
                if (described)
                    current = {
                        ...described,
                        playId: currentPlay.id,
                        progressMs,
                        durationMs,
                        isPlaying: known && state.isPlaying,
                        canSkip,
                        votes: canVote ? await skips.tally(session, currentPlay, viewerId) : null,
                    }
            }

            let next: PlayingView["next"] = null
            const upcoming = queuedPlay ?? (await picker.next(session))
            if (upcoming) {
                const described = await describe(
                    session,
                    upcoming.trackId,
                    upcoming.profileId,
                    upcoming.anonymous,
                    viewerId,
                )
                if (described) next = { ...described, queued: queuedPlay !== undefined }
            }

            return {
                playback: session.playback,
                problem: state?.problem ?? null,
                device: viewer.isHost ? (state?.device ?? null) : null,
                current,
                elsewhere:
                    !current &&
                    state !== null &&
                    !state.problem &&
                    state.isPlaying &&
                    state.trackId !== queuedPlay?.trackId,
                next,
            }
        },
    }
}

export type PlayingViews = ReturnType<typeof createPlayingView>
