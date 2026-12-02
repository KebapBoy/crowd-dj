<script lang="ts">
    import type { Snippet } from "svelte"
    import InboxIcon from "@lucide/svelte/icons/inbox"
    import TrackCard from "#lib/components/track-card.svelte"
    import { m } from "#lib/paraglide/messages.js"
    import type { TrackView } from "#lib/server/catalog.ts"
    import type { PoolEntry } from "#lib/server/pools.ts"

    /**
     * A participant's pool, newest first; beyond a session's limit the older tracks do not count.
     * Tracks that came from an inbox playlist are marked, and the ones the person added to an inbox
     * that are not in the pool yet follow at the end.
     */
    let {
        pool,
        waiting = [],
        limit = null,
        trackActions,
    }: {
        pool: PoolEntry[]
        /** Tracks the person added to an inbox that are not in the pool yet. */
        waiting?: TrackView[]
        /** The session's pool limit, if any. */
        limit?: number | null
        /** The buttons for each track. */
        trackActions: Snippet<[TrackView]>
    } = $props()

    const counted = $derived(limit === null ? pool : pool.slice(0, limit))
    const rest = $derived(limit === null ? [] : pool.slice(limit))
</script>

{#snippet inboxNote()}
    <p class="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
        <InboxIcon class="size-3.5 shrink-0" aria-hidden="true" />
        <span class="truncate">{m.pool_in_inbox()}</span>
    </p>
{/snippet}

{#snippet entries(items: PoolEntry[])}
    <ul class="flex flex-col gap-2">
        {#each items as entry (entry.track.id)}
            <li>
                <TrackCard track={entry.track} note={entry.inInbox ? inboxNote : undefined}>
                    {#snippet actions()}
                        {@render trackActions(entry.track)}
                    {/snippet}
                </TrackCard>
            </li>
        {/each}
    </ul>
{/snippet}

<div class="flex flex-col gap-4">
    {#if pool.length === 0}
        <p class="text-sm text-muted-foreground">{m.pool_empty()}</p>
    {:else}
        {@render entries(counted)}
        {#if rest.length > 0}
            <section class="flex flex-col gap-2">
                <h3 class="text-sm font-medium text-muted-foreground">
                    {m.pool_not_counted({ count: limit ?? 0 })}
                </h3>
                <div class="opacity-60">{@render entries(rest)}</div>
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
                    <li><TrackCard {track} /></li>
                {/each}
            </ul>
        </section>
    {/if}
</div>
