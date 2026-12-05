<script lang="ts">
    import { enhance } from "$app/forms"
    import { goto } from "$app/navigation"
    import { resolve } from "$app/paths"
    import GuidedPage from "#lib/components/guided-page.svelte"
    import LeaveFirst from "#lib/components/leave-first.svelte"
    import NameForm from "#lib/components/name-form.svelte"
    import QrScanner from "#lib/components/qr-scanner.svelte"
    import WizardSteps from "#lib/components/wizard-steps.svelte"
    import * as Alert from "#lib/components/ui/alert/index.js"
    import { Button } from "#lib/components/ui/button/index.js"
    import * as Card from "#lib/components/ui/card/index.js"
    import { Label } from "#lib/components/ui/label/index.js"
    import * as OtpInput from "#lib/components/ui/otp-input/index.js"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import { sessionIdOf } from "#lib/session-links.ts"
    import type { SubmitFunction } from "$app/forms"
    import type { PageProps } from "./$types"

    let { data, form }: PageProps = $props()

    let codeForm = $state<HTMLFormElement>()
    let code = $state("")
    let busy = $state(false)

    const steps = [m.join_who_heading(), m.join_find_heading()]
    const touch = "h-11 w-full sm:h-9 sm:w-auto"
    const invalid = $derived(!!(form?.unknown || form?.tooMany))

    const named: SubmitFunction =
        () =>
        async ({ result, update }) => {
            if (result.type === "failure" && result.data?.tooManyProfiles)
                toast.error(m.profile_too_many())
            await update({ reset: false })
        }

    const finding: SubmitFunction = () => {
        busy = true
        return async ({ update }) => {
            busy = false
            await update({ reset: false })
        }
    }

    /** Submits the code once all its digits are in. */
    function submitCode() {
        if (!busy) codeForm?.requestSubmit()
    }

    /** A scanned link of this app opens its session, a scanned code is tried as one. */
    function scanned(text: string) {
        const id = sessionIdOf(text, location.origin)
        if (id) {
            goto(resolve("/s/[id]", { id }))
            return
        }
        const digits = text.replace(/[\s-]/g, "")
        if (/^\d{6}$/.test(digits)) {
            code = digits
            // After the slots show it, so the form submits it
            queueMicrotask(submitCode)
            return
        }
        toast.error(m.scan_foreign({ app: m.app_name() }))
    }
</script>

<svelte:head>
    <title>{m.start_join_title()} · {m.app_name()}</title>
</svelte:head>

<GuidedPage flow="join">
    {#snippet progress()}
        <WizardSteps {steps} current={data.step === "who" ? 0 : 1} back={resolve("/")} />
    {/snippet}

    {#if data.current}
        <LeaveFirst session={data.current} />
    {:else if data.step === "who"}
        <section class="flex flex-col gap-3">
            <div class="flex flex-col gap-1">
                <h2 class="text-lg font-medium">{m.join_who_heading()}</h2>
                <p class="text-sm text-muted-foreground">{m.join_who_intro()}</p>
            </div>
            <Card.Root>
                <Card.Content>
                    <form method="POST" action="?/name" use:enhance={named}>
                        <NameForm invalid={form?.invalidName} submit={m.continue()} />
                    </form>
                </Card.Content>
            </Card.Root>
            <p class="text-sm text-muted-foreground">{m.join_other_device()}</p>
        </section>
    {:else}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.join_find_heading()}</h2></Card.Title>
                <Card.Description>{m.join_find_intro()}</Card.Description>
            </Card.Header>
            <!-- Side by side from tablets on, so the code needs no scrolling -->
            <Card.Content class="flex flex-col gap-4 md:grid md:grid-cols-[1fr_auto_1fr] md:gap-6">
                <QrScanner onresult={scanned} class="md:max-w-64 md:justify-self-center" />
                <div
                    class="flex items-center gap-3 text-sm text-muted-foreground md:flex-col md:self-stretch"
                >
                    <span class="h-px flex-1 bg-border md:h-auto md:w-px"></span>
                    {m.join_or()}
                    <span class="h-px flex-1 bg-border md:h-auto md:w-px"></span>
                </div>
                <form
                    method="POST"
                    action="?/find"
                    bind:this={codeForm}
                    use:enhance={finding}
                    class="flex flex-col items-center gap-3 md:self-center"
                >
                    <Label for="join-code">{m.join_code()}</Label>
                    <OtpInput.Root
                        id="join-code"
                        name="code"
                        autofocus
                        bind:value={code}
                        maxLength={6}
                        pattern="digits"
                        inputMode="numeric"
                        textAlign="center"
                        autoComplete="off"
                        required
                        aria-invalid={invalid || undefined}
                        aria-describedby={invalid ? "join-code-error" : undefined}
                        onValueCommit={submitCode}
                        class="gap-1 sm:gap-2"
                    >
                        <OtpInput.Group>
                            {#each [0, 1, 2] as index (index)}
                                <OtpInput.Slot
                                    {index}
                                    class="size-11 text-xl"
                                    aria-invalid={invalid || undefined}
                                />
                            {/each}
                        </OtpInput.Group>
                        <OtpInput.Separator />
                        <OtpInput.Group>
                            {#each [3, 4, 5] as index (index)}
                                <OtpInput.Slot
                                    {index}
                                    class="size-11 text-xl"
                                    aria-invalid={invalid || undefined}
                                />
                            {/each}
                        </OtpInput.Group>
                    </OtpInput.Root>
                    {#if invalid}
                        <Alert.Root variant="destructive" id="join-code-error">
                            <Alert.Description>
                                {form?.tooMany ? m.join_code_too_many() : m.join_code_unknown()}
                            </Alert.Description>
                        </Alert.Root>
                    {/if}
                    <Button type="submit" class={touch} disabled={busy}>
                        {m.session_join()}
                    </Button>
                </form>
            </Card.Content>
        </Card.Root>
    {/if}
</GuidedPage>
