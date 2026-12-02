<script lang="ts" module>
    /**
     * The closing of the last invitation, which the next one waits for: else its first request may
     * reach the server first and still find the old one open, and so get its code.
     */
    let closing: Promise<unknown> = Promise.resolve()
</script>

<script lang="ts">
    import { Skeleton } from "#lib/components/ui/skeleton/index.js"
    import { m } from "#lib/paraglide/messages.js"

    /**
     * The session's join code while the invitation showing it is open (`active`): fetched when it
     * opens and the same until it closes (also after the tab slept in the background). The server
     * keeps it valid only as long as this keeps saying so (`/s/<id>/code`), so it ends with the
     * dialog.
     */
    let { sessionId, origin, active }: { sessionId: string; origin: string; active: boolean } =
        $props()

    /** How often the open invitation says it is still open; well within the code's 90 seconds. */
    const KEEP_MS = 15 * 1000

    let code = $state<string | null>(null)
    let failed = $state(false)

    /** A random id for this invitation (also outside secure pages, unlike `randomUUID`). */
    function holderId(): string {
        const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
            byte.toString(16).padStart(2, "0"),
        ).join("")
        return [
            hex.slice(0, 8),
            hex.slice(8, 12),
            hex.slice(12, 16),
            hex.slice(16, 20),
            hex.slice(20),
        ].join("-")
    }

    $effect(() => {
        if (!active) return
        // Each opening is a new invitation, with its own code
        const holder = holderId()
        const url = `/s/${encodeURIComponent(sessionId)}/code`
        const send = (body: object) =>
            fetch(url, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ holder, ...body }),
                // Still sent when the dialog closes as the page goes away
                keepalive: true,
            })
        let stopped = false
        /** Says the invitation is still open; the code it gets is the one it has had all along. */
        async function keep() {
            try {
                const response = await send({})
                if (stopped) return
                if (!response.ok) throw new Error(String(response.status))
                const given = ((await response.json()) as { code: string }).code
                if (stopped) return
                // Only differs after a restart of the server, when the old one no longer works
                if (given !== code) code = given
                failed = false
            } catch {
                if (stopped) return
                // A hiccup (e.g. waking up without network yet) keeps the code on screen
                failed = code === null
            }
        }
        // A tab in the background may sleep: say so again as soon as it is back
        const woke = () => {
            if (document.visibilityState === "visible") keep()
        }
        closing.then(keep)
        const timer = setInterval(keep, KEEP_MS)
        document.addEventListener("visibilitychange", woke)
        return () => {
            stopped = true
            clearInterval(timer)
            document.removeEventListener("visibilitychange", woke)
            // Only closing the dialog ends the code; a tab that is closed lets it run out
            closing = send({ closed: true }).catch(() => {})
            code = null
        }
    })
</script>

{#if !failed}
    <div class="flex flex-col items-center gap-2">
        <p class="text-center text-sm text-balance text-muted-foreground">
            {m.session_code({ origin })}
        </p>
        {#if code}
            <p class="font-mono text-4xl font-semibold tracking-[0.25em] tabular-nums">
                {code.slice(0, 3)}&thinsp;{code.slice(3)}
            </p>
        {:else}
            <Skeleton class="h-10 w-48" />
        {/if}
        <p class="text-center text-xs text-muted-foreground">{m.session_code_while_open()}</p>
    </div>
{/if}
