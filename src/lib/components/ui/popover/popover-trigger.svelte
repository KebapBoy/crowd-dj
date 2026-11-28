<script lang="ts">
    import { PopoverTrigger } from '@ui-sdk/svelte/popover'
    import type { ComponentProps } from 'svelte'
    import { buttonVariants, type ButtonLook } from '#lib/components/ui/button/index.js'
    import { cn } from '#lib/utils.js'

    let {
        class: className,
        variant = 'default',
        size = 'default',
        ...restProps
    }: ComponentProps<typeof PopoverTrigger> & ButtonLook = $props()
</script>

<PopoverTrigger class={cn(buttonVariants({ variant, size }), className)} {...restProps} />
