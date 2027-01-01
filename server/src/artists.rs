//! Profiles of the artists: biography, links, images and other names. Everyone reads them, administrators change them.

use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

use anyhow::Result;
use axum::http::StatusCode;
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, params};
use serde_json::{Value, json};

use crate::{
    admin::{Outcome, reject},
    playlists::Cover,
    profile, scan,
};

const MAX_BIO: usize = 10_000;
const MAX_TEXT: usize = 300;
const MAX_LINKS: usize = 20;
const MAX_ALIASES: usize = 20;
const MAX_GALLERY: i64 = 40;
const MAX_FOLDER_IMAGES: usize = 60;
const KINDS: [&str; 4] = ["photo", "banner", "logo", "gallery"];

/* Images */

/// The folder of an artist, in a library organized as Artist/Album/song.
fn folder(conn: &Connection, music_dir: &Path, id: &str) -> Result<Option<PathBuf>> {
    let songs: Vec<String> = conn
        .prepare_cached(
            "SELECT min(s.path) FROM albums b JOIN songs s ON s.album_id = b.id AND s.missing = 0 WHERE b.artist_id = ?1 GROUP BY b.id",
        )?
        .query_map([id], |row| row.get(0))?
        .collect::<Result<_, _>>()?;
    Ok(songs.iter().find_map(|song| {
        let dir = music_dir.join(song).parent()?.parent()?.to_path_buf();
        (dir.starts_with(music_dir) && dir != music_dir).then_some(dir)
    }))
}

/// Images of the folder of an artist, as `(kind, path)`.
fn folder_images(dir: &Path) -> Vec<(&'static str, PathBuf)> {
    let mut found = Vec::new();
    for (kind, names) in [("photo", &["artist"][..]), ("banner", &["banner", "fanart"]), ("logo", &["logo"])] {
        found.extend(scan::image_in(dir, names).map(|path| (kind, PathBuf::from(path))));
    }
    let mut gallery: Vec<PathBuf> = fs::read_dir(dir.join("gallery"))
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| scan::is_image(path))
        .collect();
    gallery.sort();
    found.extend(gallery.into_iter().take(MAX_FOLDER_IMAGES).map(|path| ("gallery", path)));
    found
}

/// Id to ask for an image of the folder. It changes when the file does.
fn folder_cover(id: &str, dir: &Path, path: &Path) -> Option<String> {
    let changed = fs::metadata(path).ok()?.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_secs();
    let name = path.strip_prefix(dir).ok()?.to_str()?.replace('\\', "/");
    Some(format!("if-{id}:{changed}:{name}"))
}

/// The image behind a cover id: `ar-` is the photo of an artist, `im-` an uploaded image and `if-` one of a folder.
/// `None` leaves the photo to the cover of an album.
pub fn image(conn: &Connection, music_dir: &Path, cover: &str) -> Result<Option<Cover>> {
    let uploaded = |sql: &str, key: &str| {
        conn.query_row(sql, [key], |row| Ok(Cover::Image(row.get(0)?, row.get(1)?))).optional()
    };
    let (kind, key) = cover.split_once('-').unwrap_or_default();
    match kind {
        "im" => Ok(uploaded("SELECT content_type, data FROM artist_images WHERE id = ?1", key)?),
        "if" => {
            let mut parts = key.splitn(3, ':');
            let (Some(id), _, Some(name)) = (parts.next(), parts.next(), parts.next()) else { return Ok(None) };
            let Some(dir) = folder(conn, music_dir, id)? else { return Ok(None) };
            // Only the files of the list, so the name can't lead anywhere else
            let found = folder_images(&dir).into_iter().find(|(_, path)| *path == dir.join(name));
            Ok(found.map(|(kind, path)| if kind == "logo" { Cover::File(path) } else { Cover::Albums(vec![path]) }))
        }
        _ => {
            let id = key.split_once('_').map_or(key, |(id, _)| id);
            let sql = "SELECT content_type, data FROM artist_images WHERE artist_id = ?1 AND kind = 'photo' ORDER BY id DESC LIMIT 1";
            if let Some(image) = uploaded(sql, id)? {
                return Ok(Some(image));
            }
            let dir = folder(conn, music_dir, id)?;
            Ok(dir.and_then(|dir| scan::image_in(&dir, &["artist"])).map(|path| Cover::Albums(vec![path.into()])))
        }
    }
}

fn exists(conn: &Connection, id: &str) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS (SELECT 1 FROM artists WHERE id = ?1)", [id], |row| row.get(0))?)
}

pub fn save_image(conn: &mut Connection, id: &str, kind: &str, credit: &str, data: &[u8]) -> Outcome {
    let Some(content_type) = profile::image_type(data).filter(|_| KINDS.contains(&kind) && credit.chars().count() <= MAX_TEXT)
    else {
        return reject(StatusCode::BAD_REQUEST, "invalid_image");
    };
    if !exists(conn, id)? {
        return reject(StatusCode::NOT_FOUND, "artist_not_found");
    }
    let tx = conn.transaction()?;
    if kind != "gallery" {
        tx.execute("DELETE FROM artist_images WHERE artist_id = ?1 AND kind = ?2", [id, kind])?;
    }
    let sql = "SELECT count(*) FROM artist_images WHERE artist_id = ?1 AND kind = ?2";
    if tx.query_row(sql, [id, kind], |row| row.get::<_, i64>(0))? >= MAX_GALLERY {
        return reject(StatusCode::CONFLICT, "gallery_full");
    }
    tx.execute(
        "INSERT INTO artist_images (artist_id, kind, content_type, data, credit) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![id, kind, content_type, data, credit.trim()],
    )?;
    tx.commit()?;
    Ok(Ok(json!({})))
}

pub fn delete_image(conn: &Connection, image: i64) -> Outcome {
    conn.execute("DELETE FROM artist_images WHERE id = ?1", [image])?;
    Ok(Ok(json!({})))
}

/* Profile */

/// Looking for information on the Internet is off until an administrator turns it on. The browser of the administrator
/// does it, never the server.
pub fn lookup(conn: &Connection) -> Result<bool> {
    let saved: Option<String> =
        conn.query_row("SELECT value FROM server_settings WHERE key = 'artist_lookup'", [], |row| row.get(0)).optional()?;
    Ok(saved.as_deref() == Some("true"))
}

pub fn set_lookup(conn: &Connection, body: &Value) -> Outcome {
    let Some(lookup) = body["lookup"].as_bool() else { return reject(StatusCode::BAD_REQUEST, "invalid_artist") };
    conn.execute(
        "INSERT INTO server_settings (key, value) VALUES ('artist_lookup', ?1) ON CONFLICT DO UPDATE SET value = excluded.value",
        [lookup.to_string()],
    )?;
    Ok(Ok(json!({ "lookup": lookup })))
}

pub fn read(conn: &Connection, music_dir: &Path, id: &str) -> Outcome {
    if !exists(conn, id)? {
        return reject(StatusCode::NOT_FOUND, "artist_not_found");
    }
    let mut found = conn
        .query_row(
            "SELECT bio, bio_source, bio_credit, links, musicbrainz_id FROM artist_profiles WHERE artist_id = ?1",
            [id],
            |row| {
                let links: String = row.get(3)?;
                Ok(json!({
                    "bio": row.get::<_, String>(0)?, "bioSource": row.get::<_, String>(1)?, "bioCredit": row.get::<_, String>(2)?,
                    "links": serde_json::from_str::<Value>(&links).unwrap_or_else(|_| json!([])),
                    "musicBrainzId": row.get::<_, String>(4)?,
                }))
            },
        )
        .optional()?
        .unwrap_or_else(|| json!({ "bio": "", "bioSource": "", "bioCredit": "", "links": [], "musicBrainzId": "" }));

    let mut images: HashMap<String, Vec<Value>> = HashMap::new();
    let mut query = conn.prepare("SELECT id, kind, credit FROM artist_images WHERE artist_id = ?1 ORDER BY id")?;
    let uploaded = query.query_map([id], |row| {
        let image: i64 = row.get(0)?;
        Ok((row.get::<_, String>(1)?, json!({ "id": image, "cover": format!("im-{image}"), "credit": row.get::<_, String>(2)? })))
    })?;
    for image in uploaded {
        let (kind, image) = image?;
        images.entry(kind).or_default().push(image);
    }
    // After the uploaded ones, which have preference
    if let Some(dir) = folder(conn, music_dir, id)? {
        for (kind, path) in folder_images(&dir) {
            if let Some(cover) = folder_cover(id, &dir, &path) {
                images.entry(kind.into()).or_default().push(json!({ "id": null, "cover": cover, "credit": "" }));
            }
        }
    }
    for kind in ["photo", "banner", "logo"] {
        found[kind] = images.get(kind).and_then(|list| list.first()).cloned().unwrap_or_default();
    }
    found["gallery"] = images.remove("gallery").unwrap_or_default().into();
    found["aliases"] = conn
        .prepare("SELECT name FROM artist_aliases WHERE artist_id = ?1 ORDER BY name COLLATE NOCASE")?
        .query_map([id], |row| row.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?
        .into();
    Ok(Ok(found))
}

fn is_address(text: &str) -> bool {
    (text.starts_with("https://") || text.starts_with("http://")) && text.len() <= 2000 && !text.contains(char::is_whitespace)
}

/// Changes what is present in `body`: `bio`, `bioSource`, `bioCredit`, `links`, `musicBrainzId` and `aliases`.
pub fn update(conn: &mut Connection, id: &str, body: &Value) -> Outcome {
    if !exists(conn, id)? {
        return reject(StatusCode::NOT_FOUND, "artist_not_found");
    }
    let tx = conn.transaction()?;
    tx.execute("INSERT OR IGNORE INTO artist_profiles (artist_id) VALUES (?1)", [id])?;
    for (name, column, most) in [
        ("bio", "bio", MAX_BIO),
        ("bioSource", "bio_source", 2000),
        ("bioCredit", "bio_credit", MAX_TEXT),
        ("musicBrainzId", "musicbrainz_id", 36),
    ] {
        let Some(text) = body[name].as_str().map(str::trim) else { continue };
        let is_valid = match name {
            _ if text.is_empty() => true,
            "bioSource" => is_address(text),
            "musicBrainzId" => text.len() == 36 && text.bytes().all(|byte| byte.is_ascii_hexdigit() || byte == b'-'),
            _ => text.chars().count() <= most,
        };
        if !is_valid {
            return reject(StatusCode::BAD_REQUEST, "invalid_artist");
        }
        tx.execute(&format!("UPDATE artist_profiles SET {column} = ?2 WHERE artist_id = ?1"), [id, text])?;
    }
    if let Some(links) = body["links"].as_array() {
        let mut kept = Vec::new();
        for link in links {
            let (label, url) = (link["label"].as_str().unwrap_or_default().trim(), link["url"].as_str().unwrap_or_default().trim());
            if label.is_empty() || label.chars().count() > 60 || !is_address(url) || kept.len() == MAX_LINKS {
                return reject(StatusCode::BAD_REQUEST, "invalid_link");
            }
            kept.push(json!({ "label": label, "url": url }));
        }
        tx.execute("UPDATE artist_profiles SET links = ?2 WHERE artist_id = ?1", [id, &Value::from(kept).to_string()])?;
    }
    if let Some(names) = body["aliases"].as_array() {
        let names: Vec<&str> = names.iter().filter_map(Value::as_str).map(str::trim).filter(|name| !name.is_empty()).collect();
        let is_joined: bool =
            tx.query_row("SELECT EXISTS (SELECT 1 FROM artist_aliases WHERE alias_id = ?1)", [id], |row| row.get(0))?;
        let is_same = |name: &&str| scan::name_id(&[name]) == id;
        if is_joined || names.len() > MAX_ALIASES || names.iter().any(|name| name.chars().count() > MAX_TEXT || is_same(name)) {
            return reject(StatusCode::BAD_REQUEST, "invalid_alias");
        }
        set_aliases(&tx, id, &names)?;
    }
    tx.commit()?;
    Ok(Ok(json!({})))
}

fn set_aliases(conn: &Connection, id: &str, names: &[&str]) -> Result<()> {
    conn.execute("DELETE FROM artist_aliases WHERE artist_id = ?1", [id])?;
    for name in names {
        let alias = scan::name_id(&[name]);
        // The names of an artist that joins this one come with it
        conn.execute("UPDATE artist_aliases SET artist_id = ?2 WHERE artist_id = ?1", [&alias, id])?;
        conn.execute("INSERT OR REPLACE INTO artist_aliases (alias_id, name, artist_id) VALUES (?1, ?2, ?3)", [&alias, *name, id])?;
        conn.execute(
            "INSERT INTO annotations (user_id, item_type, item_id, play_count, last_played, starred_at)
             SELECT user_id, item_type, ?2, 0, NULL, starred_at FROM annotations
             WHERE item_type = 'artist' AND item_id = ?1 AND starred_at IS NOT NULL
             ON CONFLICT DO UPDATE SET starred_at = coalesce(starred_at, excluded.starred_at)",
            [&alias, id],
        )?;
    }
    relink(conn)?;
    conn.execute_batch(scan::SEARCH_ARTISTS)?;
    Ok(())
}

/// Gives every song and album the artist of its name, or the one that name belongs to. It also undoes a join.
fn relink(conn: &Connection) -> Result<()> {
    let aliases: HashMap<String, String> = conn
        .prepare("SELECT alias_id, artist_id FROM artist_aliases")?
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
        .collect::<Result<_, _>>()?;
    for table in ["songs", "albums"] {
        let names: Vec<(String, String)> = conn
            .prepare(&format!("SELECT DISTINCT artist, artist_id FROM {table}"))?
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<Result<_, _>>()?;
        for (name, current) in names {
            let own = scan::name_id(&[&name]);
            let wanted = aliases.get(&own).unwrap_or(&own);
            if *wanted != current {
                conn.execute("INSERT OR IGNORE INTO artists (id, name) VALUES (?1, ?2)", [wanted, &name])?;
                conn.execute(
                    &format!("UPDATE {table} SET artist_id = ?1 WHERE artist_id = ?2 AND artist = ?3"),
                    [wanted, &current, &name],
                )?;
            }
        }
    }
    Ok(())
}
