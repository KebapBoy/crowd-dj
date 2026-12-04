<script lang="ts" module>
    /** What the Developer Policy (II.5) asks to show with anything that plays. */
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
    import ExternalLinkIcon from "@lucide/svelte/icons/external-link"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import { getLocale } from "#lib/paraglide/runtime.js"
    import { cn } from "#lib/utils.ts"

    let {
        track,
        size = "default",
        class: className,
        showAlbum = false,
        spotifyLink = true,
        onArtist,
        onAlbum,
        actions,
        note,
    }: {
        track: TrackInfo
        /** `lg` for the track that is playing, `default` for lists. */
        size?: "default" | "lg"
        class?: string
        /** Shows the album after the artists. */
        showAlbum?: boolean
        /** Off where the card only says what plays. */
        spotifyLink?: boolean
        /** Makes each artist whose ID is known a button that calls this. */
        onArtist?: (id: string, name: string) => void
        /** Makes the album a button that calls this, when its ID is known. */
        onAlbum?: (id: string, name: string) => void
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

<div class={cn("flex min-w-0 items-center gap-3", size === "lg" && "gap-4", className)}>
    <div
        class={cn(
            "grid shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground",
            size === "lg" ? "size-24 sm:size-32" : "size-12",
        )}
    >
        {#if track.coverUrl}
            <img
                src={track.coverUrl}
                alt={m.track_cover({ album: track.album })}
                class="size-full object-cover"
                loading="lazy"
            />
        {:else}
            <DiscIcon class={size === "lg" ? "size-10" : "size-5"} aria-hidden="true" />
        {/if}
    </div>
    <div class="grid min-w-0 flex-1 gap-0.5">
        <p class={cn("truncate font-medium", size === "lg" && "text-lg")}>{track.title}</p>
        <p class="truncate text-sm text-muted-foreground">
            {#each artistParts as part, i (i)}
                {@const id = part.index >= 0 ? track.artistIds?.[part.index] : undefined}
                {#if onArtist && id}
                    <button type="button" class={link} onclick={() => onArtist(id, part.text)}>
                        {part.text}
                    </button>
                {:else}
                    {part.text}
                {/if}
            {/each}
            {#if showAlbum && track.album}
                ·
                {#if onAlbum && track.albumId}
                    {@const albumId = track.albumId}
                    <button
                        type="button"
                        class={link}
                        onclick={() => onAlbum(albumId, track.album)}
                    >
                        {track.album}
                    </button>
                {:else}
                    {track.album}
                {/if}
            {/if}
        </p>
        {#if size === "lg" && !showAlbum}
            <p class="truncate text-sm text-muted-foreground">{track.album}</p>
        {/if}
        {@render note?.()}
    </div>
    {#if spotifyLink}
        <Button
            href={track.spotifyUrl}
            target="_blank"
            rel="noopener noreferrer"
            variant="ghost"
            size="icon"
            class="size-11 shrink-0 sm:size-9"
            aria-label={m.track_open_spotify({ title: track.title })}
            title={m.track_open_spotify({ title: track.title })}
        >
            <ExternalLinkIcon />
        </Button>
    {/if}
    {@render actions?.()}
</div>
