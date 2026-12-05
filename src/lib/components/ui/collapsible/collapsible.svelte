<script lang="ts">
    import { Collapsible } from "@ui-sdk/svelte/collapsible"
    import type { ComponentProps } from "svelte"
    import { cn } from "#lib/utils.js"

    let {
        class: className,
        open = $bindable(),
        ...restProps
    }: ComponentProps<typeof Collapsible> = $props()
</script>

<Collapsible bind:open class={cn("group/collapsible", className)} {...restProps} />
