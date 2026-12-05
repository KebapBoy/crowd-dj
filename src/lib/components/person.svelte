<script lang="ts">
    import UserRoundIcon from "@lucide/svelte/icons/user-round"
    import { m } from "#lib/paraglide/messages.js"
    import { cn } from "#lib/utils.ts"

    /**
     * A participant as the start page shows them: a person icon and the name. The one looking at
     * it sees themselves highlighted in the accent color. Without a name (someone hidden in an
     * anonymous session) only the icon shows.
     */
    let {
        name,
        me = false,
        class: className,
    }: { name: string | null; me?: boolean; class?: string } = $props()
</script>

<span
    class={cn(
        // The same size for everyone, so names line up; only one's own gets the color
        "flex w-fit max-w-full min-w-0 items-center gap-1 rounded-full py-0.5 pr-2 pl-1.5 text-sm font-medium",
        me ? "bg-primary/10 text-primary" : "text-foreground",
        className,
    )}
>
    <UserRoundIcon class="size-4 shrink-0" aria-hidden="true" />
    {#if name}<span class="truncate">{name}</span>{/if}
    {#if me}<span class="sr-only">({m.you()})</span>{/if}
</span>
