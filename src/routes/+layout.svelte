<script lang="ts">
    import "../app.css"
    import AudioLinesIcon from "@lucide/svelte/icons/audio-lines"
    import RadioIcon from "@lucide/svelte/icons/radio"
    import UserRoundIcon from "@lucide/svelte/icons/user-round"
    import { ModeWatcher } from "mode-watcher"
    import { resolve } from "$app/paths"
    import { page } from "$app/state"
    import favicon from "#lib/assets/favicon.svg"
    import AgentBridge from "#lib/components/agent-bridge.svelte"
    import LocaleSwitch from "#lib/components/locale-switch.svelte"
    import RenewalBanner from "#lib/components/renewal-banner.svelte"
    import ThemeToggle from "#lib/components/theme-toggle.svelte"
    import { Button } from "#lib/components/ui/button/index.js"
    import { Separator } from "#lib/components/ui/separator/index.js"
    import { Toaster } from "#lib/components/ui/toast/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import type { LayoutProps } from "./$types"

    let { children, data }: LayoutProps = $props()

    /** The session the visitor is in, as long as its own pages are not open. */
    const current = $derived(
        data.current && data.current.id !== page.params.id ? data.current : null,
    )
</script>

<svelte:head>
    <link rel="icon" href={favicon} />
</svelte:head>

<!-- The dark class is set before the first paint by the script in app.html -->
<ModeWatcher disableHeadScriptInjection />
<Toaster />
<AgentBridge />

<header class="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
    <div class="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:h-12">
        <a
            href={resolve("/")}
            class="inline-flex items-center gap-2 font-semibold tracking-tight"
            aria-label={m.home({ app: m.app_name() })}
        >
            <AudioLinesIcon class="size-5 text-primary" aria-hidden="true" />
            {m.app_name()}
        </a>
        <Separator orientation="vertical" class="data-vertical:h-4 data-vertical:self-center" />
        <span class="text-xs text-muted-foreground" title={m.version({ version: __APP_VERSION__ })}>
            {__APP_VERSION__}
        </span>
        <div class="ml-auto flex items-center gap-1">
            {#if current}
                {@const name = m.session_title({ host: current.hostName })}
                <Button
                    href={resolve("/s/[id]", { id: current.id })}
                    variant="ghost"
                    class="h-11 max-w-48 gap-1.5 px-3 sm:h-9 sm:px-2.5"
                    aria-label={name}
                    title={name}
                >
                    <RadioIcon class="size-5 sm:size-4" />
                    <span class="hidden truncate sm:inline">{name}</span>
                </Button>
            {/if}
            <!-- Only once there is a profile: joining or hosting makes one -->
            {#if data.profile}
                <Button
                    href={resolve("/profile")}
                    variant="ghost"
                    class="h-11 max-w-40 gap-1.5 px-3 sm:h-9 sm:px-2.5"
                    aria-label={m.profile_title()}
                    title={m.profile_title()}
                >
                    <UserRoundIcon class="size-5 sm:size-4" />
                    <span class="hidden truncate sm:inline">{data.profile.name}</span>
                </Button>
            {/if}
            <LocaleSwitch />
            <ThemeToggle />
        </div>
    </div>
</header>

<RenewalBanner renewal={data.renewal} />

<main class="mx-auto max-w-6xl px-4 py-4 sm:py-6">
    {@render children()}
</main>
