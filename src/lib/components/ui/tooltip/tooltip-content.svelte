<script lang="ts">
    import { TooltipContent } from "@ui-sdk/svelte/tooltip"
    import type { ComponentProps } from "svelte"
    import { cn } from "#lib/utils.js"

    /** The hint bubble: plain text only, it cannot be focused. */
    let {
        class: className,
        sideOffset = 4,
        ...restProps
    }: ComponentProps<typeof TooltipContent> = $props()
</script>

<TooltipContent
    {sideOffset}
    class={cn(
        "bg-foreground text-background z-50 w-fit max-w-xs origin-(--transform-origin) rounded-md px-3 py-1.5 text-xs text-balance transition-[opacity,scale] duration-100 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 data-instant:transition-none motion-reduce:transition-none",
        className,
    )}
    {...restProps}
/>
