use std::{
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};

use anyhow::Result;
use r2d2_sqlite::SqliteConnectionManager;
pub use r2d2_sqlite::rusqlite::Connection;

pub type Pool = r2d2::Pool<SqliteConnectionManager>;

const MIGRATIONS: &[&str] = &[
    include_str!("../migrations/0001_init.sql"),
    include_str!("../migrations/0002_profiles_and_videos.sql"),
    include_str!("../migrations/0003_playlist_plays.sql"),
    include_str!("../migrations/0004_video_sync.sql"),
];

pub fn open(path: &Path) -> Result<Pool> {
    let manager = SqliteConnectionManager::file(path).with_init(|conn| {
        conn.execute_batch(
            "PRAGMA busy_timeout = 10000;
             PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA foreign_keys = ON;
             PRAGMA cache_size = -16000;",
        )
    });
    let pool = r2d2::Pool::builder().max_size(8).min_idle(Some(1)).build(manager)?;
    migrate(&mut *pool.get()?)?;
    Ok(pool)
}

fn migrate(conn: &mut Connection) -> Result<()> {
    let version: usize = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    anyhow::ensure!(version <= MIGRATIONS.len(), "the database was created by a newer version of the server");
    for (index, sql) in MIGRATIONS.iter().enumerate().skip(version) {
        let tx = conn.transaction()?;
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", index + 1)?;
        tx.commit()?;
    }
    Ok(())
}

/// Milliseconds since the Unix epoch, the unit used by every timestamp column.
pub fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |elapsed| elapsed.as_millis() as i64)
}

pub fn random_hex<const N: usize>() -> String {
    hex::encode(rand::random::<[u8; N]>())
}
