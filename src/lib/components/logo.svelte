<script lang="ts">
    /**
     * The crowd-dj logo (the bars of the favicon) in the current color. `animated` lets each bar
     * move on its own like the bands of a level meter, growing up and down from the middle as in
     * the logo; for reduced motion it stays the still logo.
     */
    let { animated = false, class: className }: { animated?: boolean; class?: string } = $props()

    /** The bars from left to right; class names spelled out, so Tailwind finds them. */
    const bars = [
        { x: 2, d: "M2 10v3", band: "motion-safe:animate-band-1" },
        { x: 6, d: "M6 6v11", band: "motion-safe:animate-band-2" },
        { x: 10, d: "M10 3v18", band: "motion-safe:animate-band-3" },
        { x: 14, d: "M14 8v7", band: "motion-safe:animate-band-4" },
        { x: 18, d: "M18 5v13", band: "motion-safe:animate-band-5" },
        { x: 22, d: "M22 10v3", band: "motion-safe:animate-band-6" },
    ]
</script>

<svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    class={className}
    aria-hidden="true"
>
    {#each bars as bar (bar.x)}
        <path d={bar.d} class={animated ? "motion-safe:hidden" : undefined} />
        {#if animated}
            <!-- Full height around the middle; the animation sets the level -->
            <path
                d={`M${bar.x} 3v18`}
                class="origin-center [transform-box:fill-box] motion-reduce:hidden {bar.band}"
            />
        {/if}
    {/each}
</svg>
