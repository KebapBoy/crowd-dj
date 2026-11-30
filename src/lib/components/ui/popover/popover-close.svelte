<script lang="ts">
    import { PopoverClose } from "@ui-sdk/svelte/popover"
    import type { ComponentProps } from "svelte"
    import { buttonVariants, type ButtonLook } from "#lib/components/ui/button/index.js"
    import { cn } from "#lib/utils.js"

    let {
        class: className,
        variant = "default",
        size = "default",
        ...restProps
    }: ComponentProps<typeof PopoverClose> & ButtonLook = $props()
</script>

<PopoverClose class={cn(buttonVariants({ variant, size }), className)} {...restProps} />
