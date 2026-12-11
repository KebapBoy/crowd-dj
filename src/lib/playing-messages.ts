import type { AccountView } from "#lib/server/accounts.ts"
import type { PlayerProblem } from "#lib/server/engine.ts"
import { m } from "#lib/paraglide/messages.js"

/** The name pages use for a Spotify account. */
export const accountName = (account: Pick<AccountView, "displayName" | "id"> | null) =>
    account?.displayName ?? account?.id ?? ""

/**
 * What to tell about a problem with the player of the playing account (named `account`); null for
 * everyone but the host, who alone is told which account plays.
 */
export function problemMessage(problem: PlayerProblem, account: string | null): string {
    switch (problem) {
        case "no_device":
            return account === null
                ? m.playing_problem_no_device_guest()
                : m.playing_problem_no_device({ account })
        case "refused":
            return account === null
                ? m.playing_problem_refused_guest()
                : m.playing_problem_refused({ account })
        case "signin":
            return account === null
                ? m.playing_problem_signin_guest()
                : m.playing_problem_signin({ account })
        case "not_allowed":
            return account === null
                ? m.playing_problem_not_allowed_guest()
                : m.playing_problem_not_allowed({ account })
        case "busy":
            return m.playing_problem_busy()
        case "quota":
            return m.playing_problem_quota()
        case "failed":
            return m.playing_problem_failed()
    }
}
