<script lang="ts">
    import { untrack, type Snippet } from "svelte"
    import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left"
    import ChevronRightIcon from "@lucide/svelte/icons/chevron-right"
    import DiscIcon from "@lucide/svelte/icons/disc-3"
    import ListPlusIcon from "@lucide/svelte/icons/list-plus"
    import MicVocalIcon from "@lucide/svelte/icons/mic-vocal"
    import SearchIcon from "@lucide/svelte/icons/search"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { resolve } from "$app/paths"
    import { errorMessage, runAction } from "#lib/actions.ts"
    import AlbumPoolButton from "#lib/components/album-pool-button.svelte"
    import SpotifyLink from "#lib/components/spotify-link.svelte"
    import TrackCard from "#lib/components/track-card.svelte"
    import { Button } from "#lib/components/ui/button/index.js"
    import { Input } from "#lib/components/ui/input/index.js"
    import { Skeleton } from "#lib/components/ui/skeleton/index.js"
    import * as Tabs from "#lib/components/ui/tabs/index.js"
    import * as Tooltip from "#lib/components/ui/tooltip/index.js"
    import { QUERY_MAX_LENGTH } from "#lib/limits.ts"
    import { m } from "#lib/paraglide/messages.js"
    import { getLocale } from "#lib/paraglide/runtime.js"
    import type { AlbumView, ArtistView, SearchResult, TrackView } from "#lib/server/catalog.ts"
    import { LINKS_MAX, parseAlbumId, parseTrackIds, spotifyUrl } from "#lib/spotify-links.ts"
    import { cn } from "#lib/utils.ts"

    /** Search, pasted links and browsing artists and albums, for a session's participants. */
    let {
        sessionId,
        trackActions,
        canPool,
        poolAlbums,
        open = null,
    }: {
        sessionId: string
        /** The buttons for each track found. */
        trackActions: Snippet<[TrackView]>
        /** Whether pools play in this session; else adding a whole list or album is greyed out. */
        canPool: boolean
        /** The albums in the person's pool as a whole, with the IDs of their tracks there. */
        poolAlbums: ReadonlyMap<string, string[]>
        /** An artist or album to show first, from a link to it elsewhere in the session. */
        open?: { kind: "artist"; id: string; name: string } | { kind: "album"; id: string } | null
    } = $props()

    type SearchType = "track" | "artist" | "album"
    /** What a search found so far: a type is loaded when its tab is opened the first time. */
    interface Found {
        track?: TrackView[]
        artist?: ArtistView[]
        album?: AlbumView[]
    }

    type View =
        | { kind: "search"; query: string; tab: SearchType; found: Found }
        | { kind: "links"; tracks: TrackView[]; dropped: number }
        | { kind: "album"; album: AlbumView; tracks: TrackView[] }
        | { kind: "artist"; name: string; id: string; tracks: TrackView[]; albums: AlbumView[] }

    let query = $state("")
    /** What was opened, the last one is shown; going back returns to the one before. */
    let views = $state<View[]>([])
    let loading = $state(false)
    let adding = $state(false)

    const view = $derived(views.at(-1))
    const base = $derived(resolve("/s/[id]", { id: sessionId }))
    const list = (items: string[]) =>
        new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(items)

    /** Fetches JSON from an endpoint of the session; shows the error and returns null on failure. */
    async function get<T>(path: string): Promise<T | null> {
        loading = true
        try {
            const response = await fetch(`${base}/${path}`)
            if (!response.ok) {
                toast.error(await errorMessage(response))
                return null
            }
            return (await response.json()) as T
        } catch {
            toast.error(m.action_failed())
            return null
        } finally {
            loading = false
        }
    }

    async function search(event: SubmitEvent) {
        event.preventDefault()
        const text = query.trim()
        if (!text) return
        const ids = parseTrackIds(text)
        if (ids.length > 0) {
            const tracks = await get<TrackView[]>(`tracks?ids=${ids.slice(0, LINKS_MAX).join(",")}`)
            if (tracks)
                views = [{ kind: "links", tracks, dropped: Math.max(0, ids.length - LINKS_MAX) }]
            return
        }
        const albumId = parseAlbumId(text)
        if (albumId) {
            await openAlbum(albumId, true)
            return
        }
        if (text.length > QUERY_MAX_LENGTH) {
            toast.error(m.search_too_long({ max: QUERY_MAX_LENGTH }))
            return
        }
        const result = await get<SearchResult>(`search?q=${encodeURIComponent(text)}&type=track`)
        if (result)
            views = [{ kind: "search", query: text, tab: "track", found: { track: result.tracks } }]
    }

    const LISTS = { track: "tracks", artist: "artists", album: "albums" } as const

    /** Shows a tab of the search; its results are fetched the first time it is opened. */
    async function openTab(current: Extract<View, { kind: "search" }>, tab: SearchType) {
        current.tab = tab
        if (current.found[tab]) return
        const result = await get<SearchResult>(
            `search?q=${encodeURIComponent(current.query)}&type=${tab}`,
        )
        if (result) current.found = { ...current.found, [tab]: result[LISTS[tab]] }
    }

    /** Opens an album on top of what is shown, or instead of it (`replace`, for a pasted link). */
    async function openAlbum(id: string, replace = false) {
        const found = await get<{ album: AlbumView; tracks: TrackView[] }>(
            `albums/${encodeURIComponent(id)}`,
        )
        if (found) views = [...(replace ? [] : views), { kind: "album", ...found }]
    }

    /** Opens an artist on top of what is shown, or instead of it (`replace`). */
    async function openArtist(id: string, name: string, replace = false) {
        const page = await get<{ tracks: TrackView[]; albums: AlbumView[] }>(
            `artists/${encodeURIComponent(id)}?name=${encodeURIComponent(name)}`,
        )
        if (page) views = [...(replace ? [] : views), { kind: "artist", id, name, ...page }]
    }

    // A link to an artist or album lands here showing it, instead of whatever was shown before
    // (once per target: live updates hand over a new but equal one)
    const openKey = $derived(open ? JSON.stringify(open) : "")
    $effect(() => {
        if (!openKey) return
        untrack(() => {
            const target = open
            if (!target) return
            if (target.kind === "album") openAlbum(target.id, true)
            else openArtist(target.id, target.name, true)
        })
    })

    async function addAll(tracks: TrackView[]) {
        adding = true
        await runAction(
            "pool",
            { track: tracks.map((track) => track.id) },
            m.pool_added({ count: tracks.length }),
            { path: base },
        )
        adding = false
    }

    const row =
        "flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
</script>

{#snippet tracks(items: TrackView[], onlyArtist = false)}
    <ul class="flex flex-col gap-2">
        {#each items as track (track.id)}
            <li>
                <TrackCard
                    {track}
                    showAlbum={!onlyArtist}
                    onArtist={openArtist}
                    onAlbum={onlyArtist ? undefined : (id) => openAlbum(id)}
                >
                    {#snippet actions()}
                        {@render trackActions(track)}
                    {/snippet}
                </TrackCard>
            </li>
        {/each}
    </ul>
{/snippet}

{#snippet albums(items: AlbumView[], showArtists: boolean, showType = false)}
    <ul class="flex flex-col gap-1">
        {#each items as album (album.id)}
            <li class="flex items-center gap-3">
                <button
                    type="button"
                    class={row}
                    disabled={loading}
                    onclick={() => openAlbum(album.id)}
                >
                    <span
                        class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-[4px] bg-muted lg:rounded-[8px] text-muted-foreground"
                    >
                        {#if album.coverUrl}
                            <img
                                src={album.coverUrl}
                                alt=""
                                class="size-full object-contain"
                                loading="lazy"
                            />
                        {:else}
                            <DiscIcon class="size-5" />
                        {/if}
                    </span>
                    <span class="grid min-w-0 flex-1 gap-0.5">
                        <span class="break-words font-medium">{album.name}</span>
                        <span class="break-words text-sm text-muted-foreground">
                            {[
                                showArtists ? list(album.artists) : "",
                                album.year ?? "",
                                showType
                                    ? album.type === "single"
                                        ? m.album_type_single()
                                        : m.album_type_album()
                                    : "",
                            ]
                                .filter(Boolean)
                                .join(" · ")}
                        </span>
                    </span>
                    <ChevronRightIcon class="size-4 shrink-0 text-muted-foreground" />
                </button>
                <SpotifyLink href={album.spotifyUrl} title={album.name} />
                {@render albumButton(album)}
            </li>
        {/each}
    </ul>
{/snippet}

{#snippet albumButton(album: AlbumView, withText = false)}
    <AlbumPoolButton
        id={album.id}
        name={album.name}
        inPool={poolAlbums.get(album.id) ?? []}
        {canPool}
        path={base}
        {withText}
    />
{/snippet}

{#snippet addAllButton(items: TrackView[])}
    <Tooltip.Root disabled={canPool}>
        <Tooltip.Trigger
            variant="outline"
            class="h-11 sm:h-8"
            disabled={adding || !canPool}
            focusableWhenDisabled={!canPool}
            ondisabledpress={() => toast.info(m.pool_unavailable())}
            onclick={() => addAll(items)}
        >
            <ListPlusIcon data-icon="inline-start" />
            {m.pool_add_all({ count: items.length })}
        </Tooltip.Trigger>
        <Tooltip.Content>{m.pool_unavailable()}</Tooltip.Content>
    </Tooltip.Root>
{/snippet}

{#snippet skeleton()}
    {#each { length: 4 }, i (i)}
        <div class="flex items-center gap-3">
            <Skeleton class="size-12" />
            <div class="grid flex-1 gap-1.5">
                <Skeleton class="h-4 w-2/3" />
                <Skeleton class="h-3 w-1/3" />
            </div>
        </div>
    {/each}
{/snippet}

{#snippet artistRows(items: ArtistView[])}
    <ul class="flex flex-col gap-1">
        {#each items as artist (artist.id)}
            <li class="flex items-center gap-3">
                <button
                    type="button"
                    class={row}
                    disabled={loading}
                    onclick={() => openArtist(artist.id, artist.name)}
                >
                    <span
                        class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-[4px] bg-muted lg:rounded-[8px] text-muted-foreground"
                    >
                        {#if artist.imageUrl}
                            <img
                                src={artist.imageUrl}
                                alt=""
                                class="size-full object-contain"
                                loading="lazy"
                            />
                        {:else}
                            <MicVocalIcon class="size-5" />
                        {/if}
                    </span>
                    <span class="min-w-0 flex-1 break-words font-medium">{artist.name}</span>
                    <ChevronRightIcon class="size-4 shrink-0 text-muted-foreground" />
                </button>
                <SpotifyLink href={artist.spotifyUrl} title={artist.name} />
            </li>
        {/each}
    </ul>
{/snippet}

{#snippet heading(text: string)}
    <h3 class="text-sm font-medium text-muted-foreground">{text}</h3>
{/snippet}

<div class="flex flex-col gap-4">
    <form class="flex flex-col gap-2" role="search" onsubmit={search}>
        <div class="flex gap-2">
            <Input
                type="search"
                bind:value={query}
                enterkeyhint="search"
                autocomplete="off"
                placeholder={m.search_placeholder()}
                aria-label={m.search_label()}
                class="h-11 sm:h-8"
            />
            <Button
                type="submit"
                class="h-11 shrink-0 sm:h-8"
                disabled={loading || !query.trim()}
                aria-label={m.search_label()}
            >
                <SearchIcon />
                <span class="hidden sm:inline">{m.search()}</span>
            </Button>
        </div>
        <p class="text-sm text-muted-foreground">{m.search_hint()}</p>
    </form>

    {#if views.length > 1}
        <Button
            variant="ghost"
            class="h-11 self-start sm:h-8"
            disabled={loading}
            onclick={() => (views = views.slice(0, -1))}
        >
            <ArrowLeftIcon data-icon="inline-start" />
            {m.back()}
        </Button>
    {/if}

    <div class={cn("flex flex-col gap-5", loading && "opacity-60")} aria-busy={loading}>
        {#if loading && !view}
            {@render skeleton()}
        {:else if view?.kind === "search"}
            {@const search = view}
            <Tabs.Root
                value={search.tab}
                onValueChange={(next) => next && openTab(search, next as SearchType)}
                class="gap-4"
            >
                <Tabs.List
                    aria-label={m.search_results_label()}
                    class="w-full group-data-horizontal/tabs:h-11 sm:group-data-horizontal/tabs:h-8"
                >
                    <Tabs.Tab value="track">{m.search_tracks()}</Tabs.Tab>
                    <Tabs.Tab value="artist">{m.search_artists()}</Tabs.Tab>
                    <Tabs.Tab value="album">{m.search_albums()}</Tabs.Tab>
                </Tabs.List>
                {#each ["track", "artist", "album"] as const as type (type)}
                    <Tabs.Panel value={type} class="flex flex-col gap-2">
                        {@const items = search.found[type]}
                        {#if !items}
                            {@render skeleton()}
                        {:else if items.length === 0}
                            <p class="text-sm text-muted-foreground">{m.search_nothing()}</p>
                        {:else if type === "track"}
                            {@render tracks(search.found.track ?? [])}
                        {:else if type === "artist"}
                            {@render artistRows(search.found.artist ?? [])}
                        {:else}
                            {@render albums(search.found.album ?? [], true)}
                        {/if}
                    </Tabs.Panel>
                {/each}
            </Tabs.Root>
        {:else if view?.kind === "links"}
            <section class="flex flex-col gap-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    {@render heading(m.links_found({ count: view.tracks.length }))}
                    {#if view.tracks.length > 1}
                        {@render addAllButton(view.tracks)}
                    {/if}
                </div>
                {#if view.dropped > 0}
                    <p class="text-sm text-muted-foreground">
                        {m.links_dropped({ count: view.dropped, max: LINKS_MAX })}
                    </p>
                {/if}
                {#if view.tracks.length === 0}
                    <p class="text-sm text-muted-foreground">{m.search_nothing()}</p>
                {/if}
                {@render tracks(view.tracks)}
            </section>
        {:else if view?.kind === "album"}
            <section class="flex flex-col gap-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="grid min-w-0 flex-1 gap-0.5">
                        <h3 class="font-semibold break-words">{view.album.name}</h3>
                        <p class="text-sm break-words text-muted-foreground">
                            {[list(view.album.artists), view.album.year ?? ""]
                                .filter(Boolean)
                                .join(" · ")}
                        </p>
                    </div>
                    <div class="flex items-center gap-3">
                        <SpotifyLink href={view.album.spotifyUrl} title={view.album.name} />
                        <!-- An album of one track goes into the pool as that track, by its own button -->
                        {#if view.tracks.length > 1}
                            {@render albumButton(view.album, true)}
                        {/if}
                    </div>
                </div>
                {@render tracks(view.tracks, true)}
            </section>
        {:else if view?.kind === "artist"}
            {@const artist = view}
            <section class="flex flex-col gap-3">
                <div class="flex items-center justify-between gap-3">
                    <h3 class="font-semibold break-words">{artist.name}</h3>
                    <SpotifyLink href={spotifyUrl("artist", artist.id)} title={artist.name} />
                </div>
                <div class="flex flex-col gap-2">
                    {@render heading(m.artist_popular())}
                    {#if artist.tracks.length === 0}
                        <p class="text-sm text-muted-foreground">{m.search_nothing()}</p>
                    {/if}
                    {@render tracks(artist.tracks)}
                </div>
                <div class="flex flex-col gap-2">
                    {@render heading(m.artist_albums())}
                    {#if artist.albums.length === 0}
                        <p class="text-sm text-muted-foreground">{m.search_nothing()}</p>
                    {/if}
                    {@render albums(artist.albums, false, true)}
                </div>
            </section>
        {/if}
    </div>
</div>
