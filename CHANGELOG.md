# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.0.2] - 2026-12-23

### Security

- The image runs on Node 26.15.1, which fixes a critical vulnerability in `JSON.parse` that could let a request run code (CVE-2026-143945).

## [2.0.1] - 2026-12-11

### Security

- `cross-spawn`, which ESLint brings along for development, is updated to 7.1.2 against a critical advisory; it is not part of the image.

## [2.0.0] - 2026-12-11

### Added

- **Link a public Spotify playlist** on **My profile** and under **Your pool** in a session (paste its link; change or unlink it any time). Your pool then mirrors it: while you are in an open session, crowd-dj looks at the playlist every minute and, when it changed, takes in new tracks (as added when you added them in Spotify) and takes out the ones you removed, with their open wishes. The playlist's tracks show in your pool as one entry under its name and cover, with a link to Spotify, and are removed in Spotify, not in crowd-dj. Tracks you added by hand stay. The playlist has to be public: Spotify lets others read only public playlists. If Spotify refuses to show it, the page says so and the pool keeps what it had.

### Changed

- Looking up tracks (pasted links, keeping cached tracks current) asks Spotify for up to 100 at once again, since Spotify brought back its batch lookups.
- The README and the concept follow Spotify's new tiers and terms: crowd-dj runs on the Personal tier (formerly development mode), for personal, non-commercial use, not for businesses; whoever runs an installation needs a privacy policy and terms of use for its users.

### Removed

- **The inbox playlists and linking Spotify profiles.** Spotify lets others read public playlists, so everyone links a playlist of their own instead of adding to a host's collaborative one; hosts no longer set up, share or ask Spotify for permissions to an inbox, and signing in asks for playback only. Existing inboxes and profile links are dropped on update (the playlists stay in your Spotify library): participants link their own public playlist.
- The tools for browser assistants (WebMCP): Spotify's Developer Policy, in force from 7 January 2027, forbids AI agents and assistants and feeding Spotify content into AI models.

### Fixed

- `ws`, which the database client brings along, is updated to 8.23.0 against a high-severity denial-of-service advisory (GHSA-37g9-w4hg-h9qr).
- When the Spotify quota of the installation is used up, crowd-dj waits as long as Spotify asks (it can be hours) instead of trying again after an hour at most, and the session and the search say so instead of "Spotify is busy".

## [1.0.1] - 2026-12-07

### Fixed

- The image runs on Node 26.13.1, which fixes a high-severity vulnerability in 26.13.0, and no longer contains npm and corepack, which the app does not need to run and whose bundled `tar` a security scan reports.

## [1.0.0] - 2026-12-05

### Added

- Before you join a session, it shows who hosts it, how many are in it and its settings, and you join with **Join**; the first time, you pick your name right there. Opening a join link no longer joins you by itself.
- **Save as my settings** when starting a session keeps its settings with your profile. The next time you host, the first question is whether to use them (straight to the start) or to choose anew.
- Artists and albums in **Now playing**, **Up next**, your wishes and your pool are links: each opens that artist or album right away on the page for finding music. Wishes and pool tracks now show their album too.
- **Add album to pool** next to every album in the search and in an artist's albums, and on an album's page instead of adding all its tracks: the album lands in your pool as one entry that opens to its tracks (cover, name, artists, number of tracks and a link to Spotify), on **My profile** and in a session. Adding the album again makes it your newest, and one of its tracks added on its own leaves the album entry.
- While you are in a session, the header has a button to it ("Session of Alex", on phones only its icon) before **My profile**. It is not shown on the session's own pages.
- **Delete profile** on **My profile**, with its pool and wishes. Profiles that no browser has used for a year are deleted by themselves.
- While you are in a session, the start page and the pages that say so show it at a glance: up to three of the others in it by name (and how many more there are) and the track that plays.
- The start page shows at a glance what crowd-dj is for: a short pitch and a made-up queue in which the turns go round, the track that plays marked with the logo moving like a level meter. **My profile** appears in the header only once you have a profile (by joining or hosting); before that, its address leads to the start page.
- The choices on the start page say what they need: joining no Spotify account, hosting a Spotify Premium account. Finding a session (QR code and code) and the Spotify sign-in of hosting (with the allowlist notice) sit side by side on larger screens, so nothing needs scrolling, and the code fits on narrow phones.
- A guided start: the start page asks whether you want to **join** or **host** a session and leads you through it step by step. Joining asks for the session (scan the QR code with the camera right in the page, or type in a six-digit code), then shows it before you join, with your name asked the first time. Hosting leads through the sign-in with the Spotify account the music is to play through (your own or another one, such as the one at the speaker) and asks the session's settings before starting it; the sign-in at Spotify comes back to these steps. Each question offers its answers as large tiles to pick.
- **Invite** shows a six-digit code with the QR code. It only works while an invitation showing it is open, and the next invitation shows a new one.

- Your pool shows which tracks came from the inbox playlist and are still in it, and lists at its end the tracks you added to a host's inbox that are not in your pool yet (they come in once you are in one of that host's sessions), on **My profile** and in a session.

### Changed

- A session's settings are asked when you start it, one question at a time like the steps before: anonymous or not, whether tracks may play again, skip voting and, with it, whether people skip their own tracks right away. They hold until the session ends, so everyone knows the rules from the start; the **Settings** page of a running session is gone. Skip voting always takes at least 2 votes and half of the participants who are there, instead of numbers the host sets; two votes even when fewer can vote, so nobody skips someone else's track alone.
- A wish is a mark on a track of your pool: wishing a track puts it into your pool too (where it is already, it keeps its place), and taking a track out of your pool takes back its open wish. The session page shows **Your wishes** (in the order they play) and **Your pool** one below the other instead of in two tabs, each track with the buttons to wish it and to take it out of the pool.
- A wish plays in your own turn, before your pool, instead of before everyone's pools: whoever wishes the most no longer gets every track while the others only have pools, so the turns stay fair without any limits. A track you wished can still come from someone else's pool while it is not your next wish; your wish then counts as played.
- On phones, the buttons of a session (participants, invite) sit beside its title as icons, instead of in a row of their own.
- The host ends a session with **End** at the bottom of **Participants**, where the others find **Leave**, instead of a button of its own at the top.
- The host skips like everyone else: they can skip their own tracks when skip voting is on and allows it, and otherwise vote like the participants. Without skip voting nobody can skip, the host neither.
- **Now playing** and **Up next** show whose turn it is right after their heading ("Now playing for Tom"), the way the start page does: a person icon and the name, and for your own tracks your name highlighted in the accent color and marked "For you" (instead of "yours"). In anonymous sessions you still see your own name, and nobody else's.
- Only the host sees where the session plays, and the session page no longer names the playing account under its title: since the host signs in with the account that plays, there is only one. The host finds the device in the heading of **Now playing** ("on Speaker") with **change** next to it, instead of a **Device** button at the top right.
- The way back to the session is the same wide button at the top of **My profile** and the page for finding music.
- The selected tab is in the accent color in light and dark mode.
- The list of participants shows each person as **Now playing** does, with a person icon and the name; you are highlighted in the accent color.
- A session is named after its host's profile name ("Session of Alex"), not after the Spotify account that plays, which may be another one such as the one at the speaker. The session's title, the buttons back to it and the session summary all use it.
- The language is switched with one click on the code in the header (EN or DE) instead of a menu.
- crowd-dj's accent color and icon are violet instead of green: Spotify's design guidelines keep their green to themselves.
- Host accounts whose last sign-in with Spotify is a year old are deleted, with their sessions and inboxes.
- Titles, artists and albums are shown in full, wrapping where they are long, and covers and artist pictures are shown whole with slightly rounded corners, as Spotify's design guidelines ask.
- Deleting the Spotify connection also unlinks every profile from that account, also one linked by a pasted profile link.
- Old data is deleted, as Spotify's terms ask: wishes, plays and votes 30 days after their session ended, and cached tracks that nothing uses after 30 days. Cached tracks still in use are looked up again while a session is open, and one that no longer exists in Spotify leaves the pools.
- Links to Spotify show Spotify's icon, and everything shown from Spotify has one: besides tracks also albums and artists in the search, and the track in the card of the session you are in.
- You are in one session at a time: while you are in one or host one, joining and hosting are disabled, and opening another session no longer joins it. Leave your session first, or end it if you are its host; the start page offers **Back to the session**.
- Hosts can no longer leave their own session and keep it running for the others: **End** ends it for everyone. This also holds for the profile they started it with while it is signed out or used on another device.
- **My account** is part of **My profile** now: one page, under the person icon at the top, holds your name, your Spotify link, the personal link and your pool, and for hosts the sign-in, the inbox and deleting the Spotify connection. The address `/account` is gone.
- Anyone can sign in with Spotify to host sessions, through **Host a session**; **My profile** shows nothing about signing in to those who are not signed in, and a host signed out of their running session gets a button for it on its page. The steps of hosting point out first, highlighted, that only accounts on the allowlist of the installation's Spotify app can sign in, and when Spotify refuses an account, the page says why and what to do instead of showing an error page.
- **Breaking:** one Spotify account per host. You sign in with the account that plays your sessions, your own or another one such as the speaker's, and that one sign-in allows playback: there is no separate player to connect any more, and no second sign-in to let your own account play. To play through another account, sign in with it.
- Hosts choose their profile name like everyone else: signing in without a profile starts with the account's name, a profile you had keeps its name, and you can change it on **My profile** or right in the step that starts the session.
- **Delete my account** is now **Delete Spotify connection** and says that your profile and your pool stay; afterwards you stay on **My profile**.

### Removed

- The modes and the limits per person in a session's **Settings**: every session plays wishes and pools in turns, as described above, and nothing limits wishes or pools any more. Settings stored for them are forgotten.
- Tidying up the inbox playlist: crowd-dj no longer removes tracks from it that fell out of a pool limit.
- **Breaking:** players. crowd-dj forgets connected players and inboxes in a player's account (their playlists stay in that account's library); hosts whose sessions played through a player sign in with that account instead. An account that signed in before this release and does not allow playback yet is asked to sign in again when it hosts.
- Session inboxes: a host has one inbox for all their sessions, set up on **My profile**, and a session's **Settings** page no longer offers one of its own. crowd-dj forgets the session inboxes there were; their playlists stay in Spotify, and tracks already in pools stay there.

### Fixed

- **Join a session** puts the cursor into the first digit of the code, so you can type it right away.
- The language switch always switches: also when another tab switched the language in the meantime, and while the page is still loading.
- **My profile** tells browsers and proxies not to keep a copy of it, so a cache in front of crowd-dj cannot hand your personal link or your inbox to someone else.

## [0.5.1] - 2026-11-29

### Changed

- The devcontainer no longer starts the app on container start; Run and Debug (F5) starts it with the debugger.

## [0.5.0] - 2026-11-29

### Added

- With a player connected, the host chooses where an inbox is created: in their own Spotify account or in the player's, which keeps the playlist out of their library. An inbox in the player account is read with the player's permission and is forgotten when the player is disconnected or swapped.
- The host can let tracks play more than once in a session (a switch in the settings, off by default). Tracks that played can then be wished again, and pools come back around: the tracks that played least often come first, and no track plays twice in a row.

### Changed

- The interface has color: what is active or highlighted (buttons, switches, the mode cards and the icons of the chosen mode, the progress of a track, a track in your pool, your vote to skip) is green in light and dark mode, with dark text on it, and the selected tab has green text.
- Leaving a session is red, like ending one: the button in the participants list and the one that confirms it.
- The browser tab shows the app's icon, the green sound bars of the header, instead of the Svelte logo.
- The top of a session is tidier: the button to leave says just **Leave**, and the host's **Inbox** button is gone; the session's own inbox is on its **Settings** page.

### Fixed

- Switching off anonymity in a session no longer reveals whom the tracks played for or were wished by while it was on; they stay anonymous. Wishes and tracks of open anonymous sessions stay anonymous after the update too.

## [0.4.1] - 2026-11-28

### Fixed

- In the development server, a change to the server code no longer leaves a second engine running for each session that plays. The two engines handed Spotify tracks side by side and took each other's for played, so the page showed no track playing, and a pause in Spotify started the next track.

## [0.4.0] - 2026-11-28

### Added

- Back to the session: on the start page and on **My profile**, a participant who is in an open session gets a button that leads straight back to it, so they no longer need the join link or the browser's back button.
- When the host leaves a session, crowd-dj asks whether to end it too. If the host was the last one in it, leaving ends the session.
- Artist page: an artist shows their ten most popular tracks, which you can wish or add to your pool right there, and their ten newest albums and EPs.
- Under every track in search results, links and artist pages, the artists and the album are links: they open the artist's page or the album; "Back" returns to where you were.
- Pressing **Wish** again on a track you wished takes the wish back, as long as it has not played; the button shows a check mark meanwhile.

### Changed

- Settings are saved as soon as you change them; the settings page shows whether they were saved, and the **Save** buttons are gone. The three ways of picking the next track are cards with icons.
- **Play** and **Skip** sit at the top right of **Now playing**, next to **Device**; on phones they show as icons.
- Limits per person have a switch on the settings page: while it is off, no limits apply, and the numbers stay stored for when you switch them on again.
- Skipping one's own track is now part of skip voting: its switch sits under the vote settings and only counts while skip voting is on.
- Finding music has its own page, opened with **Add** at the top right of the session's **Music** section; the session's music card keeps the **Wishes** and **Pool** tabs, and a button leads back from the page to the session.
- Every track has two buttons, **Wish** and **Add to pool**, instead of a menu; the one the host's mode favors is filled and on the right. Tabs and buttons a session does not use (wishes in a pool-only session, pools in a wishes-only one) are greyed out and say why, on hover and focus and as a message when you tap them.
- Participants, settings, the session's inbox and ending a session (**End**) moved into the buttons at the top of a session (the list of participants opens from a button, with **Leave session** in it), and the settings have a page of their own. **Invite** is the main button, filled and on the right. **Inbox** creates the session's inbox in one press when there is none, and otherwise leads to it.
- Search results are shown in tabs for tracks, artists and albums. A search looks up only tracks; artists and albums are looked up when you open their tab, so a search costs less of the instance's Spotify limit.

## [0.3.0] - 2026-11-28

### Added

- Inbox playlists: on **My account**, a host sets up an inbox, a collaborative playlist in their Spotify account, and stores its invitation from the Spotify app; sessions show it in the **Pool** tab. Tracks people add to it in the Spotify app, wherever they are, land in their pools within a minute while they are in one of the host's open sessions. Participants link their Spotify profile once on **My profile** (a host's profile is linked to their account by itself, on the first device they sign in with); tracks added before follow. A session can have an inbox of its own, for guests who should not get the lasting one; it then shows only that invitation. With a pool limit in the open session, crowd-dj removes tracks from the inbox that are in a person's pool but no longer among their newest; they stay in the pool. Setting up an inbox asks Spotify once for permission to create, read and change playlists of the host's own account; nothing else asks for it, and allowing it keeps playback allowed and the other way round.
- Browser agents: in a browser with a built-in AI assistant (WebMCP), the assistant gets tools to read crowd-dj's pages and use them for you, like searching, wishing or changing the session settings. Before those tools skip a track, take back a wish, leave or end a session, disconnect a player, delete an account or switch to another profile, crowd-dj asks you; your personal link stays out of their reach.

### Changed

- Dialogs, menus, tabs, switches and notifications are built on ui-sdk instead of bits-ui and svelte-sonner. They look as before; notifications can be swiped away, and the language menu and the track menu stay open while their action runs.

### Fixed

- Someone in two sessions can no longer use up the searches and lookups of the whole instance: once the instance limit per minute ran out, the sessions of hosts that used less than their fair share of it keep searching.
- An account that signs in as a host at the same moment as a host connects it as their player can no longer end up as both: one of the two wins, the other is refused.

## [0.2.0] - 2026-11-22

### Added

- Skipping: **Skip** under "Now playing" skips the track that plays, for the host at any time and for the person it plays for when the session allows skipping own tracks; the next track plays right away. With skip voting on, everyone else in the session can vote to skip (and take the vote back) and sees how many votes it takes; the track is skipped once it has the host's minimum number of votes and the host's share of the participants who are there (who have the session open or voted), but never more votes than there are people to vote. Votes count only for the track they were given to, and only from people still in the session who were there when it started and have added something (a wish or a track in their pool). A track paused in Spotify is not skipped, and a session allows 10 skips a minute. The skip settings of a session, so far only stored, now take effect.

### Changed

- `/healthz` answers with JSON that names the running version (`{"status":"ok","version":"x.y.z"}`) instead of a plain `ok`.
- The image runs as user `crowd-dj` (same UID 1000 as before, so `/data` needs no change), carries OCI labels and gets a start period for its health check. `deploy/compose.yaml` runs it hardened: read-only file system (state only in `/data`, scratch in `/tmp`), no capabilities, no gaining privileges.
- crowd-dj asks Spotify only for what it needs. Signing in as a host only reads your profile; only the account that plays your sessions allows crowd-dj to read and control its playback, and nothing asks for playlists any more. Without a player, allow your own account to play once on **My account** (**Play through my account**); later sign-ins keep that by themselves. Accounts signed in before keep working as they are.

## [0.1.0] - 2026-11-20

### Added

- A browser signed in with Spotify gets its profile without asking for a name: the first name from the Spotify account, else the Spotify username. The name follows the account and is no longer set by hand while signed in, and a signed-in browser cannot switch to another profile through a personal link.
- The session engine: the host presses **Play** (and picks a device if none is active), and crowd-dj plays the session's music in turns through the playing account. Shortly before a track ends it picks the next one by the session's mode (open wishes of whoever waited longest, else a random track from their pool, within the pool limit) and hands it to Spotify's queue; no track plays twice in a session. When someone plays something else on the account, the session pauses until the host resumes; autoplay after the music ran out is tolerated, and the next track is queued after it. Without an active device, with an expired sign-in or when Spotify refuses, the host is told what to do.
- "Now playing" and "Up next" on the session page, with cover, position and for whom a track plays (in anonymous sessions only "yours"), and live updates: the page updates itself when a track starts, someone wishes, joins or leaves, or the settings change.
- Leaving a session: a participant's turns end and their open wishes no longer play, until they join it again on purpose (**Join again**). Only participants in a session can wish and change pools there; each can make 60 such changes a minute.
- Music in sessions: participants search tracks, albums and artists (artist → albums → tracks) through the host's Spotify account, or paste track links copied in the Spotify apps (up to 100 at a time; an album link opens the album, with up to 100 tracks). A track can be wished for the session or added to the person's pool, a whole album or all pasted tracks at once to the pool. Open wishes can be taken back. The host's limits apply: open wishes at a time and wishes per session refuse further wishes, and the pool limit counts only the person's newest tracks in that session. Pools are kept in the profile and shown on "My profile", where tracks can be removed too. Tracks are looked up once and kept, search results, albums and an artist's albums for 10 minutes, and calls to Spotify are limited per minute for each participant, each session and the whole instance, so the Spotify quota the hosts share lasts; after Spotify answers "too many requests", crowd-dj waits as long as it asks.
- Sessions: a signed-in host starts one from the start page (at most one at a time; it plays through the host's player, else their own account). Everyone in it can show its join link and QR code. The host sets how the next track is picked, anonymity, limits per person and skipping (own tracks, voting) at any time, and ends it; it also ends by itself after 30 minutes without anyone opening it, and its link then stops working.
- Participant profiles without sign-in: a name, kept in a cookie of the browser, asked for when joining a session. "My profile" (`/profile`) changes the name and shows a personal link and QR code to use the profile on another device too (after asking there). New profiles are limited to 30 an hour per address (IPv6: per /64); behind a reverse proxy set `ADDRESS_HEADER` and `XFF_DEPTH` (`deploy/compose.yaml` does) so the visitor's address counts, not the proxy's.
- New look for all pages, built for phones first: light and dark theme (follows the system until you pick one in the header), a language menu in the header (English, German), confirmation dialogs for disconnecting the player and deleting the account, and a short message after each action. Everything is served by crowd-dj itself; no fonts or scripts are loaded from elsewhere.
- Spotify sign-in for hosts: everyone on the Spotify app's allowlist. Tokens are stored encrypted with `APP_SECRET` and refreshed automatically.
- "My account" page (`/account`): connect, swap and disconnect an optional player account that plays the host's sessions, see until when each sign-in is valid (with a warning two weeks before it expires), and delete the account.
- A banner on every page warns a host two weeks before their or their player's Spotify sign-in expires, and when it has expired, with a button to renew it.
- The database is created and migrated when the server starts.
- Project skeleton: SvelteKit with adapter-node, SQLite through Drizzle, English and German texts, a start page and `GET /healthz`.
- Container image and `deploy/compose.yaml` for running behind a reverse proxy.
- Devcontainer with Node, Claude Code and Docker.
- Documentation: the README for people who use and run crowd-dj (including what it does not do, what may come, and how it differs from Spotify Jam), `docs/concept.md` on how it works and why (pools, wishes and the turns in detail), and `AGENTS.md` for working on the code.

### Changed

- A session now ends by itself after 30 minutes in which none of its tracks played and nobody had it open (before: nobody opened it). An open session page keeps it alive, instead of reloading every 5 minutes.
- A track that played in a session can no longer be wished in it.

### Fixed

- The skip settings of a session now say that skipping is coming soon, instead of suggesting that it already works.
- Pages and requests that arrive while a host connects their player no longer fail.
- When Spotify refuses the host's account (for example after it was taken off the Spotify app's allowlist), searching in a session says so and asks to tell the host, instead of saying that Spotify cannot be reached.
