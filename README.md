<img src="public/images/symbol.svg" alt="" width="120">

# Fusabird

A self-hosted music and music video server with its own web client: a self-generating home feed, statistics and *Wrapped*, music videos synced to your audio, and profiles that follow each user to every device. One small Rust program, one container.

It was called MixVault until version 2.3. The repository, the Docker image, the commands and the data volume keep that name, so existing installations continue to work.

> Your music and videos stay yours: the server reads your folders and never writes to them.

## Contents

- [Features](#features)
- [Installation](#installation)
- [Updating from 2.0.0](#updating-from-200)
- [Updating from 1.x](#updating-from-1x)
- [Moving from Navidrome](#moving-from-navidrome)
- [Administration](#administration)
- [Server reference](#server-reference)
- [Local development](#local-development)
- [Usage](#usage)
- [Music videos](#music-videos)
- [Project structure](#project-structure)
- [Architecture](#architecture)
- [Security and privacy](#security-and-privacy)
- [License](#license)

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

**Now-playing screen**
- Adapts to desktop, tablet, and phones in portrait or landscape. Cover or video and details on the left; queue, suggested queue, lyrics, controls, track details, visualizer and **video** on the right.
- Floating mini video in the bottom right corner when minimized.

**Music videos**
- Muted video synced to the song. Supports offsets, speeds and loops, plus a manual adjustment per video that administrators save for everyone.
- **Automatic audio sync** (plugin in `src/plugins/videoSync`): compares each video's audio with its song and works out the offset and speed. An administrator runs it once from *Administration → Videos* and every user benefits.
- **A single video player** shared by the large screen, the video view and the draggable mini player, so the video never reloads when you switch views.
- Tuned for slow connections: on-demand loading, automatic pause when it stalls, lite versions (`.lite.mp4`) for the small views, and options to make the audio wait for the video and vice versa.
- Cards show a frame of the video, prepared in advance, without downloading the video.

**Keyboard shortcuts**
- Play/pause, stop, previous/next, shuffle, repeat, ±10 s, volume, mute, favorite, now playing, lyrics, queue and video. Hovering over a button shows its name and shortcut.

**Statistics**
- *My statistics*: plays, listening time, unique songs and artists, rankings, genres and eras.
- *Library*: totals for the entire library.
- **Wrapped**: a story-style recap with progress bars, animated counters, a listening personality and a downloadable summary image. Works for any period and with two data sources: your listening history (exact dates, from all your devices) or your play counts.

**Library (recent activity)**
- Your activity by songs, artists and playlists, grouped by day.

**Accounts and profiles**
- Administrators create the accounts. Your username is your name across the server, with an optional alias next to it.
- Alias, picture, banner, bio, color, settings and wallpaper are kept on the server, so they are the same on every device.
- Guest mode, and quick sign-in with the accounts used on each device.

**Customization**
- Themes (Graphite by default, plus Off White, Cobalt, Neon, Butter and Coral), true black for OLED screens, accent and background colors, wallpapers (built-in SVGs or your own photo), fonts per area (general, headings, player bar, lyrics), player bar and list styles, cover shape, corners, text/list/card sizes, animations and more.

## Installation

Requirements: Docker with Compose, on a 64-bit Intel, AMD or ARM computer. One file, [`docker-compose.yml`](docker-compose.yml), holds the whole configuration; the image is downloaded ready to use.

```bash
mkdir mixvault && cd mixvault
curl -fLO https://raw.githubusercontent.com/J21525/MixVault/master/docker-compose.yml
chmod 600 docker-compose.yml
nano docker-compose.yml        # administrator, music folder and videos folder, marked with <--
docker compose up -d
```

Open `http://localhost:5068` and sign in as `admin`. If you leave `ADMIN_PASSWORD` empty, a password is generated and printed once in the log (`docker logs mixvault`).

- The server must be able to read your folders: it runs as user 1000, not as root.
- Your copy of the file may contain a password. Keep it outside any Git repository.

**To update**, from the same folder: `docker compose pull`, then `docker compose up -d`. Your data is in the `mixvault-data` volume, outside the container. The `:3` tag follows every 3.x version; use a full one, such as `:3.0.0`, to stay on it. *Administration → About* shows which version is running.

To build the image yourself, clone the repository, run `docker build -t mixvault .` and set `image: mixvault` in the file.

If the server can be reached from the Internet, put it behind a reverse proxy with HTTPS: without it, passwords travel unencrypted.

## Updating from 2.x

In your `docker-compose.yml`, change the image to `ghcr.io/j21525/mixvault:3`, because `:2` stays on 2.x. Then run `docker compose up -d`. Coming from 2.0.0, read the next section first.

The first start updates the database, which can take a minute with a large library. The previous one is kept in the same volume as `library.v4.db` (the number is lower from versions before 2.3.0), so there must be free space for a second copy. To go back to 2.4.3:

```bash
docker compose down
docker run --rm -v mixvault-data:/data alpine sh -c 'cp /data/library.v4.db /data/library.db && rm -f /data/library.db-wal /data/library.db-shm'
# Set the image to ghcr.io/j21525/mixvault:2.4.3 in docker-compose.yml
docker compose up -d
```

What was played, saved or changed after the update is lost when you go back. Once you are happy with the new version, `library.v4.db` can be deleted.

## Updating from 2.0.0

2.0.0 was built from a clone of the repository and configured in `.env`. Now you only need the compose file. Follow [Installation](#installation) in a **new folder**, copying `MUSIC_DIR` and `VIDEOS_DIR` from your `.env` as full paths. The administrator settings can stay as they are, because they are only used on the first start.

`docker compose up -d` replaces the old container and keeps your data. Once it works, the clone and its `.env` are no longer needed. Don't delete them before if your music or videos are inside that folder.

## Updating from 1.x

Version 2.0.0 left a single container, `mixvault`, on port 5068. The web client in front of Navidrome (port 8080) is gone. The data of the 1.x built-in server is kept.

**Before you start:** if someone still has data at the old 8080 address, download it there first with *Settings → Data → Download my data*.

```bash
docker rm -f mixvault mixvault-server     # the containers hold no data; the volume stays
docker run --rm -v mixvault-data:/data:ro -v "$HOME":/backup alpine tar czf /backup/mixvault-data.tgz -C /data .
```

The second line saves a copy of your data in your home folder. Keep it until you have checked the new version: the database can't be opened by 1.x afterwards. Never add `-v` to `docker compose down`, because it deletes the volume.

Then follow [Installation](#installation) in a new folder, and sign in **first from the browser an administrator normally uses**. Its video sync, adjustments and thumbnails are moved to the server, so nothing has to be analyzed again. Each user's profile, settings and photos are uploaded the first time they open the app; use the browser that has the version you want to keep.

## Moving from Navidrome

Start Fusabird with the same music folder and wait for its first scan. Then stop Navidrome for a moment, so its database is complete on disk, and import it (`/path/to/navidrome/data` is the folder that contains `navidrome.db`):

```bash
# In the folder of your docker-compose.yml
docker stop navidrome
docker compose run --rm -v /path/to/navidrome/data:/navidrome:ro mixvault mixvault import-navidrome /navidrome/navidrome.db
docker start navidrome
```

- The file is copied and only the copy is read. The import can be repeated without duplicating anything.
- Songs are matched by path, then by title, artist, album and duration. Those not found are listed.
- Passwords are not imported: set one for each user in *Administration → Users*. Users who already exist in Fusabird keep theirs.
- Dated plays are only available from recent Navidrome versions; older ones provide play counts and the last date. Star ratings are not imported.

## Administration

Administrators have an *Administration* entry in the menu:

- **Users:** create and delete users, set their passwords and choose who else is an administrator. This is the only place where accounts are created. A new password signs that user out everywhere. Deleting a user also deletes their profile, plays, favorites and playlists.
- **Library:** scan on demand, and see which files couldn't be read and how many videos were skipped for not being `.mp4`.
- **Videos:** sync the videos with their songs and choose how they are matched. It applies to everyone.
- **Performance:** see the memory, load and space in use, limit audio conversions and library scans, delete cached files and optimize the database.
- **About:** the version that is running, a check for updates, the changes of every version and the credits.

Administrators also have a **Sync** button on each video to fine-tune it for everyone.

The guest button of the sign-in screen only works if you create a user called `guess` with the password in `src/config/authConfig.js`. That password is public, so never make it an administrator. Its password can only be changed by an administrator, and its settings are not kept on the server.

If you forget the administrator's password, set a new one from the command line:

```bash
echo "a-long-password" | docker compose run --rm -T mixvault mixvault reset-password admin
```

## Server reference

| Works | Not yet |
|---|---|
| MP3, FLAC, Ogg, Opus, M4A, WAV and more, with tags, covers and lyrics (embedded or `.lrc`) | Star ratings |
| Original files with exact seeking, or MP3, Opus and AAC conversion (cached, needs `ffmpeg`) | Converting videos, and adaptive streaming |
| Several users, each with their own profile, dated plays, favorites and playlists on all their devices | Artist biographies and photos from the Internet |
| `.mp4` music videos, only for signed-in users | |

**Other Subsonic apps** can connect to `http://<server>:5068`. Passwords are stored as Argon2 hashes, so the app must send the password itself ("legacy" or "plain text" authentication in most apps), which requires HTTPS outside your home network.

The image already sets the folders, so `docker-compose.yml` only shows the options worth changing. When running the program without Docker:

| Variable | Default | Purpose |
|---|---|---|
| `MUSIC_DIR`, `VIDEOS_DIR` | `./Music`, `./MusicVideos` | Media folders |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | `admin`, generated | First administrator; only used on the first start |
| `DATA_DIR` | `./data` | Database and caches. Back up `library.db`. `library.v4.db` is the copy made before updating from 2.x |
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

Set `MIXVAULT_URL` to develop the client against another server. Tests: `cargo test --manifest-path server/Cargo.toml`.

## Usage

1. **Sign in** with the account your administrator gave you. You can use several accounts on the same device and optionally set a *quick-access passcode* instead of typing the full password.
2. **Browse the home feed**: click a cover to play, a title to open the album, or an artist to open their page.
3. **Open the now-playing screen** by clicking the cover in the player bar. The icons at the bottom right switch the right-hand view (queue, lyrics, video…).
4. **Customize** from the gear icon: account and profile, appearance, text, styles, playback, video and data.
5. **Check your statistics** and create your **Wrapped** from *Statistics → Wrapped*.
6. **Refresh data** with the *Reload data* button.
7. **Keyboard shortcuts**: `Space` play/pause · `N`/`P` next/previous · `S` shuffle · `R` repeat · `X` stop · `←`/`→` ±10 s · `↑`/`↓` volume · `M` mute · `F` favorite · `E` now playing · `L` lyrics · `Q` queue · `V` video/audio only · `Esc` close. The full list is in *Settings → Playback*.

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
- Videos must be `.mp4`, ideally with H.264 video and AAC audio, which every browser decodes in hardware. They are sent as they are, so playing them takes almost no CPU. To find the ones that may play badly, see [check-videos.sh](tools/video-compressor/README.md#checking-the-videos).
- The flat `Artist - Title.mp4` style is also accepted, in any folder.

### Matching videos to songs

- **Exact mode (default):** artist and title must equal the song's, including parentheses and text such as `Remastered 2014`, `Take 18` or `2024 Mix`. A video in an album folder only matches songs from that album; in `Singles` it matches any album. Case, accents and punctuation are ignored.
- **Flexible mode:** ignores `remaster`, tries the title without parentheses and accepts other albums.

An administrator chooses the mode in *Administration → Videos*, for every user. There you can also choose the song of a single video by hand, which always wins.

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

### Lite versions and data savings

A single video player serves every view, so a video is never downloaded twice. Smaller versions can also be used where full quality isn't needed:

The app plays them when a `Title.lite.mp4` sits next to `Title.mp4`. Creating them is a separate job: see [`tools/video-compressor`](tools/video-compressor/README.md).

With *Settings → Video → Video quality* set to **Automatic**, the mini player and left column use the lite version and the large video view uses the original. **Data saver** always uses the lite version; **Original** never does. `.lite` files aren't counted as separate videos.

### Slow connections

- *Settings → Video → Video loading*: **Automatic** (on a slow connection or with data saver on, the video waits until you press "Load video"), **Always** or **Manual**.
- *Audio waits for video* and *Video waits for audio* prevent drift while something is loading.
- If the video stalls 3 times within 30 s it pauses itself to protect the music, and you can retry it.
- The browser may keep videos and thumbnails in its cache.

## Project structure

```
mixvault/
├── MusicVideos/            Music videos (Artist/Album/Video.mp4, optionally Video.lite.mp4)
├── tools/
│   └── video-compressor/   Standalone tool: creates lite versions of the videos (ffmpeg)
├── server/                 Server (Rust)
│   ├── migrations/         Database schema (SQLite)
│   └── src/                Scanner, accounts, profiles, videos, Subsonic API and HTTP routes
├── src/
│   ├── Components/         Atomic Design
│   │   ├── Atoms/          Buttons, icons, images, fields, skeletons…
│   │   ├── Molecules/      Cards, track rows, bars, pickers…
│   │   └── Organisms/      Sidebar, player, now-playing screen, settings, Wrapped…
│   ├── pages/              Home, search, album, artist, playlist, statistics, library, login
│   ├── context/            Shared state (account, settings, player, data, UI, videos)
│   ├── hooks/              Reusable hooks (remote data, video sync, visibility…)
│   ├── plugins/videoSync/  Aligns each video's audio with its song (Web Worker)
│   ├── services/           Server clients, account sync, local database (appDb) and caches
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
Browser ──► mixvault ──► /              Web client
                    ├──► /auth, /api    Accounts, profiles, administration, video catalog
                    ├──► /rest          Subsonic API, also for other apps
                    └──► /music-videos  Videos and thumbnails, only with a session
                    SQLite database · your music and video folders (read-only)
```

- **Server** (`server/`): axum and SQLite. It scans the folders, stores the library and the users' data, and sends files with `Range` support.
- **Profiles and settings** (`src/services/accountSync.js`): the server has the reference copy. The browser keeps another one so the app starts at once and works through short disconnections; changes are sent shortly after they are made.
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
