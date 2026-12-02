<script lang="ts">
    import ArrowRightIcon from "@lucide/svelte/icons/arrow-right"
    import CircleCheckIcon from "@lucide/svelte/icons/circle-check"
    import LogInIcon from "@lucide/svelte/icons/log-in"
    import PlayIcon from "@lucide/svelte/icons/play"
    import RefreshCwIcon from "@lucide/svelte/icons/refresh-cw"
    import SpeakerIcon from "@lucide/svelte/icons/speaker"
    import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert"
    import UserRoundIcon from "@lucide/svelte/icons/user-round"
    import { enhance } from "$app/forms"
    import { resolve } from "$app/paths"
    import AccountRow from "#lib/components/account-row.svelte"
    import ActionPanel from "#lib/components/action-panel.svelte"
    import AllowlistNotice from "#lib/components/allowlist-notice.svelte"
    import WizardSteps from "#lib/components/wizard-steps.svelte"
    import * as Alert from "#lib/components/ui/alert/index.js"
    import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js"
    import { Button } from "#lib/components/ui/button/index.js"
    import * as Card from "#lib/components/ui/card/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import type { PageProps } from "./$types"

    let { data, form }: PageProps = $props()

    let leaveOpen = $state(false)
    let busy = $state(false)

    const steps = [m.host_signin_heading(), m.host_player_heading(), m.host_start_heading()]
    const current = $derived(["signin", "player", "start"].indexOf(data.step))
    const touch = "h-11 w-full sm:h-9 sm:w-auto"
    /** The sign-in steps at Spotify come back to these steps. */
    const toHost = (path: "/auth/login" | "/auth/connect-player" | "/auth/allow-playback") =>
        `${resolve(path)}?to=host`
    const startStep = `${resolve("/host")}?step=start`
    const canPlay = $derived(!!data.player || !!data.account?.allowsPlayback)
</script>

{#snippet warning(text: string)}
    <Alert.Root variant="destructive">
        <TriangleAlertIcon />
        <Alert.Description>{text}</Alert.Description>
    </Alert.Root>
{/snippet}

{#snippet startButton()}
    <Button type="submit" class={touch} disabled={busy}>
        <PlayIcon data-icon="inline-start" />
        {m.session_start()}
    </Button>
{/snippet}

<svelte:head>
    <title>{m.start_host_title()} · {m.app_name()}</title>
</svelte:head>

<div class="mx-auto flex max-w-xl flex-col gap-4 sm:gap-6">
    <div class="flex flex-col gap-4">
        <h1 class="text-2xl font-semibold tracking-tight">{m.start_host_title()}</h1>
        <WizardSteps
            {steps}
            {current}
            back={data.step === "start" ? `${resolve("/host")}?step=player` : resolve("/")}
        />
    </div>

    {#if data.step === "signin"}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.host_signin_heading()}</h2></Card.Title>
            </Card.Header>
            <Card.Content class="flex flex-col gap-4">
                {#if data.refused === "signin"}
                    {@render warning(m.signin_refused())}
                {/if}
                <ActionPanel icon={UserRoundIcon} text={m.host_intro()}>
                    <Button href={toHost("/auth/login")} class="h-11 sm:h-9">
                        <LogInIcon data-icon="inline-start" />
                        {m.sign_in_spotify()}
                    </Button>
                </ActionPanel>
                <AllowlistNotice />
            </Card.Content>
        </Card.Root>
    {:else if data.step === "player" && data.account}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.host_player_heading()}</h2></Card.Title>
                <Card.Description>{m.host_player_intro()}</Card.Description>
            </Card.Header>
            <Card.Content class="flex flex-col gap-3">
                {#if data.refused === "player"}
                    {@render warning(m.player_refused())}
                {/if}
                {#if data.player}
                    <AccountRow account={data.player} />
                    <p class="flex items-center gap-2 text-sm">
                        <CircleCheckIcon class="size-4 shrink-0 text-primary" />
                        {m.host_player_plays({
                            name: data.player.displayName ?? data.player.id,
                        })}
                    </p>
                {:else if data.account.allowsPlayback}
                    <p class="flex items-center gap-2 text-sm">
                        <CircleCheckIcon class="size-4 shrink-0 text-primary" />
                        {m.host_own_plays()}
                    </p>
                {/if}
                <p class="text-sm text-muted-foreground">{m.account_player_hint()}</p>
                <p class="text-sm text-muted-foreground">{m.host_player_later()}</p>
            </Card.Content>
            <Card.Footer class="flex-col gap-2 sm:flex-row">
                {#if canPlay}
                    <Button href={startStep} class={touch}>
                        {m.continue()}
                        <ArrowRightIcon data-icon="inline-end" />
                    </Button>
                    <Button href={toHost("/auth/connect-player")} variant="outline" class={touch}>
                        {#if data.player}
                            <RefreshCwIcon data-icon="inline-start" />
                            {m.account_player_swap()}
                        {:else}
                            <SpeakerIcon data-icon="inline-start" />
                            {m.account_player_connect()}
                        {/if}
                    </Button>
                {:else}
                    <Button href={toHost("/auth/connect-player")} class={touch}>
                        <SpeakerIcon data-icon="inline-start" />
                        {m.account_player_connect()}
                    </Button>
                    <Button href={toHost("/auth/allow-playback")} variant="outline" class={touch}>
                        <PlayIcon data-icon="inline-start" />
                        {m.account_playback_allow()}
                    </Button>
                {/if}
            </Card.Footer>
        </Card.Root>
    {:else if data.step === "start"}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.host_start_heading()}</h2></Card.Title>
                <Card.Description>
                    {data.hosting ? m.session_running() : m.host_start_intro()}
                </Card.Description>
            </Card.Header>
            {#if !data.hosting && (!canPlay || form?.startError || data.elsewhere)}
                <Card.Content class="flex flex-col gap-3">
                    {#if form?.startError}
                        {@render warning(form.startError)}
                    {/if}
                    {#if !canPlay}
                        {@render warning(m.host_start_no_playback())}
                    {/if}
                    {#if data.elsewhere}
                        <p class="text-sm text-muted-foreground">
                            {m.host_start_leaves({ host: data.elsewhere.hostName })}
                        </p>
                    {/if}
                </Card.Content>
            {/if}
            <Card.Footer class="flex-col gap-2 sm:flex-row">
                {#if data.hosting}
                    <Button href={resolve("/s/[id]", { id: data.hosting })} class={touch}>
                        <PlayIcon data-icon="inline-start" />
                        {m.session_open()}
                    </Button>
                {:else if data.elsewhere}
                    <AlertDialog.Root bind:open={leaveOpen}>
                        <AlertDialog.Trigger class={touch}>
                            <PlayIcon data-icon="inline-start" />
                            {m.session_start()}
                        </AlertDialog.Trigger>
                        <AlertDialog.Content>
                            <AlertDialog.Header>
                                <AlertDialog.Title>
                                    {m.host_start_leaves_title({
                                        host: data.elsewhere.hostName,
                                    })}
                                </AlertDialog.Title>
                                <AlertDialog.Description>
                                    {m.host_start_leaves({ host: data.elsewhere.hostName })}
                                </AlertDialog.Description>
                            </AlertDialog.Header>
                            <form
                                method="POST"
                                action="?step=start&/start"
                                use:enhance={() => {
                                    busy = true
                                    return async ({ update }) => {
                                        busy = false
                                        leaveOpen = false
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
                                        data-agent-confirm={m.agent_confirm_join_leave({
                                            host: data.elsewhere.hostName,
                                        })}
                                        class="h-11 sm:h-8"
                                        disabled={busy}
                                    >
                                        {m.session_start()}
                                    </Button>
                                </AlertDialog.Footer>
                            </form>
                        </AlertDialog.Content>
                    </AlertDialog.Root>
                {:else}
                    <form
                        method="POST"
                        action="?step=start&/start"
                        class="w-full sm:w-auto"
                        use:enhance={() => {
                            busy = true
                            return async ({ update }) => {
                                busy = false
                                await update()
                            }
                        }}
                    >
                        {@render startButton()}
                    </form>
                {/if}
            </Card.Footer>
        </Card.Root>
    {/if}
</div>
