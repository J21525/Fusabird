//! Video catalog with everything administrators prepare for it: songs, sync, manual changes and thumbnails.

use std::collections::HashMap;

use anyhow::Result;
use axum::http::StatusCode;
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, params};
use serde_json::{Value, json};

use crate::{
    admin::{Outcome, reject},
    db::now_ms,
    matching,
    profile::image_type,
};

const STATUSES: &[&str] = &["ok", "low", "no-song", "failed", "manual"];
const MAX_ADJUST: f64 = 3600.0;
const MAX_THUMBNAIL: usize = 1024 * 1024;

pub fn list(conn: &Connection) -> Result<Value> {
    let matching: Option<String> =
        conn.query_row("SELECT value FROM server_settings WHERE key = 'video_matching'", [], |row| row.get(0)).optional()?;
    let mut songs: HashMap<String, Vec<String>> = HashMap::new();
    let mut statement =
        conn.prepare("SELECT l.path, l.song_id FROM video_songs l JOIN songs s ON s.id = l.song_id ORDER BY s.path")?;
    let mut rows = statement.query([])?;
    while let Some(row) = rows.next()? {
        songs.entry(row.get(0)?).or_default().push(row.get(1)?);
    }
    let videos = conn
        .prepare(
            "SELECT v.path, v.size, v.mtime, v.has_lite, coalesce(d.adjust, 0), d.duration, d.probed_mtime, d.thumbnail_at,
                    d.sync_status, d.sync_offset, d.sync_rate, d.confidence, d.song_id, d.sync_message, d.synced_mtime, d.synced_at,
                    v.title, v.artist, v.album, d.manual_offset, d.manual_rate, coalesce(d.loops, 0), d.linked_song, d.only_year, d.only_album, v.has_medium
             FROM videos v LEFT JOIN video_details d ON d.path = v.path ORDER BY v.path",
        )?
        .query_map([], |row| {
            let status: Option<String> = row.get(8)?;
            let (sync_offset, sync_rate): (Option<f64>, Option<f64>) = (row.get(9)?, row.get(10)?);
            let (manual_offset, manual_rate): (Option<f64>, Option<f64>) = (row.get(19)?, row.get(20)?);
            // What the player applies: videoTime = offset + adjust + audioTime × rate
            let (source, offset, rate) = match (manual_offset, status.as_deref()) {
                (Some(offset), _) => ("manual", offset, manual_rate.unwrap_or(1.0)),
                (None, Some("ok")) => ("auto", sync_offset.unwrap_or(0.0), sync_rate.unwrap_or(1.0)),
                _ => ("none", 0.0, 1.0),
            };
            let path: String = row.get(0)?;
            let sync = match status {
                None => Value::Null,
                Some(status) => json!({
                    "status": status, "offset": sync_offset, "rate": sync_rate,
                    "confidence": row.get::<_, Option<f64>>(11)?, "songId": row.get::<_, Option<String>>(12)?,
                    "message": row.get::<_, Option<String>>(13)?, "mtime": row.get::<_, Option<i64>>(14)?,
                    "analyzedAt": row.get::<_, Option<i64>>(15)?,
                }),
            };
            Ok(json!({
                "songs": songs.get(&path).map_or(&[][..], Vec::as_slice), "path": path,
                "title": row.get::<_, String>(16)?, "artist": row.get::<_, Option<String>>(17)?, "album": row.get::<_, Option<String>>(18)?,
                "source": source, "offset": offset, "rate": rate, "loop": row.get::<_, bool>(21)?,
                "linkedSong": row.get::<_, Option<String>>(22)?, "onlyYear": row.get::<_, Option<i64>>(23)?,
                "onlyAlbum": row.get::<_, Option<String>>(24)?, "size": row.get::<_, i64>(1)?, "mtime": row.get::<_, i64>(2)?,
                "hasLite": row.get::<_, bool>(3)?, "hasMedium": row.get::<_, bool>(25)?, "adjust": row.get::<_, f64>(4)?,
                "duration": row.get::<_, Option<f64>>(5)?, "probedMtime": row.get::<_, Option<i64>>(6)?,
                "thumbnail": row.get::<_, Option<i64>>(7)?, "sync": sync,
            }))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(json!({ "matching": matching.as_deref().unwrap_or("exact"), "videos": videos }))
}

/// `matching` is the rule for the whole library; `items` hold the parts to save of each video:
/// - `adjust`, `probe`, `sync`: small correction, duration and automatic sync
/// - `manual`: `{ offset, rate }`, used instead of the automatic sync, or null to go back to it
/// - `loop`: whether the video repeats when it is shorter than the song
/// - `song`: the only song it is for, or null to match it by name
/// - `limits`: null to forget the year and album that came from old file names
///
/// Videos that are no longer in the library are ignored.
pub fn update(conn: &mut Connection, body: &Value) -> Outcome {
    let tx = conn.transaction()?;
    let mut relink = body["matching"].is_string();
    if let Some(matching) = body["matching"].as_str() {
        if !["exact", "flexible"].contains(&matching) {
            return reject(StatusCode::BAD_REQUEST, "invalid_video");
        }
        tx.execute(
            "INSERT INTO server_settings (key, value) VALUES ('video_matching', ?1)
             ON CONFLICT DO UPDATE SET value = excluded.value",
            [matching],
        )?;
    }
    for item in body["items"].as_array().into_iter().flatten() {
        let path = item["path"].as_str().unwrap_or_default();
        let inserted = "INSERT INTO video_details (path) SELECT path FROM videos WHERE path = ?1 ON CONFLICT DO NOTHING";
        tx.execute(inserted, [path])?;
        if !item["adjust"].is_null() {
            let Some(adjust) = item["adjust"].as_f64().filter(|adjust| adjust.abs() <= MAX_ADJUST) else {
                return reject(StatusCode::BAD_REQUEST, "invalid_video");
            };
            tx.execute("UPDATE video_details SET adjust = ?2 WHERE path = ?1", params![path, adjust])?;
        }
        if let Some(manual) = item.get("manual") {
            let (offset, rate) = (manual["offset"].as_f64(), manual["rate"].as_f64());
            let is_valid =
                offset.is_some_and(|offset| offset.abs() <= MAX_ADJUST) && rate.is_some_and(|rate| rate > 0.0 && rate <= 10.0);
            if !manual.is_null() && !is_valid {
                return reject(StatusCode::BAD_REQUEST, "invalid_video");
            }
            // The new delay is the whole delay: an earlier small correction is part of it
            tx.execute(
                "UPDATE video_details SET manual_offset = ?2, manual_rate = ?3, adjust = 0 WHERE path = ?1",
                params![path, offset, rate],
            )?;
        }
        if let Some(loops) = item["loop"].as_bool() {
            tx.execute("UPDATE video_details SET loops = ?2 WHERE path = ?1", params![path, loops])?;
        }
        if item.get("limits").is_some_and(Value::is_null) {
            tx.execute("UPDATE video_details SET only_year = NULL, only_album = NULL WHERE path = ?1", [path])?;
            relink = true;
        }
        if let Some(song) = item.get("song") {
            let exists = |id: &str| tx.query_row("SELECT 1 FROM songs WHERE id = ?1", [id], |_| Ok(())).optional();
            if !song.is_null() && !matches!(song.as_str().map(exists).transpose()?, Some(Some(()))) {
                return reject(StatusCode::BAD_REQUEST, "invalid_song");
            }
            // A song has one video, and the automatic sync was measured with the previous song
            tx.execute(
                "UPDATE video_details SET linked_song = NULL WHERE linked_song = ?1 AND path <> ?2",
                params![song.as_str(), path],
            )?;
            tx.execute(
                "UPDATE video_details SET sync_status = NULL, sync_offset = NULL, sync_rate = NULL, confidence = NULL, song_id = NULL,
                    sync_message = NULL, synced_mtime = NULL, synced_at = NULL
                 WHERE path = ?1 AND ?2 IS NOT NULL AND song_id IS NOT ?2",
                params![path, song.as_str()],
            )?;
            tx.execute("UPDATE video_details SET linked_song = ?2 WHERE path = ?1", params![path, song.as_str()])?;
            relink = true;
        }
        let probe = &item["probe"];
        if probe.is_object() {
            tx.execute(
                "UPDATE video_details SET duration = ?2, probed_mtime = ?3 WHERE path = ?1",
                params![path, probe["duration"].as_f64(), probe["mtime"].as_i64()],
            )?;
        }
        let sync = &item["sync"];
        if sync.is_object() {
            let status = sync["status"].as_str().filter(|status| STATUSES.contains(status));
            let rate = sync["rate"].as_f64();
            let aligned = sync["offset"].is_number() && rate.is_some_and(|rate| rate > 0.0 && rate <= 10.0);
            if status.is_none() || status == Some("ok") && !aligned {
                return reject(StatusCode::BAD_REQUEST, "invalid_video");
            }
            tx.execute(
                "UPDATE video_details SET sync_status = ?2, sync_offset = ?3, sync_rate = ?4, confidence = ?5, song_id = ?6,
                    sync_message = ?7, synced_mtime = ?8, synced_at = ?9 WHERE path = ?1",
                params![
                    path,
                    status,
                    sync["offset"].as_f64(),
                    rate,
                    sync["confidence"].as_f64(),
                    sync["songId"].as_str(),
                    sync["message"].as_str(),
                    sync["mtime"].as_i64(),
                    now_ms()
                ],
            )?;
        }
    }
    if relink {
        matching::link(&tx)?;
    }
    tx.commit()?;
    Ok(Ok(json!({})))
}

pub fn save_thumbnail(conn: &Connection, path: &str, data: &[u8]) -> Outcome {
    if image_type(data) != Some("image/jpeg") || data.len() > MAX_THUMBNAIL {
        return reject(StatusCode::BAD_REQUEST, "invalid_image");
    }
    let saved = conn.execute(
        "INSERT INTO video_details (path, thumbnail, thumbnail_at) SELECT path, ?2, ?3 FROM videos WHERE path = ?1
         ON CONFLICT DO UPDATE SET thumbnail = excluded.thumbnail, thumbnail_at = excluded.thumbnail_at",
        params![path, data, now_ms()],
    )?;
    if saved == 0 { reject(StatusCode::NOT_FOUND, "video_not_found") } else { Ok(Ok(json!({}))) }
}

pub fn thumbnail(conn: &Connection, path: &str) -> Result<Option<Vec<u8>>> {
    let sql = "SELECT thumbnail FROM video_details WHERE path = ?1 AND thumbnail IS NOT NULL";
    Ok(conn.query_row(sql, [path], |row| row.get(0)).optional()?)
}
