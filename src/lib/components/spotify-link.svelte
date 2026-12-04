<script lang="ts">
    import SpotifyIcon from "#lib/components/spotify-icon.svelte"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"

    /**
     * The link back to Spotify that goes with everything shown from there (a track, an album, an
     * artist), as Spotify's icon. Its size keeps the clear space around the icon.
     */
    let {
        href,
        title,
    }: {
        href: string
        /** What it opens, for its name. */
        title: string
    } = $props()
</script>

<Button
    {href}
    target="_blank"
    rel="noopener noreferrer"
    variant="ghost"
    size="icon"
    class="size-11 shrink-0"
    aria-label={m.track_open_spotify({ title })}
    title={m.track_open_spotify({ title })}
>
    <SpotifyIcon />
</Button>
