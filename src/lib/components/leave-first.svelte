<script lang="ts">
    import BackToSession from "#lib/components/back-to-session.svelte"
    import * as Card from "#lib/components/ui/card/index.js"
    import { m } from "#lib/paraglide/messages.js"

    /**
     * Instead of joining or hosting while the visitor is in a session: they leave that one first,
     * or end it as its host (`own`), on its page.
     */
    let {
        session,
    }: { session: { id: string; hostName: string; own: boolean; signedIn: boolean } } = $props()

    const text = $derived(
        !session.own
            ? m.session_leave_first({ host: session.hostName })
            : session.signedIn
              ? m.session_end_first()
              : m.session_end_first_signin(),
    )
</script>

<Card.Root>
    <Card.Header>
        <Card.Title><h2>{m.session_leave_first_title()}</h2></Card.Title>
        <Card.Description>{text}</Card.Description>
    </Card.Header>
    <Card.Footer>
        <BackToSession {session} />
    </Card.Footer>
</Card.Root>
