<script lang="ts">
    import ListCheckIcon from "@lucide/svelte/icons/list-check"
    import ListPlusIcon from "@lucide/svelte/icons/list-plus"
    import { runAction } from "#lib/actions.ts"
    import * as Tooltip from "#lib/components/ui/tooltip/index.js"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { m } from "#lib/paraglide/messages.js"

    /**
     * Adds an album to the pool as a whole, or, while it is there, takes its tracks out again, like
     * the pool button of a track. In a session that takes no pools it stays visible but disabled
     * and says why, as a tooltip and, because a tap opens none, as a toast.
     */
    let {
        id,
        name,
        inPool,
        canPool,
        path,
        withText = false,
    }: {
        /** Spotify's ID of the album. */
        id: string
        name: string
        /** The IDs of its tracks in the pool as part of the album; empty when it is not there. */
        inPool: string[]
        /** Whether pools play in this session. */
        canPool: boolean
        /** The session page whose form actions are used. */
        path: string
        /** Says what it does next to the icon, where the album is open; else an icon button. */
        withText?: boolean
    } = $props()

    let busy = $state(false)

    const pooled = $derived(inPool.length > 0)
    const reason = $derived(!canPool ? m.pool_unavailable() : null)

    async function toggle() {
        busy = true
        if (pooled) await runAction("unpool", { track: inPool }, m.pool_album_removed(), { path })
        else
            await runAction(
                "poolAlbum",
                { album: id },
                (data) => m.pool_added({ count: Number(data?.added ?? 0) }),
                { path },
            )
        busy = false
    }
</script>

<Tooltip.Root disabled={withText && reason === null}>
    <Tooltip.Trigger
        variant="outline"
        size={withText ? "default" : "icon"}
        class={withText ? "h-11 sm:h-8" : "size-11 shrink-0 sm:size-9"}
        aria-label={pooled ? m.pool_remove_album({ name }) : m.pool_add_album({ name })}
        aria-pressed={pooled}
        disabled={busy || reason !== null}
        focusableWhenDisabled
        ondisabledpress={() => reason && toast.info(reason)}
        onclick={toggle}
    >
        {#if pooled}
            <ListCheckIcon data-icon={withText ? "inline-start" : undefined} />
        {:else}
            <ListPlusIcon data-icon={withText ? "inline-start" : undefined} />
        {/if}
        {#if withText}
            {pooled ? m.pool_remove_album_short() : m.pool_add_album_short()}
        {/if}
    </Tooltip.Trigger>
    <Tooltip.Content>
        {reason ?? (pooled ? m.pool_remove_album_short() : m.pool_add_album_short())}
    </Tooltip.Content>
</Tooltip.Root>
