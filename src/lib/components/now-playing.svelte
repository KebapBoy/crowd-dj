<script lang="ts">
    import CirclePauseIcon from "@lucide/svelte/icons/circle-pause"
    import PlayIcon from "@lucide/svelte/icons/play"
    import SkipForwardIcon from "@lucide/svelte/icons/skip-forward"
    import ThumbsDownIcon from "@lucide/svelte/icons/thumbs-down"
    import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert"
    import UserRoundIcon from "@lucide/svelte/icons/user-round"
    import { runAction } from "#lib/actions.ts"
    import DevicePicker from "#lib/components/device-picker.svelte"
    import StatusBadge from "#lib/components/status-badge.svelte"
    import TrackCard from "#lib/components/track-card.svelte"
    import * as Alert from "#lib/components/ui/alert/index.js"
    import { Button } from "#lib/components/ui/button/index.js"
    import * as Card from "#lib/components/ui/card/index.js"
    import { Progress } from "#lib/components/ui/progress/index.js"
    import { Separator } from "#lib/components/ui/separator/index.js"
    import { problemMessage } from "#lib/playing-messages.ts"
    import { m } from "#lib/paraglide/messages.js"
    import type { PlayingView, SessionTrack } from "#lib/server/playing.ts"
    import { cn } from "#lib/utils.ts"

    /** "Now playing" and "up next" of a session; the host also starts the music and picks a device. */
    let {
        playing,
        sessionId,
        isHost,
        account,
    }: {
        playing: PlayingView
        sessionId: string
        isHost: boolean
        /** Name of the account that plays; null for everyone but the host. */
        account: string | null
    } = $props()

    let busy = $state(false)
    /** Now, ticking every second while a track plays, for its position. */
    let clock = $state(Date.now())
    /** When the page got the position it shows. */
    let loadedAt = $state(Date.now())

    const current = $derived(playing.current)
    const position = $derived(
        current
            ? Math.min(
                  current.durationMs,
                  current.progressMs + (current.isPlaying ? Math.max(0, clock - loadedAt) : 0),
              )
            : 0,
    )
    const status = $derived.by(() => {
        if (playing.playback === "stopped")
            return isHost ? m.playing_stopped_host() : m.playing_stopped()
        if (playing.playback === "paused")
            return isHost ? m.playing_paused_host({ account: account ?? "" }) : m.playing_paused()
        if (playing.elsewhere) return m.playing_elsewhere()
        return m.playing_waiting()
    })
    // Whether the host's play button helps: the music has not started, was paused, or nothing of the
    // session plays; while the session's track plays, it would only skip it
    const canPlay = $derived(isHost && (playing.playback !== "playing" || !current))

    $effect(() => {
        void playing
        loadedAt = Date.now()
        clock = loadedAt
    })

    $effect(() => {
        if (!current?.isPlaying) return
        const timer = setInterval(() => (clock = Date.now()), 1000)
        return () => clearInterval(timer)
    })

    function time(ms: number) {
        const seconds = Math.floor(ms / 1000)
        return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
    }

    async function skip(playId: string) {
        busy = true
        await runAction("skip", { play: playId }, m.skip_done())
        busy = false
    }

    async function vote(playId: string, on: boolean) {
        busy = true
        await runAction("vote", { play: playId, on: String(on) }, (data) =>
            data?.skipped ? m.skip_done() : on ? m.skip_voted() : m.skip_unvoted(),
        )
        busy = false
    }

    async function start() {
        busy = true
        await runAction("play", {}, (data) =>
            data?.played === "nothing" ? m.playing_nothing() : m.playing_started(),
        )
        busy = false
    }
</script>

<!-- Whose turn it is, after a heading ("Now playing for Tom"): a person and their name as on the
     start page, one's own highlighted in the accent color -->
{#snippet whose(item: SessionTrack)}
    {#if item.mine || item.by}
        {@const label = item.mine ? m.playing_for_you() : m.playing_for({ name: item.by! })}
        <span
            role="img"
            aria-label={label}
            title={label}
            class="flex min-w-0 items-center gap-1.5 text-sm"
        >
            <span class="text-muted-foreground" aria-hidden="true">{m.playing_for_word()}</span>
            <span
                class={cn(
                    "flex min-w-0 items-center gap-1 font-medium",
                    item.mine
                        ? "rounded-full bg-primary/10 py-0.5 pr-2 pl-1.5 text-primary"
                        : "text-foreground",
                )}
                aria-hidden="true"
            >
                <UserRoundIcon class="size-4 shrink-0" />
                {#if item.by}<span class="truncate">{item.by}</span>{/if}
            </span>
        </span>
    {/if}
{/snippet}

<Card.Root>
    <Card.Header>
        <!-- One line where it fits: whose turn, and for the host where it plays -->
        <div class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
            <Card.Title><h2>{m.playing_heading()}</h2></Card.Title>
            {#if current}{@render whose(current)}{/if}
            <!-- Only the host sees where it plays, and changes it -->
            {#if isHost}
                {#if playing.device}
                    <span class="min-w-0 truncate text-sm text-muted-foreground">
                        {m.playing_on({ device: playing.device })}
                    </span>
                    <DevicePicker
                        {sessionId}
                        account={account ?? ""}
                        label={m.playing_device_change()}
                        description={m.playing_device_change_label()}
                    />
                {:else}
                    <DevicePicker
                        {sessionId}
                        account={account ?? ""}
                        label={m.playing_device_choose()}
                    />
                {/if}
            {/if}
        </div>
        {#if canPlay || current?.canSkip}
            <Card.Action class="flex flex-wrap justify-end gap-2">
                {#if current?.canSkip}
                    <Button
                        variant="outline"
                        aria-label={m.skip()}
                        class="size-11 sm:h-8 sm:w-auto"
                        disabled={busy}
                        data-agent-confirm={m.agent_confirm_skip()}
                        onclick={() => skip(current.playId)}
                    >
                        <SkipForwardIcon data-icon="inline-start" />
                        <span class="hidden sm:inline">{m.skip()}</span>
                    </Button>
                {/if}
                {#if canPlay}
                    {@const label =
                        playing.playback === "paused" ? m.playing_resume() : m.playing_start()}
                    <Button
                        aria-label={label}
                        class="size-11 sm:h-8 sm:w-auto"
                        disabled={busy}
                        onclick={start}
                    >
                        <PlayIcon data-icon="inline-start" />
                        <span class="hidden sm:inline">{label}</span>
                    </Button>
                {/if}
            </Card.Action>
        {/if}
    </Card.Header>
    <Card.Content class="flex flex-col gap-4">
        {#if playing.problem}
            <Alert.Root variant="destructive">
                <TriangleAlertIcon />
                <Alert.Description>{problemMessage(playing.problem, account)}</Alert.Description>
            </Alert.Root>
        {/if}

        {#if current}
            <TrackCard track={current.track} size="lg" browseIn={sessionId} />
            {#if current.durationMs > 0}
                <div class="flex flex-col gap-1.5">
                    <Progress
                        value={position}
                        max={current.durationMs}
                        aria-label={m.playing_heading()}
                        getValueLabel={(value: number | null) =>
                            m.playing_progress({
                                position: time(value ?? 0),
                                duration: time(current.durationMs),
                            })}
                    />
                    <div
                        class="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums"
                    >
                        <span>{time(position)}</span>
                        {#if !current.isPlaying}
                            <StatusBadge
                                status="neutral"
                                icon={CirclePauseIcon}
                                label={m.playing_paused_in_spotify()}
                            />
                        {/if}
                        <span>{time(current.durationMs)}</span>
                    </div>
                </div>
            {/if}
            {#if !current.canSkip && current.votes}
                <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                    {#if !current.votes.blocked}
                        <Button
                            variant="outline"
                            class="h-11 w-full sm:h-8 sm:w-auto"
                            disabled={busy}
                            aria-pressed={current.votes.mine}
                            onclick={() => vote(current.playId, !current.votes!.mine)}
                        >
                            <ThumbsDownIcon data-icon="inline-start" />
                            {current.votes.mine ? m.skip_unvote() : m.skip_vote()}
                        </Button>
                    {/if}
                    <span class="text-sm text-muted-foreground tabular-nums">
                        {m.skip_votes({ count: current.votes.count, needed: current.votes.needed })}
                    </span>
                    {#if current.votes.blocked === "late"}
                        <span class="text-sm text-muted-foreground">{m.skip_vote_late()}</span>
                    {:else if current.votes.blocked === "contribute"}
                        <span class="text-sm text-muted-foreground">
                            {m.skip_vote_contribute()}
                        </span>
                    {/if}
                </div>
            {/if}
        {:else}
            <p class="text-sm text-muted-foreground">{status}</p>
        {/if}

        <Separator />

        <div class="flex flex-col gap-2">
            <div class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                <h3 class="text-sm font-medium">{m.next_heading()}</h3>
                {#if playing.next}{@render whose(playing.next)}{/if}
            </div>
            {#if playing.next}
                <TrackCard track={playing.next.track} showAlbum browseIn={sessionId} />
                {#if !playing.next.queued}
                    <p class="text-xs text-muted-foreground">{m.next_may_change()}</p>
                {/if}
            {:else}
                <p class="text-sm text-muted-foreground">{m.next_none()}</p>
            {/if}
        </div>
    </Card.Content>
</Card.Root>
