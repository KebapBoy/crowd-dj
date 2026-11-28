<script lang="ts">
    import { PopoverDescription } from '@ui-sdk/svelte/popover'
    import type { ComponentProps } from 'svelte'
    import { cn } from '#lib/utils.js'

    let { class: className, ...restProps }: ComponentProps<typeof PopoverDescription> = $props()
</script>

<PopoverDescription class={cn('text-muted-foreground text-sm', className)} {...restProps} />
