<script lang="ts">
    import { TabsTab } from "@ui-sdk/svelte/tabs"
    import type { ComponentProps } from "svelte"
    import { cn } from "#lib/utils.js"

    /**
     * `explainDisabled`: a disabled tab keeps its pointer events and shows a not-allowed cursor, so a
     * tooltip around it can open on hover (it stays focusable by arrow keys and is never selected).
     */
    let {
        class: className,
        explainDisabled = false,
        ...restProps
    }: ComponentProps<typeof TabsTab> & { explainDisabled?: boolean } = $props()
</script>

<TabsTab
    class={cn(
        "text-foreground/60 hover:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:outline-ring dark:text-muted-foreground dark:hover:text-foreground data-selected:bg-background data-selected:text-green-700 data-selected:hover:text-green-700 dark:data-selected:border-input dark:data-selected:bg-input/30 dark:data-selected:text-primary dark:data-selected:hover:text-primary relative inline-flex h-[calc(100%_-_1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 text-sm font-medium whitespace-nowrap transition-all group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start focus-visible:ring-[3px] focus-visible:outline-1 data-disabled:pointer-events-none data-disabled:opacity-50 data-selected:shadow-sm [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        explainDisabled && "data-disabled:pointer-events-auto data-disabled:cursor-not-allowed",
        className,
    )}
    {...restProps}
/>
