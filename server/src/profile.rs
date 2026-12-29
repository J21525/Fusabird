//! What each user customizes: alias, picture, banner, settings.

use anyhow::Result;
use axum::http::StatusCode;
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, params};
use serde_json::{Map, Value, json};

use crate::{
    admin::{Outcome, reject},
    auth::User,
    db::now_ms,
};

const MAX_ALIAS: usize = 24;
const MAX_BIO: usize = 120;
const MAX_ID: usize = 200;
const MAX_PHOTO: usize = 200_000;
const MAX_SETTINGS: usize = 32_000;
pub const MAX_IMAGE: usize = 4 * 1024 * 1024;

fn parsed(text: Option<String>) -> Value {
    text.and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default()
}

pub fn read(conn: &Connection, user: &User) -> Result<Value> {
    let stored = conn
        .query_row(
            "SELECT alias, avatar_id, photo, bio, color, banner, settings, audio FROM profiles WHERE user_id = ?1",
            [&user.id],
            |row| {
                let avatar: Option<String> = row.get(1)?;
                // A row created by saving only the settings has no profile yet.
                let profile = avatar.map(|avatar| -> Result<Value, r2d2_sqlite::rusqlite::Error> {
                    Ok(json!({
                        "alias": row.get::<_, String>(0)?, "avatarId": avatar, "photo": row.get::<_, Option<String>>(2)?,
                        "bio": row.get::<_, String>(3)?, "color": row.get::<_, Option<String>>(4)?,
                        "banner": row.get::<_, Option<String>>(5)?,
                    }))
                });
                Ok((profile.transpose()?, parsed(row.get(6)?), parsed(row.get(7)?)))
            },
        )
        .optional()?;
    let (profile, settings, audio) = stored.unwrap_or_default();
    let images = conn
        .prepare("SELECT kind, updated_at FROM user_images WHERE user_id = ?1")?
        .query_map([&user.id], |row| Ok((row.get(0)?, json!(row.get::<_, i64>(1)?))))?
        .collect::<Result<Map<String, Value>, _>>()?;
    Ok(json!({
        "username": user.username, "isAdmin": user.is_admin, "isGuest": user.is_guest(),
        "profile": profile, "settings": settings, "audio": audio, "images": images,
    }))
}

fn valid_text(value: &Value, max: usize) -> Option<&str> {
    value.as_str().map(str::trim).filter(|text| text.chars().count() <= max && !text.chars().any(char::is_control))
}

fn valid_photo(photo: &str) -> bool {
    photo.len() <= MAX_PHOTO
        && photo.strip_prefix("data:image/jpeg;base64,").is_some_and(|data| {
            !data.is_empty() && data.bytes().all(|byte| byte.is_ascii_alphanumeric() || b"+/=".contains(&byte))
        })
}

fn valid_color(color: &str) -> bool {
    color.len() == 7 && color.starts_with('#') && color[1..].bytes().all(|byte| byte.is_ascii_hexdigit())
}

/// `null` or absent is `Some(None)`; a value that fails the check is `None`.
fn optional(value: &Value, max: usize, check: impl Fn(&str) -> bool) -> Option<Option<&str>> {
    if value.is_null() {
        return Some(None);
    }
    value.as_str().filter(|text| text.len() <= max && check(text)).map(Some)
}

/// Saves the parts present in `body`: `profile`, `settings` and `audio`.
pub fn update(conn: &mut Connection, user: &User, body: &Value) -> Outcome {
    let tx = conn.transaction()?;
    tx.execute("INSERT INTO profiles (user_id) VALUES (?1) ON CONFLICT DO NOTHING", [&user.id])?;

    let profile = &body["profile"];
    if profile.is_object() {
        let printable = |text: &str| !text.chars().any(char::is_control);
        let fields = (
            valid_text(&profile["alias"], MAX_ALIAS),
            valid_text(&profile["avatarId"], MAX_ID).filter(|id| !id.is_empty()),
            optional(&profile["photo"], MAX_PHOTO, valid_photo),
            valid_text(&profile["bio"], MAX_BIO),
            optional(&profile["color"], 7, valid_color),
            optional(&profile["banner"], MAX_ID, printable),
        );
        let (Some(alias), Some(avatar), Some(photo), Some(bio), Some(color), Some(banner)) = fields else {
            return reject(StatusCode::BAD_REQUEST, "invalid_profile");
        };
        tx.execute(
            "UPDATE profiles SET alias = ?2, avatar_id = ?3, photo = ?4, bio = ?5, color = ?6, banner = ?7 WHERE user_id = ?1",
            params![user.id, alias, avatar, photo, bio, color, banner],
        )?;
    }
    for (name, sql) in [
        ("settings", "UPDATE profiles SET settings = ?2 WHERE user_id = ?1"),
        ("audio", "UPDATE profiles SET audio = ?2 WHERE user_id = ?1"),
    ] {
        if body[name].is_object() {
            let text = body[name].to_string();
            if text.len() > MAX_SETTINGS {
                return reject(StatusCode::PAYLOAD_TOO_LARGE, "too_large");
            }
            tx.execute(sql, params![user.id, text])?;
        }
    }
    tx.commit()?;
    Ok(Ok(json!({})))
}

/// The type comes from the content, never from what the client says.
pub fn image_type(data: &[u8]) -> Option<&'static str> {
    match data {
        [0xff, 0xd8, 0xff, ..] => Some("image/jpeg"),
        [0x89, b'P', b'N', b'G', ..] => Some("image/png"),
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => Some("image/webp"),
        _ => None,
    }
}

fn is_kind(kind: &str) -> bool {
    ["banner", "wallpaper"].contains(&kind)
}

pub fn save_image(conn: &Connection, user: &User, kind: &str, data: &[u8]) -> Outcome {
    let Some(content_type) = image_type(data).filter(|_| is_kind(kind)) else {
        return reject(StatusCode::BAD_REQUEST, "invalid_image");
    };
    let version = now_ms();
    conn.execute(
        "INSERT INTO user_images (user_id, kind, content_type, data, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT DO UPDATE SET content_type = excluded.content_type, data = excluded.data, updated_at = excluded.updated_at",
        params![user.id, kind, content_type, data, version],
    )?;
    Ok(Ok(json!({ "version": version })))
}

pub fn delete_image(conn: &Connection, user: &User, kind: &str) -> Outcome {
    conn.execute("DELETE FROM user_images WHERE user_id = ?1 AND kind = ?2", [&user.id, kind])?;
    Ok(Ok(json!({})))
}

pub fn image(conn: &Connection, user: &User, kind: &str) -> Result<Option<(String, Vec<u8>)>> {
    let sql = "SELECT content_type, data FROM user_images WHERE user_id = ?1 AND kind = ?2";
    Ok(conn.query_row(sql, [&user.id, kind], |row| Ok((row.get(0)?, row.get(1)?))).optional()?)
}
