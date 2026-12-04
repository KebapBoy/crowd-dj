<script lang="ts">
    import InboxIcon from "@lucide/svelte/icons/inbox"
    import { toast } from "#lib/components/ui/toast/index.js"
    import { enhance } from "$app/forms"
    import { resolve } from "$app/paths"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"

    /**
     * Sets up the host's inbox in their account. An account that does not allow playlists yet goes
     * to Spotify first (`/auth/allow-inbox`); else the page's `createInbox` action creates it
     * right away.
     */
    let { allowed }: { allowed: boolean } = $props()

    let busy = $state(false)

    const touch = "h-11 w-full sm:h-8 sm:w-auto"
</script>

<div class="flex w-full flex-col gap-3">
    {#if !allowed}
        <p class="text-sm text-muted-foreground">{m.inbox_scopes_hint()}</p>
        <Button href={resolve("/auth/allow-inbox")} class={touch}>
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
            <Button type="submit" class={touch} disabled={busy}>
                <InboxIcon data-icon="inline-start" />
                {m.inbox_create()}
            </Button>
        </form>
    {/if}
</div>
