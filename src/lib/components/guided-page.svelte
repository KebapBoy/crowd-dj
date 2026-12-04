<script lang="ts">
    import type { Snippet } from "svelte"
    import { flows, type Flow } from "#lib/flows.ts"
    import { m } from "#lib/paraglide/messages.js"
    import { cn } from "#lib/utils.ts"

    /**
     * The frame of the start page and of the guided flows: the same width, the headline with its
     * icon at the same place and, below it, the tagline or where a flow is (`progress`). The
     * tagline keeps its room under the progress, so the content starts at the same height on all
     * of them. A `hero` takes the place of the headline and the tagline (the start page).
     */
    let {
        flow,
        progress,
        hero,
        children,
    }: { flow: Flow; progress?: Snippet; hero?: Snippet; children: Snippet } = $props()

    const heading = $derived(flows[flow])
</script>

<div class="mx-auto flex max-w-3xl flex-col gap-4 sm:gap-6">
    {#if hero}
        <section class="flex flex-col gap-4 py-2 sm:py-6">{@render hero()}</section>
    {:else}
        <section class="flex flex-col gap-3 py-4 sm:py-8">
            <h1
                class="flex items-center gap-3 text-3xl leading-tight font-semibold tracking-tight sm:text-4xl"
            >
                <heading.icon class="size-8 shrink-0 text-primary sm:size-9" aria-hidden="true" />
                <span>{heading.title()}</span>
            </h1>
            <div class="grid grid-cols-1">
                <p
                    class={cn(
                        "col-start-1 row-start-1 text-lg text-balance text-muted-foreground",
                        progress && "invisible",
                    )}
                    aria-hidden={progress ? "true" : undefined}
                >
                    {m.tagline()}
                </p>
                {#if progress}
                    <div class="col-start-1 row-start-1">{@render progress()}</div>
                {/if}
            </div>
        </section>
    {/if}
    {@render children()}
</div>
