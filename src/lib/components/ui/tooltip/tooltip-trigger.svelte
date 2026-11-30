<script lang="ts">
    import { TooltipTrigger } from "@ui-sdk/svelte/tooltip"
    import type { ComponentProps } from "svelte"
    import { buttonVariants, type ButtonLook } from "#lib/components/ui/button/index.js"
    import { cn } from "#lib/utils.js"

    /**
     * A button that a tooltip names or describes. With `disabled` and `focusableWhenDisabled` it
     * stays in the tab order and keeps its hover, so the tooltip can say why it does not work
     * (ui-sdk's TooltipTrigger has no such prop; this does what its docs describe for disabled
     * buttons: `aria-disabled` instead of the native attribute, presses ignored). `ondisabledpress`
     * runs when a soft-disabled trigger is pressed, so a touch screen, where a tap opens no
     * tooltip, can show the explanation another way (a toast).
     */
    let {
        class: className,
        variant = "default",
        size = "default",
        disabled,
        focusableWhenDisabled = false,
        onclick,
        ondisabledpress,
        ...restProps
    }: ComponentProps<typeof TooltipTrigger> &
        ButtonLook & { focusableWhenDisabled?: boolean; ondisabledpress?: () => void } = $props()

    const soft = $derived(Boolean(disabled && focusableWhenDisabled))
</script>

<TooltipTrigger
    class={cn(
        buttonVariants({ variant, size }),
        // data-disabled switches off pointer events, which the tooltip needs to open
        soft && "data-disabled:pointer-events-auto data-disabled:cursor-not-allowed",
        className,
    )}
    disabled={soft ? undefined : disabled}
    aria-disabled={soft ? "true" : undefined}
    data-disabled={soft ? "" : undefined}
    onclick={soft ? ondisabledpress : onclick}
    {...restProps}
/>
