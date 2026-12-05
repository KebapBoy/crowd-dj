<script lang="ts">
    import type { Snippet } from "svelte"
    import ChevronDownIcon from "@lucide/svelte/icons/chevron-down"
    import DiscIcon from "@lucide/svelte/icons/disc-3"
    import InboxIcon from "@lucide/svelte/icons/inbox"
    import SpotifyLink from "#lib/components/spotify-link.svelte"
    import TrackCard from "#lib/components/track-card.svelte"
    import * as Collapsible from "#lib/components/ui/collapsible/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import { getLocale } from "#lib/paraglide/runtime.js"
    import { groupPool, type PoolAlbum, type PoolItem } from "#lib/pool-groups.ts"
    import type { TrackView } from "#lib/server/catalog.ts"
    import type { PoolEntry } from "#lib/server/pools.ts"

    /**
     * A participant's pool, newest first; beyond a session's limit the older tracks do not count.
     * An album added as a whole is one entry that opens to its tracks; where the limit cuts through
     * it, each part shows its own tracks. Tracks that came from an inbox playlist are marked, and
     * the ones the person added to an inbox that are not in the pool yet follow at the end.
     */
    let {
        pool,
        waiting = [],
        limit = null,
        trackActions,
        albumActions,
        browseIn,
    }: {
        pool: PoolEntry[]
        /** Tracks the person added to an inbox that are not in the pool yet. */
        waiting?: TrackView[]
        /** The session's pool limit, if any. */
        limit?: number | null
        /** The buttons for each track. */
        trackActions: Snippet<[TrackView]>
        /** The buttons for an album entry, for the tracks it shows. */
        albumActions: Snippet<[PoolAlbum]>
        /** A session's ID: artists and albums link to its music page. */
        browseIn?: string
    } = $props()

    const groups = $derived(groupPool(pool, limit))
    const list = (items: string[]) =>
        new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(items)
</script>

{#snippet inboxNote()}
    <p class="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
        <InboxIcon class="size-3.5 shrink-0" aria-hidden="true" />
        <span class="truncate">{m.pool_in_inbox()}</span>
    </p>
{/snippet}

{#snippet trackEntry(entry: PoolEntry, inAlbum = false)}
    <!-- The album is worth showing where it links somewhere, except under its own entry -->
    <TrackCard
        track={entry.track}
        note={entry.inInbox ? inboxNote : undefined}
        showAlbum={!!browseIn && !inAlbum}
        {browseIn}
    >
        {#snippet actions()}
            {@render trackActions(entry.track)}
        {/snippet}
    </TrackCard>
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

{#snippet entries(items: PoolItem[])}
    <ul class="flex flex-col gap-2">
        {#each items as item (item.kind === "album" ? `album:${item.album.id}` : item.entry.track.id)}
            <li>
                {#if item.kind === "album"}
                    {@render albumEntry(item.album)}
                {:else}
                    {@render trackEntry(item.entry)}
                {/if}
            </li>
        {/each}
    </ul>
{/snippet}

<div class="flex flex-col gap-4">
    {#if pool.length === 0}
        <p class="text-sm text-muted-foreground">{m.pool_empty()}</p>
    {:else}
        {@render entries(groups.counted)}
        {#if groups.rest.length > 0}
            <section class="flex flex-col gap-2">
                <h3 class="text-sm font-medium text-muted-foreground">
                    {m.pool_not_counted({ count: limit ?? 0 })}
                </h3>
                <div class="opacity-60">{@render entries(groups.rest)}</div>
            </section>
        {/if}
    {/if}
    {#if waiting.length > 0}
        <section class="flex flex-col gap-2">
            <h3 class="flex items-center gap-1.5 text-sm font-medium">
                <InboxIcon class="size-4 shrink-0" aria-hidden="true" />
                {m.pool_waiting({ count: waiting.length })}
            </h3>
            <p class="text-sm text-muted-foreground">{m.pool_waiting_hint()}</p>
            <ul class="flex flex-col gap-2">
                {#each waiting as track (track.id)}
                    <li><TrackCard {track} showAlbum={!!browseIn} {browseIn} /></li>
                {/each}
            </ul>
        </section>
    {/if}
</div>
