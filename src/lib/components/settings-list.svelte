<script lang="ts">
    import { chosenAnswers } from "#lib/session-settings.ts"
    import type { SessionSettings } from "#lib/server/sessions.ts"
    import { cn } from "#lib/utils.ts"

    /**
     * A session's settings as the answers to their questions, each with its icon; with `details`,
     * what each answer means below it.
     */
    let {
        settings,
        details = false,
        class: className,
    }: { settings: Partial<SessionSettings>; details?: boolean; class?: string } = $props()

    const answers = $derived(chosenAnswers(settings))
</script>

<ul class={cn("flex flex-col text-sm", details ? "gap-3" : "gap-2", className)}>
    {#each answers as answer (answer.title)}
        <li class="flex items-start gap-2">
            <answer.icon class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span class="grid gap-0.5">
                <span class={details ? "font-medium" : undefined}>{answer.title}</span>
                {#if details}
                    <span class="text-muted-foreground">{answer.text}</span>
                {/if}
            </span>
        </li>
    {/each}
</ul>
