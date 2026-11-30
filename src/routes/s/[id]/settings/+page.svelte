<script lang="ts">
    import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left"
    import CheckIcon from "@lucide/svelte/icons/check"
    import CircleAlertIcon from "@lucide/svelte/icons/circle-alert"
    import LoaderIcon from "@lucide/svelte/icons/loader-circle"
    import { invalidateAll } from "$app/navigation"
    import { resolve } from "$app/paths"
    import InboxCreate from "#lib/components/inbox-create.svelte"
    import InboxSettings from "#lib/components/inbox-settings.svelte"
    import SessionSettings, { type SaveStatus } from "#lib/components/session-settings.svelte"
    import { Button } from "#lib/components/ui/button/index.js"
    import * as Card from "#lib/components/ui/card/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import { cn } from "#lib/utils.ts"
    import type { PageProps } from "./$types"

    let { data }: PageProps = $props()

    let status = $state<SaveStatus>("idle")

    // Settings changed elsewhere (another device of the host) are loaded when the page shows again,
    // so the next change here does not send old values back; not while a save runs
    $effect(() => {
        const visible = () => {
            if (document.visibilityState === "visible" && status !== "saving") invalidateAll()
        }
        document.addEventListener("visibilitychange", visible)
        return () => document.removeEventListener("visibilitychange", visible)
    })

    /** Lets the host's account hold inbox playlists, then creates this session's. */
    const inboxAllowHref = $derived(
        `${resolve("/auth/allow-inbox")}?session=${encodeURIComponent(data.session.id)}`,
    )
</script>

<svelte:head>
    <title>{m.session_settings_heading()} · {m.app_name()}</title>
    <meta name="robots" content="noindex" />
</svelte:head>

<div class="mx-auto flex max-w-2xl flex-col gap-4 sm:gap-6">
    <div
        class="sticky top-[calc(var(--spacing)*14+1px)] z-30 -mx-4 flex items-center justify-between gap-3 bg-background/90 px-4 py-1 backdrop-blur sm:top-[calc(var(--spacing)*12+1px)]"
    >
        <Button
            variant="ghost"
            href={resolve("/s/[id]", { id: data.session.id })}
            class="h-11 sm:h-8"
        >
            <ArrowLeftIcon data-icon="inline-start" />
            {m.session_settings_back()}
        </Button>
        <p
            class={cn(
                "flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground",
                status === "failed" && "text-destructive",
            )}
            aria-live="polite"
        >
            {#if status === "saving"}
                <LoaderIcon class="size-4 shrink-0 animate-spin" aria-hidden="true" />
                {m.session_settings_saving()}
            {:else if status === "saved"}
                <CheckIcon class="size-4 shrink-0 text-primary" aria-hidden="true" />
                {m.session_settings_saved()}
            {:else if status === "failed"}
                <CircleAlertIcon class="size-4 shrink-0" aria-hidden="true" />
                {m.session_settings_not_saved()}
            {/if}
        </p>
    </div>

    <h1 class="text-2xl font-semibold tracking-tight">{m.session_settings_heading()}</h1>

    <Card.Root>
        <Card.Header>
            <Card.Title><h2>{m.session_settings()}</h2></Card.Title>
        </Card.Header>
        <Card.Content>
            <!-- Freshly loaded settings set up the form anew (its switches keep their own state) -->
            {#key data.settings}
                <SessionSettings settings={data.settings} bind:status />
            {/key}
        </Card.Content>
    </Card.Root>

    <Card.Root id="inbox">
        <Card.Header>
            <Card.Title><h2>{m.inbox_session_heading()}</h2></Card.Title>
            <Card.Description>{m.inbox_session_intro()}</Card.Description>
        </Card.Header>
        <Card.Content>
            {#if data.sessionInbox}
                <InboxSettings
                    inbox={data.sessionInbox}
                    allowed={data.sessionInbox.allowed}
                    allowHref={data.sessionInbox.inPlayer
                        ? `${inboxAllowHref}&player=1`
                        : inboxAllowHref}
                    player={data.inboxOwners.player?.name}
                />
            {:else}
                <InboxCreate
                    owners={data.inboxOwners}
                    label={m.inbox_session_create()}
                    allowHref={inboxAllowHref}
                />
            {/if}
        </Card.Content>
    </Card.Root>
</div>
