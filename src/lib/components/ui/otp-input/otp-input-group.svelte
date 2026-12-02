<script lang="ts">
    import { OTPInputGroup } from "@ui-sdk/svelte/otp-input"
    import type { ComponentProps } from "svelte"
    import { cn } from "#lib/utils.js"

    let { class: className, ...restProps }: ComponentProps<typeof OTPInputGroup> = $props()
</script>

<OTPInputGroup class={cn("flex items-center", className)} {...restProps} />
