<script lang="ts">
    import ListMinusIcon from "@lucide/svelte/icons/list-minus"
    import LogOutIcon from "@lucide/svelte/icons/log-out"
    import RefreshCwIcon from "@lucide/svelte/icons/refresh-cw"
    import SpeakerIcon from "@lucide/svelte/icons/speaker"
    import Trash2Icon from "@lucide/svelte/icons/trash-2"
    import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert"
    import UnlinkIcon from "@lucide/svelte/icons/unlink"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { enhance } from "$app/forms"
    import { resolve } from "$app/paths"
    import type { SubmitFunction } from "$app/forms"
    import { runAction } from "#lib/actions.ts"
    import AccountRow from "#lib/components/account-row.svelte"
    import BackToSession from "#lib/components/back-to-session.svelte"
    import InboxCreate from "#lib/components/inbox-create.svelte"
    import InboxSettings from "#lib/components/inbox-settings.svelte"
    import NameForm from "#lib/components/name-form.svelte"
    import PoolList from "#lib/components/pool-list.svelte"
    import ShareLink from "#lib/components/share-link.svelte"
    import * as Alert from "#lib/components/ui/alert/index.js"
    import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js"
    import { Button } from "#lib/components/ui/button/index.js"
    import * as Card from "#lib/components/ui/card/index.js"
    import { Input } from "#lib/components/ui/input/index.js"
    import { Label } from "#lib/components/ui/label/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import type { PoolAlbum } from "#lib/pool-groups.ts"
    import type { TrackView } from "#lib/server/catalog.ts"
    import type { PageProps } from "./$types"

    let { data, form }: PageProps = $props()

    let removing = $state<string | null>(null)
    let deleteOpen = $state(false)
    let profileDeleteOpen = $state(false)
    let busy = $state(false)

    /** Takes a track out of the pool, or the tracks an album entry shows (`key` is the entry). */
    async function remove(key: string, ids: string[], success: string) {
        removing = key
        await runAction("unpool", { track: ids }, success)
        removing = null
    }

    /** Submits a confirmed action, then closes its dialog and reports the outcome as a toast. */
    function confirmed(success: () => string, close: () => void): SubmitFunction {
        return () => {
            busy = true
            return async ({ result, update }) => {
                busy = false
                close()
                if (result.type === "success" || result.type === "redirect")
                    toast.success(success())
                else toast.error(m.action_failed())
                await update()
            }
        }
    }

    const touch = "h-11 w-full sm:h-8 sm:w-auto"
    // Anchors the sign-in steps lead back to stay clear of the sticky header
    const anchor = "scroll-mt-20"
</script>

{#snippet removeButton(track: TrackView)}
    <Button
        variant="ghost"
        size="icon"
        class="size-11 shrink-0 sm:size-9"
        disabled={removing === track.id}
        aria-label={m.pool_remove_track({ title: track.title })}
        title={m.pool_remove_track({ title: track.title })}
        onclick={() => remove(track.id, [track.id], m.pool_removed())}
    >
        <ListMinusIcon />
    </Button>
{/snippet}

{#snippet removeAlbumButton(album: PoolAlbum)}
    <Button
        variant="ghost"
        size="icon"
        class="size-11 shrink-0 sm:size-9"
        disabled={removing === `album:${album.id}`}
        aria-label={m.pool_remove_album({ name: album.name })}
        title={m.pool_remove_album({ name: album.name })}
        onclick={() =>
            remove(
                `album:${album.id}`,
                album.entries.map((entry) => entry.track.id),
                m.pool_album_removed(),
            )}
    >
        <ListMinusIcon />
    </Button>
{/snippet}

<svelte:head>
    <title>{m.profile_title()} · {m.app_name()}</title>
</svelte:head>

<div class="mx-auto flex max-w-2xl flex-col gap-4 sm:gap-6">
    <BackToSession session={data.current} />
    <h1 class="text-2xl font-semibold tracking-tight">{m.profile_title()}</h1>

    <Card.Root>
        <Card.Header>
            <Card.Description>{m.profile_intro()}</Card.Description>
        </Card.Header>
        <Card.Content>
            <form
                method="POST"
                action="?/save"
                use:enhance={() => {
                    const created = !data.profile
                    return async ({ result, update }) => {
                        if (result.type === "success")
                            toast.success(created ? m.profile_created() : m.profile_renamed())
                        if (result.type === "failure" && result.data?.tooManyProfiles)
                            toast.error(m.profile_too_many())
                        await update({ reset: false })
                    }
                }}
            >
                <NameForm
                    name={data.profile?.name ?? ""}
                    invalid={form?.invalid}
                    submit={data.profile ? m.save() : m.profile_create()}
                />
            </form>
        </Card.Content>
    </Card.Root>

    <Card.Root id="spotify" class={anchor}>
        <Card.Header>
            <Card.Title><h2>{m.profile_spotify_heading()}</h2></Card.Title>
            {#if !data.hosting}
                <Card.Description>{m.profile_spotify_intro()}</Card.Description>
            {/if}
        </Card.Header>
        <Card.Content class="flex flex-col gap-3">
            {#if data.hosting}
                {#if data.refused}
                    <Alert.Root variant="destructive">
                        <TriangleAlertIcon />
                        <Alert.Description>{m.signin_refused()}</Alert.Description>
                    </Alert.Root>
                {/if}
                <AccountRow account={data.hosting.account} />
                {#if data.hosting.account.allowsPlayback}
                    <p class="flex items-center gap-2 text-sm">
                        <SpeakerIcon class="size-4 shrink-0 text-muted-foreground" />
                        {m.account_plays()}
                    </p>
                {:else}
                    <p class="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
                        <TriangleAlertIcon class="size-4 shrink-0" />
                        {m.account_playback_missing()}
                    </p>
                {/if}
                {#if data.profile}
                    <p class="text-sm">
                        {data.profile.spotifyUserId
                            ? m.profile_spotify_from_account()
                            : m.profile_spotify_other_device()}
                    </p>
                {/if}
                <p class="text-sm text-muted-foreground">{m.account_renew_hint()}</p>
                <p class="text-sm text-muted-foreground">{m.account_switch_hint()}</p>
            {:else}
                {#if data.profile?.spotifyUserId}
                    <p class="text-sm">
                        {m.profile_spotify_linked({ user: data.profile.spotifyUserId })}
                    </p>
                    <form
                        method="POST"
                        action="?/unlinkSpotify"
                        use:enhance={() =>
                            async ({ result, update }) => {
                                if (result.type === "success")
                                    toast.success(m.profile_spotify_unlinked())
                                else toast.error(m.action_failed())
                                await update()
                            }}
                    >
                        <Button type="submit" variant="outline" class={touch}>
                            <UnlinkIcon data-icon="inline-start" />
                            {m.profile_spotify_unlink()}
                        </Button>
                    </form>
                {:else if data.profile}
                    <form
                        method="POST"
                        action="?/linkSpotify"
                        class="flex flex-col gap-2"
                        use:enhance={() =>
                            async ({ result, update }) => {
                                if (result.type === "success")
                                    toast.success(m.profile_spotify_saved())
                                else if (
                                    result.type === "failure" &&
                                    typeof result.data?.error === "string"
                                )
                                    toast.error(result.data.error)
                                else if (result.type !== "failure") toast.error(m.action_failed())
                                await update({ reset: false })
                            }}
                    >
                        <Label for="profile-spotify">{m.profile_spotify_label()}</Label>
                        <p class="text-sm text-muted-foreground">{m.profile_spotify_steps()}</p>
                        <div class="flex flex-col gap-2 sm:flex-row">
                            <Input
                                id="profile-spotify"
                                name="spotify"
                                inputmode="url"
                                required
                                placeholder="https://open.spotify.com/user/…"
                                aria-invalid={form?.spotifyInvalid || undefined}
                                aria-describedby={form?.spotifyInvalid
                                    ? "profile-spotify-error"
                                    : undefined}
                                class="h-11 sm:h-8"
                            />
                            <Button type="submit" class="h-11 sm:h-8">{m.save()}</Button>
                        </div>
                        {#if form?.spotifyInvalid}
                            <p id="profile-spotify-error" class="text-sm text-destructive">
                                {m.profile_spotify_invalid()}
                            </p>
                        {/if}
                    </form>
                {/if}
            {/if}
        </Card.Content>
        {#if data.hosting}
            <Card.Footer class="flex-col gap-2 sm:flex-row">
                <Button href={resolve("/auth/login")} variant="outline" class={touch}>
                    <RefreshCwIcon data-icon="inline-start" />
                    {m.renewal_action_host()}
                </Button>
                <form method="POST" action="/auth/logout" class="w-full sm:w-auto">
                    <Button type="submit" variant="ghost" class={touch}>
                        <LogOutIcon data-icon="inline-start" />
                        {m.sign_out()}
                    </Button>
                </form>
            </Card.Footer>
        {/if}
    </Card.Root>

    {#if data.hosting}
        {@const { hosting } = data}
        <Card.Root id="inbox" class={anchor}>
            <Card.Header>
                <Card.Title><h2>{m.inbox_heading()}</h2></Card.Title>
                <Card.Description>{m.inbox_intro()}</Card.Description>
            </Card.Header>
            <Card.Content class="flex flex-col gap-3">
                {#if hosting.inbox}
                    <InboxSettings inbox={hosting.inbox} allowed={hosting.account.allowsInbox} />
                {:else}
                    <InboxCreate allowed={hosting.account.allowsInbox} />
                {/if}
            </Card.Content>
        </Card.Root>
    {/if}

    {#if data.deviceLink}
        <!-- The personal link is the profile's key: kept from agents in the browser -->
        <Card.Root data-agent-hidden>
            <Card.Header>
                <Card.Title><h2>{m.profile_devices_heading()}</h2></Card.Title>
                <Card.Description>{m.profile_devices_intro()}</Card.Description>
            </Card.Header>
            <Card.Content>
                <ShareLink url={data.deviceLink} title={m.profile_title()} />
            </Card.Content>
        </Card.Root>
    {/if}

    {#if data.profile}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.pool_heading({ count: data.pool.length })}</h2></Card.Title>
                <Card.Description>{m.profile_pool_intro()}</Card.Description>
            </Card.Header>
            <Card.Content>
                <PoolList
                    pool={data.pool}
                    waiting={data.poolWaiting}
                    trackActions={removeButton}
                    albumActions={removeAlbumButton}
                />
            </Card.Content>
        </Card.Root>
    {/if}

    {#if data.profile}
        <Card.Root class="ring-destructive/30">
            <Card.Header>
                <Card.Title><h2>{m.profile_delete()}</h2></Card.Title>
                <Card.Description>
                    {data.current?.own ? m.profile_delete_hosting() : m.profile_delete_hint()}
                </Card.Description>
            </Card.Header>
            {#if !data.current?.own}
                <Card.Footer>
                    <AlertDialog.Root bind:open={profileDeleteOpen}>
                        <AlertDialog.Trigger variant="destructive" class={touch}>
                            <Trash2Icon data-icon="inline-start" />
                            {m.profile_delete()}
                        </AlertDialog.Trigger>
                        <AlertDialog.Content>
                            <AlertDialog.Header>
                                <AlertDialog.Title>{m.profile_delete_title()}</AlertDialog.Title>
                                <AlertDialog.Description>
                                    {m.profile_delete_hint()}
                                </AlertDialog.Description>
                            </AlertDialog.Header>
                            <form
                                method="POST"
                                action="?/deleteProfile"
                                use:enhance={confirmed(
                                    m.profile_deleted,
                                    () => (profileDeleteOpen = false),
                                )}
                            >
                                <AlertDialog.Footer>
                                    <AlertDialog.Cancel type="button" class="h-11 sm:h-8">
                                        {m.cancel()}
                                    </AlertDialog.Cancel>
                                    <Button
                                        type="submit"
                                        data-agent-confirm={m.agent_confirm_profile_delete()}
                                        variant="destructive"
                                        class="h-11 sm:h-8"
                                        disabled={busy}
                                    >
                                        {m.profile_delete()}
                                    </Button>
                                </AlertDialog.Footer>
                            </form>
                        </AlertDialog.Content>
                    </AlertDialog.Root>
                </Card.Footer>
            {/if}
        </Card.Root>
    {/if}

    {#if data.hosting}
        <Card.Root class="ring-destructive/30">
            <Card.Header>
                <Card.Title><h2>{m.account_delete()}</h2></Card.Title>
                <Card.Description>{m.account_delete_hint()}</Card.Description>
            </Card.Header>
            <Card.Footer>
                <AlertDialog.Root bind:open={deleteOpen}>
                    <AlertDialog.Trigger variant="destructive" class={touch}>
                        <Trash2Icon data-icon="inline-start" />
                        {m.account_delete()}
                    </AlertDialog.Trigger>
                    <AlertDialog.Content>
                        <AlertDialog.Header>
                            <AlertDialog.Title>{m.account_delete_title()}</AlertDialog.Title>
                            <AlertDialog.Description
                                >{m.account_delete_hint()}</AlertDialog.Description
                            >
                        </AlertDialog.Header>
                        <form
                            method="POST"
                            action="?/deleteAccount"
                            use:enhance={confirmed(m.account_deleted, () => (deleteOpen = false))}
                        >
                            <AlertDialog.Footer>
                                <AlertDialog.Cancel type="button" class="h-11 sm:h-8">
                                    {m.cancel()}
                                </AlertDialog.Cancel>
                                <Button
                                    type="submit"
                                    data-agent-confirm={m.agent_confirm_account_delete()}
                                    variant="destructive"
                                    class="h-11 sm:h-8"
                                    disabled={busy}
                                >
                                    {m.account_delete_confirm()}
                                </Button>
                            </AlertDialog.Footer>
                        </form>
                    </AlertDialog.Content>
                </AlertDialog.Root>
            </Card.Footer>
        </Card.Root>
    {/if}
</div>
