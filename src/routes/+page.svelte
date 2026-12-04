<script lang="ts">
    import CircleCheckIcon from "@lucide/svelte/icons/circle-check"
    import CrownIcon from "@lucide/svelte/icons/crown"
    import LockIcon from "@lucide/svelte/icons/lock"
    import PlayIcon from "@lucide/svelte/icons/play"
    import { enhance } from "$app/forms"
    import { resolve } from "$app/paths"
    import Choice from "#lib/components/choice.svelte"
    import GuidedPage from "#lib/components/guided-page.svelte"
    import TurnDemo from "#lib/components/turn-demo.svelte"
    import { flows } from "#lib/flows.ts"
    import { m } from "#lib/paraglide/messages.js"
    import type { PageProps } from "./$types"

    let { data }: PageProps = $props()

    let starting = $state(false)

    /** Everyone is in one session at a time: it comes to an end before joining or hosting. */
    const blocked = $derived(!!data.current)
    const blockedNote = $derived(data.current?.own ? m.start_end_first() : m.start_leave_first())

    /** The pitch around the app's name, which is highlighted. */
    const MARK = "\u0000"
    const heroText = m.hero_text({ app: MARK }).split(MARK)
</script>

<svelte:head>
    <title>{m.app_name()}</title>
</svelte:head>

{#snippet hero()}
    <div class="grid items-center gap-4 md:grid-cols-2 md:gap-8">
        <div class="flex flex-col gap-3">
            <h1
                class="text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl"
            >
                {m.hero_title()}
            </h1>
            <p class="text-base text-balance text-muted-foreground sm:text-lg">
                {#each heroText as part, index (index)}
                    {#if index > 0}
                        <strong class="font-semibold text-primary">{m.app_name()}</strong>
                    {/if}{part}
                {/each}
            </p>
        </div>
        <TurnDemo />
    </div>
{/snippet}

<GuidedPage flow="start" {hero}>
    <section class="flex flex-col gap-3">
        <h2 class="text-lg font-medium">{m.start_choose()}</h2>
        <div class="grid grid-cols-2 gap-3">
            <!-- Someone in a session goes back to it -->
            {#if data.current}
                <Choice
                    href={resolve("/s/[id]", { id: data.current.id })}
                    icon={PlayIcon}
                    title={m.start_current_title()}
                    text={data.current.own
                        ? m.session_running()
                        : m.start_current_guest({ host: data.current.hostName })}
                    selected
                    class="col-span-2 min-h-0 sm:min-h-0"
                />
            {/if}
            <Choice
                href={blocked ? undefined : resolve("/join")}
                disabled={blocked}
                icon={flows.join.icon}
                title={flows.join.title()}
                text={m.start_join_text()}
                note={blocked ? blockedNote : m.start_join_note()}
                noteIcon={blocked ? LockIcon : CircleCheckIcon}
            />
            {#if blocked}
                <Choice
                    disabled
                    icon={flows.host.icon}
                    title={flows.host.title()}
                    text={m.start_host_text()}
                    note={blockedNote}
                    noteIcon={LockIcon}
                />
            {:else if data.startsAtOnce}
                <!-- Starting changes things, so it is a form and never a link -->
                <form
                    method="POST"
                    action={`${resolve("/host")}?/now`}
                    class="grid"
                    use:enhance={() => {
                        starting = true
                        return async ({ update }) => {
                            starting = false
                            await update()
                        }
                    }}
                >
                    <Choice
                        type="submit"
                        disabled={starting}
                        icon={flows.host.icon}
                        title={flows.host.title()}
                        text={m.start_host_now_text()}
                    />
                </form>
            {:else}
                <Choice
                    href={resolve("/host")}
                    icon={flows.host.icon}
                    title={flows.host.title()}
                    text={m.start_host_text()}
                    note={m.start_host_note()}
                    noteIcon={CrownIcon}
                />
            {/if}
        </div>
    </section>
</GuidedPage>
