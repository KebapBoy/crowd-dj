<script lang="ts">
    import type { Snippet } from "svelte"
    import ChevronDownIcon from "@lucide/svelte/icons/chevron-down"
    import DiscIcon from "@lucide/svelte/icons/disc-3"
    import ListMusicIcon from "@lucide/svelte/icons/list-music"
    import SpotifyLink from "#lib/components/spotify-link.svelte"
    import TrackCard from "#lib/components/track-card.svelte"
    import { Button } from "#lib/components/ui/button/index.js"
    import * as Collapsible from "#lib/components/ui/collapsible/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import { getLocale } from "#lib/paraglide/runtime.js"
    import { groupPool, type PoolAlbum, type PoolPlaylist } from "#lib/pool-groups.ts"
    import type { TrackView } from "#lib/server/catalog.ts"
    import type { PlaylistView } from "#lib/server/playlists.ts"
    import type { PoolEntry } from "#lib/server/pools.ts"

    /**
     * A participant's pool, newest first. An album added as a whole is one entry that opens to its
     * tracks, and so are the tracks of the linked playlist, which are not taken out here but in
     * Spotify.
     */
    let {
        pool,
        playlist = null,
        trackActions,
        playlistTrackActions,
        albumActions,
        browseIn,
    }: {
        pool: PoolEntry[]
        /** The linked playlist, whose tracks in the pool are shown as one entry. */
        playlist?: PlaylistView | null
        /** The buttons for each track. */
        trackActions: Snippet<[TrackView]>
        /** The buttons for a track of the playlist, which cannot be taken out of the pool here. */
        playlistTrackActions?: Snippet<[TrackView]>
        /** The buttons for an album entry, for the tracks it shows. */
        albumActions: Snippet<[PoolAlbum]>
        /** A session's ID: artists and albums link to its music page. */
        browseIn?: string
    } = $props()

    const items = $derived(groupPool(pool, playlist))
    const list = (items: string[]) =>
        new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(items)
</script>

{#snippet trackEntry(entry: PoolEntry, inAlbum = false, inPlaylist = false)}
    <!-- The album is worth showing where it links somewhere, except under its own entry -->
    <TrackCard track={entry.track} showAlbum={!!browseIn && !inAlbum} {browseIn}>
        {#snippet actions()}
            {@const actionsOf = inPlaylist ? playlistTrackActions : trackActions}
            {#if actionsOf}
                {@render actionsOf(entry.track)}
            {/if}
        {/snippet}
    </TrackCard>
{/snippet}

{#snippet playlistEntry(group: PoolPlaylist)}
    {@const name = group.name ?? m.playlist_fallback_name()}
    <Collapsible.Root>
        <div class="flex min-w-0 items-center gap-3">
            <Collapsible.Trigger
                class="h-auto min-h-14 min-w-0 flex-1 justify-start gap-3 p-1 text-left font-normal whitespace-normal"
            >
                <span
                    class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-[4px] bg-muted text-muted-foreground lg:rounded-[8px]"
                >
                    {#if group.coverUrl}
                        <img
                            src={group.coverUrl}
                            alt=""
                            class="size-full object-contain"
                            loading="lazy"
                        />
                    {:else}
                        <ListMusicIcon class="size-5" />
                    {/if}
                </span>
                <span class="grid min-w-0 flex-1 gap-0.5">
                    <span class="font-medium break-words">{name}</span>
                    <span class="text-sm break-words text-muted-foreground">
                        {m.pool_playlist()} · {m.pool_album_tracks({ count: group.entries.length })}
                    </span>
                </span>
                <ChevronDownIcon
                    class="size-4 shrink-0 text-muted-foreground transition-transform group-data-open/collapsible:rotate-180 motion-reduce:transition-none"
                />
            </Collapsible.Trigger>
            <SpotifyLink href={group.spotifyUrl} title={name} />
        </div>
        <Collapsible.Panel>
            <div class="mt-2 ml-3 flex flex-col gap-2 border-l pl-3">
                <p class="text-sm text-muted-foreground">{m.pool_playlist_hint()}</p>
                <Button
                    href={group.spotifyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="link"
                    class="h-auto w-fit p-0 text-sm text-foreground"
                >
                    {m.pool_playlist_open()}
                </Button>
                <ul class="flex flex-col gap-2">
                    {#each group.entries as entry (entry.track.id)}
                        <li>{@render trackEntry(entry, false, true)}</li>
                    {/each}
                </ul>
            </div>
        </Collapsible.Panel>
    </Collapsible.Root>
{/snippet}

{#snippet albumEntry(album: PoolAlbum)}
    <Collapsible.Root>
        <div class="flex min-w-0 items-center gap-3">
            <Collapsible.Trigger
                class="h-auto min-h-14 min-w-0 flex-1 justify-start gap-3 p-1 text-left font-normal whitespace-normal"
            >
                <span
                    class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-[4px] bg-muted text-muted-foreground lg:rounded-[8px]"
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
                    <span class="font-medium break-words">{album.name}</span>
                    <span class="text-sm break-words text-muted-foreground">
                        {album.artists.length > 0 ? list(album.artists) : m.pool_album_various()}
                        · {m.pool_album_tracks({ count: album.entries.length })}
                    </span>
                </span>
                <ChevronDownIcon
                    class="size-4 shrink-0 text-muted-foreground transition-transform group-data-open/collapsible:rotate-180 motion-reduce:transition-none"
                />
            </Collapsible.Trigger>
            <SpotifyLink href={album.spotifyUrl} title={album.name} />
            {@render albumActions(album)}
        </div>
        <Collapsible.Panel>
            <ul class="mt-2 ml-3 flex flex-col gap-2 border-l pl-3">
                {#each album.entries as entry (entry.track.id)}
                    <li>{@render trackEntry(entry, true)}</li>
                {/each}
            </ul>
        </Collapsible.Panel>
    </Collapsible.Root>
{/snippet}

<div class="flex flex-col gap-4">
    {#if pool.length === 0}
        <p class="text-sm text-muted-foreground">{m.pool_empty()}</p>
    {:else}
        <ul class="flex flex-col gap-2">
            {#each items as item (item.kind === "album" ? `album:${item.album.id}` : item.kind === "playlist" ? `playlist:${item.playlist.id}` : item.entry.track.id)}
                <li>
                    {#if item.kind === "album"}
                        {@render albumEntry(item.album)}
                    {:else if item.kind === "playlist"}
                        {@render playlistEntry(item.playlist)}
                    {:else}
                        {@render trackEntry(item.entry)}
                    {/if}
                </li>
            {/each}
        </ul>
    {/if}
</div>
