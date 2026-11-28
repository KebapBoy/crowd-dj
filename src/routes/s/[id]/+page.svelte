<script lang="ts">
    import InboxIcon from '@lucide/svelte/icons/inbox'
    import LogOutIcon from '@lucide/svelte/icons/log-out'
    import QrCodeIcon from '@lucide/svelte/icons/qr-code'
    import SpeakerIcon from '@lucide/svelte/icons/speaker'
    import SquareIcon from '@lucide/svelte/icons/square'
    import { toast } from '#lib/components/ui/toast/index.js'
    import { enhance } from '$app/forms'
    import { invalidateAll } from '$app/navigation'
    import { resolve } from '$app/paths'
    import CatalogSearch from '#lib/components/catalog-search.svelte'
    import InboxLinks from '#lib/components/inbox-links.svelte'
    import InboxSettings from '#lib/components/inbox-settings.svelte'
    import NameForm from '#lib/components/name-form.svelte'
    import NowPlaying from '#lib/components/now-playing.svelte'
    import PoolList from '#lib/components/pool-list.svelte'
    import SessionSettings from '#lib/components/session-settings.svelte'
    import ShareLink from '#lib/components/share-link.svelte'
    import StatusBadge from '#lib/components/status-badge.svelte'
    import TrackActions from '#lib/components/track-actions.svelte'
    import WishList from '#lib/components/wish-list.svelte'
    import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js'
    import * as Avatar from '#lib/components/ui/avatar/index.js'
    import { TooltipTrigger } from '@ui-sdk/svelte/tooltip'
    import { Button } from '#lib/components/ui/button/index.js'
    import * as Card from '#lib/components/ui/card/index.js'
    import * as Dialog from '#lib/components/ui/dialog/index.js'
    import * as Tabs from '#lib/components/ui/tabs/index.js'
    import * as Tooltip from '#lib/components/ui/tooltip/index.js'
    import { m } from '#lib/paraglide/messages.js'
    import type { TrackView } from '#lib/server/catalog.ts'
    import type { PageProps } from './$types'

    let { data, form }: PageProps = $props()

    /** Changes close together reload the data once; spread, so not every page asks at once. */
    const RELOAD_DELAY_MS = 300
    const RELOAD_SPREAD_MS = 700

    let endOpen = $state(false)
    let leaveOpen = $state(false)
    let tab = $state('search')
    let busy = $state(false)

    const title = $derived(m.session_title({ host: data.session.hostName }))
    const poolIds = $derived(new Set(data.pool.map((entry) => entry.track.id)))
    const wishedIds = $derived(new Set(data.wishes.map((wish) => wish.track.id)))
    const openWishes = $derived(data.wishes.filter((wish) => !wish.playedAt).length)
    const canWish = $derived(data.session.mode !== 'pool_only')
    const canPool = $derived(data.session.mode !== 'wishes_only')

    // A tab the session's mode does not take cannot stay selected (after a live change of the mode)
    $effect(() => {
        if ((tab === 'wishes' && !canWish) || (tab === 'pool' && !canPool)) tab = 'search'
    })

    /** First character, whole even when it is an emoji. */
    const initial = (name: string) => (Array.from(name)[0] ?? '').toUpperCase()

    const live = $derived(data.member || data.isHost)

    /** Lets the host's account hold inbox playlists, then creates this session's. */
    const inboxAllowHref = $derived(
        `${resolve('/auth/allow-inbox')}?session=${encodeURIComponent(data.session.id)}`
    )

    // Live updates: the server says when something changed, and the page reloads its data. An open
    // page also keeps the session from ending as idle. Starts once the visitor has joined.
    $effect(() => {
        if (!live) return
        let timer: ReturnType<typeof setTimeout> | undefined
        const source = new EventSource(`/s/${data.session.id}/events`)
        source.addEventListener('change', () => {
            clearTimeout(timer)
            timer = setTimeout(
                () => invalidateAll(),
                RELOAD_DELAY_MS + Math.random() * RELOAD_SPREAD_MS
            )
        })
        // After the phone slept, the connection may have missed changes
        const visible = () => {
            if (document.visibilityState === 'visible') invalidateAll()
        }
        document.addEventListener('visibilitychange', visible)
        return () => {
            clearTimeout(timer)
            source.close()
            document.removeEventListener('visibilitychange', visible)
        }
    })
</script>

{#snippet trackActions(track: TrackView)}
    <TrackActions
        id={track.id}
        title={track.title}
        inPool={poolIds.has(track.id)}
        wished={wishedIds.has(track.id)}
        {canWish}
        {canPool}
    />
{/snippet}

{#snippet modeTab(value: string, label: string, reason: string | null)}
    {#if reason}
        <!-- A disabled tab explains itself: a tooltip on hover and focus, a toast on a tap. -->
        <Tooltip.Root>
            <TooltipTrigger>
                {#snippet render({ props })}
                    <Tabs.Tab
                        {value}
                        disabled
                        explainDisabled
                        {...props}
                        onclick={() => toast.info(reason)}
                    >
                        {label}
                    </Tabs.Tab>
                {/snippet}
            </TooltipTrigger>
            <Tooltip.Content>{reason}</Tooltip.Content>
        </Tooltip.Root>
    {:else}
        <Tabs.Tab {value}>{label}</Tabs.Tab>
    {/if}
{/snippet}

{#snippet note(text: string)}
    <p class="text-sm text-muted-foreground">{text}</p>
{/snippet}

<svelte:head>
    <title>{title} · {m.app_name()}</title>
    <meta name="robots" content="noindex" />
</svelte:head>

<div class="mx-auto flex max-w-2xl flex-col gap-4 sm:gap-6">
    <div class="flex items-start justify-between gap-3">
        <div class="grid min-w-0 gap-1">
            <h1 class="text-2xl font-semibold tracking-tight">{title}</h1>
            <p class="flex items-center gap-2 text-sm text-muted-foreground">
                <SpeakerIcon class="size-4 shrink-0" />
                <span class="truncate">
                    {m.session_plays_through({ account: data.session.playingName })}
                </span>
            </p>
        </div>
        <Dialog.Root>
            <Dialog.Trigger variant="outline" class="h-11 shrink-0 sm:h-8">
                <QrCodeIcon data-icon="inline-start" />
                {m.session_invite()}
            </Dialog.Trigger>
            <Dialog.Content>
                <Dialog.Header>
                    <Dialog.Title>{title}</Dialog.Title>
                    <Dialog.Description>{m.session_invite_intro()}</Dialog.Description>
                </Dialog.Header>
                <ShareLink url={data.session.joinUrl} {title} />
            </Dialog.Content>
        </Dialog.Root>
    </div>

    {#if live}
        <NowPlaying
            playing={data.playing}
            sessionId={data.session.id}
            isHost={data.isHost}
            account={data.session.playingName}
        />
    {/if}

    {#if !data.profile}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.session_join_heading()}</h2></Card.Title>
                <Card.Description>{m.session_join_intro()}</Card.Description>
            </Card.Header>
            <Card.Content>
                <form
                    method="POST"
                    action="?/join"
                    use:enhance={() =>
                        async ({ result, update }) => {
                            if (result.type === 'success') toast.success(m.session_joined())
                            if (result.type === 'failure' && result.data?.tooManyProfiles)
                                toast.error(m.profile_too_many())
                            await update({ reset: false })
                        }}
                >
                    <NameForm invalid={form?.invalidName} submit={m.session_join()} />
                </form>
            </Card.Content>
        </Card.Root>
    {:else if !data.member}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.session_left_heading()}</h2></Card.Title>
                <Card.Description>{m.session_left_intro()}</Card.Description>
            </Card.Header>
            <Card.Footer>
                <form
                    method="POST"
                    action="?/join"
                    class="w-full sm:w-auto"
                    use:enhance={() =>
                        async ({ result, update }) => {
                            if (result.type === 'success') toast.success(m.session_rejoined())
                            else toast.error(m.action_failed())
                            await update()
                        }}
                >
                    <Button type="submit" class="h-11 w-full sm:h-8 sm:w-auto">
                        {m.session_rejoin()}
                    </Button>
                </form>
            </Card.Footer>
        </Card.Root>
    {:else}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.music_heading()}</h2></Card.Title>
            </Card.Header>
            <Card.Content>
                <Tabs.Root bind:value={tab} class="gap-4">
                    <Tabs.List
                        aria-label={m.music_heading()}
                        class="w-full group-data-horizontal/tabs:h-11 sm:group-data-horizontal/tabs:h-8"
                    >
                        <Tabs.Tab value="search">{m.search()}</Tabs.Tab>
                        {@render modeTab(
                            'wishes',
                            m.wishes_tab({ count: openWishes }),
                            canWish ? null : m.wish_unavailable()
                        )}
                        {@render modeTab(
                            'pool',
                            m.pool_tab({ count: data.pool.length }),
                            canPool ? null : m.pool_unavailable()
                        )}
                    </Tabs.List>
                    <Tabs.Panel value="search">
                        <CatalogSearch sessionId={data.session.id} {trackActions} />
                    </Tabs.Panel>
                    <Tabs.Panel value="wishes" class="flex flex-col gap-4">
                        {@render note(m.wishes_intro())}
                        {#if data.session.maxOpenWishes !== null}
                            {@render note(
                                m.wishes_open_of({
                                    count: openWishes,
                                    max: data.session.maxOpenWishes
                                })
                            )}
                        {/if}
                        {#if data.session.maxSessionWishes !== null}
                            {@render note(
                                m.wishes_session_of({
                                    count: data.wishes.length,
                                    max: data.session.maxSessionWishes
                                })
                            )}
                        {/if}
                        <WishList wishes={data.wishes} />
                    </Tabs.Panel>
                    <Tabs.Panel value="pool" class="flex flex-col gap-4">
                        {@render note(m.pool_intro())}
                        {#if data.session.maxPoolSize !== null}
                            {@render note(m.pool_limit({ count: data.session.maxPoolSize }))}
                        {/if}
                        {#if data.inboxLinks.length > 0}
                            <InboxLinks links={data.inboxLinks} linked={data.spotifyLinked} />
                        {/if}
                        <PoolList
                            pool={data.pool}
                            limit={data.session.maxPoolSize}
                            {trackActions}
                        />
                    </Tabs.Panel>
                </Tabs.Root>
            </Card.Content>
        </Card.Root>

        <Card.Root>
            <Card.Header>
                <Card.Title>
                    <h2>{m.session_members({ count: data.members.length })}</h2>
                </Card.Title>
            </Card.Header>
            <Card.Content>
                {#if data.members.length === 0}
                    <p class="text-sm text-muted-foreground">{m.session_members_none()}</p>
                {:else}
                    <ul class="flex flex-col gap-2">
                        {#each data.members as member (member.id)}
                            <li class="flex items-center gap-3">
                                <Avatar.Root>
                                    <Avatar.Fallback>
                                        {initial(member.name)}
                                    </Avatar.Fallback>
                                </Avatar.Root>
                                <span class="truncate">{member.name}</span>
                                {#if member.id === data.profile.id}
                                    <StatusBadge status="neutral" label={m.you()} />
                                {/if}
                            </li>
                        {/each}
                    </ul>
                {/if}
            </Card.Content>
            <Card.Footer>
                <AlertDialog.Root bind:open={leaveOpen}>
                    <AlertDialog.Trigger variant="outline" class="h-11 w-full sm:h-8 sm:w-auto">
                        <LogOutIcon data-icon="inline-start" />
                        {m.session_leave()}
                    </AlertDialog.Trigger>
                    <AlertDialog.Content>
                        <AlertDialog.Header>
                            <AlertDialog.Title>{m.session_leave_title()}</AlertDialog.Title>
                            <AlertDialog.Description
                                >{m.session_leave_hint()}</AlertDialog.Description
                            >
                        </AlertDialog.Header>
                        <form
                            method="POST"
                            action="?/leave"
                            use:enhance={() => {
                                busy = true
                                return async ({ result, update }) => {
                                    busy = false
                                    leaveOpen = false
                                    if (result.type === 'redirect') toast.success(m.session_left())
                                    else toast.error(m.action_failed())
                                    await update()
                                }
                            }}
                        >
                            <AlertDialog.Footer>
                                <AlertDialog.Cancel type="button" class="h-11 sm:h-8">
                                    {m.cancel()}
                                </AlertDialog.Cancel>
                                <Button
                                    type="submit"
                                    data-agent-confirm={m.agent_confirm_session_leave()}
                                    class="h-11 sm:h-8"
                                    disabled={busy}
                                >
                                    {m.session_leave()}
                                </Button>
                            </AlertDialog.Footer>
                        </form>
                    </AlertDialog.Content>
                </AlertDialog.Root>
            </Card.Footer>
        </Card.Root>
    {/if}

    {#if data.settings}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.session_settings()}</h2></Card.Title>
            </Card.Header>
            <Card.Content>
                <SessionSettings settings={data.settings} />
            </Card.Content>
        </Card.Root>
    {/if}

    {#if data.sessionInbox}
        <Card.Root>
            <Card.Header>
                <Card.Title><h2>{m.inbox_session_heading()}</h2></Card.Title>
                <Card.Description>{m.inbox_session_intro()}</Card.Description>
            </Card.Header>
            {#if data.sessionInbox.inbox}
                <Card.Content>
                    <InboxSettings
                        inbox={data.sessionInbox.inbox}
                        allowed={data.sessionInbox.allowed}
                        allowHref={inboxAllowHref}
                    />
                </Card.Content>
            {:else}
                <Card.Footer>
                    {#if data.sessionInbox.allowed}
                        <form
                            method="POST"
                            action="?/createInbox"
                            class="w-full sm:w-auto"
                            use:enhance={() => {
                                busy = true
                                return async ({ result, update }) => {
                                    busy = false
                                    if (result.type === 'success') toast.success(m.inbox_created())
                                    else if (result.type === 'error')
                                        toast.error(result.error?.message ?? m.action_failed())
                                    else toast.error(m.action_failed())
                                    await update()
                                }
                            }}
                        >
                            <Button
                                type="submit"
                                class="h-11 w-full sm:h-8 sm:w-auto"
                                disabled={busy}
                            >
                                <InboxIcon data-icon="inline-start" />
                                {m.inbox_session_create()}
                            </Button>
                        </form>
                    {:else}
                        <Button href={inboxAllowHref} class="h-11 w-full sm:h-8 sm:w-auto">
                            <InboxIcon data-icon="inline-start" />
                            {m.inbox_session_create()}
                        </Button>
                    {/if}
                </Card.Footer>
            {/if}
        </Card.Root>
    {/if}

    {#if data.settings}
        <Card.Root class="ring-destructive/30">
            <Card.Header>
                <Card.Title><h2>{m.session_end()}</h2></Card.Title>
                <Card.Description>{m.session_end_hint()}</Card.Description>
            </Card.Header>
            <Card.Footer>
                <AlertDialog.Root bind:open={endOpen}>
                    <AlertDialog.Trigger variant="destructive" class="h-11 w-full sm:h-8 sm:w-auto">
                        <SquareIcon data-icon="inline-start" />
                        {m.session_end()}
                    </AlertDialog.Trigger>
                    <AlertDialog.Content>
                        <AlertDialog.Header>
                            <AlertDialog.Title>{m.session_end_title()}</AlertDialog.Title>
                            <AlertDialog.Description>{m.session_end_hint()}</AlertDialog.Description
                            >
                        </AlertDialog.Header>
                        <form
                            method="POST"
                            action="?/end"
                            use:enhance={() => {
                                busy = true
                                return async ({ result, update }) => {
                                    busy = false
                                    endOpen = false
                                    if (result.type === 'redirect')
                                        toast.success(m.session_ended_toast())
                                    else toast.error(m.action_failed())
                                    await update()
                                }
                            }}
                        >
                            <AlertDialog.Footer>
                                <AlertDialog.Cancel type="button" class="h-11 sm:h-8">
                                    {m.cancel()}
                                </AlertDialog.Cancel>
                                <Button
                                    type="submit"
                                    data-agent-confirm={m.agent_confirm_session_end()}
                                    variant="destructive"
                                    class="h-11 sm:h-8"
                                    disabled={busy}
                                >
                                    {m.session_end()}
                                </Button>
                            </AlertDialog.Footer>
                        </form>
                    </AlertDialog.Content>
                </AlertDialog.Root>
            </Card.Footer>
        </Card.Root>
    {/if}
</div>
