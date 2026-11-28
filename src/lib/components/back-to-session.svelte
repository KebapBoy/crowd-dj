<script lang="ts">
    import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left'
    import { resolve } from '$app/paths'
    import { Button } from '#lib/components/ui/button/index.js'
    import { m } from '#lib/paraglide/messages.js'

    let { sessions }: { sessions: { id: string; hostName: string }[] } = $props()
</script>

{#each sessions as { id, hostName } (id)}
    <Button href={resolve('/s/[id]', { id })} class="h-11 w-full sm:h-9 sm:w-auto">
        <ArrowLeftIcon data-icon="inline-start" />
        {m.session_back({ host: hostName })}
    </Button>
{/each}
