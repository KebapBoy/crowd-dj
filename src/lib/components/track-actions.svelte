<script lang="ts">
    import CheckIcon from "@lucide/svelte/icons/check"
    import ListCheckIcon from "@lucide/svelte/icons/list-check"
    import ListMusicIcon from "@lucide/svelte/icons/list-music"
    import ListPlusIcon from "@lucide/svelte/icons/list-plus"
    import { runAction } from "#lib/actions.ts"
    import * as Tooltip from "#lib/components/ui/tooltip/index.js"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { m } from "#lib/paraglide/messages.js"

    /**
     * Wish a track in the session (press again to take the wish back) or add it to (or remove it
     * from) the pool. The call to action (a wish, or the pool in a pool-only session) is filled and
     * sits on the far right; what the session does not take stays visible but disabled and says why,
     * as a tooltip and, because a tap opens none, as a toast.
     */
    let {
        id,
        title,
        inPool,
        wish,
        canWish,
        canPool,
        path,
    }: {
        id: string
        title: string
        inPool: boolean
        /** This person's wish of the track in this session: open, or played already. */
        wish: { id: string; played: boolean } | null
        /** Whether wishes are taken in this session. */
        canWish: boolean
        /** Whether pools play in this session. */
        canPool: boolean
        /** The session page whose form actions are used. */
        path: string
    } = $props()

    let busy = $state(false)

    /** Wished and not played yet: pressing the button takes the wish back. */
    const openWish = $derived(wish && !wish.played ? wish : null)
    const wishReason = $derived(
        !canWish ? m.wish_unavailable() : wish?.played ? m.wish_played_already() : null,
    )
    const poolReason = $derived(!canPool ? m.pool_unavailable() : null)

    async function run(action: string, fields: Record<string, string>, success: string) {
        busy = true
        await runAction(action, fields, success, { path })
        busy = false
    }
</script>

{#snippet wishButton()}
    <Tooltip.Root>
        <Tooltip.Trigger
            variant={canWish ? "default" : "outline"}
            size="icon"
            class="size-11 shrink-0 sm:size-9"
            aria-label={openWish ? m.wish_withdraw({ title }) : m.wish_track({ title })}
            aria-pressed={openWish !== null}
            data-agent-confirm={openWish ? m.agent_confirm_wish_withdraw({ title }) : undefined}
            disabled={busy || wishReason !== null}
            focusableWhenDisabled
            ondisabledpress={() => wishReason && toast.info(wishReason)}
            onclick={() =>
                openWish
                    ? run("withdraw", { wish: openWish.id }, m.wish_withdrawn())
                    : run("wish", { track: id }, m.wish_added())}
        >
            {#if wish}
                <CheckIcon />
            {:else}
                <ListMusicIcon />
            {/if}
        </Tooltip.Trigger>
        <Tooltip.Content>
            {wishReason ?? (openWish ? m.wish_take_back() : m.wish_add())}
        </Tooltip.Content>
    </Tooltip.Root>
{/snippet}

{#snippet poolButton()}
    <Tooltip.Root>
        <Tooltip.Trigger
            variant={canWish ? "outline" : "default"}
            size="icon"
            class="size-11 shrink-0 sm:size-9"
            aria-label={inPool ? m.pool_remove_track({ title }) : m.pool_add_track({ title })}
            aria-pressed={inPool}
            disabled={busy || poolReason !== null}
            focusableWhenDisabled
            ondisabledpress={() => poolReason && toast.info(poolReason)}
            onclick={() =>
                inPool
                    ? run("unpool", { track: id }, m.pool_removed())
                    : run("pool", { track: id }, m.pool_added({ count: 1 }))}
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
