//! Library scanner. Only new or modified files are parsed; tags are read in parallel and written in batches.

use std::{
    collections::{HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
    sync::{
        Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, Instant, UNIX_EPOCH},
};

use anyhow::Result;
use lofty::{
    file::{AudioFile, TaggedFileExt},
    probe::Probe,
    tag::{Accessor, ItemKey},
};
use md5::{Digest, Md5};
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, Transaction, params};
use rayon::prelude::*;
use walkdir::WalkDir;

use crate::{
    config::Config,
    db::{Pool, now_ms, random_hex},
    health, matching,
};

const AUDIO: &[&str] = &["mp3", "flac", "ogg", "opus", "m4a", "aac", "wav", "aiff", "aif", "ape", "wv", "mpc"];
/// The only container every browser plays without transcoding.
pub const VIDEO: &str = "mp4";
const COVERS: &[&str] = &["cover", "folder", "front", "album", "albumart"];
const IMAGES: &[&str] = &["jpg", "jpeg", "png", "webp"];
const BATCH: usize = 256;

const MAX_LISTED: usize = 100;

static RUNNING: AtomicBool = AtomicBool::new(false);
static LAST: Mutex<Option<Finished>> = Mutex::new(None);

/// The latest scan since the server started. There is no report if it failed.
#[derive(Clone)]
pub struct Finished {
    pub finished_at: i64,
    pub elapsed: Duration,
    pub report: Option<Report>,
}

pub fn last() -> Option<Finished> {
    LAST.lock().unwrap().clone()
}

/// The right to scan, held by one scan at a time.
pub struct Claim(());

impl Drop for Claim {
    fn drop(&mut self) {
        RUNNING.store(false, Ordering::Release);
    }
}

/// Returns `None` when another scan is already in progress.
pub fn claim() -> Option<Claim> {
    (!RUNNING.swap(true, Ordering::AcqRel)).then_some(Claim(()))
}

pub fn is_running() -> bool {
    RUNNING.load(Ordering::Acquire)
}

struct Track {
    path: String,
    mtime: i64,
    size: i64,
    title: String,
    artist: String,
    album: String,
    album_artist: String,
    track: Option<u32>,
    disc: Option<u32>,
    year: Option<u32>,
    genres: Vec<String>,
    duration: f64,
    bit_rate: Option<u32>,
    sample_rate: Option<u32>,
    bit_depth: Option<u8>,
    channels: Option<u8>,
    suffix: String,
    has_cover: bool,
    lyrics: Option<String>,
}

struct Found {
    full: PathBuf,
    path: String,
    mtime: i64,
    size: i64,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Report {
    pub added: usize,
    pub updated: usize,
    pub moved: usize,
    pub missing: usize,
    pub failed: usize,
    /// Paths of the first unreadable files.
    pub failed_files: Vec<String>,
    pub videos: usize,
    /// Videos that aren't .mp4.
    pub ignored_videos: usize,
}

pub fn extension(path: &Path) -> String {
    path.extension().and_then(|ext| ext.to_str()).unwrap_or_default().to_lowercase()
}

/// Files under `root` accepted by `keep`. The flag is false when part of the tree couldn't be read.
fn walk(root: &Path, keep: impl Fn(&str) -> bool) -> (Vec<Found>, bool) {
    let mut complete = true;
    let mut files = Vec::new();
    let visible = |entry: &walkdir::DirEntry| entry.depth() == 0 || !entry.file_name().to_string_lossy().starts_with('.');
    for entry in WalkDir::new(root).follow_links(true).into_iter().filter_entry(visible) {
        let Ok(entry) = entry.inspect_err(|error| tracing::warn!(%error, "could not read part of the library")) else {
            complete = false;
            continue;
        };
        if !entry.file_type().is_file() || !keep(&extension(entry.path())) {
            continue;
        }
        let (Ok(meta), Some(relative)) = (entry.metadata(), entry.path().strip_prefix(root).ok().and_then(Path::to_str)) else {
            tracing::warn!(path = %entry.path().display(), "skipped: unreadable or not valid UTF-8");
            complete = false;
            continue;
        };
        let mtime =
            meta.modified().ok().and_then(|time| time.duration_since(UNIX_EPOCH).ok()).map_or(0, |time| time.as_millis() as i64);
        files.push(Found { path: relative.replace('\\', "/"), full: entry.path().into(), mtime, size: meta.len() as i64 });
    }
    (files, complete)
}

fn text(value: Option<impl AsRef<str>>) -> Option<String> {
    value.map(|value| value.as_ref().trim_matches(['\0', ' ', '\t', '\r', '\n']).to_owned()).filter(|value| !value.is_empty())
}

fn read_track(file: &Found) -> Result<Track> {
    let tagged = Probe::open(&file.full)?.guess_file_type()?.read()?;
    let properties = tagged.properties();
    let tag = tagged.primary_tag().or_else(|| tagged.first_tag());
    let get = |key: ItemKey| text(tag.and_then(|tag| tag.get_string(&key)));

    let stem = file.full.file_stem().and_then(|stem| stem.to_str()).unwrap_or("Unknown");
    let artist = text(tag.and_then(|tag| tag.artist())).unwrap_or_else(|| "Unknown Artist".into());
    let compilation = get(ItemKey::FlagCompilation).is_some_and(|flag| flag == "1");
    let sidecar = fs::read_to_string(file.full.with_extension("lrc")).ok();

    let mut genres: Vec<String> = Vec::new();
    for value in tag.into_iter().flat_map(|tag| tag.get_strings(&ItemKey::Genre)) {
        for genre in value.split([';', '\0']).filter_map(|genre| text(Some(genre))) {
            if !genres.iter().any(|known| known.eq_ignore_ascii_case(&genre)) {
                genres.push(genre);
            }
        }
    }

    Ok(Track {
        path: file.path.clone(),
        mtime: file.mtime,
        size: file.size,
        title: text(tag.and_then(|tag| tag.title())).unwrap_or_else(|| stem.into()),
        album: text(tag.and_then(|tag| tag.album())).unwrap_or_else(|| "Unknown Album".into()),
        album_artist: get(ItemKey::AlbumArtist)
            .unwrap_or_else(|| if compilation { "Various Artists".into() } else { artist.clone() }),
        artist,
        track: tag.and_then(|tag| tag.track()),
        disc: tag.and_then(|tag| tag.disk()),
        year: tag.and_then(|tag| tag.year()).filter(|year| *year > 0),
        genres,
        duration: properties.duration().as_secs_f64(),
        bit_rate: properties.audio_bitrate(),
        sample_rate: properties.sample_rate(),
        bit_depth: properties.bit_depth(),
        channels: properties.channels(),
        suffix: extension(&file.full),
        has_cover: tag.is_some_and(|tag| !tag.pictures().is_empty()),
        lyrics: text(sidecar).or_else(|| get(ItemKey::Lyrics)),
    })
}

/// Stable id derived from the name, so rescans and rebuilt databases produce the same links.
/// Id of an artist or album, from its name.
pub fn name_id(parts: &[&str]) -> String {
    let key = parts.iter().map(|part| part.to_lowercase()).collect::<Vec<_>>().join("\0");
    hex::encode(&Md5::digest(key.as_bytes())[..11])
}

fn upsert_artist(tx: &Transaction, name: &str) -> Result<String> {
    let id = name_id(&[name]);
    tx.prepare_cached("INSERT INTO artists (id, name) VALUES (?1, ?2) ON CONFLICT DO NOTHING")?.execute([&id, name])?;
    // A name joined to another artist
    let owner = tx
        .prepare_cached("SELECT artist_id FROM artist_aliases WHERE alias_id = ?1")?
        .query_row([&id], |row| row.get(0))
        .optional()?;
    Ok(owner.unwrap_or(id))
}

fn save(tx: &Transaction, track: &Track, existing: Option<&str>, report: &mut Report) -> Result<String> {
    let artist_id = upsert_artist(tx, &track.artist)?;
    let album_artist_id = upsert_artist(tx, &track.album_artist)?;
    let album_id = name_id(&[&track.album_artist, &track.album]);
    tx.prepare_cached(
        "INSERT INTO albums (id, name, artist_id, artist, created_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT DO NOTHING",
    )?
    .execute(params![album_id, track.album, album_artist_id, track.album_artist, now_ms()])?;

    let id = match existing {
        Some(id) => {
            report.updated += 1;
            id.to_owned()
        }
        None => {
            // Same recording at a new path: keep its id, and with it the plays, favorites and playlists.
            let moved: Option<String> = tx
                .prepare_cached(
                    "SELECT id FROM songs WHERE missing = 1 AND size = ?1 AND title = ?2 AND artist = ?3 AND album = ?4
                     AND abs(duration - ?5) < 0.01 LIMIT 1",
                )?
                .query_row(params![track.size, track.title, track.artist, track.album, track.duration], |row| row.get(0))
                .optional()?;
            if moved.is_some() {
                report.moved += 1
            } else {
                report.added += 1
            }
            moved.unwrap_or_else(random_hex::<11>)
        }
    };

    tx.prepare_cached(
        "INSERT INTO songs (id, path, mtime, size, missing, title, artist, artist_id, album, album_id, album_artist, track, disc,
            year, genre, duration, bit_rate, sample_rate, bit_depth, channels, suffix, has_cover, created_at)
         VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22)
         ON CONFLICT (id) DO UPDATE SET path = excluded.path, mtime = excluded.mtime, size = excluded.size, missing = 0,
            title = excluded.title, artist = excluded.artist, artist_id = excluded.artist_id, album = excluded.album,
            album_id = excluded.album_id, album_artist = excluded.album_artist, track = excluded.track, disc = excluded.disc,
            year = excluded.year, genre = excluded.genre, duration = excluded.duration, bit_rate = excluded.bit_rate,
            sample_rate = excluded.sample_rate, bit_depth = excluded.bit_depth, channels = excluded.channels,
            suffix = excluded.suffix, has_cover = excluded.has_cover",
    )?
    .execute(params![
        id,
        track.path,
        track.mtime,
        track.size,
        track.title,
        track.artist,
        artist_id,
        track.album,
        album_id,
        track.album_artist,
        track.track,
        track.disc,
        track.year,
        track.genres.first(),
        track.duration,
        track.bit_rate,
        track.sample_rate,
        track.bit_depth,
        track.channels,
        track.suffix,
        track.has_cover,
        now_ms()
    ])?;

    match &track.lyrics {
        Some(lyrics) => tx
            .prepare_cached(
                "INSERT INTO song_lyrics (song_id, lyrics) VALUES (?1, ?2) ON CONFLICT DO UPDATE SET lyrics = excluded.lyrics",
            )?
            .execute([&id, lyrics])?,
        None => tx.prepare_cached("DELETE FROM song_lyrics WHERE song_id = ?1")?.execute([&id])?,
    };

    tx.prepare_cached("DELETE FROM song_genres WHERE song_id = ?1")?.execute([&id])?;
    for genre in &track.genres {
        tx.prepare_cached("INSERT OR IGNORE INTO song_genres (song_id, genre) VALUES (?1, ?2)")?.execute([&id, genre])?;
    }
    Ok(id)
}

pub fn is_image(path: &Path) -> bool {
    IMAGES.contains(&extension(path).as_str())
}

pub fn image_in(dir: &Path, names: &[&str]) -> Option<String> {
    let mut images: Vec<(usize, PathBuf)> = fs::read_dir(dir)
        .ok()?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| is_image(path))
        .filter_map(|path| {
            let stem = path.file_stem()?.to_str()?.to_lowercase();
            Some((names.iter().position(|name| *name == stem)?, path))
        })
        .collect();
    images.sort();
    images.into_iter().next().and_then(|(_, path)| path.to_str().map(str::to_owned))
}

/// Artists of the search, which are also found by their other names.
pub const SEARCH_ARTISTS: &str = "DELETE FROM search WHERE kind = 'artist';
    INSERT INTO search (kind, id, text)
        SELECT 'artist', id, name || coalesce((SELECT ' ' || group_concat(l.name, ' ') FROM artist_aliases l WHERE l.artist_id = a.id), '')
        FROM artists a
        WHERE EXISTS (SELECT 1 FROM songs s WHERE s.missing = 0 AND (s.artist_id = a.id))
           OR EXISTS (SELECT 1 FROM albums b WHERE b.song_count > 0 AND b.artist_id = a.id);";

/// Derived data: album totals, covers, artist images and the search index.
fn refresh_derived(tx: &Transaction, music_dir: &Path) -> Result<()> {
    tx.execute_batch(
        "UPDATE albums SET
            song_count = (SELECT count(*) FROM songs s WHERE s.album_id = albums.id AND s.missing = 0),
            duration = (SELECT coalesce(sum(duration), 0) FROM songs s WHERE s.album_id = albums.id AND s.missing = 0),
            year = (SELECT max(year) FROM songs s WHERE s.album_id = albums.id AND s.missing = 0),
            genre = (SELECT genre FROM songs s WHERE s.album_id = albums.id AND s.missing = 0 AND genre IS NOT NULL
                     GROUP BY genre ORDER BY count(*) DESC LIMIT 1);
         DELETE FROM search;
         INSERT INTO search (kind, id, text) SELECT 'song', id, title || ' ' || artist || ' ' || album FROM songs WHERE missing = 0;
         INSERT INTO search (kind, id, text) SELECT 'album', id, name || ' ' || artist FROM albums WHERE song_count > 0;",
    )?;
    tx.execute_batch(SEARCH_ARTISTS)?;

    let albums: Vec<(String, String, String, Option<String>)> = tx
        .prepare(
            "SELECT b.id, b.artist_id, min(s.path), min(CASE WHEN s.has_cover THEN s.path END)
             FROM albums b JOIN songs s ON s.album_id = b.id AND s.missing = 0 GROUP BY b.id",
        )?
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)))?
        .collect::<Result<_, _>>()?;
    for (album_id, artist_id, first, embedded) in albums {
        let first = music_dir.join(first);
        let Some(dir) = first.parent() else { continue };
        let source = image_in(dir, COVERS).or_else(|| embedded.and_then(|path| music_dir.join(path).to_str().map(str::to_owned)));
        tx.prepare_cached("UPDATE albums SET cover_source = ?2 WHERE id = ?1")?.execute(params![album_id, source])?;
        // Artist/Album/song: the artist folder is one level up, but never above the library root.
        if let Some(image) = dir
            .parent()
            .filter(|parent| parent.starts_with(music_dir) && *parent != music_dir)
            .and_then(|parent| image_in(parent, &["artist"]))
        {
            tx.prepare_cached("UPDATE artists SET image_path = ?2 WHERE id = ?1")?.execute([artist_id, image])?;
        }
    }
    Ok(())
}

fn scan_music(conn: &mut Connection, music_dir: &Path, report: &mut Report) -> Result<()> {
    let (files, complete) = walk(music_dir, |ext| AUDIO.contains(&ext));
    let known: HashMap<String, (String, i64, i64, bool)> = conn
        .prepare("SELECT path, id, mtime, size, missing FROM songs")?
        .query_map([], |row| Ok((row.get(0)?, (row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?))))?
        .collect::<Result<_, _>>()?;

    let mut changed = false;
    if files.is_empty() && known.values().any(|(.., missing)| !missing) {
        tracing::warn!(dir = %music_dir.display(), "the music folder is empty or unavailable; keeping the current library");
        return Ok(());
    }

    // Flag missing files first, so moved ones can be recognized while saving.
    if complete {
        let present: HashSet<&str> = files.iter().map(|file| file.path.as_str()).collect();
        let tx = conn.transaction()?;
        for (path, (id, ..)) in known.iter().filter(|(path, (.., missing))| !missing && !present.contains(path.as_str())) {
            tracing::debug!(path, "file is missing");
            tx.prepare_cached("UPDATE songs SET missing = 1 WHERE id = ?1")?.execute([id])?;
            report.missing += 1;
            changed = true;
        }
        tx.commit()?;
    }

    let pending: Vec<&Found> = files
        .iter()
        .filter(|file| {
            known.get(&file.path).is_none_or(|(_, mtime, size, missing)| *missing || (*mtime, *size) != (file.mtime, file.size))
        })
        .collect();
    for batch in pending.chunks(BATCH) {
        let tracks: Vec<_> = batch.par_iter().map(|file| (file, read_track(file))).collect();
        let tx = conn.transaction()?;
        for (file, track) in tracks {
            match track {
                Ok(track) => {
                    save(&tx, &track, known.get(&file.path).map(|(id, ..)| id.as_str()), report)?;
                    changed = true;
                }
                Err(error) => {
                    tracing::warn!(path = file.path, %error, "could not read tags");
                    report.failed += 1;
                    if report.failed_files.len() < MAX_LISTED {
                        report.failed_files.push(file.path.clone());
                    }
                }
            }
        }
        tx.commit()?;
    }
    // A moved file leaves its flag behind only when it was matched, so discount it.
    report.missing = report.missing.saturating_sub(report.moved);

    if changed {
        let tx = conn.transaction()?;
        refresh_derived(&tx, music_dir)?;
        tx.commit()?;
        // Also measures the tables this connection hasn't used, so the lists get good plans
        conn.execute_batch("PRAGMA optimize = 0x10002")?;
    }
    Ok(())
}

/// Copies the tags of the file name to the database, where they are kept from then on.
fn import_tags(tx: &Transaction, path: &str) -> Result<()> {
    let tags = matching::parse_path(path).tags;
    let is_timed = tags.offset.is_some() || tags.rate.is_some();
    tx.prepare_cached("INSERT INTO video_details (path) VALUES (?1) ON CONFLICT DO NOTHING")?.execute([path])?;
    tx.prepare_cached(
        "UPDATE video_details SET tags_read = 1, manual_offset = coalesce(manual_offset, ?2), manual_rate = coalesce(manual_rate, ?3),
            loops = max(loops, ?4), only_year = coalesce(only_year, ?5), only_album = coalesce(only_album, ?6) WHERE path = ?1",
    )?
    .execute(params![
        path,
        is_timed.then(|| tags.offset.unwrap_or(0.0)),
        is_timed.then(|| tags.rate.unwrap_or(1.0)),
        tags.loops,
        tags.year,
        tags.album
    ])?;
    Ok(())
}

/// Renamed or moved files keep their size and date. Only pairs that can't be confused are returned.
fn renamed_videos(gone: &[(String, i64, i64)], new: &[&Found]) -> Vec<(String, String)> {
    gone.iter()
        .filter(|(_, size, mtime)| gone.iter().filter(|other| (other.1, other.2) == (*size, *mtime)).count() == 1)
        .filter_map(|(path, size, mtime)| {
            let mut same = new.iter().filter(|file| (file.size, file.mtime) == (*size, *mtime));
            let found = same.next()?;
            same.next().is_none().then(|| (path.clone(), found.path.clone()))
        })
        .collect()
}

fn scan_videos(conn: &mut Connection, videos_dir: &Path, report: &mut Report) -> Result<()> {
    if !videos_dir.is_dir() {
        return Ok(());
    }
    let (files, complete) = walk(videos_dir, |ext| ext == VIDEO);
    let (other, _) = walk(videos_dir, |ext| ["mkv", "avi", "webm", "mov", "m4v", "wmv"].contains(&ext));
    report.ignored_videos = other.len();
    if !other.is_empty() {
        tracing::warn!(count = other.len(), "ignored videos that are not .mp4; convert them to make them playable");
    }
    // `Title.medium.mp4` and `Title.lite.mp4` are smaller versions of `Title.mp4`, not other videos.
    let is_version = |path: &str| [".medium.mp4", ".lite.mp4"].iter().any(|ending| path.to_lowercase().ends_with(ending));
    let tx = conn.transaction()?;
    let known: Vec<(String, i64, i64)> = tx
        .prepare("SELECT path, size, mtime FROM videos")?
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
        .collect::<Result<_, _>>()?;
    let mut read: HashSet<String> = tx
        .prepare("SELECT path FROM video_details WHERE tags_read = 1")?
        .query_map([], |row| row.get(0))?
        .collect::<Result<_, _>>()?;
    for (path, ..) in known.iter().filter(|(path, ..)| !read.contains(path)) {
        import_tags(&tx, path)?;
    }
    read.extend(known.iter().map(|(path, ..)| path.clone()));
    if complete && !files.is_empty() {
        let present: HashSet<&str> = files.iter().map(|file| file.path.as_str()).collect();
        let before: HashSet<&str> = known.iter().map(|(path, ..)| path.as_str()).collect();
        let gone: Vec<_> = known.iter().filter(|(path, ..)| !present.contains(path.as_str())).cloned().collect();
        let new: Vec<&Found> =
            files.iter().filter(|file| !is_version(&file.path) && !before.contains(file.path.as_str())).collect();
        for (from, to) in renamed_videos(&gone, &new) {
            // What was known about an older file with the new name gives way to the sync of the renamed one
            tx.execute("DELETE FROM video_details WHERE path = ?1", [&to])?;
            tx.execute("UPDATE video_details SET path = ?2 WHERE path = ?1", [&from, &to])?;
            tx.execute("UPDATE videos SET path = ?2 WHERE path = ?1", [&from, &to])?;
            read.insert(to);
        }
        for (path, ..) in &gone {
            tx.execute("DELETE FROM videos WHERE path = ?1", [path])?;
        }
    }
    let paths: HashSet<&str> = files.iter().map(|file| file.path.as_str()).collect();
    let has = |path: &str, version: &str| {
        path.strip_suffix(".mp4").is_some_and(|stem| paths.contains(format!("{stem}.{version}.mp4").as_str()))
    };
    for file in files.iter().filter(|file| !is_version(&file.path)) {
        if !read.contains(&file.path) {
            import_tags(&tx, &file.path)?;
        }
        let name = matching::parse_path(&file.path);
        tx.prepare_cached(
            "INSERT INTO videos (id, path, title, artist, album, size, mtime, created_at, has_lite, has_medium)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
             ON CONFLICT (path) DO UPDATE SET title = excluded.title, artist = excluded.artist, album = excluded.album,
                size = excluded.size, mtime = excluded.mtime, has_lite = excluded.has_lite,
                has_medium = excluded.has_medium",
        )?
        .execute(params![
            format!("vi-{}", random_hex::<11>()),
            file.path,
            name.title,
            name.artist,
            name.album,
            file.size,
            file.mtime,
            now_ms(),
            has(&file.path, "lite"),
            has(&file.path, "medium")
        ])?;
        report.videos += 1;
    }
    matching::link(&tx)?;
    tx.commit()?;
    Ok(())
}

pub fn run(_claim: Claim, pool: &Pool, config: &Config) -> Result<Report> {
    let start = Instant::now();
    let result = scan_all(pool, config);
    let finished = Finished { finished_at: now_ms(), elapsed: start.elapsed(), report: result.as_ref().ok().cloned() };
    *LAST.lock().unwrap() = Some(finished);
    let report = result?;
    tracing::info!(?report, elapsed = ?start.elapsed(), "scan finished");
    Ok(report)
}

fn scan_all(pool: &Pool, config: &Config) -> Result<Report> {
    let mut report = Report::default();
    let mut conn = pool.get()?;
    scan_music(&mut conn, &config.music_dir, &mut report)?;
    scan_videos(&mut conn, &config.videos_dir, &mut report)?;
    // The library is already up to date, so a problem here doesn't make the scan fail
    if let Err(error) = health::check(&conn, &config.videos_dir) {
        tracing::warn!(%error, "could not check the videos");
    }
    Ok(report)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renamed_videos_are_recognized_only_without_doubt() {
        let file = |path: &str, size| Found { path: path.into(), full: path.into(), mtime: 1, size };
        let gone = [("a.mp4".into(), 10, 1), ("b.mp4".into(), 20, 1), ("c.mp4".into(), 30, 1), ("d.mp4".into(), 30, 1)];
        let files = [file("x.mp4", 10), file("y.mp4", 20), file("z.mp4", 20), file("w.mp4", 30)];
        let new: Vec<&Found> = files.iter().collect();
        assert_eq!(renamed_videos(&gone, &new), [("a.mp4".to_string(), "x.mp4".to_string())]);
    }

    #[test]
    fn name_ids_ignore_case_and_keep_parts_apart() {
        assert_eq!(name_id(&["Queen", "Jazz"]), name_id(&["queen", "JAZZ"]));
        assert_ne!(name_id(&["ab", "c"]), name_id(&["a", "bc"]));
    }
}
