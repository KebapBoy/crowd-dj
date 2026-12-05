<script lang="ts">
    import BanIcon from "@lucide/svelte/icons/ban"
    import CircleCheckIcon from "@lucide/svelte/icons/circle-check"
    import EyeIcon from "@lucide/svelte/icons/eye"
    import EyeOffIcon from "@lucide/svelte/icons/eye-off"
    import InfoIcon from "@lucide/svelte/icons/info"
    import ListMusicIcon from "@lucide/svelte/icons/list-music"
    import LogInIcon from "@lucide/svelte/icons/log-in"
    import PlayIcon from "@lucide/svelte/icons/play"
    import RepeatIcon from "@lucide/svelte/icons/repeat"
    import SkipForwardIcon from "@lucide/svelte/icons/skip-forward"
    import SpeakerIcon from "@lucide/svelte/icons/speaker"
    import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert"
    import UsersRoundIcon from "@lucide/svelte/icons/users-round"
    import VoteIcon from "@lucide/svelte/icons/vote"
    import type { Component } from "svelte"
    import { enhance } from "$app/forms"
    import { resolve } from "$app/paths"
    import ActionPanel from "#lib/components/action-panel.svelte"
    import AllowlistNotice from "#lib/components/allowlist-notice.svelte"
    import Choice from "#lib/components/choice.svelte"
    import GuidedPage from "#lib/components/guided-page.svelte"
    import LeaveFirst from "#lib/components/leave-first.svelte"
    import NameForm from "#lib/components/name-form.svelte"
    import WizardSteps from "#lib/components/wizard-steps.svelte"
    import * as Alert from "#lib/components/ui/alert/index.js"
    import { Button } from "#lib/components/ui/button/index.js"
    import * as Card from "#lib/components/ui/card/index.js"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { SKIP_PERCENT, SKIP_VOTES } from "#lib/limits.ts"
    import { m } from "#lib/paraglide/messages.js"
    import type { SettingsQuestion } from "#lib/server/sessions.ts"
    import type { SubmitFunction } from "$app/forms"
    import type { PageProps } from "./$types"

    let { data, form }: PageProps = $props()

    let busy = $state(false)

    /** A session that comes first; their own, signed out, they sign in for here. */
    const first = $derived(data.signedOut ? null : data.elsewhere)

    interface Answer {
        icon: Component<{ class?: string; "aria-hidden"?: "true" }>
        title: string
        text: string
    }

    /** The questions about the session's settings, each with its answers no and yes. */
    const questions: Record<
        SettingsQuestion,
        { step: string; heading: string; no: Answer; yes: Answer }
    > = {
        anonymous: {
            step: m.host_anonymous_step(),
            heading: m.host_anonymous_heading(),
            no: { icon: EyeIcon, title: m.host_anonymous_no(), text: m.host_anonymous_no_text() },
            yes: {
                icon: EyeOffIcon,
                title: m.host_anonymous_yes(),
                text: m.host_anonymous_yes_text(),
            },
        },
        repeats: {
            step: m.host_repeats_step(),
            heading: m.host_repeats_heading(),
            no: { icon: ListMusicIcon, title: m.host_repeats_no(), text: m.host_repeats_no_text() },
            yes: { icon: RepeatIcon, title: m.host_repeats_yes(), text: m.host_repeats_yes_text() },
        },
        skipVoting: {
            step: m.host_skip_step(),
            heading: m.host_skip_heading(),
            no: { icon: BanIcon, title: m.host_skip_no(), text: m.host_skip_no_text() },
            yes: {
                icon: VoteIcon,
                title: m.host_skip_yes(),
                text: m.host_skip_yes_text({ votes: SKIP_VOTES, percent: SKIP_PERCENT }),
            },
        },
        skipOwn: {
            step: m.host_skip_own_step(),
            heading: m.host_skip_own_heading(),
            no: {
                icon: UsersRoundIcon,
                title: m.host_skip_own_no(),
                text: m.host_skip_own_no_text(),
            },
            yes: {
                icon: SkipForwardIcon,
                title: m.host_skip_own_yes(),
                text: m.host_skip_own_yes_text(),
            },
        },
    }

    const question = $derived(
        data.step === "signin" || data.step === "start" ? null : questions[data.step],
    )
    /** The answers so far as they travel in the address and the start form. */
    const answerValues = $derived(
        Object.entries(data.answers).map(([key, value]): [string, string] => [
            key,
            value ? "yes" : "no",
        ]),
    )

    /** The step after these answers. */
    function stepHref(answers: [string, string][]) {
        const query = new URLSearchParams(answers).toString()
        return `${resolve("/host")}${query ? `?${query}` : ""}`
    }

    /**
     * A form action that keeps the answers in the address, also without JavaScript; built from
     * the answers alone, so nothing else in the address can pick another action.
     */
    const action = (name: string) => {
        const query = new URLSearchParams(answerValues).toString()
        return `?${query ? `${query}&` : ""}/${name}`
    }

    const keys = $derived(["signin", ...data.questions, "start"])
    const steps = $derived(
        keys.map((key) =>
            key === "signin"
                ? m.host_signin_step()
                : key === "start"
                  ? m.host_start_step()
                  : questions[key as SettingsQuestion].step,
        ),
    )
    const current = $derived(keys.indexOf(data.step))
    /** One question back; out of the flow from the first one. */
    const back = $derived(
        data.step === "signin" || data.hosting || answerValues.length === 0
            ? resolve("/")
            : stepHref(answerValues.slice(0, -1)),
    )
    const touch = "h-11 w-full sm:h-9 sm:w-auto"
    const hostName = $derived(data.host?.displayName ?? data.host?.id ?? "")
    const signinText = $derived(
        data.signedOut && data.elsewhere
            ? m.host_signin_session({ name: data.elsewhere.hostName })
            : data.host
              ? m.host_signin_again({ name: hostName })
              : m.host_signin_intro(),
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
        <WizardSteps {steps} {current} {back} />
    {/snippet}

    {#if first}
        <LeaveFirst session={first} />
    {:else if data.step === "signin"}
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
    {:else if question}
        <section class="flex flex-col gap-3">
            <div class="flex flex-col gap-1">
                <h2 class="text-lg font-medium">{question.heading}</h2>
                <p class="text-sm text-muted-foreground">{m.host_settings_fixed()}</p>
            </div>
            <div class="grid grid-cols-2 gap-3">
                {#each [false, true] as value (value)}
                    {@const answer = value ? question.yes : question.no}
                    <Choice
                        href={stepHref([...answerValues, [data.step, value ? "yes" : "no"]])}
                        icon={answer.icon}
                        title={answer.title}
                        text={answer.text}
                    />
                {/each}
            </div>
        </section>
    {:else}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.host_start_heading()}</h2></Card.Title>
                <Card.Description>
                    {data.hosting ? m.session_running() : m.host_start_intro()}
                </Card.Description>
            </Card.Header>
            {#if !data.hosting}
                <Card.Content class="flex flex-col gap-3">
                    <ul class="flex flex-col gap-2 text-sm">
                        <li class="flex items-center gap-2">
                            <CircleCheckIcon class="size-4 shrink-0 text-primary" />
                            {m.host_plays({ name: hostName })}
                        </li>
                        <!-- What was answered, to look over before it holds for the session -->
                        {#each Object.entries(data.answers) as [key, value] (key)}
                            {@const answer =
                                questions[key as SettingsQuestion][value ? "yes" : "no"]}
                            <li class="flex items-center gap-2">
                                <answer.icon
                                    class="size-4 shrink-0 text-primary"
                                    aria-hidden="true"
                                />
                                {answer.title}
                            </li>
                        {/each}
                    </ul>
                    <form method="POST" action={action("name")} use:enhance={named}>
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
                </Card.Content>
            {/if}
            <Card.Footer class="flex-col gap-2 sm:flex-row">
                {#if data.hosting}
                    <Button href={resolve("/s/[id]", { id: data.hosting })} class={touch}>
                        <PlayIcon data-icon="inline-start" />
                        {m.session_open()}
                    </Button>
                {:else}
                    <form
                        method="POST"
                        action={action("start")}
                        class="w-full sm:w-auto"
                        use:enhance={() => {
                            busy = true
                            return async ({ update }) => {
                                busy = false
                                await update()
                            }
                        }}
                    >
                        {#each answerValues as [key, value] (key)}
                            <input type="hidden" name={key} {value} />
                        {/each}
                        {@render startButton()}
                    </form>
                {/if}
            </Card.Footer>
        </Card.Root>
    {/if}
</GuidedPage>
