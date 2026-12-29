//! Imports users, plays, favorites and playlists from a Navidrome database. It works on a private copy, so the
//! original is never opened. Running it again is safe: counters are not added twice and existing playlists are kept.

use std::{
    collections::{HashMap, HashSet},
    ffi::OsString,
    fs,
    path::{Path, PathBuf},
};

use anyhow::{Context, Result, ensure};
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, params};

use crate::db::{now_ms, random_hex};

/// Never matches a password: the account exists but can't sign in until it is given one.
const LOCKED: &str = "!";

/// Recent versions store dates as milliseconds; older ones, as text. `0001-01-01` stands for "never".
macro_rules! millis {
    ($column:literal) => {
        concat!(
            "(CASE typeof(",
            $column,
            ") WHEN 'integer' THEN nullif(max(",
            $column,
            ", 0), 0)
              ELSE nullif(max(CAST(strftime('%s', ",
            $column,
            ") AS INTEGER), 0), 0) * 1000 END)"
        )
    };
}

#[derive(Debug, Default, PartialEq)]
pub struct Report {
    pub songs: usize,
    pub unmatched: Vec<String>,
    pub users: usize,
    pub locked: Vec<String>,
    pub annotations: usize,
    pub plays: usize,
    pub playlists: usize,
    pub playlists_kept: usize,
    pub playlist_songs_skipped: usize,
}

struct Song {
    id: String,
    title: String,
    album_id: String,
}

#[derive(Default)]
struct Activity {
    plays: i64,
    last: Option<i64>,
    starred: Option<i64>,
}

/// Temporary copy, deleted when dropped.
struct Copy {
    dir: PathBuf,
}

impl Drop for Copy {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.dir);
    }
}

fn copy_and_open(source: &Path, data_dir: &Path) -> Result<(Copy, Connection)> {
    ensure!(source.is_file(), "{} is not a file", source.display());
    let copy = Copy { dir: data_dir.join(format!("import-{}", random_hex::<6>())) };
    fs::create_dir_all(&copy.dir)?;
    let target = copy.dir.join("navidrome.db");
    fs::copy(source, &target).with_context(|| format!("could not copy {}", source.display()))?;
    // Recent changes live in the write-ahead log until Navidrome merges them.
    let wal = |path: &Path| {
        let mut name = OsString::from(path);
        name.push("-wal");
        PathBuf::from(name)
    };
    if wal(source).is_file() {
        fs::copy(wal(source), wal(&target))?;
    }
    let conn = Connection::open(&target)?;
    let check: String = conn.query_row("PRAGMA quick_check(1)", [], |row| row.get(0)).context("the database can't be read")?;
    ensure!(check == "ok", "the copy is not consistent; stop Navidrome and try again");
    ensure!(has_table(&conn, "media_file")? && has_table(&conn, "annotation")?, "this is not a Navidrome database");
    Ok((copy, conn))
}

fn has_table(conn: &Connection, name: &str) -> Result<bool> {
    Ok(conn
        .query_row("SELECT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1)", [name], |row| row.get(0))?)
}

fn key(parts: [&str; 3]) -> String {
    parts.map(str::to_lowercase).join("\0")
}

/// Maps Navidrome's songs and albums to ours. Paths are compared first: they are relative to the library in recent
/// versions and absolute in older ones, so leading folders are dropped until one matches. Then, tags.
fn match_library(
    old: &Connection,
    conn: &Connection,
    report: &mut Report,
) -> Result<(HashMap<String, String>, HashMap<String, String>)> {
    let mut by_path = HashMap::new();
    let mut by_tags: HashMap<String, Vec<(f64, String, String)>> = HashMap::new();
    let mut stmt = conn.prepare("SELECT path, id, title, album_id, artist, album, duration FROM songs")?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let (path, id, title): (String, String, String) = (row.get(0)?, row.get(1)?, row.get(2)?);
        let (album_id, artist, album): (String, String, String) = (row.get(3)?, row.get(4)?, row.get(5)?);
        by_tags.entry(key([&title, &artist, &album])).or_default().push((row.get(6)?, id.clone(), album_id.clone()));
        by_path.insert(path, Song { id, title, album_id });
    }
    ensure!(!by_path.is_empty(), "the library is empty; start the server and wait for the first scan before importing");

    let mut songs = HashMap::new();
    let mut votes: HashMap<String, HashMap<String, usize>> = HashMap::new();
    let mut stmt = old.prepare("SELECT id, path, title, artist, album, duration, album_id FROM media_file")?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let (old_id, path): (String, String) = (row.get(0)?, row.get::<_, String>(1)?.replace('\\', "/"));
        let text = |index| -> Result<String> { Ok(row.get::<_, Option<String>>(index)?.unwrap_or_default()) };
        let (title, artist, album) = (text(2)?, text(3)?, text(4)?);
        let duration = row.get::<_, Option<f64>>(5)?.unwrap_or_default();

        let suffixes = std::iter::successors(Some(path.as_str()), |rest| rest.split_once('/').map(|(_, tail)| tail));
        let found = suffixes
            .enumerate()
            .filter_map(|(dropped, suffix)| by_path.get(suffix).map(|song| (dropped, song)))
            // A shortened path such as "01.mp3" could belong to another album, so the title has to agree.
            .find(|(dropped, song)| *dropped == 0 || song.title.to_lowercase() == title.to_lowercase())
            .map(|(_, song)| (song.id.clone(), song.album_id.clone()))
            .or_else(|| {
                let same: Vec<_> = by_tags
                    .get(&key([&title, &artist, &album]))?
                    .iter()
                    .filter(|(length, ..)| (length - duration).abs() < 2.0)
                    .collect();
                // Two candidates are a guess, not a match.
                <[_; 1]>::try_from(same).ok().map(|[(_, id, album_id)]| (id.clone(), album_id.clone()))
            });
        match found {
            Some((id, album_id)) => {
                if let Some(old_album) = row.get::<_, Option<String>>(6)? {
                    *votes.entry(old_album).or_default().entry(album_id).or_default() += 1;
                }
                songs.insert(old_id, id);
            }
            None => report.unmatched.push(path),
        }
    }
    report.songs = songs.len();
    let albums =
        votes.into_iter().filter_map(|(old, votes)| Some((old, votes.into_iter().max_by_key(|(_, count)| *count)?.0))).collect();
    Ok((songs, albums))
}

fn match_artists(old: &Connection, conn: &Connection) -> Result<HashMap<String, String>> {
    let pairs = |conn: &Connection, sql: &str| -> Result<Vec<(String, String)>> {
        Ok(conn.prepare(sql)?.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?.collect::<Result<_, _>>()?)
    };
    let ours: HashMap<String, String> =
        pairs(conn, "SELECT name, id FROM artists")?.into_iter().map(|(name, id)| (name.to_lowercase(), id)).collect();
    let theirs = pairs(old, "SELECT id, name FROM artist WHERE name IS NOT NULL")?;
    Ok(theirs.into_iter().filter_map(|(id, name)| Some((id, ours.get(&name.to_lowercase())?.clone()))).collect())
}

fn import_users(old: &Connection, conn: &Connection, report: &mut Report) -> Result<HashMap<String, String>> {
    let mut users = HashMap::new();
    let mut stmt = old.prepare("SELECT id, user_name, coalesce(is_admin, 0) FROM user")?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let (old_id, name, admin): (String, String, bool) = (row.get(0)?, row.get(1)?, row.get(2)?);
        let known: Option<String> =
            conn.query_row("SELECT id FROM users WHERE username = ?1", [&name], |row| row.get(0)).optional()?;
        let id = match known {
            Some(id) => id,
            None => {
                let id = random_hex::<11>();
                conn.execute(
                    "INSERT INTO users (id, username, password_hash, is_admin, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
                    params![id, name, LOCKED, admin, now_ms()],
                )?;
                report.users += 1;
                id
            }
        };
        let hash: String = conn.query_row("SELECT password_hash FROM users WHERE id = ?1", [&id], |row| row.get(0))?;
        if hash == LOCKED {
            report.locked.push(name);
        }
        users.insert(old_id, id);
    }
    Ok(users)
}

pub fn import(conn: &mut Connection, source: &Path, data_dir: &Path) -> Result<Report> {
    // Declared in this order so the connection closes before the copy is deleted.
    let (_copy, old) = copy_and_open(source, data_dir)?;
    let mut report = Report::default();
    let tx = conn.transaction()?;
    let (songs, albums) = match_library(&old, &tx, &mut report)?;
    let artists = match_artists(&old, &tx)?;
    let users = import_users(&old, &tx, &mut report)?;

    // Several old entries can point to the same item (a file that moved, an album split in two), so they are added up first.
    let mut activity: HashMap<(String, &str, String), Activity> = HashMap::new();
    let mut stmt = old.prepare(concat!(
        "SELECT user_id, item_type, item_id, coalesce(play_count, 0), ",
        millis!("play_date"),
        ", coalesce(starred, 0), ",
        millis!("starred_at"),
        " FROM annotation WHERE play_count > 0 OR starred"
    ))?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let (kind, map) = match row.get::<_, String>(1)?.as_str() {
            "media_file" => ("song", &songs),
            "album" => ("album", &albums),
            "artist" => ("artist", &artists),
            _ => continue,
        };
        let (Some(user), Some(item)) = (users.get(&row.get::<_, String>(0)?), map.get(&row.get::<_, String>(2)?)) else {
            continue;
        };
        let entry = activity.entry((user.clone(), kind, item.clone())).or_default();
        entry.plays += row.get::<_, i64>(3)?;
        entry.last = entry.last.max(row.get(4)?);
        if row.get(5)? {
            let starred = row.get::<_, Option<i64>>(6)?.unwrap_or_else(now_ms);
            entry.starred = Some(entry.starred.map_or(starred, |known| known.min(starred)));
        }
    }
    for ((user, kind, item), entry) in &activity {
        tx.prepare_cached(
            "INSERT INTO annotations (user_id, item_type, item_id, play_count, last_played, starred_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT DO UPDATE SET play_count = max(play_count, excluded.play_count),
                last_played = nullif(max(coalesce(last_played, 0), coalesce(excluded.last_played, 0)), 0),
                starred_at = coalesce(starred_at, excluded.starred_at)",
        )?
        .execute(params![user, kind, item, entry.plays, entry.last, entry.starred])?;
    }
    report.annotations = activity.len();

    // Dated history, only kept by recent versions (in seconds).
    if has_table(&old, "scrobbles")? {
        let mut stmt = old.prepare("SELECT user_id, media_file_id, submission_time * 1000 FROM scrobbles")?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let (Some(user), Some(song)) = (users.get(&row.get::<_, String>(0)?), songs.get(&row.get::<_, String>(1)?)) else {
                continue;
            };
            report.plays += tx
                .prepare_cached(
                    "INSERT INTO plays (user_id, song_id, played_at) SELECT ?1, ?2, ?3
                     WHERE NOT EXISTS (SELECT 1 FROM plays WHERE user_id = ?1 AND played_at = ?3 AND song_id = ?2)",
                )?
                .execute(params![user, song, row.get::<_, i64>(2)?])?;
        }
    }

    let existing: HashSet<String> =
        tx.prepare("SELECT id FROM playlists")?.query_map([], |row| row.get(0))?.collect::<Result<_, _>>()?;
    let mut stmt = old.prepare(concat!(
        "SELECT id, owner_id, name, nullif(comment, ''), coalesce(public, 0), ",
        millis!("created_at"),
        ", ",
        millis!("updated_at"),
        " FROM playlist"
    ))?;
    let mut tracks =
        old.prepare("SELECT media_file_id FROM playlist_tracks WHERE playlist_id = ?1 ORDER BY CAST(id AS INTEGER)")?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let id: String = row.get(0)?;
        let Some(user) = users.get(&row.get::<_, String>(1)?) else { continue };
        if existing.contains(&id) {
            report.playlists_kept += 1;
            continue;
        }
        let (created, updated) =
            (row.get::<_, Option<i64>>(5)?.unwrap_or_else(now_ms), row.get::<_, Option<i64>>(6)?.unwrap_or_else(now_ms));
        tx.execute(
            "INSERT INTO playlists (id, user_id, name, comment, public, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![id, user, row.get::<_, String>(2)?, row.get::<_, Option<String>>(3)?, row.get::<_, bool>(4)?, created, updated],
        )?;
        let mut position = 0;
        for song in tracks.query_map([&id], |row| row.get::<_, String>(0))? {
            let Some(song) = songs.get(&song?) else {
                report.playlist_songs_skipped += 1;
                continue;
            };
            tx.prepare_cached("INSERT INTO playlist_songs (playlist_id, position, song_id) VALUES (?1, ?2, ?3)")?
                .execute(params![id, position, song])?;
            position += 1;
        }
        report.playlists += 1;
    }
    tx.commit()?;
    Ok(report)
}

impl Report {
    pub fn print(&self) {
        const SHOWN: usize = 20;
        println!("Songs matched: {} of {}", self.songs, self.songs + self.unmatched.len());
        for path in self.unmatched.iter().take(SHOWN) {
            println!("  not found: {path}");
        }
        if self.unmatched.len() > SHOWN {
            println!("  and {} more", self.unmatched.len() - SHOWN);
        }
        println!("Users created: {}", self.users);
        println!("Songs, albums and artists with plays or favorites: {}", self.annotations);
        println!("Dated plays added: {}", self.plays);
        println!("Playlists added: {} ({} already existed)", self.playlists, self.playlists_kept);
        if self.playlist_songs_skipped > 0 {
            println!("Playlist entries skipped because the song was not found: {}", self.playlist_songs_skipped);
        }
        if !self.locked.is_empty() {
            println!("\nPasswords are not imported. Set one for each of these users with `mixvault user <name>`:");
            println!("  {}", self.locked.join(", "));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{auth, db};

    /// Our library: two songs called "Intro" in different albums, and "Song".
    fn library(dir: &Path) -> db::Pool {
        let pool = db::open(&dir.join("library.db")).unwrap();
        let conn = pool.get().unwrap();
        conn.execute_batch(
            "INSERT INTO artists (id, name) VALUES ('ar', 'Band');
             INSERT INTO albums (id, name, artist_id, artist, created_at) VALUES ('one', 'One', 'ar', 'Band', 0), ('two', 'Two', 'ar', 'Band', 0);
             INSERT INTO songs (id, path, mtime, size, title, artist, artist_id, album, album_id, album_artist, duration, suffix, created_at)
             VALUES ('i1', 'Band/One/01.mp3', 0, 0, 'Intro', 'Band', 'ar', 'One', 'one', 'Band', 10, 'mp3', 0),
                    ('i2', 'Band/Two/01.mp3', 0, 0, 'Intro', 'Band', 'ar', 'Two', 'two', 'Band', 10, 'mp3', 0),
                    ('s', '01.mp3', 0, 0, 'Song', 'Band', 'ar', 'Two', 'two', 'Band', 10, 'mp3', 0);",
        )
        .unwrap();
        drop(conn);
        pool
    }

    /// Schema and formats of older versions: absolute paths, dates as text and no `scrobbles` table.
    fn navidrome(dir: &Path) -> PathBuf {
        let path = dir.join("navidrome.db");
        Connection::open(&path)
            .unwrap()
            .execute_batch(
                "CREATE TABLE user (id, user_name, is_admin);
                 CREATE TABLE artist (id, name);
                 CREATE TABLE media_file (id, path, title, artist, album, duration, album_id);
                 CREATE TABLE annotation (user_id, item_id, item_type, play_count, play_date datetime, starred, starred_at datetime);
                 CREATE TABLE playlist (id, owner_id, name, comment, public, created_at datetime, updated_at datetime);
                 CREATE TABLE playlist_tracks (id, playlist_id, media_file_id);
                 INSERT INTO user VALUES ('u1', 'ANA', 1), ('u2', 'leo', 0);
                 INSERT INTO artist VALUES ('x', 'band');
                 INSERT INTO media_file VALUES
                    ('a', '/music/Band/One/01.mp3', 'Intro', 'Band', 'One', 10.0, 'A'),
                    ('b', '/elsewhere/renamed.mp3', 'Intro', 'Band', 'Two', 10.4, 'B'),
                    ('c', '/music/Other/01.mp3', 'Unrelated', 'Other', 'Other', 10.0, 'C');
                 INSERT INTO annotation VALUES
                    ('u1', 'a', 'media_file', 7, '2024-03-01 10:00:00.5+02:00', 1, '2024-01-01T00:00:00Z'),
                    ('u1', 'A', 'album', 7, '0001-01-01 00:00:00', 0, NULL),
                    ('u2', 'x', 'artist', 0, NULL, 1, '2024-01-01 00:00:00'),
                    ('u2', 'c', 'media_file', 3, NULL, 0, NULL);
                 INSERT INTO playlist VALUES ('p', 'u1', 'Mix', '', 1, '2024-01-01 00:00:00', '2024-01-02 00:00:00');
                 INSERT INTO playlist_tracks VALUES ('10', 'p', 'a'), ('2', 'p', 'b'), ('3', 'p', 'c');",
            )
            .unwrap();
        path
    }

    #[test]
    fn older_databases_are_imported_once() {
        let dir = tempfile::tempdir().unwrap();
        let (pool, source) = (library(dir.path()), navidrome(dir.path()));
        let before = fs::read(&source).unwrap();
        let mut conn = pool.get().unwrap();
        auth::set_password(&mut conn, "ana", "correct horse", false).unwrap();

        let report = import(&mut conn, &source, dir.path()).unwrap();
        assert_eq!((report.songs, &report.unmatched[..]), (2, &["/music/Other/01.mp3".to_owned()][..]));
        assert_eq!((report.users, &report.locked[..]), (1, &["leo".to_owned()][..]));
        assert_eq!((report.playlists, report.playlist_songs_skipped), (1, 1));

        let song = |conn: &Connection| -> (i64, i64, i64) {
            let sql = "SELECT play_count, last_played, starred_at FROM annotations WHERE item_id = 'i1'";
            conn.query_row(sql, [], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?))).unwrap()
        };
        assert_eq!(song(&conn), (7, 1_709_280_000_000, 1_704_067_200_000));
        let album: Option<i64> =
            conn.query_row("SELECT last_played FROM annotations WHERE item_id = 'one'", [], |row| row.get(0)).unwrap();
        assert_eq!(album, None);
        let order: String = conn
            .query_row("SELECT group_concat(song_id) FROM (SELECT song_id FROM playlist_songs ORDER BY position)", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(order, "i2,i1");

        // The existing account keeps its password and role; the new one can't sign in yet.
        let guard = auth::Guard::default();
        assert!(!guard.check_password(&conn, "ana", "correct horse").unwrap().is_admin);
        assert!(guard.check_password(&conn, "leo", LOCKED).is_err());

        let again = import(&mut conn, &source, dir.path()).unwrap();
        assert_eq!((again.users, again.playlists, again.playlists_kept), (0, 0, 1));
        assert_eq!(song(&conn).0, 7);
        assert_eq!(fs::read(&source).unwrap(), before);
        assert!(
            !fs::read_dir(dir.path()).unwrap().flatten().any(|entry| entry.file_name().to_string_lossy().starts_with("import-"))
        );
    }

    #[test]
    fn other_files_are_rejected() {
        let dir = tempfile::tempdir().unwrap();
        let pool = library(dir.path());
        let mut conn = pool.get().unwrap();
        fs::write(dir.path().join("text.db"), "not a database at all").unwrap();
        for name in ["text.db", "missing.db", "library.db"] {
            assert!(import(&mut conn, &dir.path().join(name), dir.path()).is_err(), "{name}");
        }
    }
}
