<script lang="ts">
    import PlayIcon from "@lucide/svelte/icons/play"
    import SpeakerIcon from "@lucide/svelte/icons/speaker"
    import UsersRoundIcon from "@lucide/svelte/icons/users-round"
    import { resolve } from "$app/paths"
    import { Button } from "#lib/components/ui/button/index.js"
    import * as Card from "#lib/components/ui/card/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import type { PageProps } from "./$types"

    let { data }: PageProps = $props()

    /** Someone in a session sees it first; the choice comes on request. */
    let choosing = $state(false)
    const choices = $derived([
        {
            href: resolve("/join"),
            icon: UsersRoundIcon,
            title: m.start_join_title(),
            text: m.start_join_text(),
        },
        {
            href: resolve("/host"),
            icon: SpeakerIcon,
            title: m.start_host_title(),
            text: m.start_host_text(),
        },
    ])
</script>

<svelte:head>
    <title>{m.app_name()}</title>
</svelte:head>

<div class="mx-auto flex max-w-2xl flex-col gap-6">
    <section class="flex flex-col gap-2 py-4 sm:py-8">
        <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{m.app_name()}</h1>
        <p class="text-lg text-balance text-muted-foreground">{m.tagline()}</p>
    </section>

    {#if data.current}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.start_current_heading()}</h2></Card.Title>
                <Card.Description>
                    {data.current.own
                        ? m.session_running()
                        : m.start_current_guest({ host: data.current.hostName })}
                </Card.Description>
            </Card.Header>
            <Card.Footer class="flex-col gap-2 sm:flex-row">
                <Button
                    href={resolve("/s/[id]", { id: data.current.id })}
                    class="h-11 w-full sm:h-9 sm:w-auto"
                >
                    <PlayIcon data-icon="inline-start" />
                    {m.session_open()}
                </Button>
                {#if !choosing}
                    <Button
                        variant="outline"
                        class="h-11 w-full sm:h-9 sm:w-auto"
                        onclick={() => (choosing = true)}
                    >
                        {m.start_other()}
                    </Button>
                {/if}
            </Card.Footer>
        </Card.Root>
    {/if}

    {#if !data.current || choosing}
        <section class="flex flex-col gap-3">
            <h2 class="text-lg font-medium">{m.start_choose()}</h2>
            <div class="grid grid-cols-2 gap-3">
                {#each choices as choice (choice.href)}
                    <Button
                        href={choice.href}
                        variant="outline"
                        class="h-auto min-h-36 flex-col items-start justify-start gap-2 p-4 text-left whitespace-normal sm:min-h-32"
                    >
                        <choice.icon class="size-7 text-primary" aria-hidden="true" />
                        <span class="text-base font-semibold">{choice.title}</span>
                        <span class="text-sm font-normal text-muted-foreground">{choice.text}</span>
                    </Button>
                {/each}
            </div>
        </section>
    {/if}
</div>
