# crowd-dj

A shared music queue for a room full of people. Someone starts a session, everyone joins with a link, a QR code or a short number and adds music, and crowd-dj plays it **in turns** through one Spotify account on the room's speaker. Participants do not need a Spotify account.

## What it does

- **A guided start:** the start page shows what crowd-dj is for and asks whether you want to join (no Spotify account needed) or host (with Spotify Premium) a session and leads you through it step by step.
- **Sessions** with a join link, a QR code, and a six-digit code to type in that works only while someone shows it. Participants pick a name once and are in: no account, no sign-in, no app to install.
- **A pool for everyone:** tracks you like, kept with your profile for every later session. When it is your turn, one of them plays at random.
- **Wishes:** a track you want to hear soon in this session.
- **In turns:** whoever has waited longest for a track of theirs comes next, so nobody takes over the music.
- **Three modes**, chosen by the host: wishes before pools, pools only, or wishes only.
- **Host settings:** anonymous sessions (nobody sees who added what, and switching it off later reveals no wish or track from before), whether tracks may play more than once, and limits per person (open wishes, wishes per session, how many pool tracks count).
- **Now playing and up next** on everyone's phone, updated live.
- **Find music** by searching tracks, albums and artists, or by pasting track links from the Spotify app.
- **Fill your pool from the Spotify app:** add tracks to the host's inbox playlist right in Spotify, wherever you are, and they land in your pool. Each host has one inbox for all their sessions.
- Light and dark theme, English and German.
- **Ready for browser agents:** a browser with a built-in AI assistant (WebMCP) gets tools to read the page and use it for you: search, wish, fill your pool, change settings. Before those tools skip a track, take back a wish, leave or end a session, delete a Spotify connection or a profile or switch profiles, crowd-dj asks you, and your personal link stays out of their reach. An assistant that clicks through the page by itself, like a person, is not held back by this; it can still do only what you can do.

## How it works

1. **The host** chooses **Host a session** on the start page, signs in with the Spotify account the music is to play through and starts the session. The music plays through the account the host signed in with: their own, or another one, for example the one at the speaker, which keeps their own listening history clean. Spotify has to be open on the device at the speaker.
2. **Everyone else** chooses **Join a session**, picks a name, scans the QR code or types in the code the host shows, and adds music: tracks to their pool, or wishes for right now. Opening the join link directly works too.
3. **The host presses Play.** From then on crowd-dj picks the next track shortly before the current one ends and hands it to Spotify: in turns, by the session's mode, and each track once per session, unless the host lets tracks play again.
4. **When the evening is over**, the host ends the session, or it ends by itself after 30 minutes without music and without anyone having it open.

How the turns and the pools work in detail, and why crowd-dj is built the way it is, is explained in [docs/concept.md](docs/concept.md).

## crowd-dj or Spotify Jam?

Spotify's own [Jam](https://support.spotify.com/article/jam/) also lets a group fill one queue. It is built into the Spotify app and needs no setup, so for a few friends who all have Spotify it is often the simpler choice. crowd-dj is made for a room where not everyone has Spotify, and where the music should be shared fairly.

**What crowd-dj does that Jam does not:**

- **Anyone can join.** A browser and a name are enough. A Jam guest needs the Spotify app and an account (Free only in the same room, Premium to join from elsewhere).
- **Fair turns.** Whoever has waited longest for a track of theirs comes next. A Jam has one shared queue, so whoever adds the most gets the most played.
- **Pools that last.** Your favourite tracks stay with your profile and fill your turns in every session, also when you are not adding anything right now. A Jam fills gaps with Spotify's recommendations.
- **House rules.** The host sets how wishes and pools mix, limits per person, anonymous sessions and who may skip. Participants add music, but cannot pause or turn up the volume on the room's speaker, and a track nobody likes goes by vote, not because one person did not like it.
- **It keeps going without the host.** The session runs on your server, so the host's phone can stay in their pocket or go home with them. A Jam ends when its host leaves.
- **Your own installation.** It runs on your server, with your data.

**What Jam does that crowd-dj does not:**

- **No setup.** Every Premium user can start a Jam in the Spotify app. crowd-dj needs a server, a Spotify developer app and allows at most 5 hosts.
- **Listening from elsewhere.** Premium guests hear the Jam on their own devices; crowd-dj plays only in the room.
- **Guests control the music.** In a Jam, guests can skip and change what plays (unless the host turns it off); in crowd-dj they only skip their own tracks or vote, if the host allows it.
- **Everywhere Spotify is.** Joining by holding phones together, Jams that start by themselves on smart speakers, on TVs and in the car, and recommendations that take the group's taste into account.

## Using it

### Joining and profiles

- On the start page, choose **Join a session**: first who you are (a name, asked only while you have no profile; change it later on **My profile**), then which session: **Scan QR code** opens the camera right in the page, or type in the six-digit code. Opening the join link, or scanning the QR code with the camera app, leads to the session directly. Everyone in a session can show the link, the QR code and the code to others (**Invite**). The code only works while an invitation showing it is open, and changes the next time one is opened, so it cannot be noted down and used later.
- You are in one session at a time. While you are in one or host one, joining and hosting are disabled and the start page offers **Back to the session** with up to three of the others by name (and how many more there are) and the track that plays (as do the pages that say you are still in it); to move to another one, leave it first, or end it if you are its host. Another session you open meanwhile says so too.
- Your name is kept in your browser (**My profile**, the person icon at the top, which appears once you have a profile). Signing in with Spotify (as a host) without a profile makes one with the account's first name, or its Spotify username if there is none; you can change it like everyone else, and a profile you had keeps its name. The personal link and QR code there let you use the same profile on another device, for example your laptop. Anyone with that link can act as you, so only use it for your own devices. While you are in an open session, **My profile** has a button that leads back to it.
- **Host a session** on the start page leads you through hosting: sign in with the Spotify account the music is to play through (your own, or another one, for example the one at the speaker or from a Family plan) and start the session. The step that starts it shows the name you appear as in the session, and you can change it right there. Spotify shows which account it is signed in to: if it is not that one, choose "Not you?" there to switch. Once you are signed in, **Host a session** starts the session right away, or opens yours that is running; it asks again only when the sign-in has ended. To play through another account later, sign in with it on **My profile**. Only accounts on the allowlist of the installation's Spotify app can sign in; the page says so before, and says what to do when Spotify refuses an account.
- As a host you are in your session like everyone else: wish tracks, fill your pool and take your turns.
- The buttons at the top of a session: **Participants** (who is in; the number is how many) with **Leave** at the bottom (not for the host), and **Invite**, the main button on the right. The host also has **End** and **Settings**. **Leave** takes you out of the turns; your open wishes no longer play, your pool stays. **Join again** brings you back.

### Music

Under **Music**, the **Add** button at its top right opens a page of its own (with a button back to the session), where you find tracks, albums and artists in tabs (the tracks come first, artists and albums are looked up when you open their tab). An album opens its tracks; an artist opens their ten most popular tracks and their ten newest albums and EPs. Under every track, the artists and the album are links to the same pages. You can also paste links: in the Spotify desktop app, select tracks (Ctrl+A for a whole playlist), copy them (Ctrl+C) and paste them into the search field (up to 100 at a time). Each track has two buttons (the filled one is what the host's mode favors; one the session does not take is greyed out and says why when you hover or tap it):

- **Wish**: you want to hear it soon, in this session. Each track can be wished once per session; where the host lets tracks play again, it can be wished again after it played. Press the button again (it shows a check mark) to take the wish back, as long as the track has not played; you can also take your open wishes back in the **Wishes** tab.
- **Add to pool** (a check mark shows when the track is in your pool; press it to take it out again): you like it; it stays in your profile for every later session (**Pool** tab, and on **My profile**). Whole albums and all pasted tracks can be added at once. Adding a track again makes it your newest.

If the host set limits, they apply: a limit on wishes refuses further wishes, and a pool limit means only your newest tracks can play in that session (the older ones stay in your pool).

### From the Spotify app (inbox)

If the host set up an inbox playlist and shared its invitation, the **Pool** tab offers to open it in Spotify. Join it as a collaborator once, and from then on add tracks to it in the Spotify app like to any playlist, also from home or on the way.

So crowd-dj knows which tracks are yours, link your Spotify profile once on **My profile**: in the Spotify app, open your profile, choose Share → Copy link to profile, and paste it there. Signed in as a host, your profile is linked to your account by itself (on the first device you sign in with, for as long as that sign-in lasts; signing out there frees it for another). crowd-dj looks at the inboxes every minute while one of the host's sessions is open, and puts new tracks into your pool as your newest while you are in that session. Tracks you added before follow when you link your profile or join one of the host's sessions.

Your pool shows which of its tracks came from the inbox and are still in it (**From the inbox playlist** under the track). Tracks you added to the inbox of a host whose sessions you have been in, but that are not in your pool yet, are listed at the end of your pool (**In the inbox, not in your pool yet**), on **My profile** and in a session, until they come in.

After that, the inbox and your pool are separate: removing a track in Spotify leaves it in your pool, and removing it from your pool leaves it in the playlist. When the open session has a pool limit, crowd-dj tidies the inbox up: tracks in your pool that are no longer among your newest leave the playlist (they stay in your pool).

### Playing

The session page shows **Now playing** (cover, title, artists, for whom it plays) and **Up next**. Up next may still change until the track is handed to Spotify, for example when someone wishes a track.

- The host presses **Play** (top right of **Now playing**) to start. If Spotify is not playing on any device, **Device** lists the devices of the playing account; pick the one at the speaker.
- If someone plays something else in the Spotify app on that account, the session pauses and the host can **Resume**. Pausing in the Spotify app just makes crowd-dj wait.
- If nothing is left to play and Spotify continues on its own (autoplay), crowd-dj lets it and plays the next wish or pool track after that track.
- **Skip** (top right of **Now playing**) skips the track while it plays: the host can always, and you can skip your own tracks if the host has turned on skip voting and allows it. The next track plays right away.
- With **skip voting** on, everyone else sees **Vote to skip** and how many votes it takes. The track is skipped once it has the host's minimum number of votes and the host's share of the participants who are there (who have the session open or voted), but never more votes than there are people to vote. To vote, you need to have been in the session when the track started and to have added something (a wish or a track in your pool), so nobody joins in a hurry with extra profiles to vote a track away; you can take your vote back while it plays. Votes count only for the track they were given to.

### For hosts

- **Start:** on the start page. You have at most one open session; starting again opens it.
- **Settings** (any time, the **Settings** button at the top of the session opens their own page; every change is saved right away, and the page says so): how the next track is picked (three cards: wishes before pools, wishes only, pools only), anonymous (switching it off later reveals nothing that was wished or played while it was on), whether tracks may play again (off, every track plays once; on, the pools play the tracks that played least often first, and never the same track twice in a row), limits per person (a switch; while it is off no limits apply, and the numbers are kept for later), skip voting (a switch) with the votes and the share of participants it takes and, only while voting is on, whether people may skip their own tracks without a vote.
- **End** (the **End** button at the top): ends the session for everyone; its link then shows "This session has ended". As its host you cannot leave it, only end it; that also holds for the profile you started it with while you are signed out or use it on another device.
- **Permissions:** signing in lets crowd-dj read the account's Spotify profile and read and control its playback, since it plays your sessions; once you set up an inbox, also create playlists, read them and remove tracks from them. Nothing else: no library, no listening history.
- **Inbox** (on **My profile**): **Set up inbox** creates a collaborative playlist in the Spotify account you are signed in with (Spotify asks it once for the playlist permission; confirm with it, or choose "Not you?" if Spotify shows another). Open it in the Spotify app, choose **Invite collaborators** and paste that link into crowd-dj: your sessions then show it to everyone. **Remove inbox** makes crowd-dj forget it; the playlist stays in your library.
- **Sign-in** (on **My profile**): see until when your sign-in is valid: Spotify requires signing in again every 6 months, and crowd-dj warns two weeks before. **Delete Spotify connection** removes your stored tokens and signs you out everywhere, and no profile stays linked to the account; your profile and your pool stay.

### What is kept

- **Delete profile** on **My profile** deletes your name, pool and wishes and signs the browser out; end a session you host first. A profile no browser has used for a year is deleted by itself.
- 30 days after a session ended, its wishes, what played and the skip votes are deleted.
- crowd-dj keeps a copy of the titles, artists and covers it shows. After 30 days it deletes those nothing uses any more and looks up the others again while a session is open; a track that no longer exists in Spotify leaves the pools.

## What it does not do

- **No streaming to phones.** The music plays on the speaker of the playing account; Spotify's terms do not allow passing that sound on to several listeners, so crowd-dj never will.
- **At most 5 Spotify accounts per installation.** Spotify allows a self-made app only 5 users, that is 5 accounts to host with. Participants do not count.
- **No other playlists.** crowd-dj reads only the inbox playlists it created; Spotify does not let it read other people's playlists. To bring a whole playlist, copy its track links as described above.
- **Linked Spotify profiles are not checked.** Anyone can paste any profile link, and the first profile to claim it keeps it (a host signing in with that account takes it back). Someone in a host's session who claims another person's profile gets the tracks that person adds to that host's inboxes into their own pool instead, and with a pool limit can get them tidied out of the playlist. Whoever has been in a host's session and claims a profile also sees in their pool what that person added to the host's inbox and has not come into a pool yet, like the playlist's collaborators see it in Spotify.
- **One session at a time.** A profile takes part in one session; joining another takes leaving the first.
- **The QR scanner needs a camera and a secure page** (https). Without them, type in the code or scan with the camera app.
- **Inboxes are looked at only while a session is open.** Tracks added meanwhile come in with the next session.
- **The personal link of a profile cannot be revoked yet.** Whoever has it can use that profile.

## Coming up

Ideas that may come next. No promises and no dates, but this is where crowd-dj is heading:

- **Listen along from anywhere.** Not in the room? Sign in with your own Spotify Premium and hear the same track at the same moment, in a browser tab or in your Spotify app.
- **Share to crowd-dj.** On Android, "Share → crowd-dj" in the Spotify app adds a track to your pool.
- **A shared speaker for the office.** The account at the room's speaker connected once, with a start code: colleagues start a session on it without any Spotify sign-in of their own.
- **Reorder your wishes**, and **renew your personal link** so an old one stops working.

## Requirements

- A **Spotify app** from the [developer dashboard](https://developer.spotify.com/dashboard), owned by a Spotify Premium account. It stays in development mode, which allows at most 5 Spotify users.
- **Spotify Premium** for every account that hosts, and a place for each on the app's allowlist (5 accounts in total). The allowlist decides who may host; crowd-dj has no admin of its own.
- A server with **Docker**, and a **reverse proxy with HTTPS** in front of it.

## Setting it up

1. Create a Spotify app. Under redirect URIs add `https://dj.example.com/auth/callback` (your `ORIGIN` plus `/auth/callback`). Add every account that hosts to the allowlist (User Management).
2. Use [deploy/compose.yaml](deploy/compose.yaml), for example as a git stack with that compose path, and set the variables below in the environment of the stack. Every variable is explained in [.env.example](.env.example).
3. Point your reverse proxy at the container on port 3000. Do not publish port 3000 next to the proxy: a client talking to it directly could fake its address.
    - **Live updates** are server-sent events (`/s/<id>/events`). crowd-dj asks proxies not to buffer them (`X-Accel-Buffering: no`, which nginx and SWAG follow) and sends a ping every 25 seconds, so the usual read timeouts of 60 seconds are fine.
    - **Visitor addresses:** crowd-dj limits new profiles per visitor address, so the proxy has to set or append `X-Forwarded-For` (SWAG, Caddy, Traefik and nginx with `$proxy_add_x_forwarded_for` do), and `XFF_DEPTH` has to match the number of proxies that append to it (the compose file assumes one). Without the header the log says so once, and all visitors share one limit.
4. Hosts sign in from the start page (**Host a session**) with the account that plays their sessions.

The database is created and migrated when the server starts. `/healthz` answers `{"status":"ok","version":"x.y.z"}` with the running version, for the container's health check and your monitoring.

### Configuration

| Variable                 | Purpose                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `ORIGIN`                 | Public URL without a trailing slash; the Spotify redirect URI is `<ORIGIN>/auth/callback`                                                    |
| `DATABASE_URL`           | SQLite database file as a libsql URL (the image sets `file:/data/crowd-dj.db`)                                                               |
| `SPOTIFY_CLIENT_ID`      | Client ID of the Spotify app                                                                                                                 |
| `SPOTIFY_CLIENT_SECRET`  | Client secret of the Spotify app (secret)                                                                                                    |
| `APP_SECRET`             | Key for encrypting stored tokens (secret, at least 32 characters; `openssl rand -base64 32`). Changing it makes every account sign in again  |
| `ADDRESS_HEADER`         | Request header with the visitor's address behind a reverse proxy, used to limit new profiles per address (compose default `X-Forwarded-For`) |
| `XFF_DEPTH`              | How many proxies append to `X-Forwarded-For` (compose default `1`)                                                                           |
| `CROWD_DJ_PROXY_NETWORK` | Docker network of the reverse proxy (`deploy/compose.yaml` only, default `proxy`)                                                            |
| `TZ`                     | Time zone                                                                                                                                    |

## Contributing

How to work on the code is in [AGENTS.md](AGENTS.md). To try the image locally, run `just demo` (or `docker compose up --build`) and open http://127.0.0.1:8080; signing in needs your own Spotify app (see [compose.yaml](compose.yaml)).

## License

[MIT](LICENSE). Spotify's name and icon are trademarks of Spotify and not covered by it.
