# MixVault

A modern web client for your [Navidrome](https://www.navidrome.org/) server: a self-generating home feed, statistics and *Wrapped*, music videos synced to your audio, Netflix-style profiles and deep customization. It feels like a standalone app and leaves your music server untouched.

> Independent open source project, not affiliated with Navidrome. Your music and videos stay yours: the app only displays them.

## Contents

- [Features](#features)
- [Docker installation](#docker-installation)
- [Built-in server (preview)](#built-in-server-preview)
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
- List and card images are lazy-loaded and backed by a **local cover cache**: each cover is downloaded from Navidrome once, even across sign-outs and reloads.
- Heavy screens are loaded on demand for a faster startup, and nginx handles compression and caching.

**Now-playing screen**
- Adapts to desktop, tablet, and phones in portrait or landscape. Cover or video and details on the left; queue, suggested queue, lyrics, controls, track details, visualizer and **video** on the right.
- Floating mini video in the bottom right corner when minimized.

**Music videos**
- Muted video synced to the Navidrome song. Supports offsets, speeds and loops, plus a manual sync adjustment remembered per file.
- **Automatic audio sync** (plugin in `src/plugins/videoSync`): compares each video's audio with its song and works out the offset and speed. Run it by hand from *Statistics → Library*, which also shows how many videos there are and their total duration.
- **A single video player** shared by the large screen, the video view and the draggable mini player, so the video never reloads when you switch views.
- Tuned for slow connections: on-demand loading, automatic pause when it stalls, lite versions (`.lite.mp4`) for the small views, and options to make the audio wait for the video and vice versa.
- Video thumbnails are stored locally, so cards show a frame without downloading anything.

**Keyboard shortcuts**
- Play/pause, stop, previous/next, shuffle, repeat, ±10 s, volume, mute, favorite, now playing, lyrics, queue and video. Hovering over a button shows its name and shortcut.

**Statistics**
- *My statistics*: plays, listening time, unique songs and artists, rankings, genres and eras.
- *Library*: totals for the entire Navidrome library.
- **Wrapped**: a story-style recap with progress bars, animated counters, a listening personality and a downloadable summary image. Works for any period and with two data sources: this app's history (exact dates) or your Navidrome play counts.

**Library (recent activity)**
- Your activity by songs, artists and playlists, grouped by day.

**Accounts and profiles**
- Sign in with your Navidrome user, with Netflix-style profiles (picture, name, banner, color), guest mode and separate settings **per account**.
- Local browser database (IndexedDB) for profiles, settings, history and uploaded images.

**Customization**
- Palettes (Petrol by default, plus Midnight, Forest, Wine, Black and Light), accent and background colors, wallpapers (built-in SVGs or your own photo), fonts per area (general, headings, player bar, lyrics), player bar and list styles, cover shape, corners, text/list/card sizes, animations and more.

## Docker installation

Requirements: Docker with Compose, and a Navidrome server reachable from the container.

```bash
# 1. Clone the repository
git clone https://github.com/<your-user>/<repository>.git mixvault
cd mixvault

# 2. (Optional) create the music video folder
mkdir -p MusicVideos

# 3. Set your Navidrome address in docker-compose.yml
#    environment:
#      NAVIDROME_URL: http://192.168.1.215:4533

# 4. Build and start
docker compose up -d --build
```

Open `http://localhost:8080` and sign in with your Navidrome user.

| Setting | Purpose |
|---|---|
| `NAVIDROME_URL` | Navidrome address. nginx proxies it at `/navidrome/`, which avoids CORS issues in the browser. |
| `./MusicVideos` volume | Music video folder, mounted read-only. Optional: without it, covers are used everywhere. |
| `8080:80` port | Change the first number if 8080 is taken. |

To update: `git pull && docker compose up -d --build`.

When updating from 1.2.1 or earlier, remove the container with the old name first, as it would keep port 8080 busy. It holds no data:

```bash
git pull
docker rm -f navidrome-refurbished
docker compose up -d --build
```

> **Production:** use HTTPS (for example behind a reverse proxy such as Caddy, Traefik or nginx Proxy Manager). Over plain HTTP the password travels unencrypted and the quick-access passcode is unavailable.

## Built-in server (preview)

The project is becoming a complete media server. `server/` contains it: one Rust program that stands in for both Navidrome and nginx. It is a preview, so run it next to your current installation rather than instead of it.

```bash
cp .env.example .env        # set ADMIN_PASSWORD, MUSIC_DIR and VIDEOS_DIR
docker compose -f docker-compose.server.yml up -d --build
```

Open `http://localhost:5068`. Your folders are mounted read-only: the server never writes to them. If you leave `ADMIN_PASSWORD` empty, one is generated and printed once in the log.

| Works | Not yet |
|---|---|
| MP3, FLAC, Ogg, Opus, M4A, WAV and more, with tags, covers and lyrics (embedded or `.lrc`) | Star ratings |
| Original files with exact seeking, or MP3, Opus and AAC conversion (cached, needs `ffmpeg`) | Converting videos, and adaptive streaming |
| Several users, each with their own plays, favorites and playlists | Artist biographies and photos from the Internet |
| Administration screens for users and library scans |  |
| Importing users, plays, favorites and playlists from Navidrome |  |
| `.mp4` music videos, only for signed-in users |  |

**Videos** must be `.mp4`, ideally with H.264 video and AAC audio, which every browser decodes in hardware. The server sends them as they are, so playing them takes almost no CPU.

**Administration.** Administrators have an *Administration* entry in the menu, where they can:

- Create and delete users, set their passwords and choose who else is an administrator. A new password signs that user out everywhere. Deleting a user also deletes their plays, favorites and playlists.
- Scan the library on demand, and see which files couldn't be read and how many videos were skipped for not being `.mp4`.

If you were already signed in when you updated, sign out and in again to see the entry. The guest account of the web client only works if you create it. Its password is public, so never make it an administrator.

Users can also be created from the command line, which is the way back in if you forget the administrator's password:

```bash
echo "a-long-password" | docker compose -f docker-compose.server.yml run --rm -T mixvault-server mixvault user maria
```

**Moving from Navidrome.** Start the server with the same music folder and wait for its first scan. Then stop Navidrome for a moment, so its database is complete on disk, and import it (`/path/to/navidrome/data` is the folder that contains `navidrome.db`):

```bash
docker stop navidrome
docker compose -f docker-compose.server.yml run --rm -v /path/to/navidrome/data:/navidrome:ro mixvault-server mixvault import-navidrome /navidrome/navidrome.db
docker start navidrome
```

- The file is copied and only the copy is read. The import can be repeated without duplicating anything.
- Songs are matched by path, then by title, artist, album and duration. Those not found are listed.
- Passwords are not imported: set one for each user in *Administration → Users*. Users who already exist in MixVault keep theirs.
- Dated plays are only available from recent Navidrome versions; older ones provide play counts and the last date. Star ratings are not imported.

**Moving your browser data.** The profile, settings, photos, listening history and video adjustments are kept in the browser, tied to the web address, so the new port starts empty. Each user can move theirs:

1. Update the old address to 1.4.0 or later, open it and go to *Settings → Data → Download my data*.
2. Open the new address, sign in and choose that file in *Settings → Data → Restore my data*.

Plays are matched to the songs of the new library. Passwords are not in the file, but the listening history is, so keep it private. Afterwards, press *Statistics → Library → Sync videos* once.

**Changing your password.** On this server, every user can do it in *Settings → Account*. It asks for the current password and signs out your other devices. The password of the guest account can only be changed by an administrator.

**Other Subsonic apps** can connect to `http://<server>:5068`. Passwords are stored as Argon2 hashes, so the app must send the password itself ("legacy" or "plain text" authentication in most apps), which requires HTTPS outside your home network.

| Variable | Default | Purpose |
|---|---|---|
| `MUSIC_DIR`, `VIDEOS_DIR` | `./Music`, `./MusicVideos` | Media folders |
| `DATA_DIR` | `./data` | Database and caches. Back up `library.db` |
| `WEB_DIR` | `./dist` | Built web client |
| `LISTEN_ADDR` | `0.0.0.0:5068` | Address and port |
| `SCAN_INTERVAL_MINUTES` | `60` | Time between scans; `0` scans only at startup |
| `FFMPEG_PATH` | `ffmpeg` | Used for audio conversion |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error` |

To work on it without Docker: `npm run build`, then `cargo run --manifest-path server/Cargo.toml`. Tests: `cargo test --manifest-path server/Cargo.toml`.

## Local development

```bash
npm install
npm run dev
```

The Navidrome proxy and the `MusicVideos` endpoint are defined in `vite.config.js` (change `target` to your server's address).

## Usage

1. **Sign in** with your Navidrome user, or continue as guest. You can keep several profiles on the same device and optionally set a *quick-access passcode* instead of typing the full password.
2. **Browse the home feed**: click a cover to play, a title to open the album, or an artist to open their page.
3. **Open the now-playing screen** by clicking the cover in the player bar. The icons at the bottom right switch the right-hand view (queue, lyrics, video…).
4. **Customize** from the gear icon: account and profile, appearance, text, styles, playback, video and data.
5. **Check your statistics** and create your **Wrapped** from *Statistics → Wrapped*.
6. **Refresh data** with the *Reload data* button.
7. **Keyboard shortcuts**: `Space` play/pause · `N`/`P` next/previous · `S` shuffle · `R` repeat · `X` stop · `←`/`→` ±10 s · `↑`/`↓` volume · `M` mute · `F` favorite · `E` now playing · `L` lyrics · `Q` queue · `V` video/audio only · `Esc` close. The full list is in *Settings → Playback*.

## Music videos

Any audio in the video files is ignored: the app plays them muted and always uses the audio from Navidrome.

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

- The app only walks the **folders** (it never downloads videos to find them) and stores the result, so lookups are instant.
- Formats: `.mp4`, `.m4v`, `.webm`, `.mov`. Browsers can't play `.mkv` or `.avi`: convert them to `.mp4`.
- The flat `Artist - Title.mp4` style is also accepted, in any folder.

### Matching videos to songs

- **Exact mode (default):** artist and title must equal Navidrome's, including parentheses and text such as `Remastered 2014`, `Take 18` or `2024 Mix`. A video in an album folder only matches songs from that album; in `Singles` it matches any album. Case, accents and punctuation are ignored.
- **Flexible mode:** ignores `remaster`, tries the title without parentheses and accepts other albums.

Switch modes in *Settings → Video*.

### Optional file name tags

Tags go in brackets (one per bracket, or several separated by `;`):

| Tag | Effect |
|---|---|
| `[year=1973]` | Only used if the song is from that year. Handy for versions sharing a title. |
| `[album=Name]` | Only used if the song belongs to that album. |
| `[offset=9]` | Second of the video that matches audio time 0 (can be negative). |
| `[rate=1.05]` | Video speed relative to the audio. |
| `[loop]` | Loops the video (ideal for short clips). |

Example: `Something [year=2019][offset=9][loop].mp4`. An unknown bracket such as `[Take 18]` is treated as part of the title.

### Duration and sync

- The video and the song **don't need** to have the same length. The audio is the master clock: the video is placed at `offset + audio second × rate`.
- A video shorter than the song holds its last frame, or repeats with `[loop]`. A longer one is cut when the audio ends.
- If the video has an intro the song lacks, work out the `offset` as *video second − audio second* at a recognizable moment, such as the first sung line.
- Fine-tune from the now-playing screen with the **Sync** button (±0.1 s and ±1 s); the adjustment is remembered per file.

### Encoding recommendations

No audio, 720p and ready for progressive playback:

```bash
ffmpeg -i original.mp4 -an -c:v libx264 -crf 23 -vf scale=-2:720 -movflags +faststart -g 48 "Title.mp4"
```

Automatic sync needs the video's audio track, so drop `-an` if you plan to use it.

To trim a 9 s intro and limit the length to 3:35, add `-ss 9 -t 215` **after** `-i`.

### Syncing videos (manual)

The app **never looks for videos on its own**, neither at startup nor when files are added. After adding, changing or deleting videos:

1. Go to **Statistics → Library → Music videos** and press **Sync videos**.
2. The plugin then, in this order:
   - scans `MusicVideos` and updates the catalog (new, changed and deleted videos);
   - reads the duration of each new video and stores its thumbnail;
   - finds each video's song in Navidrome, compares both audio tracks (in your browser, in the background) and stores the offset and speed.
3. The player applies those values automatically. Videos marked *Low confidence* or *Failed* appear in the attention list: adjust them with the **Sync** button or with file name tags, which always override the automatic result.

Notes: the analysis downloads each video in full once (files over 400 MB are skipped), the browser must be able to decode its audio (AAC in MP4), and the song must exist in Navidrome. *Reanalyze all* repeats the process for everything.

### Lite versions and data savings

A single video player serves every view, so a video is never downloaded twice. Smaller versions can also be used where full quality isn't needed:

The app plays them when a `Title.lite.mp4` sits next to `Title.mp4`. Creating them is a separate job: see [`tools/video-compressor`](tools/video-compressor/README.md).

With *Settings → Video → Video quality* set to **Automatic**, the mini player and left column use the lite version and the large video view uses the original. **Data saver** always uses the lite version; **Original** never does. `.lite` files aren't counted as separate videos.

### Slow connections

- *Settings → Video → Video loading*: **Automatic** (on a slow connection or with data saver on, the video waits until you press "Load video"), **Always** or **Manual**.
- *Audio waits for video* and *Video waits for audio* prevent drift while something is loading.
- If the video stalls 3 times within 30 s it pauses itself to protect the music, and you can retry it.
- nginx lets the browser cache videos for 7 days, and thumbnails are kept in the local database.

## Project structure

```
mixvault/
├── MusicVideos/            Music videos (Artist/Album/Video.mp4, optionally Video.lite.mp4)
├── tools/
│   └── video-compressor/   Standalone tool: creates lite versions of the videos (ffmpeg)
├── server/                 Built-in server (Rust)
│   ├── migrations/         Database schema (SQLite)
│   └── src/                Scanner, accounts, Subsonic API, media and HTTP routes
├── src/
│   ├── Components/         Atomic Design
│   │   ├── Atoms/          Buttons, icons, images, fields, skeletons…
│   │   ├── Molecules/      Cards, track rows, bars, pickers…
│   │   └── Organisms/      Sidebar, player, now-playing screen, settings, Wrapped…
│   ├── pages/              Home, search, album, artist, playlist, statistics, library, login
│   ├── context/            Shared state (account, settings, player, data, UI, videos)
│   ├── hooks/              Reusable hooks (remote data, video sync, visibility…)
│   ├── plugins/videoSync/  Aligns each video's audio with its song (Web Worker)
│   ├── services/           Navidrome clients, local database (appDb) and caches
│   ├── utils/              Pure logic (video matching, statistics, history, security)
│   ├── config/             Catalogs and options (home sections, settings, avatars, wallpapers…)
│   └── assets/avatars/     Your own profile photos (picked up automatically)
├── nginx.conf              Navidrome proxy + MusicVideos endpoint
├── Dockerfile              Build and server
├── docker-compose.yml
├── vite.config.js          Development: proxy and MusicVideos endpoint
└── LICENSE
```

Conventions: React, layered components (atoms → molecules → organisms → pages), one CSS file per component, and CSS variables for everything customizable.

## Architecture

```
Browser ──► nginx ──► /navidrome/*      → your Navidrome server (Subsonic API + native API)
                 └──► /music-videos/*   → MusicVideos folder (JSON listings + videos with Range support)
```

- **With Navidrome there is no backend of its own**: the UI talks directly to the Navidrome API through nginx.
- **Remote data** goes through TanStack Query (caching, reloading). Home sections are defined in `src/config/feedSections.js`.
- **Local database** (`src/services/appDb.js`, IndexedDB): loaded into memory at startup and written in the background. Holds profiles, per-account settings, listening history, the encrypted password, uploaded images and the video catalog.
- **Listening history**: Navidrome only keeps each song's play count and last play date, so the app logs every play with its date on this device. That feeds date-based Wrapped, "For this time of day" and recent activity.
- **Videos**: a single `<video>` element (`SharedVideoProvider`) moves between the large screen, the video view and the mini player. The audio is the master clock, and a light loop corrects drift eight times per second.
- **Audio sync** (`src/plugins/videoSync`): decodes both audio tracks with Web Audio, extracts energy features (low/high bands), locates eight windows of the song in the video by cross-correlation (FFT), fits a robust line (RANSAC) to get offset and speed, and refines the result with the waveform. Runs in a Web Worker.
- **Local caches**: covers (keyed by id and size rather than by tokenized URL), video thumbnails and the video catalog, all in the local database.

## Security and privacy

- The password is **never** stored in plain text. It is sent once at sign-in; afterwards only Navidrome's tokens are kept (in `sessionStorage`, or `localStorage` if you choose to stay signed in).
- The *quick-access passcode* is optional: it stores the password encrypted with AES-256-GCM (key derived with PBKDF2) and requires HTTPS or localhost.
- Failed attempts are throttled, error messages don't reveal whether a user exists, and the session closes if the server rejects the token.
- With nginx, `MusicVideos` files and listings are served without authentication (the built-in server does require it): anyone who can reach your server can request them. If your instance is public, protect it (proxy authentication, private network or VPN).
- Respect the copyright of your videos and music.

## Versions

Versions follow `MAJOR.MINOR.PATCH`: large or incompatible changes, new features, and fixes or small improvements. See the [changelog](CHANGELOG.md).

## License

Released under the [MIT](LICENSE) license: free to use, including commercially, as long as the copyright notice is kept. Replace the holder's name in `LICENSE` with your own.
