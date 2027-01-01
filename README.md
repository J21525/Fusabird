<div align="center">
  <a href="https://github.com/J21525/Fusabird">
    <img src="public/images/symbol.svg" alt="Fusabird logo" width="160">
  </a>

  <h1>Fusabird</h1>

  <p>
    A self-hosted music and music video server, with its own web client.
    <br>
    <a href="#installation"><strong>Install it</strong></a>
    &nbsp;·&nbsp;
    <a href="CHANGELOG.md">Changelog</a>
    &nbsp;·&nbsp;
    <a href="https://github.com/J21525/Fusabird/issues">Report a problem</a>
  </p>

[![Latest release][release-shield]][release-url] [![Docker image][build-shield]][build-url] [![License][license-shield]][license-url]

</div>

<details>
  <summary>Contents</summary>

- [About](#about)
  - [Built with](#built-with)
- [Features](#features)
- [Installation](#installation)
- [Usage](#usage)
- [Administration](#administration)
- [Music videos](#music-videos)
  - [Folder layout](#folder-layout)
  - [Matching videos to songs](#matching-videos-to-songs)
  - [Special characters](#special-characters)
  - [Syncing videos](#syncing-videos)
- [Moving from Navidrome](#moving-from-navidrome)
- [Updating](#updating)
- [Server reference](#server-reference)
- [Local development](#local-development)
- [Project structure](#project-structure)
- [Architecture](#architecture)
- [Security and privacy](#security-and-privacy)
- [Versions](#versions)
- [License](#license)

</details>

## About

**Fusabird** plays the music and the music videos you already have, from your own server. It builds a home feed from your library, keeps each video in sync with its song, and turns what you listen to into statistics and a *Wrapped*. Every user has a profile that follows them to all their devices.

It is one small Rust program in one container. Your music and videos stay yours: the server reads your folders and never writes to them.

### Built with

- **Web client**

  [![React][react-shield]][react-url] [![React Router][router-shield]][router-url] [![TanStack Query][query-shield]][query-url] [![Vite][vite-shield]][vite-url]
- **Server**

  [![Rust][rust-shield]][rust-url] [![Axum and Tokio][tokio-shield]][tokio-url] [![SQLite][sqlite-shield]][sqlite-url] [![FFmpeg][ffmpeg-shield]][ffmpeg-url]
- **Installation**

  [![Docker][docker-shield]][docker-url] [![GitHub Actions][actions-shield]][actions-url]

## Features

**Home (infinite feed)**
- Quick picks, weekly recaps, songs of the moment, "For this time of day", mixes by year, decade, mood and region, "Similar to…", covers and remixes, live performances, rediscoveries and more. New sections are generated as you scroll.
- **Video** sections: new, popular, favorite, random and per-artist videos, with a frame of the video on each card.

**Playback**
- Player bar with queue, synced lyrics, suggested queue, audio visualizer, equalizer and speed control.
- Chunked loading (audio starts before the whole file is downloaded), with the buffered portion highlighted on the seek bar.
- **Configurable transcoding**: enable it per file type (FLAC, WAV, ALAC, OGG/Opus, MP3, AAC…), choose format and quality, and respect the browser's data saver mode.
- List and card images are lazy-loaded and backed by a **local cover cache**: each cover is downloaded once, even across sign-outs and reloads.
- Heavy screens are loaded on demand for a faster startup.

**Playlists**
- Private, shared with the people you choose, or public in the server. Each person can only listen, or also add songs, and the list shows who added each one.
- *Add songs* finds them by text, genre, decade or favorites, and hides the ones that are already there. You are asked before repeating a song. It also recommends songs, to add one by one or all at once, even for an empty playlist.
- A cover with 1, 4 or 9 album covers, a color or your own image. Drag the songs to order them, move one to an exact position, or keep the order of any column.
- **Smart playlists** fill themselves with rules: genre, artist, year, plays, last played, favorite, date added, video and duration. They change on their own, and can be saved as a normal playlist.
- The play queue can be saved as a playlist.
- Suggestions of songs that go with each playlist, from what is heard in your own server. Nothing is sent outside.

**Artists**
- A profile with their music, videos, photos, biography and links. Videos that belong to no song are here too, and play with their own sound.
- The banner, the logo and the photos are read from the [folder of the artist](#images-of-an-artist), or uploaded by an administrator.
- **Edit**, for administrators: images, biography, links and other names. Two spellings of the same artist ("AC/DC" and "ACDC") can share one page.
- Administrators can turn on a search of biographies, photos and links in MusicBrainz, Wikipedia and Wikimedia Commons. It is off by default, sends only the name of the artist, and nothing is saved before you review it.

**Now-playing screen**
- Adapts to desktop, tablet, and phones in portrait or landscape. Cover or video and details on the left; queue, suggested queue, lyrics, controls, track details, visualizer and **video** on the right.
- Floating mini video in the bottom right corner when minimized.

**Music videos**
- Muted video synced to the song. Supports offsets, speeds and loops, plus a manual adjustment per video that administrators save for everyone.
- **Automatic audio sync** (plugin in `src/plugins/videoSync`): compares each video's audio with its song and works out the offset and speed. An administrator runs it once from *Administration → Videos* and every user benefits.
- **A single video player** shared by the large screen, the video view and the draggable mini player, so the video never reloads when you switch views.
- Tuned for slow connections: on-demand loading, automatic pause when it stalls, 720p and lite versions of large videos, and options to make the audio wait for the video and vice versa.
- Cards show a frame of the video, prepared in advance, without downloading the video.

**Keyboard shortcuts**
- Play/pause, previous/next, shuffle, repeat, ±10 s, volume, mute, favorite, now playing, lyrics, queue and video. Hovering over a button shows its name and shortcut.

**User Activity**
- *Recent activity*: what you listened to last, by songs, artists and playlists, grouped by day.
- *My statistics*: plays, listening time, unique songs and artists, rankings, genres and eras.

**Wrapped**
- A recap of what you listened to: slides with progress bars, animated counters, a listening personality and a downloadable summary image. Works for any period and with two data sources: your listening history (exact dates, from all your devices) or your play counts.

**Accounts and profiles**
- Administrators create the accounts. You sign in with your username. If you add an alias, it is the name shown in the app, with the username smaller under it.
- Alias, picture, banner, bio, color, settings and wallpaper are kept on the server, so they are the same on every device.
- Guest mode, and quick sign-in with the accounts used on each device.

**Languages**
- English and Spanish. Each user chooses theirs, and administrators the one of the sign-in screen. [Add another or correct a text](src/i18n/README.md) without programming.

**Customization**
- Themes (Graphite by default, plus Off White, Cobalt, Neon, Butter and Coral), true black for OLED screens, accent and background colors, wallpapers (built-in SVGs or your own photo), fonts per area (general, headings, player bar, lyrics), player bar and list styles, cover shape, corners, text/list/card sizes, animations and more.

## Installation

Requirements: Docker with Compose, on a 64-bit Intel, AMD or ARM computer. One file, [`docker-compose.yml`](docker-compose.yml), holds the whole configuration; the image is downloaded ready to use.

```bash
mkdir fusabird && cd fusabird
curl -fLO https://raw.githubusercontent.com/J21525/Fusabird/master/docker-compose.yml
chmod 600 docker-compose.yml
nano docker-compose.yml        # administrator, music folder and videos folder, marked with <--
docker compose up -d
```

Open `http://localhost:5068` and sign in as `admin`. If you leave `ADMIN_PASSWORD` empty, a password is generated and printed once in the log (`docker logs fusabird`).

- The server must be able to read your folders: it runs as user 1000, not as root.
- Your copy of the file may contain a password. Keep it outside any Git repository.

**To update**, from the same folder: `docker compose pull`, then `docker compose up -d`. Your data is in the `fusabird-data` volume, outside the container. The `:3` tag follows every 3.x version; use a full one, such as `:3.0.1`, to stay on it. *Administration → About* shows which version is running.

To build the image yourself, clone the repository, run `docker build -t fusabird .` and set `image: fusabird` in the file.

If the server can be reached from the Internet, put it behind a reverse proxy with HTTPS: without it, passwords travel unencrypted.

## Usage

1. **Sign in** with the account your administrator gave you. You can use several accounts on the same device and optionally set a *quick-access passcode* instead of typing the full password.
2. **Browse the home feed**: click a cover to play, a title to open the album, or an artist to open their page.
3. **Open the now-playing screen** by clicking the cover in the player bar. The icons at the bottom right switch the right-hand view (queue, lyrics, video…).
4. **Customize** from the gear icon: your account, the look and the playback. The search box finds any option, and *Restore this section* puts back the original ones. *Personalization* moves the sections of the pages (such as the menu of the settings) above, below, left or right, and its *Advanced options* choose it page by page.
5. **Check your statistics** in *User Activity*, and create your **Wrapped** from its entry in the menu.
6. **Refresh data** with the *Reload data* button.
7. **Keyboard shortcuts**: `Space` play/pause · `N`/`P` next/previous · `S` shuffle · `R` repeat · `←`/`→` ±10 s · `↑`/`↓` volume · `M` mute · `F` favorite · `E` now playing · `L` lyrics · `Q` queue · `V` video/audio only · `Esc` close. The full list is in *Settings → Shortcuts*. `Tab` only moves inside forms and windows, unless *Move around with the keyboard* is on there.

## Administration

Administrators have an *Administration* entry in the menu:

- **Users:** create and delete users, set their passwords and choose who else is an administrator. This is the only place where accounts are created. A new password signs that user out everywhere. Deleting a user also deletes their profile, plays, favorites and playlists. *Data* downloads everything of an account to a file (history, profile, settings and photos) and restores it, here or in another Fusabird server: only administrators can do it. *Permissions* sets who can create playlists, share them or make them public. The language of the sign-in screen is here too.
- **Library:** totals of songs, artists, genres and decades. Scan on demand, and see which files couldn't be read and how many videos were skipped for not being `.mp4`.
- **Videos:** sync the videos with their songs and choose how they are matched. It applies to everyone.
- **Playlists:** limit the songs per playlist and the playlists per user.
- **Performance:** see the memory, load and space in use, limit audio conversions and library scans, delete cached files and optimize the database.
- **About:** the version that is running, a check for updates, the changes of every version and the credits.

Administrators also have a **Sync** button on each video to fine-tune it for everyone.

The guest button of the sign-in screen only works if you create a user called `guess` with the password in `src/config/authConfig.js`. That password is public, so never make it an administrator. Its password can only be changed by an administrator, and its settings are not kept on the server.

If you forget the administrator's password, set a new one from the command line:

```bash
echo "a-long-password" | docker compose run --rm -T fusabird fusabird reset-password admin
```

## Images of an artist

With the `Artist/Album/song` layout, the folder of an artist can have its images (`.jpg`, `.png` or `.webp`):

```
Music/
└── Artist/
    ├── artist.jpg     ← photo. Without it, the cover of an album is used
    ├── banner.jpg     ← wide image at the top of the page ("fanart" also works)
    ├── logo.png       ← shown instead of the name. It can be transparent
    ├── gallery/       ← up to 60 photos, with any name
    └── Album/
```

An image uploaded from *Edit*, in the page of the artist, is used before the one of the folder. It is kept in the data of the server, and your music folder isn't changed.

## Music videos

Any audio in the video files is ignored: the app plays them muted and always uses the audio of the song.

### Folder layout

```
MusicVideos/
└── Artist/
    ├── Album/
    │   └── Song title.mp4
    └── Singles/                   ← no album ("Single", "Sencillo" and "Sencillos" also work)
        └── Song title.mp4
```

Example:

```
MusicVideos/
└── George Harrison/
    ├── Living in the Material World/
    │   └── Give Me Love (Give Me Peace on Earth).mp4
    └── Singles/
        └── My Sweet Lord.mp4
```

- The server finds the videos when it scans the library.
- Videos must be `.mp4`, ideally with H.264 video and AAC audio, which every browser decodes in hardware. They are sent as they are, so playing them takes almost no CPU. *Administration → Videos → Video health* lists the ones that may play badly, and why.
- The flat `Artist - Title.mp4` style is also accepted, in any folder.

### Matching videos to songs

- **Exact mode (default):** artist and title must equal the song's, including parentheses and text such as `Remastered 2014`, `Take 18` or `2024 Mix`. A video in an album folder only matches songs from that album; in `Singles` it matches any album. Case, accents and punctuation are ignored.
- **Flexible mode:** ignores `remaster`, tries the title without parentheses and accepts other albums.

An administrator chooses the mode in *Administration → Videos*, for every user. There you can also choose the song of a single video by hand, which always wins.

**Which artist counts?** A song has its own artist, and its album has another. On *The Concert for Bangladesh*, the album artist is George Harrison, but Ringo Starr and Bob Dylan sing some of the songs.

1. The **song artist** comes first: `Ringo Starr/Singles/It Don't Come Easy.mp4`. With "Artist feat. Other", the main artist counts too.
2. Then the **album artist**, only in the folder of that album: `George Harrison/The Concert for Bangladesh/It Don't Come Easy.mp4`.

In the app, the name next to a song opens the song artist, and the one on an album opens the album artist.

### Special characters

Files can't have some characters that songs do. Replace them with `_`, `-` or a space:

| In the song | In the file or folder |
|---|---|
| `Thirty Three & 1/3` | `Thirty Three & 1_3`, `1-3`, `1 3`, `1${frac}3` or `⅓` |
| `AC/DC` | `AC_DC`, `AC-DC` or `ACDC` |
| `A$AP Rocky` | `A$AP Rocky` or `ASAP Rocky` |
| `Who Are You?` | `Who Are You` or `Who Are You_` |

When a character is missing and not replaced, as in `ACDC`, the video is only used if no other one fits.

### File name tags from older versions

Until 2.2.0, tags such as `[offset=9]`, `[rate=1.05]`, `[loop]`, `[year=1973]` or `[album=Name]` in the file name controlled the sync. Now everything is in the database:

- The tags a video has are copied to the database the first time the server sees the file. After that, changing them in the name has no effect.
- You can rename the files without the tags whenever you want. A renamed or moved video is recognized by its size and date, and keeps its sync.
- An unknown bracket such as `[Take 18]` is part of the title.

### Duration and sync

- The video and the song **don't need** to have the same length. The audio is the master clock: the video is placed at `delay + audio second × speed`.
- A video shorter than the song holds its last frame, or repeats if you turn on **Loop**. A longer one is cut when the audio ends.
- *Administration → Videos* lists every video. **Edit** changes its song, delay, speed and loop, with the song playing over the video. If the video has an intro the song lacks, the delay is *video second − audio second* at a recognizable moment, such as the first sung line.
- Administrators can also fine-tune it from the now-playing screen with the **Sync** button (±0.1 s and ±1 s).
- Everything is saved in the server's database, for every user.

### Encoding recommendations

No audio, 720p and ready for progressive playback:

```bash
ffmpeg -i original.mp4 -an -c:v libx264 -crf 23 -vf scale=-2:720 -movflags +faststart -g 48 "Title.mp4"
```

Automatic sync needs the video's audio track, so drop `-an` if you plan to use it.

To trim a 9 s intro and limit the length to 3:35, add `-ss 9 -t 215` **after** `-i`.

### Syncing videos

New videos appear with each library scan. To align them with their songs, an administrator goes to **Administration → Videos** and presses **Sync videos**, which:

1. Scans the library, so new, changed and deleted videos are known.
2. Reads the duration of each new video and creates its thumbnail.
3. Compares the audio of each video with its song, and saves the delay and speed on the server, for every user.

Videos marked *Low confidence*, *Failed* or *No song found* appear under **Need attention**: press **Edit** to fix them. What you set by hand is never replaced by the automatic result.

The analysis runs in the administrator's browser, so the page has to stay open until it finishes. It downloads each video in full once (files over 400 MB are skipped), and the browser must be able to decode its audio (AAC in MP4). *Reanalyze all* repeats the process for everything.

### Quality and data savings

A single video player serves every view, so a video is never downloaded again when you change the view. Large videos can also have lighter versions next to them:

| File | Picture | With **Automatic**, used in |
|---|---|---|
| `Title.mp4` | The original | The large view |
| `Title.medium.mp4` | 720p | The large view, on small screens or very slow connections |
| `Title.lite.mp4` | 480p | The mini player and the left column |

They are optional, and aren't counted as separate videos. Creating them is a separate job: see [`tools/video-compressor`](tools/video-compressor/README.md).

*Settings → Video → Video quality* can also be set to **Original**, **720p** or **Data saver** (always the lightest). While the quality changes, the current one keeps playing until the next is ready. A better version that is already playing stays when you go to a smaller view. If a version can't be played or the connection can't keep up with it, the next lighter one takes over, except with **Original**.

### Slow connections

- *Settings → Video → Video loading*: **Automatic** (on a slow connection or with data saver on, the video waits until you press "Load video"), **Always** or **Manual**.
- *Audio waits for video* and *Video waits for audio* prevent drift while something is loading.
- If the video spends more than 25 of the last 45 seconds loading, it stops to protect the music, and you can retry it.
- The browser may keep videos and thumbnails in its cache.

## Moving from Navidrome

Start Fusabird with the same music folder and wait for its first scan. Then stop Navidrome for a moment, so its database is complete on disk, and import it (`/path/to/navidrome/data` is the folder that contains `navidrome.db`):

```bash
# In the folder of your docker-compose.yml
docker stop navidrome
docker compose run --rm -v /path/to/navidrome/data:/navidrome:ro fusabird fusabird import-navidrome /navidrome/navidrome.db
docker start navidrome
```

- The file is copied and only the copy is read. The import can be repeated without duplicating anything.
- Songs are matched by path, then by title, artist, album and duration. Those not found are listed.
- Passwords are not imported: set one for each user in *Administration → Users*. Users who already exist in Fusabird keep theirs.
- Dated plays are only available from recent Navidrome versions; older ones provide play counts and the last date. Star ratings are not imported.

## Updating

For most versions, `docker compose pull` and `docker compose up -d` are enough. The [changelog](CHANGELOG.md) says when something else is needed:

- **From 3.0.0 or earlier:** the names in Docker changed in [3.0.1](CHANGELOG.md#301---2026-12-30). Follow its steps **before** using the new `docker-compose.yml`: with it alone, the server starts empty, although your data is still in the old volume.
- **From 2.x or 1.x:** update to 3.0.0 first, with the [steps of that version](https://github.com/J21525/Fusabird/blob/v3.0.0/README.md#updating-from-2x), and then follow the ones above.

When a version changes the database, the previous one is kept in the same volume, as `library.v4.db` or a similar name, so there must be free space for a second copy. Older versions can't open an updated database.

## Server reference

| Works | Not yet |
|---|---|
| MP3, FLAC, Ogg, Opus, M4A, WAV and more, with tags, covers and lyrics (embedded or `.lrc`) | Star ratings |
| Original files with exact seeking, or MP3, Opus and AAC conversion (cached, needs `ffmpeg`) | Converting videos, and adaptive streaming |
| Several users, each with their own profile, dated plays, favorites and playlists on all their devices | |
| `.mp4` music videos, only for signed-in users | |

**Other Subsonic apps** can connect to `http://<server>:5068`. Passwords are stored as Argon2 hashes, so the app must send the password itself ("legacy" or "plain text" authentication in most apps), which requires HTTPS outside your home network. They follow the same rules for playlists: one shared with you appears as not public.

The image already sets the folders, so `docker-compose.yml` only shows the options worth changing. When running the program without Docker:

| Variable | Default | Purpose |
|---|---|---|
| `MUSIC_DIR`, `VIDEOS_DIR` | `./Music`, `./MusicVideos` | Media folders |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | `admin`, generated | First administrator; only used on the first start |
| `DATA_DIR` | `./data` | Database and caches. Back up `library.db`. `library.v4.db` and similar are the copies made before an update |
| `WEB_DIR` | `./dist` | Built web client |
| `LISTEN_ADDR` | `0.0.0.0:5068` | Address and port |
| `SCAN_INTERVAL_MINUTES` | `60` | Time between scans; `0` scans only at startup. *Administration → Performance* can override it |
| `FFMPEG_PATH` | `ffmpeg` | Used for audio conversion |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error` |

## Local development

```bash
npm install
npm run build
cargo run --manifest-path server/Cargo.toml     # server on port 5068, with the built client
npm run dev                                     # client with live reload, using that server
```

Set `FUSABIRD_URL` to develop the client against another server. Tests: `cargo test --manifest-path server/Cargo.toml`.

## Project structure

```
fusabird/
├── MusicVideos/            Music videos (Artist/Album/Video.mp4, optionally Video.medium.mp4 and Video.lite.mp4)
├── tools/
│   ├── check-texts.mjs     Checks that every language has all the texts (npm run texts)
│   └── video-compressor/   Standalone tool: creates lighter versions of the videos (ffmpeg)
├── server/                 Server (Rust)
│   ├── migrations/         Database schema (SQLite)
│   └── src/                Scanner, accounts, profiles, videos, Subsonic API and HTTP routes
├── src/
│   ├── Components/         Atomic Design
│   │   ├── Atoms/          Buttons, icons, images, fields, skeletons…
│   │   ├── Molecules/      Cards, track rows, bars, pickers…
│   │   └── Organisms/      Sidebar, player, now-playing screen, settings, Wrapped…
│   ├── pages/              Home, search, album, artist, playlist, user activity, Wrapped, administration, login
│   ├── context/            Shared state (account, settings, player, data, UI, videos)
│   ├── hooks/              Reusable hooks (remote data, video sync, visibility…)
│   ├── plugins/videoSync/  Aligns each video's audio with its song (Web Worker)
│   ├── services/           Server clients, account sync, local database (appDb) and caches
│   ├── i18n/               Texts of each language, and the guide to add one
│   ├── utils/              Pure logic (video matching, statistics, history, security)
│   ├── config/             Catalogs and options (home sections, settings, avatars, wallpapers…)
│   └── assets/avatars/     Your own profile photos (picked up automatically)
├── Dockerfile              Client and server in one image
├── docker-compose.yml      The whole installation in one file
├── .github/workflows/      Builds and publishes the image for each version tag
├── vite.config.js          Development: proxy to the server
└── LICENSE
```

Conventions: React, layered components (atoms → molecules → organisms → pages), one CSS file per component, and CSS variables for everything customizable.

## Architecture

```
Browser ──► fusabird ──► /              Web client
                    ├──► /auth, /api    Accounts, profiles, administration, video catalog
                    ├──► /rest          Subsonic API, also for other apps
                    └──► /music-videos  Videos and thumbnails, only with a session
                    SQLite database · your music and video folders (read-only)
```

- **Server** (`server/`): axum and SQLite. It scans the folders, stores the library and the users' data, and sends files with `Range` support.
- **Profiles and settings** (`src/services/accountSync.js`): the server has the reference copy. The browser keeps another one so the app starts at once and works through short disconnections; changes are sent shortly after they are made.
- **Texts** (`src/i18n`): the code has them in English inside `t()`, and each language is a file with the translations. The language can change while the app is open: options created when their module loads go inside `localized()`, and `compilerRuntime.js` renews the texts kept by the React compiler.
- **Remote data** goes through TanStack Query (caching, reloading). Home sections are defined in `src/config/feedSections.js`.
- **Local database** (`src/services/appDb.js`, IndexedDB): loaded into memory at startup and written in the background. Holds the copy of profiles, settings and photos, plays and the encrypted password.
- **Listening history**: the server keeps every play with its date, from all of a user's devices and Subsonic apps. The browser keeps a copy of the latest 10,000 and only asks for the new ones (`src/services/historySync.js`). That feeds date-based Wrapped, "For this time of day" and recent activity.
- **Videos**: a single `<video>` element (`SharedVideoProvider`) moves between the large screen, the video view and the mini player. The audio is the master clock, and a light loop corrects drift eight times per second.
- **Audio sync** (`src/plugins/videoSync`): decodes both audio tracks with Web Audio, extracts energy features (low/high bands), locates eight windows of the song in the video by cross-correlation (FFT), fits a robust line (RANSAC) to get offset and speed, and refines the result with the waveform. Runs in a Web Worker.
- **Local caches**: covers, keyed by id and size rather than by tokenized URL.

## Security and privacy

- The password is **never** stored in plain text. It is sent once at sign-in; afterwards only the session's tokens are kept (in `sessionStorage`, or `localStorage` if you choose to stay signed in).
- The *quick-access passcode* is optional: it stores the password encrypted with AES-256-GCM (key derived with PBKDF2) and requires HTTPS or localhost.
- Failed attempts are throttled, error messages don't reveal whether a user exists, and the session closes if the server rejects the token.
- Music, videos and thumbnails are only sent to signed-in users. Administration is checked on the server for every request.
- Profiles, settings and photos are stored in the server's database, where whoever manages the server could read them.
- Respect the copyright of your videos and music.

## Versions

Versions follow `MAJOR.MINOR.PATCH`: large or incompatible changes, new features, and fixes or small improvements. See the [changelog](CHANGELOG.md).

## License

Released under the [MIT](LICENSE) license: free to use, including commercially, as long as the copyright notice is kept. Replace the holder's name in `LICENSE` with your own.

<!-- Badges: https://shields.io -->
[release-shield]: https://img.shields.io/github/v/release/J21525/Fusabird?style=for-the-badge&label=Release&color=FFC21A
[release-url]: https://github.com/J21525/Fusabird/releases/latest
[build-shield]: https://img.shields.io/github/actions/workflow/status/J21525/Fusabird/docker.yml?style=for-the-badge&logo=docker&logoColor=white&label=Docker%20image
[build-url]: https://github.com/J21525/Fusabird/actions/workflows/docker.yml
[license-shield]: https://img.shields.io/badge/License-MIT-1B34C9?style=for-the-badge
[license-url]: LICENSE
[react-shield]: https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB
[react-url]: https://react.dev/
[router-shield]: https://img.shields.io/badge/React%20Router-CA4245?style=for-the-badge&logo=reactrouter&logoColor=white
[router-url]: https://reactrouter.com/
[query-shield]: https://img.shields.io/badge/TanStack%20Query-FF4154?style=for-the-badge&logo=reactquery&logoColor=white
[query-url]: https://tanstack.com/query
[vite-shield]: https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white
[vite-url]: https://vite.dev/
[rust-shield]: https://img.shields.io/badge/Rust-000000?style=for-the-badge&logo=rust&logoColor=white
[rust-url]: https://www.rust-lang.org/
[tokio-shield]: https://img.shields.io/badge/Axum%20and%20Tokio-2B2B2B?style=for-the-badge&logo=tokio&logoColor=white
[tokio-url]: https://github.com/tokio-rs/axum
[sqlite-shield]: https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white
[sqlite-url]: https://www.sqlite.org/
[ffmpeg-shield]: https://img.shields.io/badge/FFmpeg-007808?style=for-the-badge&logo=ffmpeg&logoColor=white
[ffmpeg-url]: https://ffmpeg.org/
[docker-shield]: https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white
[docker-url]: https://www.docker.com/
[actions-shield]: https://img.shields.io/badge/GitHub%20Actions-181717?style=for-the-badge&logo=github&logoColor=white
[actions-url]: https://github.com/features/actions
