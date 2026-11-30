<script lang="ts">
    import { PopoverTitle } from "@ui-sdk/svelte/popover"
    import type { ComponentProps } from "svelte"
    import { cn } from "#lib/utils.js"

    let { class: className, ...restProps }: ComponentProps<typeof PopoverTitle> = $props()
</script>

<PopoverTitle class={cn("text-base leading-none font-medium", className)} {...restProps} />
