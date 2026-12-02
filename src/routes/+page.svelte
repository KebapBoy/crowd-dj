<script lang="ts">
    import PlayIcon from "@lucide/svelte/icons/play"
    import { enhance } from "$app/forms"
    import { resolve } from "$app/paths"
    import Choice from "#lib/components/choice.svelte"
    import GuidedPage from "#lib/components/guided-page.svelte"
    import { flows } from "#lib/flows.ts"
    import { m } from "#lib/paraglide/messages.js"
    import type { PageProps } from "./$types"

    let { data }: PageProps = $props()

    let starting = $state(false)
</script>

<svelte:head>
    <title>{m.app_name()}</title>
</svelte:head>

<GuidedPage flow="start">
    <section class="flex flex-col gap-3">
        <h2 class="text-lg font-medium">{m.start_choose()}</h2>
        <div class="grid grid-cols-2 gap-3">
            <!-- Someone in a session goes back to it first -->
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
                href={resolve("/join")}
                icon={flows.join.icon}
                title={flows.join.title()}
                text={m.start_join_text()}
            />
            {#if data.host.does === "start"}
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
            {:else if data.host.does === "open"}
                <Choice
                    href={resolve("/s/[id]", { id: data.host.session })}
                    icon={flows.host.icon}
                    title={flows.host.title()}
                    text={m.session_running()}
                />
            {:else}
                <Choice
                    href={resolve("/host")}
                    icon={flows.host.icon}
                    title={flows.host.title()}
                    text={m.start_host_text()}
                />
            {/if}
        </div>
    </section>
</GuidedPage>
