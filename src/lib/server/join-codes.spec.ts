import { beforeEach, describe, expect, it } from "vitest"
import { CODE_TTL_MS, createJoinCodes, isHolder, normalizeCode } from "./join-codes"

const ANA = "00000000-0000-4000-8000-000000000001"
const BEN = "00000000-0000-4000-8000-000000000002"
const holder = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

let at: number
let codes: ReturnType<typeof createJoinCodes>

beforeEach(() => {
    at = 0
    codes = createJoinCodes({ now: () => at })
})

describe("join codes", () => {
    it("are six digits, read with spaces or dashes", () => {
        expect(codes.show("s1", "ana", ANA)).toMatch(/^\d{6}$/)
        expect(normalizeCode(" 123 456 ")).toBe("123456")
        expect(normalizeCode("123-456")).toBe("123456")
        expect(normalizeCode("12345")).toBeNull()
        expect(normalizeCode("12345a")).toBeNull()
    })

    it("lead to their session only while an invitation shows them", () => {
        const code = codes.show("s1", "ana", ANA)!
        expect(codes.find(code)).toBe("s1")
        // A second invitation shows the same code and keeps it after the first closed
        expect(codes.show("s1", "ben", BEN)).toBe(code)
        codes.hide("s1", "ana", ANA)
        expect(codes.find(code)).toBe("s1")
        codes.hide("s1", "ben", BEN)
        expect(codes.find(code)).toBeNull()
        // The next invitation (a new one each time the dialog opens) gets a new one
        const next = codes.show("s1", "ana", holder(3))
        expect(next).toMatch(/^\d{6}$/)
        expect(next).not.toBe(code)
    })

    it("stay the same for an invitation until it closes, also after it slept", () => {
        const code = codes.show("s1", "ana", ANA)!
        at += CODE_TTL_MS - 1
        expect(codes.find(code)).toBe("s1")
        expect(codes.show("s1", "ana", ANA)).toBe(code)
        // The tab slept in the background: not valid meanwhile, the same code once it wakes up
        at += 10 * CODE_TTL_MS
        expect(codes.find(code)).toBeNull()
        expect(codes.show("s1", "ana", ANA)).toBe(code)
        expect(codes.find(code)).toBe("s1")
    })

    it("ignore a heartbeat that arrives after the invitation closed", () => {
        const code = codes.show("s1", "ana", ANA)!
        codes.hide("s1", "ana", ANA)
        expect(codes.show("s1", "ana", ANA)).toBeNull()
        expect(codes.find(code)).toBeNull()
    })

    it("differ between sessions", () => {
        const first = codes.show("s1", "ana", ANA)!
        const second = codes.show("s2", "ana", ANA)!
        expect(second).not.toBe(first)
        expect(codes.find(first)).toBe("s1")
        expect(codes.find(second)).toBe("s2")
    })

    it("let nobody crowd out the invitations of others", () => {
        const code = codes.show("s1", "ana", ANA)!
        for (let n = 10; n < 15; n++) expect(codes.show("s1", "eve", holder(n))).toBe(code)
        expect(codes.show("s1", "eve", BEN)).toBeNull()
        // Others still get the code, and the same invitation again keeps it
        expect(codes.show("s1", "ben", BEN)).toBe(code)
        expect(codes.show("s1", "eve", holder(10))).toBe(code)
    })

    it("take only invitation ids of the expected form", () => {
        expect(isHolder(ANA)).toBe(true)
        expect(isHolder("x".repeat(36))).toBe(false)
        expect(isHolder(42)).toBe(false)
    })
})
