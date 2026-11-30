<script lang="ts">
    import { PopoverContent } from "@ui-sdk/svelte/popover"
    import type { ComponentProps } from "svelte"
    import { cn } from "#lib/utils.js"

    /** The panel beside the trigger; it may hold fields and buttons. */
    let {
        class: className,
        sideOffset = 4,
        align = "center",
        ...restProps
    }: ComponentProps<typeof PopoverContent> = $props()
</script>

<PopoverContent
    {sideOffset}
    {align}
    class={cn(
        "bg-popover text-popover-foreground ring-foreground/10 z-50 flex max-h-(--available-height) w-72 origin-(--transform-origin) flex-col gap-2.5 overflow-y-auto rounded-lg border-0 p-4 text-sm shadow-md ring-1 transition-[opacity,scale] duration-100 outline-none data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 motion-reduce:transition-none",
        className,
    )}
    {...restProps}
/>
