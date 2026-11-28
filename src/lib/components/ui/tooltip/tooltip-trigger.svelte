<script lang="ts">
    import { TooltipTrigger } from '@ui-sdk/svelte/tooltip'
    import type { ComponentProps } from 'svelte'
    import { buttonVariants, type ButtonLook } from '#lib/components/ui/button/index.js'
    import { cn } from '#lib/utils.js'

    /**
     * A button that a tooltip names or describes. With `disabled` and `focusableWhenDisabled` it
     * stays in the tab order and keeps its hover, so the tooltip can say why it does not work
     * (ui-sdk's TooltipTrigger has no such prop; this does what its docs describe for disabled
     * buttons: `aria-disabled` instead of the native attribute, presses ignored).
     */
    let {
        class: className,
        variant = 'default',
        size = 'default',
        disabled,
        focusableWhenDisabled = false,
        onclick,
        ...restProps
    }: ComponentProps<typeof TooltipTrigger> &
        ButtonLook & { focusableWhenDisabled?: boolean } = $props()

    const soft = $derived(Boolean(disabled && focusableWhenDisabled))
</script>

<TooltipTrigger
    class={cn(
        buttonVariants({ variant, size }),
        // data-disabled switches off pointer events, which the tooltip needs to open
        soft && 'data-disabled:pointer-events-auto data-disabled:cursor-not-allowed',
        className
    )}
    disabled={soft ? undefined : disabled}
    aria-disabled={soft ? 'true' : undefined}
    data-disabled={soft ? '' : undefined}
    onclick={soft ? undefined : onclick}
    {...restProps}
/>
