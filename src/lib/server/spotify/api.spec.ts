import { beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import { createSpotifyApi } from "./api"

const ID = (n: number) => `${"a".repeat(21)}${n}`

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
    })
}

const album = {
    id: ID(9),
    name: "Album",
    artists: [{ id: ID(8), name: "Band" }],
    images: [
        { url: "large", width: 640 },
        { url: "small", width: 64 },
        { url: "medium", width: 300 },
    ],
    release_date: "1999-05-01",
}
const trackJson = (n: number) => ({
    id: ID(n),
    name: `Track ${n}`,
    artists: [{ id: ID(8), name: "Band" }],
    album,
    duration_ms: 200_000,
})

let fetchMock: ReturnType<typeof vi.fn>
let tokens: {
    accessToken: Mock<(accountId: string) => Promise<string>>
    invalidateAccessToken: Mock<(accountId: string) => Promise<void>>
}
let api: ReturnType<typeof createSpotifyApi>

beforeEach(() => {
    fetchMock = vi.fn()
    tokens = {
        accessToken: vi.fn().mockResolvedValue("token"),
        invalidateAccessToken: vi.fn().mockResolvedValue(undefined),
    }
    api = createSpotifyApi({ tokens, fetch: fetchMock as typeof fetch })
})

describe("spotify api", () => {
    it("searches one type per request and leaves out local files", async () => {
        fetchMock.mockResolvedValue(
            json({
                tracks: { items: [trackJson(1), { ...trackJson(2), is_local: true }, null] },
                albums: { items: [album] },
                artists: { items: [{ id: ID(8), name: "Band", images: [] }] },
            }),
        )
        const result = await api.search("host", "band & co", "track")
        const url = new URL(fetchMock.mock.calls[0][0])
        expect(url.pathname).toBe("/v1/search")
        expect(url.searchParams.get("q")).toBe("band & co")
        expect(url.searchParams.get("type")).toBe("track")
        expect(url.searchParams.get("limit")).toBe("10")
        expect(fetchMock.mock.calls[0][1].headers.authorization).toBe("Bearer token")
        expect(result.tracks).toEqual([
            {
                id: ID(1),
                title: "Track 1",
                artists: ["Band"],
                album: "Album",
                albumId: ID(9),
                artistIds: [ID(8)],
                coverUrl: "medium",
                durationMs: 200_000,
            },
        ])
        expect(result.albums[0]).toMatchObject({ name: "Album", year: "1999", coverUrl: "medium" })
        expect(result.artists).toEqual([{ id: ID(8), name: "Band", imageUrl: null }])
    })

    it("retries once with a fresh token after a 401", async () => {
        fetchMock
            .mockResolvedValueOnce(json({}, 401))
            .mockResolvedValueOnce(json({ tracks: [trackJson(1)] }))
        expect((await api.tracks("host", [ID(1)]))[0]?.title).toBe("Track 1")
        expect(tokens.invalidateAccessToken).toHaveBeenCalledWith("host")
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it("treats unknown and malformed IDs as not found and other failures as errors", async () => {
        fetchMock.mockResolvedValueOnce(json({}, 404))
        expect(await api.tracks("host", [ID(1)])).toEqual([null])
        expect(await api.tracks("host", ["../me"])).toEqual([null])
        expect(fetchMock).toHaveBeenCalledTimes(1)
        // An account that is not on the app's allowlist
        fetchMock.mockResolvedValueOnce(json({}, 403))
        await expect(api.tracks("host", [ID(1)])).rejects.toMatchObject({ status: 403 })
        fetchMock.mockResolvedValueOnce(json({}, 429))
        await expect(api.tracks("host", [ID(1)])).rejects.toMatchObject({ status: 429 })
    })

    it("looks tracks up in one request, one slot per ID, null where Spotify has none", async () => {
        fetchMock.mockResolvedValueOnce(
            json({
                tracks: [trackJson(1), null, { ...trackJson(3), is_local: true }, trackJson(4)],
            }),
        )
        const found = await api.tracks("host", [ID(1), ID(2), ID(3), "nonsense", ID(4)])
        expect(found.map((item) => item?.title ?? null)).toEqual([
            "Track 1",
            null,
            null,
            null,
            "Track 4",
        ])
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get("ids")).toBe(
            [ID(1), ID(2), ID(3), ID(4)].join(","),
        )
        await expect(
            api.tracks(
                "host",
                Array.from({ length: 101 }, (_, i) => ID(i)),
            ),
        ).rejects.toThrow()
    })

    it("pages through the tracks of a long album", async () => {
        const first = Array.from({ length: 50 }, (_, i) => ({
            ...trackJson(i % 10),
            album: undefined,
        }))
        fetchMock
            .mockResolvedValueOnce(json({ ...album, tracks: { items: first, next: "more" } }))
            .mockResolvedValueOnce(
                json({ items: [{ ...trackJson(1), album: undefined }], next: null }),
            )
        const found = await api.album("host", album.id)
        expect(found?.tracks).toHaveLength(51)
        expect(found?.tracks[0]).toMatchObject({
            album: "Album",
            albumId: ID(9),
            artistIds: [ID(8)],
            coverUrl: "medium",
        })
        expect(new URL(fetchMock.mock.calls[1][0]).searchParams.get("offset")).toBe("50")
    })

    it("leaves Spotify alone for as long as a 429 asks", async () => {
        vi.useFakeTimers()
        try {
            fetchMock.mockResolvedValueOnce(
                new Response("{}", { status: 429, headers: { "retry-after": "5" } }),
            )
            await expect(api.tracks("host", [ID(1)])).rejects.toMatchObject({ status: 429 })
            await expect(api.search("other", "x", "track")).rejects.toMatchObject({ status: 429 })
            expect(fetchMock).toHaveBeenCalledTimes(1)
            vi.advanceTimersByTime(5000)
            fetchMock.mockResolvedValueOnce(json({ tracks: [trackJson(1)] }))
            expect((await api.tracks("host", [ID(1)]))[0]).not.toBeNull()
        } finally {
            vi.useRealTimers()
        }
    })

    it("waits beyond an hour when the quota is used up", async () => {
        vi.useFakeTimers()
        try {
            fetchMock.mockResolvedValueOnce(
                new Response(JSON.stringify({ error: { status: 429, reason: "QUOTA_EXCEEDED" } }), {
                    status: 429,
                    headers: { "retry-after": "7200" },
                }),
            )
            await expect(api.tracks("host", [ID(1)])).rejects.toMatchObject({
                status: 429,
                quotaExceeded: true,
            })
            vi.advanceTimersByTime(3601 * 1000)
            await expect(api.search("other", "x", "track")).rejects.toMatchObject({
                status: 429,
                quotaExceeded: true,
            })
            expect(fetchMock).toHaveBeenCalledTimes(1)
            vi.advanceTimersByTime(3600 * 1000)
            fetchMock.mockResolvedValueOnce(json({ tracks: [trackJson(1)] }))
            expect((await api.tracks("host", [ID(1)]))[0]).not.toBeNull()
        } finally {
            vi.useRealTimers()
        }
    })

    it("still caps a rate limit at an hour and tolerates other bodies", async () => {
        vi.useFakeTimers()
        try {
            fetchMock.mockResolvedValueOnce(
                new Response("<html>slow down</html>", {
                    status: 429,
                    headers: { "retry-after": "7200" },
                }),
            )
            await expect(api.tracks("host", [ID(1)])).rejects.toMatchObject({
                status: 429,
                quotaExceeded: false,
            })
            vi.advanceTimersByTime(3601 * 1000)
            fetchMock.mockResolvedValueOnce(json({ tracks: [trackJson(1)] }))
            expect((await api.tracks("host", [ID(1)]))[0]).not.toBeNull()
        } finally {
            vi.useRealTimers()
        }
    })

    it("stops paging an album at an empty page", async () => {
        fetchMock
            .mockResolvedValueOnce(
                json({ ...album, tracks: { items: [trackJson(1)], next: "more" } }),
            )
            .mockResolvedValue(json({ items: [], next: "more" }))
        expect((await api.album("host", album.id))?.tracks).toHaveLength(1)
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it("merges an artist`s albums and EPs, newest first, at most 10 and without compilations", async () => {
        const release = (n: number, date: string, type: string) => ({
            ...album,
            id: ID(n),
            release_date: date,
            album_type: type,
        })
        fetchMock
            .mockResolvedValueOnce(
                json({
                    items: [
                        release(1, "2001-01-01", "album"),
                        release(2, "2020", "album"),
                        release(3, "2010-05-05", "compilation"),
                    ],
                }),
            )
            .mockResolvedValueOnce(
                json({
                    items: [
                        release(4, "2023-03-03", "single"),
                        release(2, "2020", "album"),
                        ...Array.from({ length: 8 }, (_, i) =>
                            release(10 + i, `2015-0${i + 1}-01`, "single"),
                        ),
                    ],
                }),
            )
        const found = await api.artistAlbums("host", ID(8))
        const groups = fetchMock.mock.calls.map((call) =>
            new URL(call[0]).searchParams.get("include_groups"),
        )
        expect(groups.sort()).toEqual(["album", "single"])
        expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get("limit")).toBe("10")
        expect(found).toHaveLength(10)
        expect(found?.slice(0, 3).map((item) => item.id)).toEqual([ID(4), ID(2), ID(17)])
        expect(found?.some((item) => item.type === "compilation")).toBe(false)
        expect(found?.[0]).toMatchObject({ releaseDate: "2023-03-03", type: "single" })
        expect(found?.[1]).toMatchObject({ releaseDate: "2020", year: "2020", type: "album" })
    })

    it("knows no albums for an unknown artist", async () => {
        fetchMock.mockResolvedValue(json({}, 404))
        expect(await api.artistAlbums("host", ID(8))).toBeNull()
        expect(await api.artistAlbums("host", "../me")).toBeNull()
    })

    it("reads the player and knows when nothing is active", async () => {
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
        expect(await api.playerState("host")).toBeNull()
        fetchMock.mockResolvedValueOnce(
            json({
                device: { id: "d1", name: "Speaker" },
                is_playing: true,
                progress_ms: 1000,
                item: trackJson(1),
            }),
        )
        expect(await api.playerState("host")).toEqual({
            device: { id: "d1", name: "Speaker" },
            isPlaying: true,
            trackId: ID(1),
            progressMs: 1000,
            durationMs: 200_000,
        })
        // An episode plays: no track
        fetchMock.mockResolvedValueOnce(
            json({ device: null, is_playing: true, progress_ms: 5, item: null }),
        )
        expect(await api.playerState("host")).toMatchObject({ trackId: null, device: null })
    })

    it("plays, queues and moves playback, and reports a missing device", async () => {
        fetchMock.mockImplementation(async () => new Response(null, { status: 204 }))
        await api.play("host", ID(1), "device 1")
        let [url, init] = fetchMock.mock.calls[0]
        expect(init.method).toBe("PUT")
        expect(new URL(url).searchParams.get("device_id")).toBe("device 1")
        expect(JSON.parse(init.body)).toEqual({ uris: [`spotify:track:${ID(1)}`] })
        await api.queue("host", ID(2))
        ;[url, init] = fetchMock.mock.calls[1]
        expect(init.method).toBe("POST")
        expect(new URL(url).searchParams.get("uri")).toBe(`spotify:track:${ID(2)}`)
        await api.transfer("host", "d2", false)
        expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({
            device_ids: ["d2"],
            play: false,
        })
        await expect(api.queue("host", "../me")).rejects.toThrow()

        fetchMock.mockImplementation(async () => json({ error: { status: 404 } }, 404))
        await expect(api.next("host")).rejects.toMatchObject({ status: 404 })
    })

    it("reads a playlist's version, name and cover, and says when it cannot", async () => {
        fetchMock.mockResolvedValueOnce(
            json({
                snapshot_id: "v1",
                name: "Road trip",
                images: [
                    { url: "https://i.example.com/small", width: 64 },
                    { url: "https://i.example.com/large", width: 300 },
                ],
            }),
        )
        expect(await api.playlist("host", ID(7))).toEqual({
            snapshotId: "v1",
            name: "Road trip",
            coverUrl: "https://i.example.com/large",
        })
        const url = new URL(fetchMock.mock.calls[0][0])
        expect(url.pathname).toBe(`/v1/playlists/${ID(7)}`)
        expect(url.searchParams.get("fields")).toBe("snapshot_id,name,images")
        // Private, gone or Spotify's own: not readable; anything else is an error
        for (const status of [403, 404])
            fetchMock.mockResolvedValueOnce(json({ error: { status } }, status))
        expect(await api.playlist("host", ID(7))).toBeNull()
        expect(await api.playlist("host", ID(7))).toBeNull()
        expect(await api.playlist("host", "not an id")).toBeNull()
        fetchMock.mockResolvedValueOnce(json({ error: { status: 500 } }, 500))
        await expect(api.playlist("host", ID(7))).rejects.toMatchObject({ status: 500 })
    })

    it("reads a playlist's tracks with when they were added, in pages", async () => {
        fetchMock.mockResolvedValueOnce(
            json({
                items: [
                    {
                        added_at: "2026-11-20T10:00:00Z",
                        item: trackJson(1),
                    },
                    // Before February 2026 the track was called `track`
                    { added_at: null, track: trackJson(2) },
                    { added_at: "2026-11-20T10:00:00Z", item: trackJson(3) },
                    {
                        added_at: "2026-11-20T10:00:00Z",
                        item: { ...trackJson(4), is_local: true },
                    },
                    null,
                ],
                next: "https://api.spotify.com/v1/playlists/x/items?offset=50",
            }),
        )
        const page = await api.playlistItems("host", ID(7))
        expect(new URL(fetchMock.mock.calls[0][0]).pathname).toBe(`/v1/playlists/${ID(7)}/items`)
        expect(page).toEqual({
            items: [
                {
                    track: expect.objectContaining({ id: ID(1) }),
                    addedAt: new Date("2026-11-20T10:00:00Z"),
                },
                {
                    track: expect.objectContaining({ id: ID(2) }),
                    addedAt: new Date(0),
                },
                {
                    track: expect.objectContaining({ id: ID(3) }),
                    addedAt: new Date("2026-11-20T10:00:00Z"),
                },
            ],
            next: 100,
        })
        fetchMock.mockResolvedValueOnce(json({ error: { status: 403 } }, 403))
        expect(await api.playlistItems("host", ID(7), 50)).toBeNull()
        expect(await api.playlistItems("host", "not an id")).toBeNull()
    })
})
