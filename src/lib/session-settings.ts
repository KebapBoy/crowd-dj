import BanIcon from "@lucide/svelte/icons/ban"
import EyeIcon from "@lucide/svelte/icons/eye"
import EyeOffIcon from "@lucide/svelte/icons/eye-off"
import ListMusicIcon from "@lucide/svelte/icons/list-music"
import RepeatIcon from "@lucide/svelte/icons/repeat"
import SkipForwardIcon from "@lucide/svelte/icons/skip-forward"
import UsersRoundIcon from "@lucide/svelte/icons/users-round"
import VoteIcon from "@lucide/svelte/icons/vote"
import type { Component } from "svelte"
import { SKIP_PERCENT, SKIP_VOTES } from "#lib/limits.ts"
import { m } from "#lib/paraglide/messages.js"
import type { SessionSettings, SettingsQuestion } from "#lib/server/sessions.ts"

/** One answer to a question about a session's settings, as a tile and in summaries. */
export interface SettingAnswer {
    icon: Component<{ class?: string; "aria-hidden"?: "true" }>
    title: string
    text: string
}

/** A question about a session's settings: its step in the progress, the question, its answers. */
export interface SettingQuestionTexts {
    step: string
    heading: string
    no: SettingAnswer
    yes: SettingAnswer
}

/**
 * The questions about a session's settings with their answers, in the language of the page (call
 * it in a component, not when the module loads).
 */
export function settingsTexts(): Record<SettingsQuestion, SettingQuestionTexts> {
    return {
        anonymous: {
            step: m.host_anonymous_step(),
            heading: m.host_anonymous_heading(),
            no: { icon: EyeIcon, title: m.host_anonymous_no(), text: m.host_anonymous_no_text() },
            yes: {
                icon: EyeOffIcon,
                title: m.host_anonymous_yes(),
                text: m.host_anonymous_yes_text(),
            },
        },
        repeats: {
            step: m.host_repeats_step(),
            heading: m.host_repeats_heading(),
            no: { icon: ListMusicIcon, title: m.host_repeats_no(), text: m.host_repeats_no_text() },
            yes: { icon: RepeatIcon, title: m.host_repeats_yes(), text: m.host_repeats_yes_text() },
        },
        skipVoting: {
            step: m.host_skip_step(),
            heading: m.host_skip_heading(),
            no: { icon: BanIcon, title: m.host_skip_no(), text: m.host_skip_no_text() },
            yes: {
                icon: VoteIcon,
                title: m.host_skip_yes(),
                text: m.host_skip_yes_text({ votes: SKIP_VOTES, percent: SKIP_PERCENT }),
            },
        },
        skipOwn: {
            step: m.host_skip_own_step(),
            heading: m.host_skip_own_heading(),
            no: {
                icon: UsersRoundIcon,
                title: m.host_skip_own_no(),
                text: m.host_skip_own_no_text(),
            },
            yes: {
                icon: SkipForwardIcon,
                title: m.host_skip_own_yes(),
                text: m.host_skip_own_yes_text(),
            },
        },
    }
}

/**
 * The answers given, in the order they were asked; skipping one's own tracks only with skip
 * voting, since without it nobody skips.
 */
export function chosenAnswers(settings: Partial<SessionSettings>): SettingAnswer[] {
    const texts = settingsTexts()
    return (Object.keys(texts) as SettingsQuestion[]).flatMap((question) => {
        const value = settings[question]
        if (value === undefined || (question === "skipOwn" && settings.skipVoting === false))
            return []
        return [texts[question][value ? "yes" : "no"]]
    })
}
