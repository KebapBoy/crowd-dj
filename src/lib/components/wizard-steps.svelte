<script lang="ts">
    import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import { cn } from "#lib/utils.ts"

    /**
     * Where a guided flow is: its steps in order, the current one (from 0) marked, and a way back
     * to the step before (or out of the flow) in front of them.
     */
    let { steps, current, back }: { steps: string[]; current: number; back: string } = $props()
</script>

<div class="flex items-center gap-3">
    <Button
        href={back}
        variant="ghost"
        size="icon"
        class="size-11 shrink-0 sm:size-9"
        aria-label={m.back()}
        title={m.back()}
    >
        <ArrowLeftIcon />
    </Button>
    <nav
        aria-label={m.steps_progress({ current: current + 1, total: steps.length })}
        class="min-w-0 flex-1"
    >
        <ol class="flex gap-2">
            {#each steps as step, index (index)}
                <li
                    class="flex min-w-0 flex-1 flex-col gap-1.5"
                    aria-current={index === current ? "step" : undefined}
                >
                    <span
                        class={cn(
                            "h-1.5 rounded-full",
                            index <= current ? "bg-primary" : "bg-muted",
                        )}
                    ></span>
                    <span
                        class={cn(
                            "truncate text-xs",
                            index === current
                                ? "font-medium text-foreground"
                                : "text-muted-foreground",
                        )}
                    >
                        {step}
                    </span>
                </li>
            {/each}
        </ol>
    </nav>
</div>
