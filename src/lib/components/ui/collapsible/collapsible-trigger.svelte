<script lang="ts">
    import { CollapsibleTrigger } from "@ui-sdk/svelte/collapsible"
    import type { ComponentProps } from "svelte"
    import { buttonVariants, type ButtonLook } from "#lib/components/ui/button/index.js"
    import { cn } from "#lib/utils.js"

    let {
        class: className,
        variant = "ghost",
        size = "default",
        ...restProps
    }: ComponentProps<typeof CollapsibleTrigger> & ButtonLook = $props()
</script>

<CollapsibleTrigger class={cn(buttonVariants({ variant, size }), className)} {...restProps} />
