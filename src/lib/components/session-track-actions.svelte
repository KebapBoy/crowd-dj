<script lang="ts">
    import { resolve } from '$app/paths'
    import TrackActions from '#lib/components/track-actions.svelte'
    import type { TrackStates } from '#lib/live.svelte.ts'
    import type { TrackView } from '#lib/server/catalog.ts'

    /** The buttons under a track of a session, in the state `trackStates` derived from the page. */
    let { track, sessionId, states }: { track: TrackView; sessionId: string; states: TrackStates } =
        $props()
</script>

<TrackActions
    id={track.id}
    title={track.title}
    inPool={states.poolIds.has(track.id)}
    wish={states.wishes.get(track.id) ?? null}
    canWish={states.canWish}
    canPool={states.canPool}
    path={resolve('/s/[id]', { id: sessionId })}
/>
