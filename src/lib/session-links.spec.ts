import { describe, expect, it } from "vitest"
import { sessionIdOf } from "./session-links"

describe("join links", () => {
    const id = "aZ3_k9Qx-2LmP0bT"

    it("finds the session id in a join link", () => {
        expect(sessionIdOf(`https://example.com/s/${id}`)).toBe(id)
        expect(sessionIdOf(` https://example.com/s/${id}?x=1 `)).toBe(id)
    })

    it("takes nothing else", () => {
        expect(sessionIdOf("K7M2QX")).toBeNull()
        expect(sessionIdOf(`https://example.com/s/${id}/music`)).toBeNull()
        expect(sessionIdOf("https://example.com/s/short")).toBeNull()
        expect(sessionIdOf(`https://example.com/p/${id}`)).toBeNull()
    })

    it("takes only links to the given origin when asked", () => {
        expect(sessionIdOf(`https://example.com/s/${id}`, "https://example.com")).toBe(id)
        expect(sessionIdOf(`https://example.org/s/${id}`, "https://example.com")).toBeNull()
    })
})
