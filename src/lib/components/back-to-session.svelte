<script lang="ts">
    import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left"
    import { resolve } from "$app/paths"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import { cn } from "#lib/utils.ts"

    /** A button back to the open session the visitor is in, if any. */
    let {
        session,
        class: className,
    }: { session: { id: string; hostName: string } | null; class?: string } = $props()
</script>

{#if session}
    <Button
        href={resolve("/s/[id]", { id: session.id })}
        class={cn("h-11 w-full sm:h-9 sm:w-auto", className)}
    >
        <ArrowLeftIcon data-icon="inline-start" />
        <span class="truncate">{m.session_back({ host: session.hostName })}</span>
    </Button>
{/if}
