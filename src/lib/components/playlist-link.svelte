<script lang="ts">
    import ListMusicIcon from "@lucide/svelte/icons/list-music"
    import PencilIcon from "@lucide/svelte/icons/pencil"
    import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert"
    import UnlinkIcon from "@lucide/svelte/icons/unlink"
    import { enhance } from "$app/forms"
    import SpotifyLink from "#lib/components/spotify-link.svelte"
    import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js"
    import { Button } from "#lib/components/ui/button/index.js"
    import { Input } from "#lib/components/ui/input/index.js"
    import { Label } from "#lib/components/ui/label/index.js"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import { getLocale } from "#lib/paraglide/runtime.js"
    import type { PlaylistView } from "#lib/server/playlists.ts"

    /**
     * The public playlist a person links so their pool mirrors it: paste its link, change it or
     * unlink it, and see whether crowd-dj can read it. Posts to the page's `linkPlaylist` and
     * `unlinkPlaylist` actions.
     */
    let { playlist }: { playlist: PlaylistView | null } = $props()

    let changing = $state(false)
    let unlinkOpen = $state(false)
    let busy = $state(false)
    let invalid = $state(false)

    const touch = "h-11 w-full sm:h-8 sm:w-auto"
    const synced = $derived(
        playlist?.syncedAt
            ? m.playlist_status({
                  time: new Intl.DateTimeFormat(getLocale(), {
                      dateStyle: "short",
                      timeStyle: "short",
                  }).format(playlist.syncedAt),
              })
            : m.playlist_status_never(),
    )
</script>

{#snippet linkForm()}
    <form
        method="POST"
        action="?/linkPlaylist"
        class="flex flex-col gap-2"
        use:enhance={() => {
            busy = true
            return async ({ result, update }) => {
                busy = false
                invalid = result.type === "failure" && !!result.data?.playlistInvalid
                if (result.type === "success") {
                    toast.success(m.playlist_linked())
                    changing = false
                } else if (!invalid)
                    toast.error(
                        result.type === "failure" && typeof result.data?.error === "string"
                            ? result.data.error
                            : m.action_failed(),
                    )
                await update({ reset: result.type === "success" })
            }
        }}
    >
        <Label for="playlist-link">{m.playlist_label()}</Label>
        <p class="text-sm text-muted-foreground">{m.playlist_steps()}</p>
        <div class="flex flex-col gap-2 sm:flex-row">
            <Input
                id="playlist-link"
                name="playlist"
                inputmode="url"
                required
                placeholder="https://open.spotify.com/playlist/…"
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? "playlist-link-error" : undefined}
                class="h-11 sm:h-8"
            />
            <Button type="submit" class="h-11 sm:h-8" disabled={busy}>
                {m.playlist_link()}
            </Button>
            {#if changing}
                <Button
                    type="button"
                    variant="outline"
                    class="h-11 sm:h-8"
                    onclick={() => {
                        changing = false
                        invalid = false
                    }}
                >
                    {m.cancel()}
                </Button>
            {/if}
        </div>
        {#if invalid}
            <p id="playlist-link-error" class="text-sm text-destructive">
                {m.playlist_invalid()}
            </p>
        {/if}
    </form>
{/snippet}

<div class="flex flex-col gap-3 rounded-lg border p-3">
    <h3 class="font-medium">{m.playlist_heading()}</h3>
    <p class="text-sm text-muted-foreground">{m.playlist_intro()}</p>
    {#if playlist}
        <div class="flex min-w-0 items-center gap-3">
            <span
                class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-[4px] bg-muted text-muted-foreground lg:rounded-[8px]"
            >
                {#if playlist.coverUrl}
                    <img
                        src={playlist.coverUrl}
                        alt=""
                        class="size-full object-contain"
                        loading="lazy"
                    />
                {:else}
                    <ListMusicIcon class="size-5" />
                {/if}
            </span>
            <span class="min-w-0 flex-1 font-medium break-words">
                {playlist.name ?? m.playlist_fallback_name()}
            </span>
            <SpotifyLink
                href={playlist.spotifyUrl}
                title={playlist.name ?? m.playlist_fallback_name()}
            />
        </div>
        {#if playlist.unreadable}
            <p class="flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
                <TriangleAlertIcon class="mt-0.5 size-4 shrink-0" />
                {m.playlist_unreadable()}
            </p>
        {:else}
            <p class="text-sm text-muted-foreground">{synced}</p>
        {/if}
        {#if changing}
            {@render linkForm()}
        {:else}
            <div class="flex flex-col gap-2 sm:flex-row">
                <Button variant="outline" class={touch} onclick={() => (changing = true)}>
                    <PencilIcon data-icon="inline-start" />
                    {m.playlist_change()}
                </Button>
                <AlertDialog.Root bind:open={unlinkOpen}>
                    <AlertDialog.Trigger variant="outline" class={touch}>
                        <UnlinkIcon data-icon="inline-start" />
                        {m.playlist_unlink()}
                    </AlertDialog.Trigger>
                    <AlertDialog.Content>
                        <AlertDialog.Header>
                            <AlertDialog.Title>{m.playlist_unlink_title()}</AlertDialog.Title>
                            <AlertDialog.Description>
                                {m.playlist_unlink_hint()}
                            </AlertDialog.Description>
                        </AlertDialog.Header>
                        <form
                            method="POST"
                            action="?/unlinkPlaylist"
                            use:enhance={() => {
                                busy = true
                                return async ({ result, update }) => {
                                    busy = false
                                    unlinkOpen = false
                                    if (result.type === "success")
                                        toast.success(m.playlist_unlinked())
                                    else toast.error(m.action_failed())
                                    await update()
                                }
                            }}
                        >
                            <AlertDialog.Footer>
                                <AlertDialog.Cancel type="button" class="h-11 sm:h-8">
                                    {m.cancel()}
                                </AlertDialog.Cancel>
                                <Button
                                    type="submit"
                                    variant="destructive"
                                    class="h-11 sm:h-8"
                                    disabled={busy}
                                >
                                    {m.playlist_unlink()}
                                </Button>
                            </AlertDialog.Footer>
                        </form>
                    </AlertDialog.Content>
                </AlertDialog.Root>
            </div>
        {/if}
    {:else}
        {@render linkForm()}
    {/if}
</div>
