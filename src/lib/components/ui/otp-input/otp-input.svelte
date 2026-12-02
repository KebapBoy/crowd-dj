<script lang="ts">
    import { OTPInput } from "@ui-sdk/svelte/otp-input"
    import type { ComponentProps } from "svelte"
    import { cn } from "#lib/utils.js"

    /** A code typed into single slots, one per character (shadcn-svelte's InputOTP). */
    let {
        class: className,
        value = $bindable(),
        ...restProps
    }: ComponentProps<typeof OTPInput> = $props()
</script>

<OTPInput
    bind:value
    class={cn("flex items-center gap-2 has-disabled:opacity-50", className)}
    {...restProps}
/>
