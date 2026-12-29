//! Video catalog with everything administrators prepare for it: matching, sync, manual adjustments and thumbnails.

use anyhow::Result;
use axum::http::StatusCode;
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, params};
use serde_json::{Value, json};

use crate::{
    admin::{Outcome, reject},
    db::now_ms,
    profile::image_type,
};

const STATUSES: &[&str] = &["ok", "low", "no-song", "failed", "manual"];
const MAX_ADJUST: f64 = 3600.0;
const MAX_THUMBNAIL: usize = 1024 * 1024;

pub fn list(conn: &Connection) -> Result<Value> {
    let matching: Option<String> =
        conn.query_row("SELECT value FROM server_settings WHERE key = 'video_matching'", [], |row| row.get(0)).optional()?;
    let videos = conn
        .prepare(
            "SELECT v.path, v.size, v.mtime, v.has_lite, coalesce(d.adjust, 0), d.duration, d.probed_mtime, d.thumbnail_at,
                    d.sync_status, d.sync_offset, d.sync_rate, d.confidence, d.song_id, d.sync_message, d.synced_mtime, d.synced_at
             FROM videos v LEFT JOIN video_details d ON d.path = v.path ORDER BY v.path",
        )?
        .query_map([], |row| {
            let status: Option<String> = row.get(8)?;
            let sync = match status {
                None => Value::Null,
                Some(status) => json!({
                    "status": status, "offset": row.get::<_, Option<f64>>(9)?, "rate": row.get::<_, Option<f64>>(10)?,
                    "confidence": row.get::<_, Option<f64>>(11)?, "songId": row.get::<_, Option<String>>(12)?,
                    "message": row.get::<_, Option<String>>(13)?, "mtime": row.get::<_, Option<i64>>(14)?,
                    "analyzedAt": row.get::<_, Option<i64>>(15)?,
                }),
            };
            Ok(json!({
                "path": row.get::<_, String>(0)?, "size": row.get::<_, i64>(1)?, "mtime": row.get::<_, i64>(2)?,
                "hasLite": row.get::<_, bool>(3)?, "adjust": row.get::<_, f64>(4)?,
                "duration": row.get::<_, Option<f64>>(5)?, "probedMtime": row.get::<_, Option<i64>>(6)?,
                "thumbnail": row.get::<_, Option<i64>>(7)?, "sync": sync,
            }))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(json!({ "matching": matching.as_deref().unwrap_or("exact"), "videos": videos }))
}

/// `matching` is the rule for the whole library; `items` hold the parts to save of each video: `adjust`, `probe`, `sync`.
/// Videos that are no longer in the library are ignored.
pub fn update(conn: &mut Connection, body: &Value) -> Outcome {
    let tx = conn.transaction()?;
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
