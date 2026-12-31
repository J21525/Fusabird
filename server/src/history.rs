//! Dated plays of each user, shared by all their devices. Browsers keep a copy and ask only for what is new.

use anyhow::Result;
use axum::http::StatusCode;
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde_json::{Value, json};

use crate::{
    admin::{Outcome, reject},
    auth::User,
    db::now_ms,
};

/// The most recent plays a browser receives. Older ones stay here.
pub const RECENT: Limits = Limits { plays: 10_000, playlists: 500 };
/// For the backup of an account.
pub const EVERYTHING: Limits = Limits { plays: -1, playlists: -1 };
const MAX_ITEMS: usize = 1000;
const MAX_NAME: usize = 500;
/// Two records of the same song closer than this are the same listen, noted by the browser and by the server.
const SAME_PLAY_MS: i64 = 90_000;
const DAY_MS: i64 = 24 * 60 * 60 * 1000;

/// How many of the latest plays are read. In SQLite, a negative limit is no limit.
pub struct Limits {
    plays: i64,
    playlists: i64,
}

/// Plays added after `after`, which is the `last` of the previous answer. `reset` means that value is from another
/// database (a new or restored one), so everything is sent again.
pub fn read(conn: &mut Connection, user: &User, after: i64, limits: &Limits) -> Result<Value> {
    // Only reads, so it doesn't have to wait for a scan
    let tx = conn.transaction_with_behavior(TransactionBehavior::Deferred)?;
    let last: i64 = tx.query_row("SELECT coalesce(max(id), 0) FROM plays WHERE user_id = ?1", [&user.id], |row| row.get(0))?;
    let reset = after > last;
    let after = if reset { 0 } else { after };
    let plays = tx
        .prepare(
            "SELECT p.id, p.played_at, s.id, s.title, s.artist, s.artist_id, s.album, s.album_id, s.genre, s.year, s.duration
             FROM plays p JOIN songs s ON s.id = p.song_id
             WHERE p.user_id = ?1 AND p.id > ?2 ORDER BY p.played_at DESC LIMIT ?3",
        )?
        .query_map(params![user.id, after, limits.plays], |row| {
            // Same short names as the copy in the browser (see listeningHistory.js)
            Ok(json!({
                "n": row.get::<_, i64>(0)?, "ts": row.get::<_, i64>(1)?, "s": row.get::<_, String>(2)?,
                "t": row.get::<_, String>(3)?, "a": row.get::<_, String>(4)?, "ai": row.get::<_, String>(5)?,
                "b": row.get::<_, String>(6)?, "bi": row.get::<_, String>(7)?, "g": row.get::<_, Option<String>>(8)?,
                "y": row.get::<_, Option<i64>>(9)?, "d": row.get::<_, f64>(10)?.round() as i64,
            }))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    let playlists = tx
        .prepare("SELECT playlist_id, name, played_at FROM playlist_plays WHERE user_id = ?1 ORDER BY played_at DESC LIMIT ?2")?
        .query_map(params![user.id, limits.playlists], |row| {
            Ok(json!({ "id": row.get::<_, String>(0)?, "name": row.get::<_, String>(1)?, "ts": row.get::<_, i64>(2)? }))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(json!({ "last": last, "reset": reset, "plays": plays, "playlists": playlists }))
}

/// Adds the plays that only a browser has. Those already here are skipped, so sending them again is harmless. Play
/// counts don't change: they come from `scrobble` and from the Navidrome import.
/// Answers with the positions of the plays whose song isn't in the library.
pub fn add(conn: &mut Connection, user: &User, body: &Value) -> Outcome {
    let list = |name: &str| body[name].as_array().map(Vec::as_slice).unwrap_or_default();
    let (plays, playlists) = (list("plays"), list("playlists"));
    if plays.len() > MAX_ITEMS || playlists.len() > MAX_ITEMS {
        return reject(StatusCode::PAYLOAD_TOO_LARGE, "too_large");
    }
    let now = now_ms();
    // A device with the wrong time noted its plays at that time, while the server used its own
    let skew = body["now"].as_i64().map_or(0, |device| now.saturating_sub(device));
    let date = |value: &Value| value.as_i64().filter(|time| *time > 0 && *time <= now.saturating_add(DAY_MS));
    let text = |value: &Value| value.as_str().unwrap_or_default().to_owned();

    let mut missing = Vec::new();
    let tx = conn.transaction()?;
    {
        let mut by_id = tx.prepare("SELECT id FROM songs WHERE id = ?1")?;
        // The id is different if the play comes from another server
        let mut by_tags = tx.prepare(
            "SELECT id FROM songs WHERE title = ?1 COLLATE NOCASE AND artist = ?2 COLLATE NOCASE
             ORDER BY album = ?3 COLLATE NOCASE DESC, missing, id LIMIT 1",
        )?;
        let mut insert = tx.prepare(
            "INSERT INTO plays (user_id, song_id, played_at) SELECT ?1, ?2, ?3 WHERE NOT EXISTS (
                SELECT 1 FROM plays WHERE user_id = ?1 AND song_id = ?2
                AND (played_at BETWEEN ?3 - ?5 AND ?3 + ?5 OR played_at BETWEEN ?4 - ?5 AND ?4 + ?5))",
        )?;
        for (index, play) in plays.iter().enumerate() {
            let mut song: Option<String> = by_id.query_row([text(&play["s"])], |row| row.get(0)).optional()?;
            if song.is_none() {
                let tags = [text(&play["t"]), text(&play["a"]), text(&play["b"])];
                song = by_tags.query_row(tags, |row| row.get(0)).optional()?;
            }
            match (song, date(&play["ts"])) {
                (Some(song), Some(time)) => {
                    insert.execute(params![user.id, song, time, time.saturating_add(skew), SAME_PLAY_MS])?;
                }
                _ => missing.push(index),
            }
        }
        let mut insert = tx.prepare("INSERT OR IGNORE INTO playlist_plays VALUES (?1, ?2, ?3, ?4)")?;
        for play in playlists {
            let (id, name) = (text(&play["id"]), text(&play["name"]));
            if let Some(time) = date(&play["ts"])
                && !id.is_empty()
                && id.len() <= MAX_NAME
            {
                insert.execute(params![user.id, time, id, name.chars().take(MAX_NAME).collect::<String>()])?;
            }
        }
    }
    tx.commit()?;
    Ok(Ok(json!({ "missing": missing })))
}
