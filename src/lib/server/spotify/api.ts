/**
 * The parts of Spotify's Web API crowd-dj uses: the catalog (search, tracks in batches, albums and an artist's
 * albums) and the player (state, devices, play, queue, skip). Pure HTTP with the token of a
 * connected account; caching is the job of `catalog.ts`, deciding what plays that of `engine.ts`.
 */
import { SpotifyError } from "./oauth"

const API = "https://api.spotify.com/v1"
/** Search returns at most 10 items per type since February 2026. */
export const SEARCH_LIMIT = 10
/** An artist's albums come in pages of at most 10. */
export const ARTIST_ALBUMS_LIMIT = 10
/** What to search for: one type per request. */
export type SearchType = "track" | "album" | "artist"
export const SEARCH_TYPES: readonly SearchType[] = ["track", "album", "artist"]
/** An album's tracks come in pages of at most 50. */
const ALBUM_TRACKS_LIMIT = 50
/** Albums with more tracks than this are cut off (box sets); as many as can be added at once. */
export const ALBUM_TRACKS_MAX = 100
const TIMEOUT_MS = 10 * 1000
/** How long to leave Spotify alone after a 429 that did not say. */
const RETRY_AFTER_DEFAULT_S = 30
/** The same when the quota is used up: Spotify's Retry-After can be hours. */
const QUOTA_RETRY_AFTER_DEFAULT_S = 3600
/** Upper bound against nonsense values of Retry-After. */
const QUOTA_RETRY_AFTER_MAX_S = 7 * 24 * 3600

/** Whether a 429 says that the quota is used up; the body is read from a clone and may be anything. */
async function isQuotaExceeded(response: Response): Promise<boolean> {
    try {
        const json = (await response.clone().json()) as { error?: { reason?: unknown } } | null
        return json?.error?.reason === "QUOTA_EXCEEDED"
    } catch {
        return false
    }
}

export interface SpotifyTrack {
    id: string
    title: string
    artists: string[]
    album: string
    /** Null when Spotify names no album. */
    albumId: string | null
    /** In the order of `artists`. */
    artistIds: string[]
    coverUrl: string | null
    durationMs: number
}

export interface SpotifyAlbum {
    id: string
    name: string
    artists: string[]
    coverUrl: string | null
    /** Year of release, if Spotify knows it. */
    year: string | null
    /** The full release date (`2026`, `2026-05` or `2026-05-01`), if Spotify knows it. */
    releaseDate: string | null
    type: "album" | "single" | "compilation"
}

export interface SpotifyArtist {
    id: string
    name: string
    imageUrl: string | null
}

/** What a playing account is doing, from `GET /me/player`. */
export interface PlayerState {
    /** The device it plays on; null when Spotify names none. */
    device: { id: string | null; name: string } | null
    isPlaying: boolean
    /** The track that is loaded; null for nothing, an episode, an ad or a local file. */
    trackId: string | null
    progressMs: number
    durationMs: number
}

/** A device the account can play on (`GET /me/player/devices`). */
export interface PlayerDevice {
    /** Null for devices that cannot be controlled through the API. */
    id: string | null
    name: string
    type: string
    isActive: boolean
    isRestricted: boolean
}

/** Where the API gets the access tokens of connected accounts (`accounts.ts`). */
export interface TokenSource {
    accessToken(accountId: string): Promise<string>
    invalidateAccessToken(accountId: string): Promise<void>
}

interface ImageJson {
    url: string
    width?: number | null
}
interface ArtistJson {
    id: string
    name: string
    images?: ImageJson[]
}
interface AlbumJson {
    id: string
    name: string
    artists?: ArtistJson[]
    images?: ImageJson[]
    release_date?: string
    album_type?: string
}
interface TrackJson {
    id: string | null
    name: string
    artists?: ArtistJson[]
    album?: AlbumJson
    duration_ms: number
    is_local?: boolean
    type?: string
}
interface PlayerJson {
    device?: { id: string | null; name: string } | null
    is_playing: boolean
    progress_ms: number | null
    item?: TrackJson | null
}
interface DeviceJson {
    id: string | null
    name: string
    type: string
    is_active: boolean
    is_restricted: boolean
}
interface Page<T> {
    items: (T | null)[]
    next: string | null
}
interface PlaylistItemJson {
    added_at?: string | null
    /** Called `track` before February 2026; read both. */
    item?: TrackJson | null
    track?: TrackJson | null
}

/** A track in a playlist, with when it was added. */
export interface PlaylistEntry {
    track: SpotifyTrack
    addedAt: Date
}

/** What Spotify says of a playlist without its items. */
export interface PlaylistInfo {
    /** Its version: changes with every change of the items. */
    snapshotId: string
    name: string
    coverUrl: string | null
}

/** Items of a playlist come in pages of at most 100. */
export const PLAYLIST_ITEMS_LIMIT = 100

/** Tracks looked up per request: the most Spotify allows. */
export const TRACKS_BATCH_LIMIT = 100

/** Spotify IDs are 22 characters of base 62. */
export const SPOTIFY_ID = /^[0-9A-Za-z]{22}$/

/** An image that stays sharp at 128 CSS pixels on a high-density screen, else the largest. */
function pickImage(images: ImageJson[] | undefined): string | null {
    const sorted = [...(images ?? [])].sort((a, b) => (a.width ?? 0) - (b.width ?? 0))
    return (sorted.find((image) => (image.width ?? 0) >= 256) ?? sorted.at(-1))?.url ?? null
}

const names = (artists: ArtistJson[] | undefined) => (artists ?? []).map((artist) => artist.name)

function toAlbum(json: AlbumJson): SpotifyAlbum {
    return {
        id: json.id,
        name: json.name,
        artists: names(json.artists),
        coverUrl: pickImage(json.images),
        year: json.release_date?.slice(0, 4) || null,
        releaseDate: json.release_date || null,
        type:
            json.album_type === "single" || json.album_type === "compilation"
                ? json.album_type
                : "album",
    }
}

/** A playable Spotify track; local files and episodes are left out. */
function toTrack(json: TrackJson | null, album?: AlbumJson): SpotifyTrack | null {
    if (!json?.id || json.is_local || (json.type && json.type !== "track")) return null
    const from = album ?? json.album
    return {
        id: json.id,
        title: json.name,
        artists: names(json.artists),
        album: from?.name ?? "",
        albumId: from?.id ?? null,
        artistIds: (json.artists ?? []).map((artist) => artist.id),
        coverUrl: pickImage(from?.images),
        durationMs: json.duration_ms,
    }
}

const present = <T>(value: T | null): value is T => value !== null

export function createSpotifyApi({
    tokens,
    fetch: fetchFn = fetch,
}: {
    tokens: TokenSource
    fetch?: typeof fetch
}) {
    /**
     * Until when Spotify asked to be left alone (429 with Retry-After). Its rate limit counts per app,
     * so every call waits, whichever account it is for.
     */
    let pausedUntil = 0
    /** Whether that pause is because the quota is used up. */
    let pausedForQuota = false

    /** A request with the account's token. A 401 gets one retry with a fresh token. */
    async function request(
        method: "GET" | "PUT" | "POST",
        accountId: string,
        path: string,
        body?: unknown,
        retry = true,
    ): Promise<Response> {
        if (Date.now() < pausedUntil)
            throw new SpotifyError(
                pausedForQuota
                    ? "Spotify asked to wait (quota used up)"
                    : "Spotify asked to wait (rate limit)",
                429,
                false,
                pausedForQuota,
            )
        const response = await fetchFn(`${API}${path}`, {
            method,
            headers: {
                authorization: `Bearer ${await tokens.accessToken(accountId)}`,
                ...(body !== undefined && { "content-type": "application/json" }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        if (response.status === 401 && retry) {
            await tokens.invalidateAccessToken(accountId)
            return request(method, accountId, path, body, false)
        }
        if (response.status === 429) {
            const asked = Number(response.headers.get("retry-after")) || 0
            pausedForQuota = await isQuotaExceeded(response)
            const seconds = pausedForQuota
                ? Math.min(asked || QUOTA_RETRY_AFTER_DEFAULT_S, QUOTA_RETRY_AFTER_MAX_S)
                : Math.min(asked || RETRY_AFTER_DEFAULT_S, 3600)
            pausedUntil = Date.now() + seconds * 1000
        }
        return response
    }

    // The path holds only IDs and the search query, never a token
    const failed = (method: string, path: string, response: Response) =>
        new SpotifyError(
            `Spotify ${method} ${path.split("?")[0]} failed: ${response.status}`,
            response.status,
            false,
            response.status === 429 && pausedForQuota,
        )

    /** GET with the account's token; null for 404. */
    async function get<T>(accountId: string, path: string): Promise<T | null> {
        const response = await request("GET", accountId, path)
        // A malformed ID gets 400 "invalid id": as unknown as one that does not exist
        if (response.status === 404 || response.status === 400) return null
        if (!response.ok) throw failed("GET", path, response)
        return (await response.json()) as T
    }

    /**
     * A player command. Spotify answers 404 when the account has no active device (or the device
     * asked for is gone), 403 when it may not be controlled (no Premium, or a restricted device).
     */
    async function command(
        method: "PUT" | "POST",
        accountId: string,
        path: string,
        body?: unknown,
    ) {
        const response = await request(method, accountId, path, body)
        await response.body?.cancel()
        if (!response.ok) throw failed(method, path, response)
    }

    const trackUri = (trackId: string) => {
        if (!SPOTIFY_ID.test(trackId)) throw new Error("Not a Spotify track ID")
        return `spotify:track:${trackId}`
    }
    const deviceParam = (deviceId: string | undefined) =>
        deviceId ? `device_id=${encodeURIComponent(deviceId)}` : ""

    return {
        /** Up to 10 tracks, albums or artists for a query; the lists of the other types are empty. */
        async search(accountId: string, query: string, type: SearchType) {
            const params = new URLSearchParams({
                q: query,
                type,
                limit: String(SEARCH_LIMIT),
            })
            const json = await get<{
                tracks?: Page<TrackJson>
                albums?: Page<AlbumJson>
                artists?: Page<ArtistJson>
            }>(accountId, `/search?${params}`)
            return {
                tracks: (json?.tracks?.items ?? []).map((item) => toTrack(item)).filter(present),
                albums: (json?.albums?.items ?? []).filter(present).map(toAlbum),
                artists: (json?.artists?.items ?? []).filter(present).map((artist) => ({
                    id: artist.id,
                    name: artist.name,
                    imageUrl: pickImage(artist.images),
                })),
            }
        },

        /**
         * Several tracks in one request (at most `TRACKS_BATCH_LIMIT`), one slot per ID in this order:
         * null for an invalid ID or a track Spotify does not have (or that is not playable here).
         */
        async tracks(accountId: string, trackIds: string[]): Promise<(SpotifyTrack | null)[]> {
            if (trackIds.length > TRACKS_BATCH_LIMIT) throw new Error("Too many track IDs")
            const valid = trackIds.filter((id) => SPOTIFY_ID.test(id))
            if (valid.length === 0) return trackIds.map(() => null)
            const json = await get<{ tracks?: (TrackJson | null)[] }>(
                accountId,
                `/tracks?ids=${valid.join(",")}`,
            )
            const answers = json?.tracks ?? []
            let next = 0
            return trackIds.map((id) =>
                SPOTIFY_ID.test(id) ? toTrack(answers[next++] ?? null) : null,
            )
        },

        /** An album with its tracks (up to 100). */
        async album(
            accountId: string,
            albumId: string,
        ): Promise<{ album: SpotifyAlbum; tracks: SpotifyTrack[] } | null> {
            if (!SPOTIFY_ID.test(albumId)) return null
            const json = await get<AlbumJson & { tracks: Page<TrackJson> }>(
                accountId,
                `/albums/${albumId}`,
            )
            if (!json) return null
            const items = [...json.tracks.items]
            let next = json.tracks.next
            while (next && items.length < ALBUM_TRACKS_MAX) {
                const params = new URLSearchParams({
                    limit: String(ALBUM_TRACKS_LIMIT),
                    offset: String(items.length),
                })
                const page = await get<Page<TrackJson>>(
                    accountId,
                    `/albums/${albumId}/tracks?${params}`,
                )
                if (!page || page.items.length === 0) break
                items.push(...page.items)
                next = page.next
            }
            return {
                album: toAlbum(json),
                tracks: items
                    .slice(0, ALBUM_TRACKS_MAX)
                    .map((item) => toTrack(item, json))
                    .filter(present),
            }
        },

        /**
         * An artist's newest albums and EPs: up to 10 of each group (EPs are singles at Spotify),
         * merged and sorted by release date, newest first, at most 10 in all. Compilations are left out.
         */
        async artistAlbums(accountId: string, artistId: string): Promise<SpotifyAlbum[] | null> {
            if (!SPOTIFY_ID.test(artistId)) return null
            const groups = await Promise.all(
                (["album", "single"] as const).map((group) => {
                    const params = new URLSearchParams({
                        include_groups: group,
                        limit: String(ARTIST_ALBUMS_LIMIT),
                    })
                    return get<Page<AlbumJson>>(accountId, `/artists/${artistId}/albums?${params}`)
                }),
            )
            if (groups.some((page) => page === null)) return null
            const merged = new Map<string, SpotifyAlbum>()
            for (const page of groups)
                for (const item of page?.items ?? []) {
                    if (!item) continue
                    const found = toAlbum(item)
                    if (found.type !== "compilation") merged.set(found.id, found)
                }
            return [...merged.values()]
                .sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""))
                .slice(0, ARTIST_ALBUMS_LIMIT)
        },

        /** What the account plays; null when it has no active device. */
        async playerState(accountId: string): Promise<PlayerState | null> {
            const path = "/me/player"
            const response = await request("GET", accountId, path)
            if (response.status === 204) return null
            if (!response.ok) throw failed("GET", path, response)
            const json = (await response.json()) as PlayerJson | null
            if (!json) return null
            const item = json.item && toTrack(json.item)
            return {
                device: json.device ? { id: json.device.id, name: json.device.name } : null,
                isPlaying: json.is_playing,
                trackId: item?.id ?? null,
                progressMs: json.progress_ms ?? 0,
                durationMs: item?.durationMs ?? 0,
            }
        },

        /** The devices the account can play on. */
        async devices(accountId: string): Promise<PlayerDevice[]> {
            const json = await get<{ devices: DeviceJson[] }>(accountId, "/me/player/devices")
            return (json?.devices ?? []).map((device) => ({
                id: device.id,
                name: device.name,
                type: device.type,
                isActive: device.is_active,
                isRestricted: device.is_restricted,
            }))
        },

        /** The tracks in Spotify's queue, after the one that plays (episodes left out). */
        async userQueue(accountId: string): Promise<string[]> {
            const json = await get<{ queue?: (TrackJson | null)[] }>(accountId, "/me/player/queue")
            return (json?.queue ?? []).flatMap((item) => toTrack(item)?.id ?? [])
        },

        /** Plays a track right away, on the given device or the active one. */
        async play(accountId: string, trackId: string, deviceId?: string) {
            const query = deviceParam(deviceId)
            await command("PUT", accountId, `/me/player/play${query && "?" + query}`, {
                uris: [trackUri(trackId)],
            })
        },

        /** Moves playback to another device; `play` starts it there, else it keeps its state. */
        async transfer(accountId: string, deviceId: string, play: boolean) {
            await command("PUT", accountId, "/me/player", { device_ids: [deviceId], play })
        },

        /** Appends a track to Spotify's queue, after what is playing and queued already. */
        async queue(accountId: string, trackId: string) {
            const params = new URLSearchParams({ uri: trackUri(trackId) })
            await command("POST", accountId, `/me/player/queue?${params}`)
        },

        /** Skips to the next track in Spotify's queue. */
        async next(accountId: string) {
            await command("POST", accountId, "/me/player/next")
        },

        /**
         * A playlist's version, name and cover, in one cheap request. Null when crowd-dj cannot read
         * it: it does not exist (any more), or it is private (also the collaborative ones) or one of
         * Spotify's own, which answer 403 or 404.
         */
        async playlist(accountId: string, playlistId: string): Promise<PlaylistInfo | null> {
            if (!SPOTIFY_ID.test(playlistId)) return null
            const path = `/playlists/${playlistId}?fields=snapshot_id,name,images`
            const response = await request("GET", accountId, path)
            if ([400, 403, 404].includes(response.status)) {
                await response.body?.cancel()
                return null
            }
            if (!response.ok) throw failed("GET", path, response)
            const json = (await response.json()) as {
                snapshot_id?: string
                name?: string
                images?: ImageJson[]
            }
            if (!json.snapshot_id) return null
            return {
                snapshotId: json.snapshot_id,
                name: json.name ?? "",
                coverUrl: pickImage(json.images),
            }
        },

        /**
         * A page of a playlist's items: its tracks with when they were added (episodes and local
         * files left out). Null when crowd-dj cannot read the playlist (see `playlist`).
         */
        async playlistItems(
            accountId: string,
            playlistId: string,
            offset = 0,
        ): Promise<{ items: PlaylistEntry[]; next: number | null } | null> {
            if (!SPOTIFY_ID.test(playlistId)) return null
            const params = new URLSearchParams({
                limit: String(PLAYLIST_ITEMS_LIMIT),
                offset: String(offset),
            })
            const path = `/playlists/${playlistId}/items?${params}`
            const response = await request("GET", accountId, path)
            if ([400, 403, 404].includes(response.status)) {
                await response.body?.cancel()
                return null
            }
            if (!response.ok) throw failed("GET", path, response)
            const json = (await response.json()) as Page<PlaylistItemJson>
            const items = json.items.flatMap((entry) => {
                const track = toTrack(entry?.item ?? entry?.track ?? null)
                if (!track) return []
                const addedAt = Date.parse(entry?.added_at ?? "")
                return [{ track, addedAt: new Date(Number.isNaN(addedAt) ? 0 : addedAt) }]
            })
            return { items, next: json.next ? offset + PLAYLIST_ITEMS_LIMIT : null }
        },
    }
}

export type SpotifyApi = ReturnType<typeof createSpotifyApi>
