<script lang="ts">
    import BackToSession from "#lib/components/back-to-session.svelte"
    import SessionSummaryCard from "#lib/components/session-summary.svelte"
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
    {/snippet}
</SessionSummaryCard>
