<script lang="ts">
    import UserRoundIcon from "@lucide/svelte/icons/user-round"
    import { cubicInOut } from "svelte/easing"
    import { prefersReducedMotion } from "svelte/motion"
    import Logo from "#lib/components/logo.svelte"
    import { m } from "#lib/paraglide/messages.js"
    import { cn } from "#lib/utils.ts"

    /**
     * For the start page: a made-up queue that takes turns. The marked track plays (the logo
     * moves); when it ends, the mark moves on to the next track, the played one greys out and is
     * then pushed out at the top while the next turn comes in at the bottom. An illustration only,
     * hidden from screen readers; it stands still for reduced motion.
     */

    /** How long each made-up track plays. */
    const TRACK_MS = 2800
    /** How long a played track stays greyed out before it leaves. */
    const PLAYED_MS = 700
    /** How long leaving and coming in take. */
    const MOVE_MS = 500
    const ROWS = 4

    /** Real songs, so the queue reads like a party; their titles and artists are not translated. */
    const people = [
        {
            name: m.demo_person_1(),
            tracks: [
                { title: "Dancing Queen", artist: "ABBA" },
                { title: "Billie Jean", artist: "Michael Jackson" },
            ],
        },
        {
            name: m.demo_person_2(),
            tracks: [
                { title: "Mr. Brightside", artist: "The Killers" },
                { title: "Don't Stop Me Now", artist: "Queen" },
            ],
        },
        {
            name: m.demo_person_3(),
            tracks: [
                { title: "September", artist: "Earth, Wind & Fire" },
                { title: "Around the World", artist: "Daft Punk" },
            ],
        },
    ]

    interface Row {
        id: number
        name: string
        title: string
        artist: string
    }

    let made = 0
    /** The row of the next turn: people in turns, each with their tracks in turns. */
    function next(): Row {
        const person = people[made % people.length]
        const round = Math.floor(made / people.length)
        const row = {
            id: made,
            name: person.name,
            ...person.tracks[round % person.tracks.length],
        }
        made++
        return row
    }

    let rows = $state(Array.from({ length: ROWS }, next))
    /** The row that plays: the first, or the second while the first is shown as played. */
    let playing = $state(0)

    $effect(() => {
        if (prefersReducedMotion.current) return
        let timer: ReturnType<typeof setTimeout>
        const play = () => {
            timer = setTimeout(() => {
                playing = 1
                timer = setTimeout(() => {
                    rows = [...rows.slice(1), next()]
                    playing = 0
                    play()
                }, PLAYED_MS)
            }, TRACK_MS - PLAYED_MS)
        }
        play()
        return () => clearTimeout(timer)
    })

    /**
     * Rows shrink out and grow in at an edge of the list, their content clipped by the row: a
     * leaving row holds its content at the bottom, so it is pushed out at the top; a new row holds
     * it at the top, so it slides in from below. Both run at once with the same easing, so the
     * list keeps its height.
     */
    function move(node: Element, { edge }: { edge: "top" | "bottom" }) {
        const height = node.getBoundingClientRect().height
        const justify = edge === "top" ? "flex-end" : "flex-start"
        return {
            duration: MOVE_MS,
            easing: cubicInOut,
            css: (t: number) =>
                `height: ${t * height}px; opacity: ${t}; justify-content: ${justify}`,
        }
    }
</script>

<ol class="flex flex-col rounded-xl border bg-card p-1.5 shadow-sm" aria-hidden="true">
    {#each rows as row, index (row.id)}
        {@const played = index < playing}
        {@const current = index === playing}
        <li
            class="flex flex-col overflow-hidden"
            in:move={{ edge: "bottom" }}
            out:move={{ edge: "top" }}
        >
            <div
                class={cn(
                    "flex shrink-0 items-center gap-3 rounded-lg px-2.5 py-2 transition-[background-color,opacity] duration-500",
                    current && "bg-primary/10",
                    played && "opacity-40",
                )}
            >
                <span
                    class={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-md text-sm font-semibold transition-colors duration-500",
                        current
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground",
                    )}
                >
                    {#if current}
                        <Logo animated class="size-5" />
                    {:else}
                        {row.artist.slice(0, 1)}
                    {/if}
                </span>
                <span class="flex min-w-0 flex-1 flex-col">
                    <span class="truncate text-sm font-medium">{row.title}</span>
                    <span class="truncate text-xs text-muted-foreground">{row.artist}</span>
                </span>
                <span class="flex shrink-0 items-center gap-1.5 text-sm font-medium">
                    <UserRoundIcon class="size-4 text-primary" />
                    {row.name}
                </span>
            </div>
        </li>
    {/each}
</ol>
