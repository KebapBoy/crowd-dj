<script lang="ts">
    import type { Snippet } from "svelte"
    import TrackCard from "#lib/components/track-card.svelte"
    import * as Card from "#lib/components/ui/card/index.js"
    import { keepLive } from "#lib/live.svelte.ts"
    import { m } from "#lib/paraglide/messages.js"
    import { getLocale } from "#lib/paraglide/runtime.js"
    import type { SessionSummary } from "#lib/server/guards.ts"
    import { cn } from "#lib/utils.ts"

    /**
     * The visitor's session at a glance, kept up to date: who they are in it with, and what plays
     * (beside it from tablets on).
     */
    let {
        session,
        title,
        hint,
        action,
        class: className,
    }: {
        session: SessionSummary
        title: Snippet
        /** A sentence after the one about the session. */
        hint?: string
        /** The button in the footer. */
        action: Snippet
        class?: string
    } = $props()

    /** "A, B, C and 2 more", or empty when nobody else is in it. */
    const names = $derived(
        new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(
            session.more > 0
                ? [...session.names, m.summary_more({ count: session.more })]
                : session.names,
        ),
    )
    const sentence = $derived.by(() => {
        if (session.own) return names ? m.summary_own_with({ names }) : m.session_running()
        const host = session.hostName
        return names ? m.summary_guest_with({ host, names }) : m.start_current_guest({ host })
    })

    keepLive(
        () => session.id,
        () => true,
    )
</script>

<Card.Root class={cn(className)}>
    <div class="grid gap-(--card-spacing) md:grid-cols-2 md:items-center">
        <Card.Header>
            <Card.Title>{@render title()}</Card.Title>
            <Card.Description class="break-words">
                {sentence}
                {hint}
            </Card.Description>
        </Card.Header>
        <Card.Content class="min-w-0">
            {#if session.track}
                <TrackCard track={session.track} spotifyLink={false} />
            {:else}
                <p class="text-sm text-muted-foreground">{m.summary_nothing_plays()}</p>
            {/if}
        </Card.Content>
    </div>
    <Card.Footer>
        {@render action()}
    </Card.Footer>
</Card.Root>
