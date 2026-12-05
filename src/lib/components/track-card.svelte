<script lang="ts" module>
    /** What the Developer Policy asks to show with a track: these and a link back to Spotify. */
    export interface TrackInfo {
        title: string
        artists: string[]
        album: string
        /** Spotify's ID of the album, when known; makes the album name clickable. */
        albumId?: string | null
        /** Spotify's IDs of the artists in the order of `artists`, when known. */
        artistIds?: string[]
        /** Cover art from Spotify; a placeholder stands in while it is missing. */
        coverUrl: string | null
        /** Link back to the track in Spotify. */
        spotifyUrl: string
    }
</script>

<script lang="ts">
    import type { Snippet } from "svelte"
    import DiscIcon from "@lucide/svelte/icons/disc-3"
    import { resolve } from "$app/paths"
    import SpotifyLink from "#lib/components/spotify-link.svelte"
    import { m } from "#lib/paraglide/messages.js"
    import { getLocale } from "#lib/paraglide/runtime.js"
    import { cn } from "#lib/utils.ts"

    let {
        track,
        size = "default",
        class: className,
        showAlbum = false,
        onArtist,
        onAlbum,
        browseIn,
        actions,
        note,
    }: {
        track: TrackInfo
        /** `lg` for the track that is playing, `default` for lists. */
        size?: "default" | "lg"
        class?: string
        /** Shows the album after the artists. */
        showAlbum?: boolean
        /** Makes each artist whose ID is known a button that calls this. */
        onArtist?: (id: string, name: string) => void
        /** Makes the album a button that calls this, when its ID is known. */
        onAlbum?: (id: string, name: string) => void
        /**
         * A session's ID: makes each artist and the album whose ID is known a link to that
         * artist or album in the session's music page (instead of `onArtist` and `onAlbum`).
         */
        browseIn?: string
        /** Buttons for the track, shown after the link to Spotify. */
        actions?: Snippet
        /** A short line under the artists, e.g. where the track came from. */
        note?: Snippet
    } = $props()

    /** The artists joined as the language does it ("A, B and C"); `index` is set for the names. */
    const artistParts = $derived.by(() => {
        let index = 0
        return new Intl.ListFormat(getLocale(), { type: "conjunction" })
            .formatToParts(track.artists)
            .map((part) => ({
                text: part.value,
                index: part.type === "element" ? index++ : -1,
            }))
    })

    const link =
        "inline rounded-sm py-1.5 underline-offset-2 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
</script>

{#snippet album()}
    {#if browseIn && track.albumId}
        <a
            href={resolve(`/s/[id]/music?${new URLSearchParams({ album: track.albumId })}`, {
                id: browseIn,
            })}
            class={link}
        >
            {track.album}
        </a>
    {:else if onAlbum && track.albumId}
        {@const albumId = track.albumId}
        <button type="button" class={link} onclick={() => onAlbum(albumId, track.album)}>
            {track.album}
        </button>
    {:else}
        {track.album}
    {/if}
{/snippet}

<div class={cn("flex min-w-0 items-center gap-3", size === "lg" && "gap-4", className)}>
    <div
        class={cn(
            "grid shrink-0 place-items-center overflow-hidden rounded-[4px] bg-muted text-muted-foreground lg:rounded-[8px]",
            size === "lg" ? "size-24 sm:size-32" : "size-12",
        )}
    >
        {#if track.coverUrl}
            <img
                src={track.coverUrl}
                alt={m.track_cover({ album: track.album })}
                class="size-full object-contain"
                loading="lazy"
            />
        {:else}
            <DiscIcon class={size === "lg" ? "size-10" : "size-5"} aria-hidden="true" />
        {/if}
    </div>
    <!-- Not a grid: its column would not get narrower than the longest word -->
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <p class={cn("font-medium break-words", size === "lg" && "text-lg")}>{track.title}</p>
        <p class="text-sm break-words text-muted-foreground">
            {#each artistParts as part, i (i)}
                {@const id = part.index >= 0 ? track.artistIds?.[part.index] : undefined}
                {#if browseIn && id}
                    <a
                        href={resolve(
                            `/s/[id]/music?${new URLSearchParams({ artist: id, name: part.text })}`,
                            { id: browseIn },
                        )}
                        class={link}
                    >
                        {part.text}
                    </a>
                {:else if onArtist && id}
                    <button type="button" class={link} onclick={() => onArtist(id, part.text)}>
                        {part.text}
                    </button>
                {:else}
                    {part.text}
                {/if}
            {/each}
            {#if showAlbum && track.album}
                · {@render album()}
            {/if}
        </p>
        {#if size === "lg" && !showAlbum}
            <p class="text-sm break-words text-muted-foreground">{@render album()}</p>
        {/if}
        {@render note?.()}
    </div>
    <SpotifyLink href={track.spotifyUrl} title={track.title} />
    {@render actions?.()}
</div>
