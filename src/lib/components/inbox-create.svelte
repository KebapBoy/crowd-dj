<script lang="ts">
    import InboxIcon from "@lucide/svelte/icons/inbox"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { enhance } from "$app/forms"
    import { Button } from "#lib/components/ui/button/index.js"
    import { Label } from "#lib/components/ui/label/index.js"
    import * as RadioGroup from "#lib/components/ui/radio-group/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import type { InboxOwners } from "#lib/server/inboxes.ts"

    /**
     * Sets up an inbox in the account the host picks: their own, or their player's when they have
     * one. An account that does not allow playlists yet goes to Spotify first (`allowHref`, with
     * `player=1` for the player); else the page's `createInbox` action creates it right away.
     */
    let {
        owners,
        label,
        allowHref,
    }: {
        owners: InboxOwners
        /** What the button says. */
        label: string
        /** Where the host's own account allows inbox playlists (with its query, if any). */
        allowHref: string
    } = $props()

    let owner = $state<"host" | "player">("host")
    let busy = $state(false)

    const allowed = $derived(owner === "player" ? (owners.player?.allowed ?? false) : owners.host)
    const href = $derived(
        owner === "player"
            ? `${allowHref}${allowHref.includes("?") ? "&" : "?"}player=1`
            : allowHref,
    )
    const touch = "h-11 w-full sm:h-8 sm:w-auto"
</script>

<div class="flex w-full flex-col gap-3">
    {#if owners.player}
        <RadioGroup.Root bind:value={owner} aria-label={m.inbox_owner_label()} class="gap-3">
            <Label class="flex cursor-pointer items-center gap-3 font-normal">
                <RadioGroup.Item value="host" />
                {m.inbox_owner_host()}
            </Label>
            <Label class="flex cursor-pointer items-center gap-3 font-normal">
                <RadioGroup.Item value="player" />
                <span class="min-w-0 truncate">
                    {m.inbox_owner_player({ name: owners.player.name })}
                </span>
            </Label>
        </RadioGroup.Root>
    {/if}
    {#if !allowed}
        <p class="text-sm text-muted-foreground">
            {owner === "player" ? m.inbox_owner_player_hint() : m.inbox_scopes_hint()}
        </p>
        <Button {href} class={touch}>
            <InboxIcon data-icon="inline-start" />
            {label}
        </Button>
    {:else}
        <form
            method="POST"
            action="?/createInbox"
            class="w-full sm:w-auto"
            use:enhance={() => {
                busy = true
                return async ({ result, update }) => {
                    busy = false
                    if (result.type === "success") toast.success(m.inbox_created())
                    else if (result.type === "error")
                        toast.error(result.error?.message ?? m.action_failed())
                    else toast.error(m.action_failed())
                    await update()
                }
            }}
        >
            <input type="hidden" name="owner" value={owner} />
            <Button type="submit" class={touch} disabled={busy}>
                <InboxIcon data-icon="inline-start" />
                {label}
            </Button>
        </form>
    {/if}
</div>
