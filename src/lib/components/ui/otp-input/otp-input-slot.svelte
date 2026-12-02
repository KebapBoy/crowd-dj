<script lang="ts">
    import { OTPInputSlot } from "@ui-sdk/svelte/otp-input"
    import type { ComponentProps } from "svelte"
    import { cn } from "#lib/utils.js"

    /** One character of the code, with a blinking caret while it is where typing goes. */
    let { class: className, ...restProps }: ComponentProps<typeof OTPInputSlot> = $props()
</script>

<OTPInputSlot
    class={cn(
        "dark:bg-input/30 border-input data-active:border-ring data-active:ring-ring/50 aria-invalid:border-destructive relative flex size-9 items-center justify-center border-y border-r text-base transition-all outline-none first:rounded-l-lg first:border-l last:rounded-r-lg data-active:z-10 data-active:ring-3",
        className,
    )}
    {...restProps}
>
    {#snippet children(state)}
        {state.char}
        {#if state.hasFakeCaret}
            <span class="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span class="h-4 w-px animate-caret-blink bg-foreground motion-reduce:animate-none"
                ></span>
            </span>
        {/if}
    {/snippet}
</OTPInputSlot>
