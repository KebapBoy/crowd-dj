<script lang="ts">
    import CrownIcon from "@lucide/svelte/icons/crown"
    import UsersIcon from "@lucide/svelte/icons/users"
    import { enhance } from "$app/forms"
    import NameForm from "#lib/components/name-form.svelte"
    import SettingsList from "#lib/components/settings-list.svelte"
    import { Button } from "#lib/components/ui/button/index.js"
    import * as Card from "#lib/components/ui/card/index.js"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import type { SessionSettings } from "#lib/server/sessions.ts"

    /**
     * What a visitor sees of a session before joining it: who hosts it, how many are in it and the
     * settings that hold in it, then the button to join (`?/join` of the session page), with a name
     * first while the browser has no profile. After leaving, the same joins again.
     */
    let {
        hostName,
        members,
        settings,
        needsName,
        left = false,
        invalidName = false,
    }: {
        hostName: string
        members: number
        settings: SessionSettings
        needsName: boolean
        left?: boolean
        invalidName?: boolean
    } = $props()

    let busy = $state(false)
</script>

<Card.Root>
    <Card.Header>
        <Card.Title>
            <h2>{left ? m.session_left_heading() : m.session_join_confirm_heading()}</h2>
        </Card.Title>
        <Card.Description>
            {left ? m.session_left_intro() : m.session_join_confirm_intro()}
        </Card.Description>
    </Card.Header>
    <Card.Content class="flex flex-col gap-4">
        <ul class="flex flex-col gap-2 text-sm">
            <li class="flex items-center gap-2">
                <CrownIcon class="size-4 shrink-0 text-primary" aria-hidden="true" />
                {m.session_join_host({ name: hostName })}
            </li>
            <li class="flex items-center gap-2">
                <UsersIcon class="size-4 shrink-0 text-primary" aria-hidden="true" />
                {m.session_members({ count: members })}
            </li>
        </ul>
        <section class="flex flex-col gap-3">
            <h3 class="text-sm font-medium">{m.session_join_settings()}</h3>
            <SettingsList {settings} details />
        </section>
        <form
            method="POST"
            action="?/join"
            class="flex flex-col gap-2 border-t pt-4"
            use:enhance={() => {
                busy = true
                return async ({ result, update }) => {
                    busy = false
                    if (result.type === "success")
                        toast.success(left ? m.session_rejoined() : m.session_joined())
                    else if (result.type === "failure" && result.data?.tooManyProfiles)
                        toast.error(m.profile_too_many())
                    else if (result.type === "failure" && result.data?.error)
                        toast.error(String(result.data.error))
                    else if (result.type !== "failure") toast.error(m.action_failed())
                    await update({ reset: false })
                }
            }}
        >
            {#if needsName}
                <NameForm
                    invalid={invalidName}
                    submit={m.session_join()}
                    confirm={m.agent_confirm_session_join()}
                />
                <p class="text-sm text-muted-foreground">{m.join_other_device()}</p>
            {:else}
                <Button
                    type="submit"
                    data-agent-confirm={m.agent_confirm_session_join()}
                    class="h-11 w-full sm:h-8 sm:w-auto"
                    disabled={busy}
                >
                    {left ? m.session_rejoin() : m.session_join()}
                </Button>
            {/if}
        </form>
    </Card.Content>
</Card.Root>
