import { redirect } from "@sveltejs/kit"
import { cookieMaxAge, cookieName, toLocale } from "#lib/paraglide/runtime.js"
import type { RequestHandler } from "./$types"

/**
 * Switches the language without JavaScript (the switch in the header posts here until the page
 * is hydrated) and goes back to the page it came from, only ever on this site.
 */
export const POST: RequestHandler = async ({ cookies, request, url }) => {
    const form = await request.formData()
    const locale = toLocale(form.get("locale"))
    // The cookie the Paraglide runtime reads in the browser too, so not httpOnly
    if (locale)
        cookies.set(cookieName, locale, { path: "/", httpOnly: false, maxAge: cookieMaxAge })
    const back = new URL(String(form.get("to") ?? "/"), url)
    const path = back.pathname + back.search
    // A path can start with "//" even on this origin ("/.//example.org" becomes "//example.org"),
    // and the browser reads that as another site
    redirect(303, back.origin === url.origin && /^\/(?![/\\])/.test(path) ? path : "/")
}
