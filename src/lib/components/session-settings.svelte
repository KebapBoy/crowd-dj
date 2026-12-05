<script lang="ts" module>
    /** Where saving the settings stands; `idle` until the first change. */
    export type SaveStatus = "idle" | "saving" | "saved" | "failed"
</script>

<script lang="ts">
    import { tick, untrack } from "svelte"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { enhance } from "$app/forms"
    import { Input } from "#lib/components/ui/input/index.js"
    import { Label } from "#lib/components/ui/label/index.js"
    import { Separator } from "#lib/components/ui/separator/index.js"
    import { Switch } from "#lib/components/ui/switch/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import type { SessionSettings } from "#lib/server/sessions.ts"

    /**
     * The host's form for a session's settings. Every change is saved right away (typing a number
     * after a short pause); `status` tells how saving stands.
     */
    let {
        settings,
        status = $bindable("idle"),
    }: { settings: SessionSettings; status?: SaveStatus } = $props()

    /** Typing waits this long for the next key before saving; switches and choices save at once. */
    const TYPING_DELAY_MS = 800
    const CHANGE_DELAY_MS = 150

    // The vote settings are disabled (and so not sent) while their switch is off
    let skipVoting = $state(untrack(() => settings.skipVoting))

    let form = $state<HTMLFormElement>()
    let timer: ReturnType<typeof setTimeout> | undefined
    let saving = false
    /** A change came in while saving: save once more afterwards. */
    let again = false

    /** Saves after `delay`; changes close together save once. */
    function schedule(delay: number) {
        clearTimeout(timer)
        timer = setTimeout(save, delay)
    }

    async function save() {
        if (saving) {
            again = true
            return
        }
        // Switching voting enables or disables inputs: send what the page shows
        await tick()
        if (!form) return
        // A number out of range is not sent; the browser says what is wrong with it
        if (!form.checkValidity()) {
            status = "failed"
            form.reportValidity()
            return
        }
        form.requestSubmit()
    }

    const number = "h-11 w-24 sm:h-8"
</script>

<form
    bind:this={form}
    method="POST"
    action="?/settings"
    class="flex flex-col gap-5"
    data-agent-confirm={m.agent_confirm_session_settings()}
    oninput={(event) => {
        const field = event.target
        if (!(field instanceof HTMLInputElement) || field.type !== "number")
            return schedule(CHANGE_DELAY_MS)
        // An emptied number waits for the field to be left: it may be typed anew
        if (field.value === "") return clearTimeout(timer)
        schedule(TYPING_DELAY_MS)
    }}
    onchange={(event) =>
        // A number saves after the pause in typing; leaving the field saves it at once
        schedule(
            event.target instanceof HTMLInputElement && event.target.type === "number"
                ? 0
                : CHANGE_DELAY_MS,
        )}
    use:enhance={() => {
        saving = true
        status = "saving"
        return async ({ result, update }) => {
            saving = false
            if (result.type === "success") status = "saved"
            else {
                status = "failed"
                toast.error(
                    result.type === "failure"
                        ? String(result.data?.settingsError ?? m.action_failed())
                        : m.action_failed(),
                )
            }
            // The form keeps what was typed; reloading the page's data could undo keys typed while
            // saving
            await update({ reset: false, invalidateAll: false })
            if (again) {
                again = false
                schedule(0)
            }
        }
    }}
>
    <Label class="flex cursor-pointer items-start justify-between gap-4 font-normal">
        <span class="grid gap-0.5">
            <span class="font-medium">{m.session_anonymous()}</span>
            <span class="text-muted-foreground">{m.session_anonymous_hint()}</span>
        </span>
        <Switch name="anonymous" checked={settings.anonymous} class="mt-0.5" />
    </Label>

    <Separator />

    <Label class="flex cursor-pointer items-start justify-between gap-4 font-normal">
        <span class="grid gap-0.5">
            <span class="font-medium">{m.session_repeats()}</span>
            <span class="text-muted-foreground">{m.session_repeats_hint()}</span>
        </span>
        <Switch name="repeats" checked={settings.repeats} class="mt-0.5" />
    </Label>

    <Separator />

    <fieldset class="flex flex-col gap-3">
        <Label class="flex cursor-pointer items-start justify-between gap-4 font-normal">
            <span class="grid gap-0.5">
                <span class="font-medium">{m.session_skip_voting()}</span>
                <span class="text-muted-foreground">{m.session_skip_voting_hint()}</span>
            </span>
            <Switch name="skipVoting" bind:checked={skipVoting} class="mt-0.5" />
        </Label>
        <div class="flex items-center justify-between gap-4">
            <Label for="skipVotes" class="font-normal">{m.session_skip_votes()}</Label>
            <Input
                id="skipVotes"
                name="skipVotes"
                type="number"
                inputmode="numeric"
                min={1}
                max={999}
                required
                disabled={!skipVoting}
                value={String(settings.skipVotes)}
                class={number}
            />
        </div>
        <div class="flex items-center justify-between gap-4">
            <Label for="skipPercent" class="font-normal">{m.session_skip_percent()}</Label>
            <Input
                id="skipPercent"
                name="skipPercent"
                type="number"
                inputmode="numeric"
                min={1}
                max={100}
                required
                disabled={!skipVoting}
                value={String(settings.skipPercent)}
                class={number}
            />
        </div>
        <Label class="flex cursor-pointer items-start justify-between gap-4 font-normal">
            <span class="grid gap-0.5">
                <span class="font-medium">{m.session_skip_own()}</span>
                <span class="text-muted-foreground">{m.session_skip_own_hint()}</span>
            </span>
            <Switch
                name="skipOwn"
                checked={settings.skipOwn}
                disabled={!skipVoting}
                class="mt-0.5"
            />
        </Label>
    </fieldset>
</form>
