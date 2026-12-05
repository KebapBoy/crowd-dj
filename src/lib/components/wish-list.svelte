<script lang="ts">
    import type { Snippet } from "svelte"
    import TrackCard from "#lib/components/track-card.svelte"
    import type { TrackView } from "#lib/server/catalog.ts"
    import type { WishView } from "#lib/server/wishes.ts"

    /**
     * A participant's open wishes in a session, oldest first: the order they play in. Each has the
     * buttons of a track, so a wish is taken back where it is shown. Artists and albums link to the
     * session's music page.
     */
    let {
        wishes,
        trackActions,
        sessionId,
    }: {
        wishes: WishView[]
        /** The buttons for each track. */
        trackActions: Snippet<[TrackView]>
        sessionId: string
    } = $props()
</script>

<ol class="flex flex-col gap-2">
    {#each wishes as wish (wish.id)}
        <li>
            <TrackCard track={wish.track} showAlbum browseIn={sessionId}>
                {#snippet actions()}
                    {@render trackActions(wish.track)}
                {/snippet}
            </TrackCard>
        </li>
    {/each}
</ol>
