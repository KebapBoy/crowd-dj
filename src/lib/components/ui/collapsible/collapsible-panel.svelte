<script lang="ts">
    import { CollapsiblePanel } from "@ui-sdk/svelte/collapsible"
    import type { ComponentProps } from "svelte"
    import { cn } from "#lib/utils.js"

    let { class: className, ...restProps }: ComponentProps<typeof CollapsiblePanel> = $props()
</script>

<CollapsiblePanel
    class={cn(
        "h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-starting-style:h-0 data-ending-style:h-0 motion-reduce:transition-none",
        className,
    )}
    {...restProps}
/>
