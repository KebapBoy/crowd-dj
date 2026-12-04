<script lang="ts">
    import black from "#lib/assets/spotify/Primary_Logo_Black_RGB.svg"
    import white from "#lib/assets/spotify/Primary_Logo_White_RGB.svg"
    import { cn } from "#lib/utils.ts"

    /**
     * Spotify's icon from their brand assets. Their design guidelines: never altered, at least 21px,
     * black on light and white on dark where the background is not plain black or white.
     */
    let { class: className, ...restProps }: { class?: string; "data-icon"?: string } = $props()

    const image = "h-5.5 w-auto max-w-none"
</script>

<span class={cn("inline-flex shrink-0", className)} aria-hidden="true" {...restProps}>
    <img src={black} alt="" class={cn(image, "dark:hidden")} />
    <img src={white} alt="" class={cn(image, "hidden dark:block")} />
</span>
