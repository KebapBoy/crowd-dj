<script lang="ts">
    import CircleCheckIcon from "@lucide/svelte/icons/circle-check"
    import type { Component, ComponentProps } from "svelte"
    import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import { cn } from "#lib/utils.ts"

    /**
     * One answer to the question of a step, as a large tile: picking it goes on, as a link or as a
     * button (that submits), or as the trigger of the AlertDialog around it (`confirm`) when the
     * answer needs a confirmation. `selected` marks the answer that holds now; `note` says at the
     * bottom what the answer needs (`noteIcon` in front of it). Answers sit side by side in a grid
     * (`grid grid-cols-2 gap-3`).
     */
    let {
        icon: Icon,
        title,
        text,
        note,
        noteIcon: NoteIcon,
        selected = false,
        confirm = false,
        class: className,
        ...restProps
    }: {
        icon: Component<{ class?: string; "aria-hidden"?: "true" }>
        title: string
        text?: string
        note?: string
        noteIcon?: Component<{ class?: string; "aria-hidden"?: "true" }>
        selected?: boolean
        confirm?: boolean
        class?: string
    } & Omit<ComponentProps<typeof Button>, "children"> = $props()

    const classes = $derived(
        cn(
            "relative h-auto min-h-36 flex-col items-start justify-start gap-2 p-4 text-left whitespace-normal sm:min-h-32",
            selected && "border-primary bg-primary/5 dark:border-primary dark:bg-primary/10",
            className,
        ),
    )
</script>

{#snippet content()}
    <Icon class="size-7 text-primary" aria-hidden="true" />
    <span class="text-base font-semibold">{title}</span>
    {#if text}
        <span class="text-sm font-normal text-muted-foreground">{text}</span>
    {/if}
    {#if note}
        <span class="mt-auto flex items-start gap-1.5 pt-1 text-xs font-medium text-foreground">
            {#if NoteIcon}
                <NoteIcon class="mt-px size-3.5 shrink-0 text-primary" aria-hidden="true" />
            {/if}
            {note}
        </span>
    {/if}
    {#if selected}
        <span class="absolute top-3 right-3">
            <CircleCheckIcon class="size-5 text-primary" aria-hidden="true" />
            <span class="sr-only">{m.choice_selected()}</span>
        </span>
    {/if}
{/snippet}

{#if confirm}
    <AlertDialog.Trigger variant="outline" class={classes}>{@render content()}</AlertDialog.Trigger>
{:else}
    <Button variant="outline" class={classes} {...restProps}>{@render content()}</Button>
{/if}
