<script lang="ts">
    import { page } from "$app/state"
    import BackToSession from "#lib/components/back-to-session.svelte"
    import CatalogSearch from "#lib/components/catalog-search.svelte"
    import SessionTrackActions from "#lib/components/session-track-actions.svelte"
    import { keepLive, trackStates } from "#lib/live.svelte.ts"
    import { QUERY_MAX_LENGTH } from "#lib/limits.ts"
    import { m } from "#lib/paraglide/messages.js"
    import { isSpotifyIdText } from "#lib/spotify-links.ts"
    import type { TrackView } from "#lib/server/catalog.ts"
    import type { PageProps } from "./$types"

    let { data }: PageProps = $props()

    const states = trackStates(() => ({
        mode: data.session.mode,
        repeats: data.session.repeats,
        wishes: data.wishes,
        pool: data.pool,
    }))

    /**
     * What a link from the session page asks to show: `?artist=<id>&name=<name>` or `?album=<id>`.
     * Anyone can send such a link, so only real IDs and names the artist page takes count.
     */
    const open = $derived.by(() => {
        const params = page.url.searchParams
        const album = params.get("album")
        if (album && isSpotifyIdText(album)) return { kind: "album" as const, id: album }
        const artist = params.get("artist")
        const name = params.get("name")?.trim()
        return artist && isSpotifyIdText(artist) && name && name.length <= QUERY_MAX_LENGTH
            ? { kind: "artist" as const, id: artist, name }
            : null
    })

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
    <BackToSession session={data.session} />
    <h1 class="text-2xl font-semibold tracking-tight">{m.music_find()}</h1>
    <CatalogSearch
        sessionId={data.session.id}
        {trackActions}
        canPool={states.canPool}
        poolAlbums={states.poolAlbums}
        {open}
    />
</div>
