import { randomInt } from "node:crypto"

/** Digits of a join code: a million codes, of which only a few are valid at any time. */
export const CODE_LENGTH = 6
/**
 * A code stays valid this long after the last sign that an invitation showing it is open. Longer
 * than browsers wait between timers of a tab in the background (a minute), so an invitation in a
 * background tab keeps its code valid where the browser still runs it.
 */
export const CODE_TTL_MS = 90 * 1000
/**
 * How long an invitation that went silent (a phone that put the tab to sleep) keeps its code: when
 * it speaks up again, the same code is valid again. Never valid in the meantime.
 */
const ASLEEP_MS = 12 * 60 * 60 * 1000
/** Open invitations one person counts with at most (each open invite dialog is one). */
const MAX_PER_CALLER = 5
/** Open invitations of one session that are counted at most, whoever opened them. */
const MAX_HOLDERS = 500
/** What identifies an open invitation (a random UUID from the browser). */
const HOLDER = /^[0-9a-f-]{36}$/

/** A typed join code in its stored form (digits only, without spaces or dashes); null when it cannot be one. */
export function normalizeCode(value: string): string | null {
    const code = value.replace(/[\s-]/g, "")
    return new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code) ? code : null
}

/** Whether a value identifies an invitation (see `HOLDER`). */
export function isHolder(value: unknown): value is string {
    return typeof value === "string" && HOLDER.test(value)
}

/** An open invitation and the code it shows. */
type Invitation = {
    sessionId: string
    caller: string
    code: string
    /** Until when it keeps its code valid, unless it says it is still open. */
    validUntil: number
    /** Until when it keeps its code at all, asleep in the background. */
    keptUntil: number
}

/**
 * Join codes: short numbers people type in to join a session. An invitation (the invite dialog)
 * gets a code when it opens and keeps it until it closes: the session's code if another open one
 * shows it already, else a new one. A code is valid only while an invitation showing it says it is
 * open, so it cannot be noted down and used later, and few are valid at a time, which makes
 * guessing one hopeless within the rate limit. An invitation that went silent (asleep in the
 * background) keeps its code without it being valid, and makes it valid again when it wakes up. In
 * memory: after a restart, open invitations get a new code.
 */
export function createJoinCodes({ now = () => Date.now() }: { now?: () => number } = {}) {
    /** Open invitations by `<session> <caller> <holder>`. */
    const invitations = new Map<string, Invitation>()
    /**
     * Invitations that closed, until when a heartbeat of theirs that was already on its way is
     * ignored instead of opening them again.
     */
    const closed = new Map<string, number>()

    function sweep() {
        const at = now()
        for (const [key, invitation] of invitations)
            if (invitation.keptUntil <= at) invitations.delete(key)
        for (const [key, until] of closed) if (until <= at) closed.delete(key)
    }

    /** Whether no invitation holds the code, valid or asleep. */
    function free(code: string): boolean {
        for (const invitation of invitations.values()) if (invitation.code === code) return false
        return true
    }

    function freshCode(): string {
        for (;;) {
            const code = String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0")
            if (free(code)) return code
        }
    }

    const valid = (invitation: Invitation, at: number) => invitation.validUntil > at

    return {
        /**
         * The invitation `holder` of the session, which `caller` (a profile) opened, is open: its
         * code, given when it first says so and the same until it closes, is valid for
         * `CODE_TTL_MS` more. Null when it closed already (a late heartbeat), or when the caller,
         * or the session, has too many open: so one person cannot crowd out the others.
         */
        show(sessionId: string, caller: string, holder: string): string | null {
            sweep()
            const key = `${sessionId} ${caller} ${holder}`
            if (closed.has(key)) return null
            const at = now()
            let invitation = invitations.get(key)
            if (!invitation) {
                const open = [...invitations.values()].filter(
                    (other) => other.sessionId === sessionId && valid(other, at),
                )
                const own = open.filter((other) => other.caller === caller).length
                if (own >= MAX_PER_CALLER || open.length >= MAX_HOLDERS) return null
                // Everyone inviting to the session at once shows the same code
                const code = open[0]?.code ?? freshCode()
                invitation = { sessionId, caller, code, validUntil: 0, keptUntil: 0 }
                invitations.set(key, invitation)
            }
            invitation.validUntil = at + CODE_TTL_MS
            invitation.keptUntil = at + ASLEEP_MS
            return invitation.code
        },

        /** The invitation closed: its code is no longer valid through it, and never comes back. */
        hide(sessionId: string, caller: string, holder: string) {
            const key = `${sessionId} ${caller} ${holder}`
            if (invitations.delete(key)) closed.set(key, now() + CODE_TTL_MS)
            sweep()
        },

        /** The session whose code this is, while an open invitation shows it. */
        find(typed: string): string | null {
            sweep()
            const code = normalizeCode(typed)
            const at = now()
            for (const invitation of invitations.values())
                if (invitation.code === code && valid(invitation, at)) return invitation.sessionId
            return null
        },
    }
}
