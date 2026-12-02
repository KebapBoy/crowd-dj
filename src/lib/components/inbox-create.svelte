<script lang="ts">
    import InboxIcon from "@lucide/svelte/icons/inbox"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { enhance } from "$app/forms"
    import { resolve } from "$app/paths"
    import { Button } from "#lib/components/ui/button/index.js"
    import { Label } from "#lib/components/ui/label/index.js"
    import * as RadioGroup from "#lib/components/ui/radio-group/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import type { InboxOwners } from "#lib/server/inboxes.ts"

    /**
     * Sets up the host's inbox in the account they pick: their own, or their player's when they
     * have one. An account that does not allow playlists yet goes to Spotify first
     * (`/auth/allow-inbox`, with `player=1` for the player); else the page's `createInbox`
     * action creates it right away.
     */
    let { owners }: { owners: InboxOwners } = $props()

    let owner = $state<"host" | "player">("host")
    let busy = $state(false)

    const allowed = $derived(owner === "player" ? (owners.player?.allowed ?? false) : owners.host)
    const href = $derived(
        owner === "player"
            ? `${resolve("/auth/allow-inbox")}?player=1`
            : resolve("/auth/allow-inbox"),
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
            {m.inbox_create()}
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
                {m.inbox_create()}
            </Button>
        </form>
    {/if}
</div>
