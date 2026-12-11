import { and, eq, isNull, lte, or, sql } from "drizzle-orm"
import { hashToken, randomId, randomToken } from "./crypto"
import type { Database } from "./db/open"
import { profile } from "./db/schema"
import { NAME_MAX_LENGTH } from "../limits"

/** Uses closer together than this do not write a profile's last use again. */
const SEEN_INTERVAL_MS = 24 * 60 * 60 * 1000

/** What pages may see of a profile: never the token. */
export interface ProfileView {
    id: string
    name: string
}

/**
 * A name without control and format characters (e.g. ones that reverse the text after them) and
 * without surrounding or repeated whitespace, or null when it is empty or too long.
 */
export function normalizeName(value: unknown): string | null {
    if (typeof value !== "string") return null
    const name = cleanName(value)
    return name && name.length <= NAME_MAX_LENGTH ? name : null
}

function cleanName(value: string): string {
    return value
        .replace(/[\p{Cc}\p{Cf}]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
}

/**
 * The profile name of someone signed in with Spotify: the first name from their display name, or
 * their username (the Spotify user ID) when there is no display name; cut to the longest name.
 */
export function spotifyProfileName(account: { id: string; displayName: string | null }): string {
    const firstName = cleanName(account.displayName ?? "").split(" ")[0]
    return (firstName || cleanName(account.id)).slice(0, NAME_MAX_LENGTH)
}

const view = (row: typeof profile.$inferSelect): ProfileView => ({
    id: row.id,
    name: row.name,
})

export function createProfiles({ db, now = () => new Date() }: { db: Database; now?: () => Date }) {
    return {
        /** Creates a profile; returns it with the token for its cookie and personal link. */
        async create(name: string): Promise<{ profile: ProfileView; token: string }> {
            const token = randomToken()
            const at = now()
            const row = {
                id: randomId(),
                tokenHash: hashToken(token),
                name,
                createdAt: at,
                lastSeenAt: at,
            }
            await db.insert(profile).values(row)
            return {
                profile: { id: row.id, name },
                token,
            }
        },

        /** The profile a cookie or personal link belongs to. */
        async forToken(token: string): Promise<ProfileView | null> {
            const row = await db.query.profile.findFirst({
                where: eq(profile.tokenHash, hashToken(token)),
            })
            return row ? view(row) : null
        },

        /** A browser uses the profile. */
        async seen(profileId: string) {
            const at = now()
            await db
                .update(profile)
                .set({ lastSeenAt: at })
                .where(
                    and(
                        eq(profile.id, profileId),
                        or(
                            isNull(profile.lastSeenAt),
                            lte(profile.lastSeenAt, new Date(at.getTime() - SEEN_INTERVAL_MS)),
                        ),
                    ),
                )
        },

        /**
         * Deletes the profile with its pool, memberships, wishes and votes; what played for it stays
         * without a name. Not while it hosts an open session: false then.
         */
        async remove(profileId: string): Promise<boolean> {
            // One statement, so a session started meanwhile cannot lose its host's profile
            const result = await db.run(sql`
                delete from profile where id = ${profileId} and not exists (
                    select 1 from session s
                    where s.host_profile_id = profile.id and s.ended_at is null
                )`)
            return result.rowsAffected > 0
        },

        async rename(profileId: string, name: string) {
            await db.update(profile).set({ name }).where(eq(profile.id, profileId))
        },
    }
}

export type Profiles = ReturnType<typeof createProfiles>
