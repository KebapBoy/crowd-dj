<script lang="ts">
    import LogInIcon from "@lucide/svelte/icons/log-in"
    import { resolve } from "$app/paths"
    import BackToSession from "#lib/components/back-to-session.svelte"
    import SessionSummaryCard from "#lib/components/session-summary.svelte"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import type { SessionSummary } from "#lib/server/guards.ts"

    /**
     * Instead of joining or hosting while the visitor is in a session: they leave that one first,
     * or end it as its host (`own`), on its page.
     */
    let { session }: { session: SessionSummary } = $props()

    const hint = $derived(
        !session.own
            ? m.session_leave_first()
            : session.signedIn
              ? m.session_end_first()
              : m.session_end_first_signin(),
    )
</script>

<SessionSummaryCard {session} {hint}>
    {#snippet title()}
        <h2>{m.session_leave_first_title()}</h2>
    {/snippet}
    {#snippet action()}
        <BackToSession {session} />
        {#if session.own && !session.signedIn}
            <Button href={resolve("/host")} variant="outline" class="h-11 w-full sm:h-9 sm:w-auto">
                <LogInIcon data-icon="inline-start" />
                {m.sign_in_spotify()}
            </Button>
        {/if}
    {/snippet}
</SessionSummaryCard>
