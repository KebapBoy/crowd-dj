import { sql } from "drizzle-orm"
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

/** Instance-wide settings as key/value pairs. */
export const setting = sqliteTable("setting", {
    key: text("key").primaryKey(),
    value: text("value").notNull(),
})

/**
 * A Spotify account of a host: it signs in and plays the host's sessions. Tokens are encrypted
 * with APP_SECRET (see `crypto.ts`).
 */
export const spotifyAccount = sqliteTable("spotify_account", {
    /** Spotify user ID */
    id: text("id").primaryKey(),
    displayName: text("display_name"),
    imageUrl: text("image_url"),
    refreshToken: text("refresh_token").notNull(),
    accessToken: text("access_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope").notNull(),
    /** Last sign-in through Spotify; the refresh token expires 6 months after it. */
    authorizedAt: integer("authorized_at", { mode: "timestamp_ms" }).notNull(),
    /** Set when Spotify rejected the refresh token: the account has to sign in again. */
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
})

/** A browser signed in with a Spotify account. The cookie holds the token, the table its hash. */
export const login = sqliteTable("login", {
    tokenHash: text("token_hash").primaryKey(),
    accountId: text("account_id")
        .notNull()
        .references(() => spotifyAccount.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
})

export type SpotifyAccount = typeof spotifyAccount.$inferSelect

/**
 * A participant: one person, known by a cookie in each browser they use. The cookie holds a random
 * token, the table its hash; the personal link that moves the profile to another device carries
 * the same token.
 */
export const profile = sqliteTable("profile", {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    name: text("name").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** Last use by a browser, to the day; a profile unused for long is deleted. */
    lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }),
    /**
     * The settings the person saved for starting their sessions (JSON, a boolean per question), so
     * hosting offers them first; null until they save some.
     */
    sessionDefaults: text("session_defaults", { mode: "json" }).$type<Record<string, unknown>>(),
})

/**
 * A session of a host, played through the host's account; one open session per host means one
 * per playing account. The id is random and is the join link; it stops working when the session
 * ends.
 */
export const session = sqliteTable(
    "session",
    {
        id: text("id").primaryKey(),
        hostId: text("host_id")
            .notNull()
            .references(() => spotifyAccount.id, { onDelete: "cascade" }),
        /**
         * The profile the host started the session with: it cannot leave it, signed in or not.
         * Null when it was started without one.
         */
        hostProfileId: text("host_profile_id").references(() => profile.id, {
            onDelete: "set null",
        }),
        /**
         * Whether nobody sees whom a track plays for, but the person themselves. Like the other
         * settings, the host picks it when starting the session, and it holds until the end.
         */
        anonymous: integer("anonymous", { mode: "boolean" }).notNull().default(false),
        /**
         * Whether a track may play more than once in the session; off, each track plays once and
         * cannot be wished after it played.
         */
        repeats: integer("repeats", { mode: "boolean" }).notNull().default(false),
        /** Whether people may skip their own tracks without a vote (only with skip voting). */
        skipOwn: integer("skip_own", { mode: "boolean" }).notNull().default(true),
        /** Whether tracks can be skipped by vote (the thresholds are in `limits.ts`). */
        skipVoting: integer("skip_voting", { mode: "boolean" }).notNull().default(false),
        /**
         * What the engine does: `stopped` until the host presses play, `playing` while it hands
         * Spotify the next track, `paused` after something else was played on the account.
         */
        playback: text("playback", { enum: ["stopped", "playing", "paused"] })
            .notNull()
            .default("stopped"),
        createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
        /**
         * Last sign of life (a visit, an open session page, a track of the session playing); the
         * session ends after a while without.
         */
        activeAt: integer("active_at", { mode: "timestamp_ms" }).notNull(),
        endedAt: integer("ended_at", { mode: "timestamp_ms" }),
        endReason: text("end_reason", { enum: ["host", "idle"] }),
    },
    (table) => [
        uniqueIndex("session_open_per_host")
            .on(table.hostId)
            .where(sql`ended_at is null`),
    ],
)

/** A profile that joined a session (and maybe left it). */
export const sessionMember = sqliteTable(
    "session_member",
    {
        sessionId: text("session_id")
            .notNull()
            .references(() => session.id, { onDelete: "cascade" }),
        profileId: text("profile_id")
            .notNull()
            .references(() => profile.id, { onDelete: "cascade" }),
        joinedAt: integer("joined_at", { mode: "timestamp_ms" }).notNull(),
        /**
         * Set when the profile left: no more turns, and a visit does not join it again; only joining
         * on purpose does.
         */
        leftAt: integer("left_at", { mode: "timestamp_ms" }),
    },
    (table) => [primaryKey({ columns: [table.sessionId, table.profileId] })],
)

/**
 * Spotify tracks crowd-dj has seen in search results, albums or pasted links. There is no batch
 * lookup any more, so each track is looked up once and kept.
 */
export const track = sqliteTable("track", {
    /** Spotify track ID */
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    artists: text("artists", { mode: "json" }).$type<string[]>().notNull(),
    album: text("album").notNull(),
    /** Null for tracks cached before the album and artist IDs were kept. */
    albumId: text("album_id"),
    artistIds: text("artist_ids", { mode: "json" }).$type<string[]>(),
    coverUrl: text("cover_url"),
    durationMs: integer("duration_ms").notNull(),
    fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }).notNull(),
})

/**
 * A track in a participant's pool, kept across sessions; each track of an album added as a whole
 * is one of its own.
 */
export const poolItem = sqliteTable(
    "pool_item",
    {
        profileId: text("profile_id")
            .notNull()
            .references(() => profile.id, { onDelete: "cascade" }),
        trackId: text("track_id")
            .notNull()
            .references(() => track.id),
        addedAt: integer("added_at", { mode: "timestamp_ms" }).notNull(),
        /**
         * The Spotify album the track was added with, as a whole; the pool shows such tracks as one
         * entry. Null for tracks added on their own. Adding the track on its own again clears it.
         */
        albumId: text("album_id"),
        /**
         * Whether the person added the track themselves (search, links, albums, a wish). Off, it is
         * only there because it is in their linked playlist, and leaves with it; a track also added
         * by hand stays.
         */
        manual: integer("manual", { mode: "boolean" }).notNull().default(true),
    },
    (table) => [
        primaryKey({ columns: [table.profileId, table.trackId] }),
        index("pool_item_newest").on(table.profileId, table.addedAt),
    ],
)

/**
 * A track someone wants to hear soon in a session. Each track has at most one open wish in a
 * session; once it played, it can be wished again only where tracks may repeat.
 */
export const wish = sqliteTable(
    "wish",
    {
        id: text("id").primaryKey(),
        sessionId: text("session_id")
            .notNull()
            .references(() => session.id, { onDelete: "cascade" }),
        profileId: text("profile_id")
            .notNull()
            .references(() => profile.id, { onDelete: "cascade" }),
        trackId: text("track_id")
            .notNull()
            .references(() => track.id),
        createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
        /** Set when the track was played; until then the wish is open. */
        playedAt: integer("played_at", { mode: "timestamp_ms" }),
    },
    (table) => [
        uniqueIndex("wish_open_once")
            .on(table.sessionId, table.trackId)
            .where(sql`played_at is null`),
        index("wish_of_profile").on(table.sessionId, table.profileId, table.createdAt),
    ],
)

/**
 * A track the engine handed to Spotify in a session: queued shortly before the current one ends
 * (or played right away), started when Spotify plays it, ended when something else plays. A track
 * plays once per session unless the session lets tracks repeat (checked where the row is inserted).
 */
export const play = sqliteTable(
    "play",
    {
        id: text("id").primaryKey(),
        sessionId: text("session_id")
            .notNull()
            .references(() => session.id, { onDelete: "cascade" }),
        trackId: text("track_id")
            .notNull()
            .references(() => track.id),
        /** Whose turn it was; null when the profile has been deleted since. */
        profileId: text("profile_id").references(() => profile.id, { onDelete: "set null" }),
        /** The wish it fulfils; null for a track from a pool. */
        wishId: text("wish_id").references(() => wish.id, { onDelete: "set null" }),
        queuedAt: integer("queued_at", { mode: "timestamp_ms" }).notNull(),
        startedAt: integer("started_at", { mode: "timestamp_ms" }),
        endedAt: integer("ended_at", { mode: "timestamp_ms" }),
    },
    (table) => [
        index("play_of_track").on(table.sessionId, table.trackId),
        index("play_of_session").on(table.sessionId, table.queuedAt),
    ],
)

/**
 * A participant's vote to skip a track while it plays. Votes belong to the play, so they count
 * only for that track.
 */
export const skipVote = sqliteTable(
    "skip_vote",
    {
        playId: text("play_id")
            .notNull()
            .references(() => play.id, { onDelete: "cascade" }),
        profileId: text("profile_id")
            .notNull()
            .references(() => profile.id, { onDelete: "cascade" }),
        createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    },
    (table) => [primaryKey({ columns: [table.playId, table.profileId] })],
)

/**
 * The public Spotify playlist a profile linked: crowd-dj mirrors it into the profile's pool while
 * the profile is in an open session. At most one per profile. Its name and cover are Spotify
 * content, kept only while the playlist is linked (and looked at, see `retention.ts`).
 */
export const playlist = sqliteTable("playlist", {
    profileId: text("profile_id")
        .primaryKey()
        .references(() => profile.id, { onDelete: "cascade" }),
    /** Spotify playlist ID */
    playlistId: text("playlist_id").notNull(),
    name: text("name"),
    coverUrl: text("cover_url"),
    /** The playlist's version when it was last read, so an unchanged one is not read again. */
    snapshotId: text("snapshot_id"),
    /** When it was last looked at successfully. */
    syncedAt: integer("synced_at", { mode: "timestamp_ms" }),
    /**
     * Set while Spotify does not let crowd-dj read it (private, deleted, not a playlist of a
     * person); the last state read stays meanwhile.
     */
    unreadableAt: integer("unreadable_at", { mode: "timestamp_ms" }),
    linkedAt: integer("linked_at", { mode: "timestamp_ms" }).notNull(),
})

/** What a linked playlist held when it was last read; the pool mirrors it. */
export const playlistItem = sqliteTable(
    "playlist_item",
    {
        profileId: text("profile_id")
            .notNull()
            .references(() => profile.id, { onDelete: "cascade" }),
        trackId: text("track_id")
            .notNull()
            .references(() => track.id),
        /** When it was added to the playlist, as Spotify says. */
        addedAt: integer("added_at", { mode: "timestamp_ms" }).notNull(),
    },
    (table) => [primaryKey({ columns: [table.profileId, table.trackId] })],
)

export type Profile = typeof profile.$inferSelect
export type Playlist = typeof playlist.$inferSelect
export type Session = typeof session.$inferSelect
export type Track = typeof track.$inferSelect
export type Play = typeof play.$inferSelect
export type Playback = Session["playback"]
