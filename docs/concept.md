# Concept

How crowd-dj works and why it is built this way, for developers. How to use and run it is in the [README](../README.md); the rules for working on the code are in [AGENTS.md](../AGENTS.md).

## The idea

A group of people in one room (a party, a shared flat) shares one speaker. A host starts a **session**, everyone else joins through a link or QR code, and everybody contributes music. crowd-dj picks the next track **in turns**, so nobody takes over the queue, and plays it through one Spotify account. Joining needs no Spotify sign-in, so it works for people without Spotify or without Premium.

Two kinds of music feed the turns:

- a **pool** per person: tracks they like, kept with their profile across sessions; when it is their turn and they have nothing more specific, one of them plays at random;
- **wishes** per session: marks on tracks of one's pool to hear soon, played in one's turns in the order they were wished, before the rest of the pool.

Turns are per person, never per track, so there is nothing to limit: a big pool or many wishes decide what plays of someone's, not how often (see [picking the next track](#picking-the-next-track)). Everything else exists to make that fair and to keep within what Spotify allows.

## Spotify platform limits

These shape every decision below. Sources at the end.

- **Personal tier** (formerly development mode): for personal, non-commercial use, with the app owner (Premium) and at most **5 Spotify users** added by hand to the app's allowlist. The Business tier (formerly extended quota) is for registered businesses after verification; crowd-dj is a personal, non-commercial app and stays on the Personal tier.
  → **Only hosts sign in with Spotify**, with the account that plays. Participants never do.
- **Playback control needs Premium** on the controlled account.
- **Spotify's queue can only be appended to**, never reordered, cleared or edited.
  → crowd-dj keeps **its own queue** and hands Spotify only the next track, shortly before the current one ends.
- **Playlists:** Spotify returns the items of playlists the account can open: public playlists of anyone. Private playlists, collaborative ones (always private) and Spotify's own stay closed to others.
  → crowd-dj reads the **public playlist** a participant [linked](#the-linked-playlist) and mirrors it into their pool; no playlist permission is asked.
- **Removed endpoints** (February 2026): among them batch lookups (`GET /tracks?ids=`), user profiles and playlists of others, an artist's top tracks, browse. December 2026 brought the batch lookups back. crowd-dj caches tracks and looks missing ones up in batches (each item still counts against the quota); search returns at most 10 results per request.
- **Refresh tokens expire 6 months** after the original sign-in. **Quota is shared** by all apps of a developer account. After a 429 crowd-dj leaves Spotify alone for as long as it asks; when the quota is used up, that is until Spotify allows calls again, and the pages say so.
- **Developer Policy:** no re-streaming to several listeners, so the music is heard only from the device that plays it; show cover art and metadata with anything that plays; every track, album and artist shown links back to Spotify, with Spotify's icon as the mark of where it comes from; artwork stays whole with slightly rounded corners, and titles and names are shown in full; no "Spotify" in the app's name; personal, non-commercial use only, so no playback for businesses or in public (bars, shops, restaurants); no AI agents or assistants as part of the app, and no Spotify content fed into AI models.

## Roles

| Role        | Signs in with Spotify           | What they do                                                                                                |
| ----------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Host        | Yes (Premium, on the allowlist) | Signs in with the account that plays their sessions; starts sessions; manages their sign-in on "My profile" |
| Participant | No                              | Profile per browser (a name and a cookie); a personal link moves the profile to another device              |

- **Who may host:** everyone Spotify lets sign in. The allowlist is the access control; crowd-dj has no admin of its own.
- **One account per host:** the account a host signs in with is the one that plays, so there is one sign-in and one set of permissions. To keep the music out of their own listening history, a host signs in with another account, such as the one at the speaker or a place in a Family plan; their profile keeps its own name, so it does not matter whose account plays. Everyone who signs in with the same account is the same host.
- **Scopes:** crowd-dj asks only for what it uses: reading and controlling playback, since the account plays. Public playlists need no scope, only a token, so reading them uses the sign-in of the host of the session.
- **Profiles:** a participant picks a name once. A host who signs in without a profile gets one named after the Spotify account, which they can rename like anyone; a profile they had keeps its name. A session is named after the profile its host started it with (the name follows a rename), or after the Spotify account when there is none. A profile has no Spotify identity: it only may link a public playlist.

## Pools and wishes

### The pool

Every participant has one **pool**. It belongs to the profile, not to a session, so it is filled once and plays in every later session. It is ordered by **when a track was added**, newest first, which is how it is shown; adding a track again makes it the newest. Every track in it can be picked, however large it grows: what someone does not want to hear any more, they take out.

An **album** can be added as a whole. The pool remembers that, only to show it as one entry; for everything else its tracks are pool tracks like any other, each picked on its own. Adding the album again makes it the newest, all of it; adding one of its tracks on its own makes that track the newest and takes it out of the album. The album's name, cover and artists are taken from its cached tracks, so nothing more from Spotify is kept.

### The linked playlist

A profile may link **one public Spotify playlist**. **The pool mirrors it and is extended by hand:** every track of the playlist is in the pool, and what is added by hand (search, links, albums, a wish) is in it too. A pool item remembers whether it was added by hand; a track in the playlist and by hand is in the pool as long as either holds. A table of what the playlist held when it was last read (`playlist_item`) tells which pool tracks belong to it.

- **Why public:** Spotify lets an account read the items of playlists it can open, which for others' playlists means public ones. Collaborative playlists are always private, so crowd-dj does not keep a collaborative playlist in the host's account: everyone links a playlist of their own, and no one needs to join anything or give crowd-dj a permission.
- **Whose token, and when:** a profile has no Spotify sign-in, so a playlist is read with the token of the host of the open session the profile is in, and only while it is in one (not after leaving it). That keeps the calls to the shared quota bounded by sessions, not by profiles. What changed meanwhile comes in when the profile joins its next session, and at once when it links a playlist while in one.
- **How:** every minute, one cheap request per such profile returns the playlist's `snapshot_id` (with name and cover); only when that changed are all items read (pages of 100, at most 2000) and the mirror made equal: new tracks come in as added when Spotify says (a track already in the pool by hand keeps its place), tracks gone leave. A track leaves the pool the way a person takes it out, so its open wish goes with it, unless it was also added by hand.
- **No removing in crowd-dj:** the playlist would bring a removed track back, so tracks that are in it cannot be taken out of the pool here; they are removed in Spotify. They are picked and wished like any pool track, so the picker knows nothing of the playlist.
- **Display:** the playlist's tracks in the pool are one entry under its name and cover, like an album, at the position of its newest track; a track in it is not shown on its own or with its album.
- **Unreadable:** when Spotify answers 403 or 404 (private now, deleted, one of Spotify's own), the link stays and the profile is told. The last state read stays, so a temporary error or a playlist made private by mistake does not empty a pool; a later successful read shows what is gone. Other failures change nothing and are tried again. Unlinking takes out the tracks that are not also by hand.
- **Content from Spotify** (name, cover) is kept only while the playlist is linked, and cleared after 30 days without a look, like the tracks it holds (`retention.ts`).

### Wishes

A **wish** is a mark on a track of someone's pool: they want to hear it soon in this session. Wishing a track that is not in the pool puts it there (where it is already, it keeps its place), and taking a track out of the pool takes its open wish with it, so the pool is the one place a person's music lives and a wish only says what comes first. A wish is open until it is handed to Spotify; an open wish can be taken back, and the track stays in the pool. A track can be wished once per session, and not after it played, unless the host lets tracks repeat; that is checked in the statement that inserts the wish, so parallel requests cannot wish it twice. Wishes have no limit: they never bring their person more turns, only decide what plays in them.

### Picking the next track

The picker (`picker.ts`) answers one question: which track plays next, and for whom.

**Whose turn it is:** every member who has not left takes part. They are sorted by when a track of theirs was last handed to Spotify, longest ago first; people who have had none yet come first, in the order they joined. The first of them who has something to play gets their turn:

1. their **oldest open wish**, if they have one;
2. else a **candidate** from their pool: its tracks minus tracks that already played in the session and the next wishes of the others;
3. someone with neither is passed over; with nobody left, nothing plays, and the engine asks again when something changes.

So wishes go before pools only within a person's own turn. Were they to go before everyone's pools, whoever kept wishing would get every track while the others only had pools, and the host would need limits to stop it. For the same reason only someone's next wish keeps its track out of the other pools: were all wishes to, one could wish another person's tracks to hold them back for many turns. Should a pool play a track first that someone wished for later, that wish counts as played.

**Which pool track:** the candidates are ranked by a hash of session, person, plays so far and track. That is random, but stable: "up next" only changes when a track plays or the pools, wishes or members change. **No track plays twice** in a session, unless the host lets tracks repeat: then the tracks that played least often come first, and no track follows itself.

An example with Ana, Ben and Cem joined in that order, each with a pool: Ben has two open wishes. A track from Ana's pool plays first, then Ben's older wish, then a track from Cem's pool, then Ana's pool again, then Ben's other wish. Wishing more does not move Ben forward.

## In a session

- **Getting there:** the start page shows what crowd-dj is for, with a made-up queue that takes turns; **My profile** only shows once there is a profile to show. The start page asks first whether to join or host, then leads through the steps: joining asks for the session (QR code or code), then shows it; hosting asks for the sign-in with the account the music is to play through (the visitor's own or another one), then for the session's settings one question at a time (or, once the person saved some, first whether to use those), then starts the session, showing the answers and the name the host appears as to change right there. Whoever is in a session sees it there at a glance (what plays, who takes part), so they know what they would leave. A question that is answered is not asked again, and **My profile** is where the answer changes: who you are is asked only without a profile (a sign-in makes one), the sign-in only while no account that can play is signed in (none, or one whose sign-in ended or that does not allow playback yet, which only signs in again). Signing in starts in the steps of hosting, so a guest who does not host never meets it; **My profile** only renews or switches a sign-in there is, and a host signed out of their running session gets to the steps from its page. The settings are asked anew for every session; their answers travel in the address, so each of their steps is a link and nothing is stored before the start. Starting is a form submit and never a page load, which a link or a preload could trigger. Each step asks one question and offers its answers to pick; picking one goes on. The sign-in steps at Spotify come back to where they started (a fixed set of targets, so no link can send the browser elsewhere).
- **Joining:** the session's random id is its join link. A visitor first sees whose session it is, how many are in it and its settings, which hold for the whole session, and joins on purpose; without a profile, they pick a name right there. Nothing joins by itself, so nobody ends up in a session by opening a link, and everyone knows the rules they join. **Leaving** ends the person's turns (their pool stays); joining again is the same step.
- **One session at a time:** a profile is in at most one open session, because a person is in one room. While it is in one, it can neither join another nor host, and a host cannot leave their own session, only end it for everyone, so no session stays behind without them; the session remembers the profile the host started it with, which cannot leave even while it is not signed in. Leaving or ending is always a deliberate step of its own, so nobody loses their turns by scanning a code or tapping a link. The statement that inserts the membership checks it, so parallel requests cannot join two.
- **Join codes:** the join link is too long to type, so a session also has a six-digit code, but only while an invitation shows it. Every open invite dialog keeps saying so; the code is valid until the last one closes or goes quiet for 90 seconds, and the next invitation gets a new one. An invitation that went quiet because its tab slept in the background gets the same code back when it wakes up, so the code on screen changes only when the dialog closes. So few codes are valid at a time and none can be noted down for later, which makes six digits enough against guessing within the limits on wrong codes (per client address, per IPv6 /48 and for everyone). Codes live in memory: a restart only makes the open invitations show a new one.
- **Settings:** the host picks them when starting a session: whether it is anonymous, whether tracks may repeat, whether tracks can be skipped by vote and, with voting, whether people skip their own tracks directly. They hold until the session ends. Changed while it runs, they would raise questions without good answers: switching anonymity off would reveal whose tracks played before, and switching repeats off again would leave wishes that are no longer allowed. Fixed, everyone knows the rules from the start, and nothing has to remember under which settings a wish or a track came. Whoever starts a session can save its settings with their profile (they belong to the person, not to the account that plays, which several people may host with); the next time, hosting first offers to use them.
- **Anonymous sessions:** nobody sees whom a track plays for; everyone sees their own tracks marked, with their own name.
- **Starting:** the music starts only when the host presses play (on a chosen device); the same resumes a paused session.
- **Skipping:** only while a track of the session plays. The host has no special right to skip: skipping needs **skip voting** on, and then everyone, the host included, votes, except the person a track plays for, who may skip it directly if the host allows it. It takes at least 2 votes and half of _n_ (rounded up), where _n_ counts the voters who are present (session page open, or voted); 2 also when fewer can vote, so nobody skips someone else's track alone; fixed numbers, so there is nothing to tune and the same rule holds in every session. Only members who were there when the track started and have added something vote, so profiles made during a track to vote it away do not count. Votes trust the join link like everything else in a session.
- **Someone plays something else** on the playing account: the session pauses and the host is offered to resume. A pause in the Spotify app just makes it wait. When nothing was left to queue and Spotify goes on by itself (autoplay), that is a filler, not an interruption: the next track that comes up is queued after it.
- **Ending:** the host ends it, or it ends after 30 minutes without a sign of life (a visit, an open page, music of the session playing). A host has at most one open session.

## The engine

The engine (`engine.ts`) runs one loop per session that plays, and only then. It polls the playing account's player every few seconds and keeps what it saw in memory. About 15 seconds before the current track ends, it asks the picker and hands **exactly that one track** to Spotify's queue; when Spotify plays it, the previous one ends and every page is notified. Each track handed over is a row in `play` (queued, started, ended); a wish counts as played from then on.

From what the player does, the engine decides:

- the queued track plays → it becomes the current one;
- the current track plays → wait, queue the next one when it is due, skip it when the votes are reached;
- Spotify stopped after the current track ran out, or plays nothing at all → start the next track right away;
- Spotify plays something crowd-dj did not hand it → pause the session, unless the queue had run dry (autoplay) or the engine just started and does not know what came before.

Play, skip and resume check the player first and go to the queued track by skipping to it when it is next in Spotify's queue, so nothing plays twice. Changes in the session (a wish, a pool) bring the next look forward, never push it back. There is only one engine per process; a new one (after a reload in development) takes over only once the old one has stopped.

## Architecture

- **One process, one container:** SvelteKit with adapter-node, SQLite through Drizzle and the libsql client. What only needs to last as long as the process (live updates, rate limits, join codes, the engine's view of each player) lives in memory.
- **Server modules** get their dependencies passed in and are wired once in `app.ts`, so tests use an in-memory database and a fake Spotify API. Spotify is reached only through `spotify/api.ts` and `spotify/oauth.ts`.
- **Live updates** (`events.ts`): every session page holds a server-sent events connection and reloads its data on `change`; changes close together are sent once.
- **"Now playing" and "up next"** (`playing.ts`): the current track from the engine's last look, the next one from the picker (or the one already queued).
- **Linked playlists** (`playlists.ts`): linking, the minute's look at the playlists of people in open sessions, the mirror.
- **Catalog** (`catalog.ts`): search, albums, artists and pasted links through the host's token. Tracks are cached in the database, search results and albums for a few minutes.
- **Keeping data** (`retention.ts`): a profile can be deleted by its person, and goes by itself after a year without a browser using it; a host account goes a year after the last sign-in. Spotify does not allow keeping its content indefinitely. 30 days after a session ended, its wishes, plays and votes are deleted; after 30 days, cached tracks nothing uses are deleted, and used ones are looked up again, a few a minute and only while a session is open, since the quota is shared. A track Spotify repeatedly does not know any more leaves the pools.
- **Rate limits:** calls to Spotify that participants cause are limited per minute per participant, session, host and instance, so nobody uses up the quota the hosts share; after a 429 every call waits for `Retry-After`. New profiles are limited per client address.
- **Secrets:** stored Spotify tokens are encrypted with `APP_SECRET`; cookies hold random tokens, the database only their hashes.
- **Data model:** `spotify_account` (hosts, encrypted tokens), `login`, `profile` (with the saved settings), `session` (anonymity, repeating tracks, skip settings, playback state), `session_member`, `track` (cache), `pool_item` (with whether it was added by hand), `playlist` (one per profile), `playlist_item`, `wish`, `play`, `skip_vote`, `setting`. Invariants are unique indexes, and checks that races could break happen in one statement.
- **UI:** controls are ui-sdk components styled like shadcn-svelte.
- **Languages:** English and German (Paraglide); the browser's language or the one picked in the app.

## Sources

- [Web API changes, February 2026](https://developer.spotify.com/documentation/web-api/references/changes/february-2026)
- [February 2026 migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide)
- [Quota modes](https://developer.spotify.com/documentation/web-api/concepts/quota-modes)
- [Spotify Developer Policy](https://developer.spotify.com/policy)
- [Spotify Developer Terms](https://developer.spotify.com/terms)
- [Access tiers](https://developer.spotify.com/personal/documentation/web-api/concepts/access-tiers)
- [Web API changes, December 2026](https://developer.spotify.com/personal/documentation/web-api/references/changes/december-2026)
