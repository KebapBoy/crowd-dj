<script lang="ts">
    import type { Component, Snippet } from "svelte"
    import { cn } from "#lib/utils.ts"

    /**
     * The one thing a step asks to tap for, as a square panel: an icon, a sentence and below it
     * the button (`children`), all centered. `behind` fills the panel under them (the camera
     * preview), `covered` takes them away so only that shows; `failed` marks an icon and sentence
     * that report a failure.
     */
    let {
        icon: Icon,
        text,
        failed = false,
        covered = false,
        behind,
        children,
        class: className,
    }: {
        icon: Component<{ class?: string; "aria-hidden"?: "true" }>
        text: string
        failed?: boolean
        covered?: boolean
        behind?: Snippet
        children: Snippet
        class?: string
    } = $props()
</script>

<div
    class={cn(
        "relative aspect-square w-full max-w-xs self-center overflow-hidden rounded-xl border bg-muted",
        className,
    )}
>
    {@render behind?.()}
    {#if !covered}
        <div
            class="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"
        >
            <Icon
                class={cn("size-10", failed ? "text-destructive" : "text-muted-foreground")}
                aria-hidden="true"
            />
            <p class={cn("text-sm text-balance", !failed && "text-muted-foreground")}>{text}</p>
            {@render children()}
        </div>
    {/if}
</div>
