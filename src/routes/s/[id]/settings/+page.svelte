<script lang="ts">
    import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left'
    import InboxIcon from '@lucide/svelte/icons/inbox'
    import { toast } from '#lib/components/ui/toast/index.js'
    import { enhance } from '$app/forms'
    import { resolve } from '$app/paths'
    import InboxSettings from '#lib/components/inbox-settings.svelte'
    import SessionSettings from '#lib/components/session-settings.svelte'
    import { Button } from '#lib/components/ui/button/index.js'
    import * as Card from '#lib/components/ui/card/index.js'
    import { m } from '#lib/paraglide/messages.js'
    import type { PageProps } from './$types'

    let { data }: PageProps = $props()

    const formId = 'session-settings'
    let saving = $state(false)
    let busy = $state(false)

    /** Lets the host's account hold inbox playlists, then creates this session's. */
    const inboxAllowHref = $derived(
        `${resolve('/auth/allow-inbox')}?session=${encodeURIComponent(data.session.id)}`
    )
</script>

<svelte:head>
    <title>{m.session_settings_heading()} · {m.app_name()}</title>
    <meta name="robots" content="noindex" />
</svelte:head>

<div class="mx-auto flex max-w-2xl flex-col gap-4 sm:gap-6">
    <div class="flex items-center justify-between gap-3">
        <Button
            variant="ghost"
            href={resolve('/s/[id]', { id: data.session.id })}
            class="h-11 sm:h-8"
        >
            <ArrowLeftIcon data-icon="inline-start" />
            {m.session_settings_back()}
        </Button>
        <Button
            type="submit"
            form={formId}
            data-agent-confirm={m.agent_confirm_session_settings()}
            class="h-11 sm:h-8"
            disabled={saving}
        >
            {m.save()}
        </Button>
    </div>

    <h1 class="text-2xl font-semibold tracking-tight">{m.session_settings_heading()}</h1>

    <Card.Root>
        <Card.Header>
            <Card.Title><h2>{m.session_settings()}</h2></Card.Title>
        </Card.Header>
        <Card.Content>
            <SessionSettings settings={data.settings} id={formId} bind:busy={saving} />
        </Card.Content>
    </Card.Root>

    <Card.Root id="inbox">
        <Card.Header>
            <Card.Title><h2>{m.inbox_session_heading()}</h2></Card.Title>
            <Card.Description>{m.inbox_session_intro()}</Card.Description>
        </Card.Header>
        {#if data.sessionInbox.inbox}
            <Card.Content>
                <InboxSettings
                    inbox={data.sessionInbox.inbox}
                    allowed={data.sessionInbox.allowed}
                    allowHref={inboxAllowHref}
                />
            </Card.Content>
        {:else}
            <Card.Footer>
                {#if data.sessionInbox.allowed}
                    <form
                        method="POST"
                        action="?/createInbox"
                        class="w-full sm:w-auto"
                        use:enhance={() => {
                            busy = true
                            return async ({ result, update }) => {
                                busy = false
                                if (result.type === 'success') toast.success(m.inbox_created())
                                else if (result.type === 'error')
                                    toast.error(result.error?.message ?? m.action_failed())
                                else toast.error(m.action_failed())
                                await update()
                            }
                        }}
                    >
                        <Button type="submit" class="h-11 w-full sm:h-8 sm:w-auto" disabled={busy}>
                            <InboxIcon data-icon="inline-start" />
                            {m.inbox_session_create()}
                        </Button>
                    </form>
                {:else}
                    <Button href={inboxAllowHref} class="h-11 w-full sm:h-8 sm:w-auto">
                        <InboxIcon data-icon="inline-start" />
                        {m.inbox_session_create()}
                    </Button>
                {/if}
            </Card.Footer>
        {/if}
    </Card.Root>
</div>
