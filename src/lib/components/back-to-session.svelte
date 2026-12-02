<script lang="ts">
    import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left"
    import { resolve } from "$app/paths"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"

    /** A button back to the open session the visitor is in, if any. */
    let { session }: { session: { id: string; hostName: string } | null } = $props()
</script>

{#if session}
    <Button href={resolve("/s/[id]", { id: session.id })} class="h-11 w-full sm:h-9 sm:w-auto">
        <ArrowLeftIcon data-icon="inline-start" />
        {m.session_back({ host: session.hostName })}
    </Button>
{/if}
