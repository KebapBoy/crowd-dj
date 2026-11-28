<script lang="ts">
    import CheckIcon from '@lucide/svelte/icons/check'
    import ListCheckIcon from '@lucide/svelte/icons/list-check'
    import ListMusicIcon from '@lucide/svelte/icons/list-music'
    import ListPlusIcon from '@lucide/svelte/icons/list-plus'
    import { runAction } from '#lib/actions.ts'
    import * as Tooltip from '#lib/components/ui/tooltip/index.js'
    import { toast } from '#lib/components/ui/toast/index.js'
    import { m } from '#lib/paraglide/messages.js'

    /**
     * Wish a track in the session or add it to (or remove it from) the pool. The call to action
     * (a wish, or the pool in a pool-only session) is filled and sits on the far right; what the
     * session does not take stays visible but disabled and says why, as a tooltip and, because a tap
     * opens none, as a toast.
     */
    let {
        id,
        title,
        inPool,
        wished,
        canWish,
        canPool
    }: {
        id: string
        title: string
        inPool: boolean
        /** Wished by this person in this session already. */
        wished: boolean
        /** Whether wishes are taken in this session. */
        canWish: boolean
        /** Whether pools play in this session. */
        canPool: boolean
    } = $props()

    let busy = $state(false)

    const wishReason = $derived(!canWish ? m.wish_unavailable() : wished ? m.wish_already() : null)
    const poolReason = $derived(!canPool ? m.pool_unavailable() : null)

    async function run(action: string, success: string) {
        busy = true
        await runAction(action, { track: id }, success)
        busy = false
    }
</script>

{#snippet wishButton()}
    <Tooltip.Root>
        <Tooltip.Trigger
            variant={canWish ? 'default' : 'outline'}
            size="icon"
            class="size-11 shrink-0 sm:size-9"
            aria-label={m.wish_track({ title })}
            disabled={busy || wishReason !== null}
            focusableWhenDisabled
            ondisabledpress={() => wishReason && toast.info(wishReason)}
            onclick={() => run('wish', m.wish_added())}
        >
            {#if wished}
                <CheckIcon />
            {:else}
                <ListMusicIcon />
            {/if}
        </Tooltip.Trigger>
        <Tooltip.Content>{wishReason ?? m.wish_add()}</Tooltip.Content>
    </Tooltip.Root>
{/snippet}

{#snippet poolButton()}
    <Tooltip.Root>
        <Tooltip.Trigger
            variant={canWish ? 'outline' : 'default'}
            size="icon"
            class="size-11 shrink-0 sm:size-9"
            aria-label={inPool ? m.pool_remove_track({ title }) : m.pool_add_track({ title })}
            aria-pressed={inPool}
            disabled={busy || poolReason !== null}
            focusableWhenDisabled
            ondisabledpress={() => poolReason && toast.info(poolReason)}
            onclick={() =>
                inPool ? run('unpool', m.pool_removed()) : run('pool', m.pool_added({ count: 1 }))}
        >
            {#if inPool}
                <ListCheckIcon />
            {:else}
                <ListPlusIcon />
            {/if}
        </Tooltip.Trigger>
        <Tooltip.Content>
            {poolReason ?? (inPool ? m.pool_remove() : m.pool_add())}
        </Tooltip.Content>
    </Tooltip.Root>
{/snippet}

<div class="flex shrink-0 items-center gap-1">
    {#if canWish}
        {@render poolButton()}
        {@render wishButton()}
    {:else}
        {@render wishButton()}
        {@render poolButton()}
    {/if}
</div>
