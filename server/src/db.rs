use std::{
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};

use anyhow::{Context, Result};
use r2d2_sqlite::SqliteConnectionManager;
pub use r2d2_sqlite::rusqlite::Connection;
use r2d2_sqlite::rusqlite::TransactionBehavior;

pub type Pool = r2d2::Pool<SqliteConnectionManager>;

const MIGRATIONS: &[&str] = &[
    include_str!("../migrations/0001_init.sql"),
    include_str!("../migrations/0002_profiles_and_videos.sql"),
    include_str!("../migrations/0003_playlist_plays.sql"),
    include_str!("../migrations/0004_video_sync.sql"),
    include_str!("../migrations/0005_faster_library.sql"),
    include_str!("../migrations/0006_video_quality.sql"),
    include_str!("../migrations/0007_playlist_control.sql"),
    include_str!("../migrations/0008_smart_playlists.sql"),
    include_str!("../migrations/0009_artist_profiles.sql"),
];

pub fn open(path: &Path) -> Result<Pool> {
    let manager = SqliteConnectionManager::file(path).with_init(|conn| {
        // Transactions wait for their turn from the start. One that reads first and writes later fails at once if
        // another one, such as a scan, saves in between.
        conn.set_transaction_behavior(TransactionBehavior::Immediate);
        conn.execute_batch(
            "PRAGMA busy_timeout = 10000;
             PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA foreign_keys = ON;
             PRAGMA cache_size = -16000;",
        )
    });
    let pool = r2d2::Pool::builder().max_size(8).min_idle(Some(1)).build(manager)?;
    migrate(&mut *pool.get()?, path)?;
    Ok(pool)
}

fn migrate(conn: &mut Connection, path: &Path) -> Result<()> {
    let version: usize = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    anyhow::ensure!(version <= MIGRATIONS.len(), "the database was created by a newer version of the server");
    if version == MIGRATIONS.len() {
        return Ok(());
    }
    if version > 0 {
        back_up(conn, path, version)?;
    }
    for (index, sql) in MIGRATIONS.iter().enumerate().skip(version) {
        let tx = conn.transaction()?;
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", index + 1)?;
        tx.commit()?;
    }
    if version > 0 {
        conn.execute_batch("VACUUM; ANALYZE;")?;
        tracing::info!("the database is up to date");
    }
    Ok(())
}

/// Older versions of the server can't open an updated database, so the previous one is kept next to it: `library.v4.db`.
fn back_up(conn: &Connection, path: &Path, version: usize) -> Result<()> {
    let target = path.with_extension(format!("v{version}.db"));
    if target.exists() {
        return Ok(());
    }
    tracing::info!(copy = %target.display(), "updating the database; this can take a minute with a large library");
    // Written under another name first: an interrupted copy must not pass for a good one
    let partial = path.with_extension("copying");
    if partial.exists() {
        std::fs::remove_file(&partial)?;
    }
    conn.execute("VACUUM INTO ?1", [partial.to_str().context("the path of the database is not valid text")?])
        .context("could not copy the database before updating it; check the free space")?;
    Ok(std::fs::rename(partial, target)?)
}

/// Milliseconds since the Unix epoch, the unit used by every timestamp column.
pub fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |elapsed| elapsed.as_millis() as i64)
}

pub fn random_hex<const N: usize>() -> String {
    hex::encode(rand::random::<[u8; N]>())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn updating_keeps_the_lyrics_and_a_copy() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("library.db");
        let old = Connection::open(&path).unwrap();
        for sql in &MIGRATIONS[..4] {
            old.execute_batch(sql).unwrap();
        }
        old.execute_batch(
            "PRAGMA user_version = 4;
             INSERT INTO artists (id, name) VALUES ('r', 'Artist');
             INSERT INTO albums (id, name, artist_id, artist, created_at) VALUES ('b', 'Album', 'r', 'Artist', 1);
             INSERT INTO songs (id, path, mtime, size, title, artist, artist_id, album, album_id, album_artist, duration, suffix, lyrics, created_at)
             VALUES ('one', 'one.mp3', 1, 1, 'One', 'Artist', 'r', 'Album', 'b', 'Artist', 1, 'mp3', 'La la', 7),
                    ('two', 'two.mp3', 1, 1, 'Two', 'Artist', 'r', 'Album', 'b', 'Artist', 1, 'mp3', NULL, 8);",
        )
        .unwrap();
        drop(old);

        for _ in 0..2 {
            let conn = open(&path).unwrap().get().unwrap();
            let lyrics: Vec<(String, String)> = conn
                .prepare("SELECT song_id, lyrics FROM song_lyrics")
                .unwrap()
                .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
                .unwrap()
                .collect::<Result<_, _>>()
                .unwrap();
            assert_eq!(lyrics, [("one".into(), "La la".into())]);
            let created: i64 = conn.query_row("SELECT sum(created_at) FROM songs", [], |row| row.get(0)).unwrap();
            assert_eq!(created, 15);
        }

        let copy = Connection::open(dir.path().join("library.v4.db")).unwrap();
        assert_eq!(copy.query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0)).unwrap(), 4);
        assert_eq!(
            copy.query_row("SELECT lyrics FROM songs WHERE id = 'one'", [], |row| row.get::<_, String>(0)).unwrap(),
            "La la"
        );
        assert!(!dir.path().join("library.copying").exists());
    }

    #[test]
    fn new_databases_need_no_copy() {
        let dir = tempfile::tempdir().unwrap();
        open(&dir.path().join("library.db")).unwrap();
        assert!(!dir.path().join("library.v0.db").exists());
    }

    #[test]
    fn new_files_are_compared_only_with_missing_songs() {
        let dir = tempfile::tempdir().unwrap();
        let conn = open(&dir.path().join("library.db")).unwrap().get().unwrap();
        let plan: String = conn
            .query_row("EXPLAIN QUERY PLAN SELECT id FROM songs WHERE missing = 1 AND size = 5 AND title = 'x'", [], |row| {
                row.get(3)
            })
            .unwrap();
        assert!(plan.contains("songs_moved"), "{plan}");
    }

    #[test]
    fn transactions_wait_for_each_other() {
        let dir = tempfile::tempdir().unwrap();
        let pool = open(&dir.path().join("library.db")).unwrap();
        let add = |conn: &mut Connection, key: &str| -> Result<()> {
            let tx = conn.transaction()?;
            tx.query_row("SELECT count(*) FROM server_settings", [], |row| row.get::<_, i64>(0))?;
            std::thread::sleep(std::time::Duration::from_millis(50));
            tx.execute("INSERT INTO server_settings VALUES (?1, '')", [key])?;
            Ok(tx.commit()?)
        };
        let (pool, add) = (&pool, &add);
        std::thread::scope(|scope| {
            let threads = ["a", "b", "c", "d"].map(|key| scope.spawn(move || add(&mut *pool.get().unwrap(), key)));
            for thread in threads {
                thread.join().unwrap().unwrap();
            }
        });
    }
}
