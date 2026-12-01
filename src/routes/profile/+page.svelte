<script lang="ts">
    import ListMinusIcon from "@lucide/svelte/icons/list-minus"
    import LogInIcon from "@lucide/svelte/icons/log-in"
    import LogOutIcon from "@lucide/svelte/icons/log-out"
    import PlayIcon from "@lucide/svelte/icons/play"
    import RefreshCwIcon from "@lucide/svelte/icons/refresh-cw"
    import SpeakerIcon from "@lucide/svelte/icons/speaker"
    import Trash2Icon from "@lucide/svelte/icons/trash-2"
    import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert"
    import UnlinkIcon from "@lucide/svelte/icons/unlink"
    import UnplugIcon from "@lucide/svelte/icons/unplug"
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
    import { Separator } from "#lib/components/ui/separator/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import type { TrackView } from "#lib/server/catalog.ts"
    import type { PageProps } from "./$types"

    let { data, form }: PageProps = $props()

    let removing = $state<string | null>(null)
    let removeOpen = $state(false)
    let deleteOpen = $state(false)
    let busy = $state(false)

    async function remove(id: string) {
        removing = id
        await runAction("unpool", { track: id }, m.pool_removed())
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
        onclick={() => remove(track.id)}
    >
        <ListMinusIcon />
    </Button>
{/snippet}

{#snippet refusedAlert(text: string)}
    <Alert.Root variant="destructive">
        <TriangleAlertIcon />
        <Alert.Description>{text}</Alert.Description>
    </Alert.Root>
{/snippet}

<svelte:head>
    <title>{m.profile_title()} · {m.app_name()}</title>
</svelte:head>

<div class="mx-auto flex max-w-2xl flex-col gap-4 sm:gap-6">
    <h1 class="text-2xl font-semibold tracking-tight">{m.profile_title()}</h1>
    <BackToSession sessions={data.joined} />

    <Card.Root>
        <Card.Header>
            {#if data.nameFromSpotify && data.profile}
                <Card.Title><h2>{data.profile.name}</h2></Card.Title>
                <Card.Description>{m.profile_name_from_spotify()}</Card.Description>
            {:else}
                <Card.Description>{m.profile_intro()}</Card.Description>
            {/if}
        </Card.Header>
        {#if !data.nameFromSpotify}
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
        {/if}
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
                <AccountRow account={data.hosting.account} />
                {#if data.profile}
                    <p class="text-sm">
                        {data.profile.spotifyUserId
                            ? m.profile_spotify_from_account()
                            : m.profile_spotify_other_device()}
                    </p>
                {/if}
                <p class="text-sm text-muted-foreground">{m.account_renew_hint()}</p>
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
                {#if data.profile}
                    <Separator class="my-1" />
                {/if}
                <h3 class="font-medium">{m.profile_signin_heading()}</h3>
                <p class="text-sm text-muted-foreground">{m.profile_signin_intro()}</p>
                <p class="text-sm text-muted-foreground">{m.signin_allowlist_hint()}</p>
                {#if data.refused === "signin"}
                    {@render refusedAlert(m.signin_refused())}
                {/if}
            {/if}
        </Card.Content>
        <Card.Footer class="flex-col gap-2 sm:flex-row">
            {#if data.hosting}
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
            {:else}
                <Button href={resolve("/auth/login")} class={touch}>
                    <LogInIcon data-icon="inline-start" />
                    {m.sign_in_spotify()}
                </Button>
            {/if}
        </Card.Footer>
    </Card.Root>

    {#if data.hosting}
        {@const { hosting } = data}
        <Card.Root id="player" class={anchor}>
            <Card.Header>
                <Card.Title><h2>{m.account_player_heading()}</h2></Card.Title>
                <Card.Description>{m.account_player_intro()}</Card.Description>
            </Card.Header>
            <Card.Content class="flex flex-col gap-3">
                {#if data.refused === "player"}
                    {@render refusedAlert(m.player_refused())}
                {/if}
                {#if hosting.player}
                    <AccountRow account={hosting.player} />
                {:else if hosting.account.allowsPlayback}
                    <p class="flex items-center gap-2 text-sm">
                        <SpeakerIcon class="size-4 shrink-0 text-muted-foreground" />
                        {m.account_player_none()}
                    </p>
                {:else}
                    <p class="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
                        <TriangleAlertIcon class="size-4 shrink-0" />
                        {m.account_player_not_allowed()}
                    </p>
                {/if}
                <p class="text-sm text-muted-foreground">{m.account_playback_hint()}</p>
                <p class="text-sm text-muted-foreground">{m.account_player_hint()}</p>
                {#if hosting.playerHoldsInbox}
                    <p class="text-sm text-muted-foreground">{m.account_player_inbox_hint()}</p>
                {/if}
            </Card.Content>
            <Card.Footer class="flex-col gap-2 sm:flex-row">
                {#if hosting.player}
                    <Button href={resolve("/auth/connect-player")} variant="outline" class={touch}>
                        <RefreshCwIcon data-icon="inline-start" />
                        {m.account_player_swap()}
                    </Button>
                    <AlertDialog.Root bind:open={removeOpen}>
                        <AlertDialog.Trigger variant="destructive" class={touch}>
                            <UnplugIcon data-icon="inline-start" />
                            {m.account_player_remove()}
                        </AlertDialog.Trigger>
                        <AlertDialog.Content>
                            <AlertDialog.Header>
                                <AlertDialog.Title
                                    >{m.account_player_remove_title()}</AlertDialog.Title
                                >
                                <AlertDialog.Description>
                                    {m.account_player_remove_hint()}
                                </AlertDialog.Description>
                            </AlertDialog.Header>
                            <form
                                method="POST"
                                action="?/removePlayer"
                                use:enhance={confirmed(
                                    m.account_player_removed,
                                    () => (removeOpen = false),
                                )}
                            >
                                <AlertDialog.Footer>
                                    <AlertDialog.Cancel type="button" class="h-11 sm:h-8">
                                        {m.cancel()}
                                    </AlertDialog.Cancel>
                                    <Button
                                        type="submit"
                                        data-agent-confirm={m.agent_confirm_player_remove()}
                                        variant="destructive"
                                        class="h-11 sm:h-8"
                                        disabled={busy}
                                    >
                                        {m.account_player_remove()}
                                    </Button>
                                </AlertDialog.Footer>
                            </form>
                        </AlertDialog.Content>
                    </AlertDialog.Root>
                {:else}
                    <Button href={resolve("/auth/connect-player")} class={touch}>
                        <SpeakerIcon data-icon="inline-start" />
                        {m.account_player_connect()}
                    </Button>
                    {#if !hosting.account.allowsPlayback}
                        <Button
                            href={resolve("/auth/allow-playback")}
                            variant="outline"
                            class={touch}
                        >
                            <PlayIcon data-icon="inline-start" />
                            {m.account_playback_allow()}
                        </Button>
                    {/if}
                {/if}
            </Card.Footer>
        </Card.Root>

        <Card.Root id="inbox" class={anchor}>
            <Card.Header>
                <Card.Title><h2>{m.inbox_heading()}</h2></Card.Title>
                <Card.Description>{m.inbox_intro()}</Card.Description>
            </Card.Header>
            <Card.Content class="flex flex-col gap-3">
                {#if hosting.inbox}
                    <InboxSettings
                        inbox={hosting.inbox}
                        allowed={hosting.inbox.allowed}
                        allowHref={hosting.inbox.inPlayer
                            ? `${resolve("/auth/allow-inbox")}?player=1`
                            : resolve("/auth/allow-inbox")}
                        player={hosting.inboxOwners.player?.name}
                    />
                {:else}
                    <InboxCreate
                        owners={hosting.inboxOwners}
                        label={m.inbox_create()}
                        allowHref={resolve("/auth/allow-inbox")}
                    />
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
                <Card.Title><h2>{m.pool_tab({ count: data.pool.length })}</h2></Card.Title>
                <Card.Description>{m.profile_pool_intro()}</Card.Description>
            </Card.Header>
            <Card.Content>
                <PoolList pool={data.pool} trackActions={removeButton} />
            </Card.Content>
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
