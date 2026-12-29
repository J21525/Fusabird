# Changelog

Versions follow `MAJOR.MINOR.PATCH`:

- **MAJOR**: large or incompatible changes.
- **MINOR**: new or changed features that keep existing installations working.
- **PATCH**: fixes, translations, texts and small usability improvements.

## 1.6.1 - 2026-12-28

- Built-in server: guests can no longer change the password of the shared guest account. Administrators still can.

## 1.6.0 - 2026-12-28

- Built-in server: every user can change their own password in *Settings → Account*.
- Removing the quick-access passcode now updates the screen right away.

## 1.5.0 - 2026-12-28

- Built-in server: administrators can create and delete users, set passwords, change roles and scan the library from the new *Administration* page.
- After a scan, the page lists the files that couldn't be read and counts the videos skipped for not being `.mp4`.
- Microsoft Edge no longer shows a second "show password" button.

## 1.4.0 - 2026-12-28

- *Settings → Data* can download your profile, settings, photos, listening history and video adjustments to a file, and restore them in another browser or address. Passwords are never included.

## 1.3.0 - 2026-12-28

- Built-in server: `mixvault import-navidrome` brings users, plays, favorites and playlists from Navidrome without modifying its database. Passwords are not imported.

## 1.2.3 - 2026-12-28

- The built-in server now uses port **5068** by default (it was 4534).

## 1.2.2 - 2026-12-28

- The containers are now called `mixvault` (with Navidrome) and `mixvault-server` (built-in server preview).
- **Before updating**, remove the old container with `docker rm -f navidrome-refurbished`; otherwise it keeps port 8080 busy. It holds no data.
- The preview server uses its own Compose project and a volume named `mixvault-data`. If you already started the preview, it begins with an empty database.

## 1.2.1 - 2026-12-28

- The project is now called **MixVault**: app, documentation, server program and preview container.
- The container used with Navidrome keeps its old name, so updating needs no changes.

## 1.2.0 - 2026-12-28

- **Built-in server (preview)**, written in Rust, in `server/`. It replaces Navidrome and nginx with a single program: library scanner, SQLite database, accounts, streaming, transcoding, covers, music videos and a Subsonic-compatible API. The web client works with it unchanged.
- It only accepts `.mp4` videos, and they require signing in.
- Signing out now closes the session on the built-in server too.
- The installation with Navidrome keeps working exactly as before.

## 1.1.0 - 2026-12-28

- New visual identity: petrol and apricot palette, Archivo typeface (bundled, works offline), new logo, genre tabs, fader-style sliders and a wide play key.
- The sidebar now takes the full height, with the player next to it.
- The previous look is still available as the **Black** theme. The **Light** theme was redrawn to match.
- Album and playlist pages highlight a single main action.
- Fixed a stray horizontal scrollbar in the sidebar.

## 1.0.2 - 2026-12-28

- The video compressor is now a standalone tool in `tools/video-compressor`, with its own documentation.
- Added this changelog.
- Git and Docker now ignore secrets, databases, media folders and personal files.

## 1.0.1

- The whole project is in English: interface, comments and documentation.

## 1.0.0

- First version.
