<script lang="ts">
    import { resolve } from "$app/paths"
    import SpotifyIcon from "#lib/components/spotify-icon.svelte"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"

    /**
     * The host's inbox playlist that people can add to in the Spotify app, and whether what the
     * visitor adds there reaches their pool.
     */
    let {
        url,
        linked,
    }: {
        /** The invitation to collaborate on the inbox. */
        url: string
        /** Whether the visitor's profile is linked to their Spotify user. */
        linked: boolean
    } = $props()
</script>

<div class="flex flex-col gap-3 rounded-lg border p-3">
    <p class="text-sm">{m.inbox_participant_intro()}</p>
    <Button
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        variant="outline"
        class="h-11 w-full gap-3 px-3 has-data-[icon=inline-start]:pl-3 sm:w-fit"
    >
        <SpotifyIcon data-icon="inline-start" />
        {m.inbox_open_invite()}
    </Button>
    {#if !linked}
        <p class="text-sm text-muted-foreground">
            {m.inbox_link_profile_before()}
            <a href={resolve("/profile")} class="underline underline-offset-4">
                {m.inbox_link_profile_link()}</a
            >{m.inbox_link_profile_after()}
        </p>
    {/if}
</div>
