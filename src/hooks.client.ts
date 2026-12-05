import type { ClientInit } from "@sveltejs/kit/hooks"
import { baseLocale, overwriteGetLocale, toLocale } from "#lib/paraglide/runtime.js"

/**
 * The browser shows the page in the language the server rendered it in (`lang` of the document),
 * not in the one the cookie names now: another tab may have switched it since. Otherwise later
 * texts would come in the other language, and switching to it would not reload the page.
 */
export const init: ClientInit = () => {
    const locale = toLocale(document.documentElement.lang) ?? baseLocale
    overwriteGetLocale(() => locale)
}
