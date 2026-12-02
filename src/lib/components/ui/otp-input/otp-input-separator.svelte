<script lang="ts">
    import MinusIcon from "@lucide/svelte/icons/minus"
    import { OTPInputSeparator } from "@ui-sdk/svelte/otp-input"
    import type { ComponentProps } from "svelte"
    import { cn } from "#lib/utils.js"

    let { class: className, ...restProps }: ComponentProps<typeof OTPInputSeparator> = $props()
</script>

<OTPInputSeparator class={cn("text-muted-foreground", className)} {...restProps}>
    <MinusIcon aria-hidden="true" class="size-4" />
</OTPInputSeparator>
