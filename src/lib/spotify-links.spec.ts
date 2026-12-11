import { describe, expect, it } from "vitest"
import { isSpotifyIdText, parseAlbumId, parsePlaylistId, parseTrackIds } from "./spotify-links"

const A = "AAAAAAAAAAAAAAAAAAAAA1"
const B = "BBBBBBBBBBBBBBBBBBBBB2"

describe("parseTrackIds", () => {
    it("finds links as the Spotify apps copy them, each once and in order", () => {
        const text = [
            `https://open.spotify.com/track/${A}`,
            `https://open.spotify.com/intl-de/track/${B}?si=abc123`,
            `spotify:track:${A}`,
        ].join("\n")
        expect(parseTrackIds(text)).toEqual([A, B])
    })

    it("keeps links apart that ran into each other in a one-line field", () => {
        const text = `https://open.spotify.com/track/${A}https://open.spotify.com/track/${B}`
        expect(parseTrackIds(text)).toEqual([A, B])
    })

    it("ignores other text, albums and short IDs", () => {
        expect(parseTrackIds(`daft punk https://open.spotify.com/album/${A} track/abc`)).toEqual([])
    })
})

describe("parseAlbumId", () => {
    it("finds album links and URIs", () => {
        expect(parseAlbumId(`https://open.spotify.com/intl-de/album/${A}?si=x`)).toBe(A)
        expect(parseAlbumId(`spotify:album:${B}`)).toBe(B)
        expect(parseAlbumId(`https://open.spotify.com/artist/${B}`)).toBeNull()
        expect(parseAlbumId("daft punk")).toBeNull()
    })
})

describe("isSpotifyIdText", () => {
    it("takes 22 base62 characters and nothing else", () => {
        expect(isSpotifyIdText("0123456789abcdefABCDEF")).toBe(true)
        expect(isSpotifyIdText("../../auth/login")).toBe(false)
        expect(isSpotifyIdText("0123456789abcdefABCDEF/x")).toBe(false)
        expect(isSpotifyIdText("")).toBe(false)
    })
})

describe("parsePlaylistId", () => {
    it("takes playlist links and URIs, nothing else", () => {
        expect(parsePlaylistId(` https://open.spotify.com/playlist/${A}?si=x `)).toBe(A)
        expect(parsePlaylistId(`https://open.spotify.com/intl-de/playlist/${A}`)).toBe(A)
        expect(parsePlaylistId(`spotify:playlist:${B}`)).toBe(B)
        expect(parsePlaylistId(`https://open.spotify.com/album/${A}`)).toBeNull()
        expect(parsePlaylistId(`http://open.spotify.com/playlist/${A}`)).toBeNull()
        expect(parsePlaylistId(`https://example.com/playlist/${A}`)).toBeNull()
        expect(parsePlaylistId(`https://open.spotify.com/playlist/${A}/x`)).toBeNull()
        expect(parsePlaylistId(A)).toBeNull()
        expect(parsePlaylistId(null)).toBeNull()
    })
})
