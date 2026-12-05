<script lang="ts">
    import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left"
    import { resolve } from "$app/paths"
    import CatalogSearch from "#lib/components/catalog-search.svelte"
    import SessionTrackActions from "#lib/components/session-track-actions.svelte"
    import { Button } from "#lib/components/ui/button/index.js"
    import { keepLive, trackStates } from "#lib/live.svelte.ts"
    import { m } from "#lib/paraglide/messages.js"
    import type { TrackView } from "#lib/server/catalog.ts"
    import type { PageProps } from "./$types"

    let { data }: PageProps = $props()

    const states = trackStates(() => ({
        mode: data.session.mode,
        repeats: data.session.repeats,
        wishes: data.wishes,
        pool: data.pool,
    }))

    keepLive(
        () => data.session.id,
        () => true,
    )
</script>

{#snippet trackActions(track: TrackView)}
    <SessionTrackActions {track} sessionId={data.session.id} {states} />
{/snippet}

<svelte:head>
    <title>{m.music_find()} · {m.app_name()}</title>
    <meta name="robots" content="noindex" />
</svelte:head>

<div class="mx-auto flex max-w-2xl flex-col gap-4 sm:gap-6">
    <div class="flex items-center">
        <Button
            variant="ghost"
            href={resolve("/s/[id]", { id: data.session.id })}
            class="h-11 sm:h-8"
        >
            <ArrowLeftIcon data-icon="inline-start" />
            {m.music_back()}
        </Button>
    </div>
    <h1 class="text-2xl font-semibold tracking-tight">{m.music_find()}</h1>
    <CatalogSearch
        sessionId={data.session.id}
        {trackActions}
        canPool={states.canPool}
        poolAlbums={states.poolAlbums}
    />
</div>
