<script lang="ts">
    import CircleCheckIcon from "@lucide/svelte/icons/circle-check"
    import InfoIcon from "@lucide/svelte/icons/info"
    import LogInIcon from "@lucide/svelte/icons/log-in"
    import PlayIcon from "@lucide/svelte/icons/play"
    import SpeakerIcon from "@lucide/svelte/icons/speaker"
    import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert"
    import { enhance } from "$app/forms"
    import { resolve } from "$app/paths"
    import ActionPanel from "#lib/components/action-panel.svelte"
    import AllowlistNotice from "#lib/components/allowlist-notice.svelte"
    import GuidedPage from "#lib/components/guided-page.svelte"
    import NameForm from "#lib/components/name-form.svelte"
    import WizardSteps from "#lib/components/wizard-steps.svelte"
    import * as Alert from "#lib/components/ui/alert/index.js"
    import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js"
    import { Button } from "#lib/components/ui/button/index.js"
    import * as Card from "#lib/components/ui/card/index.js"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import type { SubmitFunction } from "$app/forms"
    import type { PageProps } from "./$types"

    let { data, form }: PageProps = $props()

    let leaveOpen = $state(false)
    let busy = $state(false)

    const steps = [m.host_signin_heading(), m.host_start_heading()]
    const current = $derived(["signin", "start"].indexOf(data.step))
    const touch = "h-11 w-full sm:h-9 sm:w-auto"
    const hostName = $derived(data.host?.displayName ?? data.host?.id ?? "")
    const signinText = $derived(
        data.host ? m.host_signin_again({ name: hostName }) : m.host_signin_intro(),
    )

    const named: SubmitFunction =
        () =>
        async ({ result, update }) => {
            if (result.type === "success") toast.success(m.profile_renamed())
            if (result.type === "failure" && result.data?.tooManyProfiles)
                toast.error(m.profile_too_many())
            await update({ reset: false })
        }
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

<GuidedPage flow="host">
    {#snippet progress()}
        <WizardSteps {steps} {current} back={resolve("/")} />
    {/snippet}

    {#if data.step === "signin"}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.host_signin_heading()}</h2></Card.Title>
            </Card.Header>
            <Card.Content class="flex flex-col gap-4">
                {#if data.refused}
                    {@render warning(m.signin_refused())}
                {/if}
                <!-- Side by side from tablets on, so the allowlist needs no scrolling -->
                <div class="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-center md:gap-6">
                    <ActionPanel icon={SpeakerIcon} text={signinText}>
                        <Button href={`${resolve("/auth/login")}?to=host`} class="h-11 sm:h-9">
                            <LogInIcon data-icon="inline-start" />
                            {m.sign_in_spotify()}
                        </Button>
                    </ActionPanel>
                    <div class="flex flex-col gap-4">
                        <Alert.Root>
                            <InfoIcon />
                            <Alert.Description>{m.host_signin_not_you()}</Alert.Description>
                        </Alert.Root>
                        <AllowlistNotice />
                    </div>
                </div>
            </Card.Content>
        </Card.Root>
    {:else if data.step === "start"}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.host_start_heading()}</h2></Card.Title>
                <Card.Description>
                    {data.hosting ? m.session_running() : m.host_start_intro()}
                </Card.Description>
            </Card.Header>
            {#if !data.hosting}
                <Card.Content class="flex flex-col gap-3">
                    <p class="flex items-center gap-2 text-sm">
                        <CircleCheckIcon class="size-4 shrink-0 text-primary" />
                        {m.host_plays({ name: hostName })}
                    </p>
                    <form method="POST" action="?/name" use:enhance={named}>
                        <NameForm
                            name={data.profile?.name ?? ""}
                            label={m.host_appears_as()}
                            invalid={form?.invalidName}
                            submit={m.save()}
                        />
                    </form>
                    {#if form?.startError}
                        {@render warning(form.startError)}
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
                                action="?/start"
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
                        action="?/start"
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
</GuidedPage>
