<script lang="ts">
    import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left"
    import { resolve } from "$app/paths"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"

    /**
     * The wide button back to the open session the visitor is in, if any: the same at the top of
     * every page that leads away from the session.
     */
    let { session }: { session: { id: string; hostName: string } | null } = $props()
</script>

{#if session}
    <Button href={resolve("/s/[id]", { id: session.id })} class="h-11 w-full sm:h-9 sm:w-auto">
        <ArrowLeftIcon data-icon="inline-start" />
        <span class="truncate">{m.session_back({ host: session.hostName })}</span>
    </Button>
{/if}
