<script lang="ts">
    import LanguagesIcon from "@lucide/svelte/icons/languages"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import { getLocale, locales, setLocale, type Locale } from "#lib/paraglide/runtime.js"

    const current = $derived(getLocale())
    /** A click goes straight to the other language. */
    const next = $derived<Locale>(locales[(locales.indexOf(current) + 1) % locales.length])

    /** The name of a language in the language the page is shown in ("German" or "Deutsch"). */
    const name = (locale: string, shownIn: string) =>
        new Intl.DisplayNames([shownIn], { type: "language" }).of(locale) ?? locale

    const label = $derived(m.language_switch({ language: name(next, current) }))
</script>

<Button
    variant="ghost"
    class="h-11 gap-1.5 px-3 sm:h-9 sm:px-2.5"
    aria-label={label}
    title={label}
    onclick={() => setLocale(next)}
>
    <LanguagesIcon class="size-5 sm:size-4" />
    <span class="text-xs font-semibold uppercase">{current}</span>
</Button>
