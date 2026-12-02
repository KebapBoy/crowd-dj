import AudioLinesIcon from "@lucide/svelte/icons/audio-lines"
import SpeakerIcon from "@lucide/svelte/icons/speaker"
import UsersRoundIcon from "@lucide/svelte/icons/users-round"
import { m } from "#lib/paraglide/messages.js"

/** The start page and the two guided flows it leads into, each with its icon and headline. */
export const flows = {
    start: { icon: AudioLinesIcon, title: () => m.app_name() },
    join: { icon: UsersRoundIcon, title: () => m.start_join_title() },
    host: { icon: SpeakerIcon, title: () => m.start_host_title() },
}

export type Flow = keyof typeof flows
