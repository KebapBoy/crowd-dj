import { isRedirect } from "@sveltejs/kit"
import { describe, expect, it } from "vitest"
import { cookieName } from "#lib/paraglide/runtime.js"
import { POST } from "./+server"

/** Posts the switch's form and returns where it leads and the cookies it set. */
async function post(fields: Record<string, string>) {
    const set = new Map<string, string>()
    const body = new FormData()
    for (const [key, value] of Object.entries(fields)) body.set(key, value)
    const url = new URL("https://example.com/locale")
    const event = {
        url,
        request: new Request(url, { method: "POST", body }),
        cookies: { set: (name: string, value: string) => set.set(name, value) },
    } as unknown as Parameters<typeof POST>[0]
    try {
        await POST(event)
    } catch (thrown) {
        if (isRedirect(thrown)) return { location: thrown.location, cookies: set }
        throw thrown
    }
    throw new Error("no redirect")
}

describe("POST /locale", () => {
    it("sets the language and goes back to the page", async () => {
        const { location, cookies } = await post({ locale: "de", to: "/s/abc?tab=pool" })
        expect(cookies.get(cookieName)).toBe("de")
        expect(location).toBe("/s/abc?tab=pool")
    })

    it("ignores a language that does not exist", async () => {
        const { location, cookies } = await post({ locale: "xx", to: "/profile" })
        expect(cookies.size).toBe(0)
        expect(location).toBe("/profile")
    })

    it("never leads to another site", async () => {
        for (const to of [
            "https://evil.example.org/",
            "//evil.example.org/x",
            "/\\evil.example.org",
            "/.//evil.example.org",
            "/..//evil.example.org",
            "/a/..//evil.example.org",
            "/%2e//evil.example.org",
        ]) {
            const { location } = await post({ locale: "en", to })
            expect(location).toBe("/")
        }
    })
})
