//! User management and library status, for administrators.

use anyhow::Result;
use axum::http::StatusCode;
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, params};
use serde_json::{Value, json};

use crate::{auth, library, playlists, scan};

const MAX_USERNAME: usize = 64;
const MAX_PASSWORD: usize = 256;

/// A request that can't be carried out, with a code the client turns into a message.
#[derive(Debug, PartialEq)]
pub struct Rejection(pub StatusCode, pub &'static str);

pub type Outcome = Result<Result<Value, Rejection>>;

pub fn reject(status: StatusCode, code: &'static str) -> Outcome {
    Ok(Err(Rejection(status, code)))
}

pub fn valid_password(password: &str) -> bool {
    (auth::MIN_PASSWORD..=MAX_PASSWORD).contains(&password.chars().count())
}

pub fn list_users(conn: &Connection) -> Result<Value> {
    let users = conn
        .prepare(
            "SELECT u.id, u.username, u.is_admin, u.password_hash LIKE '$argon2%', u.created_at, coalesce(p.alias, ''),
                    coalesce(sum(a.play_count), 0), max(a.last_played)
             FROM users u LEFT JOIN profiles p ON p.user_id = u.id
             LEFT JOIN annotations a ON a.user_id = u.id AND a.item_type = 'song'
             GROUP BY u.id ORDER BY u.username COLLATE NOCASE",
        )?
        .query_map([], |row| {
            Ok(json!({
                "id": row.get::<_, String>(0)?, "username": row.get::<_, String>(1)?, "isAdmin": row.get::<_, bool>(2)?,
                "hasPassword": row.get::<_, bool>(3)?, "createdAt": row.get::<_, i64>(4)?, "alias": row.get::<_, String>(5)?, "plays": row.get::<_, i64>(6)?,
                "lastPlayed": row.get::<_, Option<i64>>(7)?,
            }))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    with_permissions(conn, users).map(Value::Array)
}

fn with_permissions(conn: &Connection, mut users: Vec<Value>) -> Result<Vec<Value>> {
    for listed in &mut users {
        let text = |name: &str| listed[name].as_str().unwrap_or_default().to_owned();
        let user = auth::User { id: text("id"), username: text("username"), is_admin: listed["isAdmin"] == true };
        listed["permissions"] = playlists::permissions(conn, &user)?;
    }
    Ok(users)
}

pub fn find_user(conn: &Connection, id: &str) -> Result<Option<auth::User>> {
    let sql = "SELECT id, username, is_admin FROM users WHERE id = ?1";
    let user = |row: &r2d2_sqlite::rusqlite::Row| Ok(auth::User { id: row.get(0)?, username: row.get(1)?, is_admin: row.get(2)? });
    Ok(conn.query_row(sql, [id], user).optional()?)
}

pub fn create_user(conn: &Connection, body: &Value) -> Outcome {
    let username = body["username"].as_str().unwrap_or_default().trim();
    let password = body["password"].as_str().unwrap_or_default();
    if username.is_empty() || username.chars().count() > MAX_USERNAME || username.chars().any(char::is_control) {
        return reject(StatusCode::BAD_REQUEST, "invalid_username");
    }
    if !valid_password(password) {
        return reject(StatusCode::BAD_REQUEST, "invalid_password");
    }
    if !auth::create_user(conn, username, password, body["isAdmin"].as_bool().unwrap_or(false))? {
        return reject(StatusCode::CONFLICT, "username_taken");
    }
    Ok(Ok(json!({})))
}

/// `token` is the session making the request, which stays open when administrators change their own password.
pub fn update_user(conn: &mut Connection, actor: &auth::User, token: &str, id: &str, body: &Value) -> Outcome {
    let found = conn.query_row("SELECT username FROM users WHERE id = ?1", [id], |row| row.get::<_, String>(0)).optional()?;
    let Some(username) = found else { return reject(StatusCode::NOT_FOUND, "user_not_found") };
    let password = body["password"].as_str();
    if password.is_some_and(|password| !valid_password(password)) {
        return reject(StatusCode::BAD_REQUEST, "invalid_password");
    }
    if let Some(is_admin) = body["isAdmin"].as_bool() {
        if id == actor.id {
            return reject(StatusCode::CONFLICT, "own_account");
        }
        // The condition is part of the statement, so two administrators can't demote each other at the same time.
        let changed = conn.execute(
            "UPDATE users SET is_admin = ?2 WHERE id = ?1 AND (?2 OR EXISTS (SELECT 1 FROM users WHERE is_admin AND id <> ?1))",
            params![id, is_admin],
        )?;
        if changed == 0 {
            return reject(StatusCode::CONFLICT, "last_admin");
        }
    }
    playlists::set_permissions(conn, id, &body["permissions"])?;
    if let Some(password) = password {
        auth::change_password(conn, &username, password, Some(token))?;
    }
    Ok(Ok(json!({})))
}

/// Their plays, favorites, playlists and sessions go with them (`ON DELETE CASCADE`).
pub fn delete_user(conn: &Connection, actor: &auth::User, id: &str) -> Outcome {
    if id == actor.id {
        return reject(StatusCode::CONFLICT, "own_account");
    }
    let deleted =
        conn.execute("DELETE FROM users WHERE id = ?1 AND EXISTS (SELECT 1 FROM users WHERE is_admin AND id <> ?1)", [id])?;
    if deleted == 0 {
        return reject(StatusCode::NOT_FOUND, "user_not_found");
    }
    Ok(Ok(json!({})))
}

/// Language of the sign-in screen. Without one, it is the language of each browser.
pub fn sign_in_options(conn: &Connection) -> Result<Value> {
    let language: Option<String> =
        conn.query_row("SELECT value FROM server_settings WHERE key = 'language'", [], |row| row.get(0)).optional()?;
    Ok(json!({ "language": language }))
}

pub fn update_sign_in(conn: &Connection, body: &Value) -> Outcome {
    match &body["language"] {
        Value::Null => {
            conn.execute("DELETE FROM server_settings WHERE key = 'language'", [])?;
        }
        // The client knows which languages exist and ignores the others
        Value::String(code)
            if (2..=20).contains(&code.len()) && code.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-') =>
        {
            conn.execute(
                "INSERT INTO server_settings (key, value) VALUES ('language', ?1)
                 ON CONFLICT DO UPDATE SET value = excluded.value",
                [code],
            )?;
        }
        _ => return reject(StatusCode::BAD_REQUEST, "invalid_language"),
    }
    Ok(Ok(sign_in_options(conn)?))
}

pub fn library_status(conn: &Connection) -> Result<Value> {
    let counts = conn.query_row(
        "SELECT (SELECT count(*) FROM songs WHERE missing = 0), (SELECT count(*) FROM songs WHERE missing = 1),
                (SELECT count(*) FROM albums WHERE song_count > 0), (SELECT count(*) FROM videos)",
        [],
        |row| {
            Ok(json!({
                "songs": row.get::<_, i64>(0)?, "missing": row.get::<_, i64>(1)?,
                "albums": row.get::<_, i64>(2)?, "videos": row.get::<_, i64>(3)?,
            }))
        },
    )?;
    let last = scan::last().map(|last| {
        let mut value = json!({ "finishedAt": last.finished_at, "seconds": last.elapsed.as_secs_f64() });
        match last.report {
            None => value["error"] = json!(true),
            Some(report) => {
                value["added"] = json!(report.added);
                value["updated"] = json!(report.updated);
                value["moved"] = json!(report.moved);
                value["missing"] = json!(report.missing);
                value["failed"] = json!(report.failed);
                value["failedFiles"] = json!(report.failed_files);
                value["ignoredVideos"] = json!(report.ignored_videos);
            }
        }
        value
    });
    Ok(json!({ "scanning": scan::is_running(), "counts": counts, "lastScan": last }))
}

/// Totals and rankings of the whole library, with the same figures for every administrator.
pub fn library_totals(conn: &Connection) -> Result<Value> {
    const TOP: usize = 10;
    let mut totals = conn.query_row(
        "SELECT count(*), coalesce(sum(song_count), 0), CAST(coalesce(sum(duration), 0) / 60 AS INTEGER),
                count(DISTINCT artist_id), min(nullif(year, 0)), max(nullif(year, 0))
         FROM albums WHERE song_count > 0",
        [],
        |row| {
            Ok(json!({
                "albums": row.get::<_, i64>(0)?, "songs": row.get::<_, i64>(1)?, "minutes": row.get::<_, i64>(2)?,
                "artists": row.get::<_, i64>(3)?, "oldestYear": row.get::<_, Option<i64>>(4)?,
                "newestYear": row.get::<_, Option<i64>>(5)?,
            }))
        },
    )?;
    let genres = library::rows(
        conn,
        "SELECT g.genre AS name, count(*) AS songs FROM song_genres g JOIN songs s ON s.id = g.song_id
         WHERE s.missing = 0 GROUP BY g.genre ORDER BY songs DESC, name",
        &[],
    )?;
    totals["genres"] = json!(genres.len());
    totals["topGenres"] = genres.into_iter().take(TOP).collect();
    totals["topArtists"] = Value::Array(library::rows(
        conn,
        "SELECT r.id, r.name, sum(b.song_count) AS songs, count(*) AS albums FROM albums b JOIN artists r ON r.id = b.artist_id
         WHERE b.song_count > 0 GROUP BY r.id ORDER BY songs DESC, r.name COLLATE NOCASE LIMIT ?1",
        &[&TOP],
    )?);
    totals["decades"] = Value::Array(library::rows(
        conn,
        "SELECT year / 10 * 10 AS decade, sum(song_count) AS songs FROM albums
         WHERE song_count > 0 AND year > 0 GROUP BY decade ORDER BY decade",
        &[],
    )?);
    Ok(totals)
}
