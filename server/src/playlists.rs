//! Playlists: who can see and change them, their limits and their covers. The Subsonic API and the web client use the
//! same functions, so no other app can get around the rules.

use std::{collections::HashMap, path::PathBuf};

use anyhow::Result;
use axum::http::StatusCode;
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, ToSql, params};
use serde_json::{Value, json};

use crate::{
    admin::{Outcome, Rejection, reject},
    auth::User,
    db::{now_ms, random_hex},
    library, profile, smart,
};

const MAX_NAME: usize = 200;
const MAX_COMMENT: usize = 1000;
/// Of one request. The limits of the administrator are apart.
const MAX_SONGS: usize = 20_000;
const MAX_LIMIT: u64 = 100_000;
const PAGE: i64 = 50;
const PREVIEW: usize = 6;
const SUGGESTIONS: usize = 8;
const SAME_ARTIST: usize = 3;

/// What an administrator can take away from a user.
pub const PERMISSIONS: [&str; 3] = ["createPlaylists", "sharePlaylists", "publishPlaylists"];

/// Condition for the playlists the user `?1` can open.
pub const VISIBLE: &str = "(p.user_id = ?1 OR p.public
    OR EXISTS (SELECT 1 FROM playlist_members m WHERE m.playlist_id = p.id AND m.user_id = ?1))";

/// Why something wasn't done: a rule, or a failure of the server.
pub enum Stop {
    Rejected(Rejection),
    Broken(anyhow::Error),
}

impl<E: std::error::Error + Send + Sync + 'static> From<E> for Stop {
    fn from(error: E) -> Self {
        Self::Broken(error.into())
    }
}

type Done<T> = Result<T, Stop>;

fn stop<T>(status: StatusCode, code: &'static str) -> Done<T> {
    Err(Stop::Rejected(Rejection(status, code)))
}

pub fn outcome(result: Done<Value>) -> Outcome {
    match result {
        Ok(value) => Ok(Ok(value)),
        Err(Stop::Rejected(rejection)) => Ok(Err(rejection)),
        Err(Stop::Broken(error)) => Err(error),
    }
}

/* Permissions and limits */

pub fn permissions(conn: &Connection, user: &User) -> Result<Value> {
    let denied: Vec<String> = conn
        .prepare_cached("SELECT permission FROM user_denials WHERE user_id = ?1")?
        .query_map([&user.id], |row| row.get(0))?
        .collect::<Result<_, _>>()?;
    let allowed = |name: &str| {
        // The guest account is shared by whoever opens the app
        user.is_admin || (!denied.iter().any(|item| item == name) && !(user.is_guest() && name != "createPlaylists"))
    };
    Ok(PERMISSIONS.iter().map(|name| ((*name).to_owned(), json!(allowed(name)))).collect())
}

/// Saves the permissions present in `changes`, such as `{ "sharePlaylists": false }`.
pub fn set_permissions(conn: &Connection, user_id: &str, changes: &Value) -> Result<()> {
    for name in PERMISSIONS {
        match changes[name].as_bool() {
            Some(true) => conn.execute("DELETE FROM user_denials WHERE user_id = ?1 AND permission = ?2", [user_id, name])?,
            Some(false) => conn.execute("INSERT OR IGNORE INTO user_denials VALUES (?1, ?2)", [user_id, name])?,
            None => 0,
        };
    }
    Ok(())
}

fn require(conn: &Connection, user: &User, name: &str) -> Done<()> {
    match permissions(conn, user) {
        Ok(allowed) if allowed[name] == true => Ok(()),
        Ok(_) => stop(StatusCode::FORBIDDEN, "not_allowed"),
        Err(error) => Err(Stop::Broken(error)),
    }
}

/// `{ "songs": 500, "playlists": null }`. Null is no limit. They don't apply to administrators.
pub fn limits(conn: &Connection) -> Result<Value> {
    let saved: Option<String> =
        conn.query_row("SELECT value FROM server_settings WHERE key = 'playlists'", [], |row| row.get(0)).optional()?;
    let saved: Value = saved.and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default();
    Ok(json!({ "songs": saved["songs"].as_u64(), "playlists": saved["playlists"].as_u64() }))
}

pub fn update_limits(conn: &Connection, changes: &Value) -> Outcome {
    let mut merged = limits(conn)?;
    for name in ["songs", "playlists"] {
        match &changes[name] {
            Value::Null if changes.get(name).is_none() => {}
            Value::Null => merged[name] = Value::Null,
            value if value.as_u64().is_some_and(|number| (1..=MAX_LIMIT).contains(&number)) => merged[name] = value.clone(),
            _ => return reject(StatusCode::BAD_REQUEST, "invalid_limit"),
        }
    }
    conn.execute(
        "INSERT INTO server_settings (key, value) VALUES ('playlists', ?1) ON CONFLICT DO UPDATE SET value = excluded.value",
        [merged.to_string()],
    )?;
    Ok(Ok(merged))
}

/// The limit is the one of the owner, whoever adds the songs. A playlist that is already over it can still get smaller.
fn check_size(conn: &Connection, owner_id: &str, before: usize, after: usize) -> Done<()> {
    let is_admin: bool = conn.query_row("SELECT is_admin FROM users WHERE id = ?1", [owner_id], |row| row.get(0))?;
    let limit = limits(conn).map_err(Stop::Broken)?["songs"].as_u64();
    if !is_admin && after > before && limit.is_some_and(|limit| after as u64 > limit) {
        return stop(StatusCode::CONFLICT, "too_many_songs");
    }
    Ok(())
}

/* Access */

struct Access {
    owner_id: String,
    is_owner: bool,
    can_add: bool,
    /// Its songs come from its rules, so nobody adds or removes them.
    is_smart: bool,
}

fn access(conn: &Connection, user: &User, id: &str) -> Done<Access> {
    let sql = format!(
        "SELECT p.user_id, EXISTS (SELECT 1 FROM playlist_members m WHERE m.playlist_id = p.id AND m.user_id = ?1 AND m.can_add),
                p.rules IS NOT NULL
         FROM playlists p WHERE p.id = ?2 AND {VISIBLE}"
    );
    let found: Option<(String, bool, bool)> =
        conn.prepare_cached(&sql)?.query_row([&user.id, id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?))).optional()?;
    // One that can't be seen looks like one that doesn't exist
    let Some((owner_id, invited, is_smart)) = found else { return stop(StatusCode::NOT_FOUND, "playlist_not_found") };
    let is_owner = owner_id == user.id;
    Ok(Access { owner_id, is_owner, can_add: !is_smart && (is_owner || invited), is_smart })
}

fn owned(conn: &Connection, user: &User, id: &str) -> Done<Access> {
    let access = access(conn, user, id)?;
    if access.is_owner { Ok(access) } else { stop(StatusCode::FORBIDDEN, "not_owner") }
}

/// Whoever can add songs to it.
fn open_to(conn: &Connection, user: &User, id: &str) -> Done<Access> {
    let access = access(conn, user, id)?;
    match access {
        Access { can_add: true, .. } => Ok(access),
        Access { is_smart: true, .. } => stop(StatusCode::FORBIDDEN, "smart_playlist"),
        _ => stop(StatusCode::FORBIDDEN, "not_owner"),
    }
}

/* Songs */

#[derive(Clone)]
struct Entry {
    song: String,
    added_by: Option<String>,
    added_at: Option<i64>,
}

fn entries(conn: &Connection, id: &str) -> Done<Vec<Entry>> {
    let mut query =
        conn.prepare_cached("SELECT song_id, added_by, added_at FROM playlist_songs WHERE playlist_id = ?1 ORDER BY position")?;
    let list = query
        .query_map([id], |row| Ok(Entry { song: row.get(0)?, added_by: row.get(1)?, added_at: row.get(2)? }))?
        .collect::<Result<_, _>>()?;
    Ok(list)
}

/// Puts in a smart playlist the songs that follow its rules now. Nothing is written if they are the same.
fn refresh(conn: &Connection, id: &str) -> Done<()> {
    let sql = "SELECT p.rules, p.user_id, u.is_admin FROM playlists p JOIN users u ON u.id = p.user_id WHERE p.id = ?1";
    let found: Option<(Option<String>, String, bool)> =
        conn.prepare_cached(sql)?.query_row([id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?))).optional()?;
    let Some((Some(rules), owner_id, is_admin)) = found else { return Ok(()) };
    let rules = serde_json::from_str(&rules).unwrap_or_default();
    let most = if is_admin { None } else { limits(conn).map_err(Stop::Broken)?["songs"].as_u64() };
    let songs = smart::songs(conn, &owner_id, id, &rules, most).map_err(Stop::Broken)?;
    if entries(conn, id)?.iter().map(|entry| &entry.song).eq(songs.iter()) {
        return Ok(());
    }
    let list: Vec<Entry> = songs.into_iter().map(|song| Entry { song, added_by: None, added_at: None }).collect();
    let tx = conn.unchecked_transaction()?;
    write(&tx, id, &list)?;
    Ok(tx.commit()?)
}

/// Renews the smart playlists the user can open, or only one. If it fails, the songs of the last time are still there.
pub fn refresh_visible(conn: &Connection, user: &User, only: Option<&str>) -> Done<()> {
    let sql = format!("SELECT p.id FROM playlists p WHERE p.rules IS NOT NULL AND (?2 IS NULL OR p.id = ?2) AND {VISIBLE}");
    let ids: Vec<String> =
        conn.prepare_cached(&sql)?.query_map(params![user.id, only], |row| row.get(0))?.collect::<Result<_, _>>()?;
    for id in ids {
        if let Err(Stop::Broken(error)) = refresh(conn, &id) {
            tracing::warn!(%error, "could not renew a smart playlist");
        }
    }
    Ok(())
}

fn touch(conn: &Connection, id: &str) -> Done<()> {
    // It is also the version of the cover, so it always has to change
    conn.execute("UPDATE playlists SET updated_at = max(updated_at + 1, ?2) WHERE id = ?1", params![id, now_ms()])?;
    Ok(())
}

fn write(conn: &Connection, id: &str, entries: &[Entry]) -> Done<()> {
    conn.execute("DELETE FROM playlist_songs WHERE playlist_id = ?1", [id])?;
    let mut insert = conn.prepare_cached(
        "INSERT INTO playlist_songs (playlist_id, position, song_id, added_by, added_at) VALUES (?1, ?2, ?3, ?4, ?5)",
    )?;
    for (position, entry) in entries.iter().enumerate() {
        insert.execute(params![id, position as i64, entry.song, entry.added_by, entry.added_at])?;
    }
    touch(conn, id)
}

/// The ones that exist in the library, added now by `user`.
fn new_entries(conn: &Connection, user: &User, songs: &[String]) -> Done<Vec<Entry>> {
    let mut exists = conn.prepare_cached("SELECT EXISTS (SELECT 1 FROM songs WHERE id = ?1)")?;
    let now = now_ms();
    let mut found = Vec::new();
    for song in songs {
        if exists.query_row([song], |row| row.get(0))? {
            found.push(Entry { song: song.clone(), added_by: Some(user.id.clone()), added_at: Some(now) });
        }
    }
    Ok(found)
}

/// Puts `songs` in the place of the ones there. Those that stay keep who added them and when.
fn arrange(conn: &Connection, user: &User, id: &str, songs: &[String]) -> Done<()> {
    let access = owned(conn, user, id)?;
    open_to(conn, user, id)?;
    let before = entries(conn, id)?;
    let mut known: HashMap<&str, Vec<&Entry>> = HashMap::new();
    before.iter().rev().for_each(|entry| known.entry(&entry.song).or_default().push(entry));
    let mut after = new_entries(conn, user, songs)?;
    for entry in &mut after {
        if let Some(old) = known.get_mut(entry.song.as_str()).and_then(Vec::pop) {
            *entry = old.clone();
        }
    }
    check_size(conn, &access.owner_id, before.len(), after.len())?;
    write(conn, id, &after)
}

pub fn replace(conn: &mut Connection, user: &User, id: &str, songs: &[String]) -> Done<()> {
    let tx = conn.transaction()?;
    arrange(&tx, user, id, songs)?;
    Ok(tx.commit()?)
}

pub fn create(conn: &mut Connection, user: &User, name: &str, songs: &[String]) -> Done<String> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > MAX_NAME {
        return stop(StatusCode::BAD_REQUEST, "invalid_name");
    }
    require(conn, user, "createPlaylists")?;
    let tx = conn.transaction()?;
    let count: u64 = tx.query_row("SELECT count(*) FROM playlists WHERE user_id = ?1", [&user.id], |row| row.get(0))?;
    let limit = limits(&tx).map_err(Stop::Broken)?["playlists"].as_u64();
    if !user.is_admin && limit.is_some_and(|limit| count >= limit) {
        return stop(StatusCode::CONFLICT, "too_many_playlists");
    }
    let id = random_hex::<11>();
    tx.execute(
        "INSERT INTO playlists (id, user_id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)",
        params![id, user.id, name, now_ms()],
    )?;
    let entries = new_entries(&tx, user, songs)?;
    check_size(&tx, &user.id, 0, entries.len())?;
    write(&tx, &id, &entries)?;
    tx.commit()?;
    Ok(id)
}

/// Removes by position and adds at the end, or at `at`. Whoever was invited to add songs can only remove their own.
pub fn edit(conn: &mut Connection, user: &User, id: &str, remove: &[usize], add: &[String], at: Option<usize>) -> Done<()> {
    let tx = conn.transaction()?;
    let access = open_to(&tx, user, id)?;
    let mut list = entries(&tx, id)?;
    let before = list.len();
    let mut remove = remove.to_vec();
    remove.sort_unstable();
    remove.dedup();
    for index in remove.into_iter().rev().filter(|index| *index < before) {
        if !access.is_owner && list[index].added_by.as_ref() != Some(&user.id) {
            return stop(StatusCode::FORBIDDEN, "not_your_song");
        }
        list.remove(index);
    }
    let added = new_entries(&tx, user, add)?;
    let at = at.unwrap_or(list.len()).min(list.len());
    list.splice(at..at, added);
    check_size(&tx, &access.owner_id, before, list.len())?;
    write(&tx, id, &list)?;
    Ok(tx.commit()?)
}

pub fn delete(conn: &Connection, user: &User, id: &str) -> Done<()> {
    owned(conn, user, id)?;
    conn.execute("DELETE FROM playlists WHERE id = ?1", [id])?;
    Ok(())
}

/* Web client */

fn describe(playlist: &mut Value, user: &User, row: (String, bool, i64, String, bool)) {
    let (owner_id, invited, members, cover, is_smart) = row;
    let is_owner = owner_id == user.id;
    let visibility = if playlist["public"] == true {
        "public"
    } else if members > 0 {
        "shared"
    } else {
        "private"
    };
    playlist["isOwner"] = json!(is_owner);
    playlist["canAdd"] = json!(!is_smart && (is_owner || invited));
    playlist["isSmart"] = json!(is_smart);
    playlist["visibility"] = json!(visibility);
    playlist["isCollaborative"] = json!(members > 0);
    playlist["cover"] = json!(cover);
}

/// What the Subsonic list doesn't say about each playlist.
fn with_details(conn: &Connection, user: &User, mut playlists: Vec<Value>) -> Done<Vec<Value>> {
    let mut query = conn.prepare_cached(
        "SELECT p.user_id, EXISTS (SELECT 1 FROM playlist_members m WHERE m.playlist_id = p.id AND m.user_id = ?1 AND m.can_add),
                (SELECT count(*) FROM playlist_members m WHERE m.playlist_id = p.id), p.cover, p.rules IS NOT NULL
         FROM playlists p WHERE p.id = ?2",
    )?;
    for playlist in &mut playlists {
        let id = playlist["id"].as_str().unwrap_or_default().to_owned();
        let row = query.query_row([&user.id, &id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?)))?;
        describe(playlist, user, row);
    }
    Ok(playlists)
}

pub fn list(conn: &Connection, user: &User) -> Done<Value> {
    refresh_visible(conn, user, None)?;
    let found = library::playlists(conn, &format!("WHERE {VISIBLE} ORDER BY p.name COLLATE NOCASE"), &[&user.id])?;
    Ok(Value::Array(with_details(conn, user, found)?))
}

pub fn read(conn: &Connection, user: &User, id: &str) -> Done<Value> {
    let access = access(conn, user, id)?;
    refresh_visible(conn, user, Some(id))?;
    let found = library::playlists(conn, "WHERE p.id = ?2 AND ?1 <> ''", &[&user.id, &id])?;
    let Some(mut playlist) = with_details(conn, user, found)?.pop() else {
        return stop(StatusCode::NOT_FOUND, "playlist_not_found");
    };
    let mut songs = library::songs(
        conn,
        "JOIN playlist_songs i ON i.song_id = s.id WHERE i.playlist_id = ?2 ORDER BY i.position",
        &[&user.id, &id],
    )?;
    let added = library::rows(
        conn,
        "SELECT i.added_at AS at, u.username, coalesce(nullif(f.alias, ''), u.username) AS name FROM playlist_songs i
         JOIN songs s ON s.id = i.song_id LEFT JOIN users u ON u.id = i.added_by LEFT JOIN profiles f ON f.user_id = u.id
         WHERE i.playlist_id = ?1 ORDER BY i.position",
        &[&id],
    )?;
    for (song, added) in songs.iter_mut().zip(added) {
        song["addedAt"] = added["at"].clone();
        song["addedBy"] = added["name"].clone();
        song["canRemove"] = json!(access.can_add && (access.is_owner || added["username"] == json!(user.username)));
    }
    playlist["entry"] = songs.into();
    if access.is_owner {
        let members = conn
            .prepare_cached("SELECT user_id, can_add FROM playlist_members WHERE playlist_id = ?1")?
            .query_map([id], |row| Ok(json!({ "id": row.get::<_, String>(0)?, "canAdd": row.get::<_, bool>(1)? })))?
            .collect::<Result<Vec<_>, _>>()?;
        playlist["members"] = members.into();
        let rules: Option<String> = conn.query_row("SELECT rules FROM playlists WHERE id = ?1", [id], |row| row.get(0))?;
        playlist["smart"] = rules.and_then(|rules| serde_json::from_str(&rules).ok()).unwrap_or_default();
    }
    Ok(playlist)
}

/// What the user may do, and with whom. The names of the others only go to those who can share.
pub fn options(conn: &Connection, user: &User) -> Done<Value> {
    let allowed = permissions(conn, user).map_err(Stop::Broken)?;
    let mut people = Vec::new();
    if allowed["sharePlaylists"] == true {
        people = conn
            .prepare("SELECT u.id, u.username, u.is_admin, coalesce(p.alias, '') FROM users u LEFT JOIN profiles p ON p.user_id = u.id
                      WHERE u.id <> ?1 ORDER BY u.username COLLATE NOCASE")?
            .query_map([&user.id], |row| Ok((User { id: row.get(0)?, username: row.get(1)?, is_admin: row.get(2)? }, row.get(3)?)))?
            .collect::<Result<Vec<(User, String)>, _>>()?
            .into_iter()
            .filter(|(person, _)| !person.is_guest())
            .map(|(person, alias)| json!({ "id": person.id, "username": person.username, "alias": alias }))
            .collect();
    }
    let decades = library::rows(
        conn,
        "SELECT DISTINCT year / 10 * 10 AS decade FROM songs WHERE missing = 0 AND year > 0 ORDER BY decade DESC",
        &[],
    )?;
    let limits = if user.is_admin { json!({}) } else { limits(conn).map_err(Stop::Broken)? };
    Ok(json!({
        "permissions": allowed, "limits": limits, "people": people,
        "decades": decades.into_iter().map(|row| row["decade"].clone()).collect::<Vec<_>>(),
    }))
}

fn valid_cover(cover: &str) -> bool {
    let is_color = |text: &str| text.len() == 7 && text[1..].bytes().all(|byte| byte.is_ascii_hexdigit());
    ["auto", "one", "four", "nine"].contains(&cover) || (cover.is_ascii() && cover.starts_with('#') && is_color(cover))
}

/// Changes what is present in `body`: `name`, `comment`, `cover`, `visibility` and `members`.
pub fn update(conn: &mut Connection, user: &User, id: &str, body: &Value) -> Done<()> {
    let tx = conn.transaction()?;
    owned(&tx, user, id)?;
    if let Some(name) = body["name"].as_str().map(str::trim) {
        if name.is_empty() || name.chars().count() > MAX_NAME {
            return stop(StatusCode::BAD_REQUEST, "invalid_name");
        }
        tx.execute("UPDATE playlists SET name = ?2 WHERE id = ?1", [id, name])?;
    }
    if let Some(comment) = body["comment"].as_str().map(str::trim) {
        if comment.chars().count() > MAX_COMMENT {
            return stop(StatusCode::BAD_REQUEST, "invalid_comment");
        }
        tx.execute("UPDATE playlists SET comment = nullif(?2, '') WHERE id = ?1", [id, comment])?;
    }
    if let Some(cover) = body["cover"].as_str() {
        if !valid_cover(cover) {
            return stop(StatusCode::BAD_REQUEST, "invalid_cover");
        }
        tx.execute("UPDATE playlists SET cover = ?2 WHERE id = ?1", [id, cover])?;
        tx.execute("DELETE FROM playlist_covers WHERE playlist_id = ?1", [id])?;
    }
    if body["smart"].is_object() {
        // One made by hand would lose its songs
        if !owned(&tx, user, id)?.is_smart {
            return stop(StatusCode::CONFLICT, "not_smart");
        }
        save_rules(&tx, id, &body["smart"])?;
    }
    if let Some(visibility) = body["visibility"].as_str() {
        share(&tx, user, id, visibility, &body["members"])?;
    }
    touch(&tx, id)?;
    Ok(tx.commit()?)
}

fn save_rules(conn: &Connection, id: &str, rules: &Value) -> Done<()> {
    let Some(rules) = smart::clean(rules) else { return stop(StatusCode::BAD_REQUEST, "invalid_rules") };
    conn.execute("UPDATE playlists SET rules = ?2 WHERE id = ?1", [id, &rules.to_string()])?;
    Ok(())
}

/// What the rules would choose now, with the first songs.
pub fn preview(conn: &Connection, user: &User, rules: &Value) -> Done<Value> {
    let Some(rules) = smart::clean(rules) else { return stop(StatusCode::BAD_REQUEST, "invalid_rules") };
    let most = if user.is_admin { None } else { limits(conn).map_err(Stop::Broken)?["songs"].as_u64() };
    let ids = smart::songs(conn, &user.id, "", &rules, most).map_err(Stop::Broken)?;
    let mut songs = Vec::new();
    for id in ids.iter().take(PREVIEW) {
        songs.extend(library::songs(conn, "WHERE s.id = ?2", &[&user.id, id])?);
    }
    let duration: f64 = conn.query_row(
        "SELECT coalesce(sum(duration), 0.0) FROM songs WHERE id IN (SELECT value FROM json_each(?1))",
        [json!(ids).to_string()],
        |row| row.get(0),
    )?;
    Ok(json!({ "songs": songs, "count": ids.len(), "duration": duration.round() as i64 }))
}

/// Songs that go with the ones of a playlist: heard close to them by anybody in this server, or of the same artists and
/// genres. Only the songs are said, never who heard them. An empty playlist starts from the favorites and the most played
/// songs of the person who asks, and without them, from any song.
pub fn suggestions(conn: &Connection, user: &User, id: &str) -> Done<Value> {
    open_to(conn, user, id)?;
    let pair = |row: &r2d2_sqlite::rusqlite::Row| Ok((row.get(0)?, row.get(1)?));
    let mut ranked: Vec<(String, String)> = conn
        .prepare(
            "WITH mine AS MATERIALIZED (SELECT DISTINCT song_id FROM playlist_songs WHERE playlist_id = ?1),
               seed AS MATERIALIZED (
                 SELECT song_id FROM mine
                 UNION ALL
                 SELECT * FROM (SELECT item_id FROM annotations
                                WHERE user_id = ?2 AND item_type = 'song' AND (starred_at IS NOT NULL OR play_count > 0)
                                  AND NOT EXISTS (SELECT 1 FROM mine)
                                ORDER BY starred_at IS NOT NULL DESC, play_count DESC LIMIT 50)),
               heard AS MATERIALIZED (SELECT user_id, played_at FROM plays WHERE song_id IN (SELECT song_id FROM seed)
                         ORDER BY played_at DESC LIMIT 1000),
               points AS (
                 SELECT q.song_id, 3.0 AS value FROM heard h
                 JOIN plays q ON q.user_id = h.user_id AND q.played_at BETWEEN h.played_at - 1800000 AND h.played_at + 1800000
                 UNION ALL
                 SELECT s.id, 4.0 FROM songs s
                 WHERE s.artist_id IN (SELECT t.artist_id FROM songs t WHERE t.id IN (SELECT song_id FROM seed))
                 UNION ALL
                 SELECT g.song_id, 2.0 FROM song_genres g
                 WHERE g.genre IN (SELECT o.genre FROM song_genres o WHERE o.song_id IN (SELECT song_id FROM seed)))
             SELECT s.id, s.artist_id FROM points p JOIN songs s ON s.id = p.song_id
             WHERE s.missing = 0 AND s.id NOT IN (SELECT song_id FROM mine)
             GROUP BY s.id ORDER BY min(sum(p.value), 30) * (0.5 + abs(random() % 1000) / 1000.0) DESC LIMIT 200",
        )?
        .query_map([id, &user.id], pair)?
        .collect::<Result<_, _>>()?;
    if ranked.is_empty() && entries(conn, id)?.is_empty() {
        ranked = conn
            .prepare("SELECT id, artist_id FROM songs WHERE missing = 0 ORDER BY random() LIMIT 200")?
            .query_map([], pair)?
            .collect::<Result<_, _>>()?;
    }
    let mut by_artist: HashMap<&str, usize> = HashMap::new();
    let mut songs = Vec::new();
    for (song, artist) in &ranked {
        let count = by_artist.entry(artist).or_default();
        *count += 1;
        if *count <= SAME_ARTIST && songs.len() < SUGGESTIONS {
            songs.extend(library::songs(conn, "WHERE s.id = ?2", &[&user.id, song])?);
        }
    }
    Ok(json!({ "songs": songs }))
}

/// Without the permission, what was already shared can stay or be reduced, but not grow.
fn share(conn: &Connection, user: &User, id: &str, visibility: &str, members: &Value) -> Done<()> {
    let public = match visibility {
        "public" => true,
        "private" | "shared" => false,
        _ => return stop(StatusCode::BAD_REQUEST, "invalid_visibility"),
    };
    let was_public: bool = conn.query_row("SELECT public FROM playlists WHERE id = ?1", [id], |row| row.get(0))?;
    if public && !was_public {
        require(conn, user, "publishPlaylists")?;
    }
    conn.execute("UPDATE playlists SET public = ?2 WHERE id = ?1", params![id, public])?;

    let before: HashMap<String, bool> = conn
        .prepare("SELECT user_id, can_add FROM playlist_members WHERE playlist_id = ?1")?
        .query_map([id], |row| Ok((row.get(0)?, row.get(1)?)))?
        .collect::<Result<_, _>>()?;
    let wanted: Vec<(String, bool)> = match members.as_array() {
        _ if visibility == "private" => Vec::new(),
        None => return Ok(()),
        Some(list) => list
            .iter()
            .filter_map(|member| Some((member["id"].as_str()?.to_owned(), member["canAdd"].as_bool().unwrap_or(false))))
            .collect(),
    };
    if wanted.iter().any(|(person, can_add)| before.get(person).is_none_or(|could| *can_add && !could)) {
        require(conn, user, "sharePlaylists")?;
    }
    conn.execute("DELETE FROM playlist_members WHERE playlist_id = ?1", [id])?;
    for (person, can_add) in wanted {
        let found = crate::admin::find_user(conn, &person).map_err(Stop::Broken)?;
        if found.is_some_and(|person| person.id != user.id && !person.is_guest()) {
            conn.execute("INSERT OR REPLACE INTO playlist_members VALUES (?1, ?2, ?3)", params![id, person, can_add])?;
        }
    }
    Ok(())
}

fn ids(list: &Value) -> Done<Vec<String>> {
    let list = list.as_array().map(Vec::as_slice).unwrap_or_default();
    if list.len() > MAX_SONGS {
        return stop(StatusCode::PAYLOAD_TOO_LARGE, "too_large");
    }
    Ok(list.iter().filter_map(Value::as_str).map(str::to_owned).collect())
}

pub fn create_from(conn: &mut Connection, user: &User, body: &Value) -> Done<Value> {
    let rules = &body["smart"];
    if rules.is_object() && smart::clean(rules).is_none() {
        return stop(StatusCode::BAD_REQUEST, "invalid_rules");
    }
    let songs = if rules.is_object() { Vec::new() } else { ids(&body["songs"])? };
    let id = create(conn, user, body["name"].as_str().unwrap_or_default(), &songs)?;
    if rules.is_object() {
        save_rules(conn, &id, rules)?;
    }
    read(conn, user, &id)
}

/// `{ songs, at?, duplicates? }`. `duplicates` is "add", "skip" or "ask", which changes nothing if there are any.
pub fn add(conn: &mut Connection, user: &User, id: &str, body: &Value) -> Done<Value> {
    let mut songs = ids(&body["songs"])?;
    let choice = body["duplicates"].as_str().unwrap_or("add");
    open_to(conn, user, id)?;
    if choice != "add" {
        let mut there: std::collections::HashSet<String> = entries(conn, id)?.into_iter().map(|entry| entry.song).collect();
        let total = songs.len();
        songs.retain(|song| there.insert(song.clone()));
        let duplicates = total - songs.len();
        if choice == "ask" && duplicates > 0 {
            return Ok(json!({ "added": 0, "duplicates": duplicates }));
        }
    }
    let at = body["at"].as_u64().map(|at| at as usize);
    edit(conn, user, id, &[], &songs, at)?;
    Ok(json!({ "added": songs.len(), "duplicates": 0 }))
}

/// `song` is the one the user saw there: somebody else may have changed the playlist.
pub fn remove(conn: &mut Connection, user: &User, id: &str, index: usize, song: &str) -> Done<()> {
    access(conn, user, id)?;
    if entries(conn, id)?.get(index).is_none_or(|entry| entry.song != song) {
        return stop(StatusCode::CONFLICT, "playlist_changed");
    }
    edit(conn, user, id, &[index], &[], None)
}

/// The same songs in another order.
pub fn reorder(conn: &mut Connection, user: &User, id: &str, body: &Value) -> Done<()> {
    let songs = ids(&body["songs"])?;
    let tx = conn.transaction()?;
    owned(&tx, user, id)?;
    let sorted = |mut list: Vec<String>| {
        list.sort_unstable();
        list
    };
    if sorted(songs.clone()) != sorted(entries(&tx, id)?.into_iter().map(|entry| entry.song).collect()) {
        return stop(StatusCode::CONFLICT, "playlist_changed");
    }
    arrange(&tx, user, id, &songs)?;
    Ok(tx.commit()?)
}

/// Songs of the library to add, 50 at a time.
pub struct Search<'a> {
    pub text: &'a str,
    pub genre: &'a str,
    pub decade: Option<i64>,
    pub only_favorites: bool,
    pub only_new: bool,
    pub offset: i64,
}

pub fn candidates(conn: &Connection, user: &User, id: &str, search: &Search) -> Done<Value> {
    open_to(conn, user, id)?;
    let text = library::fts_query(search.text).unwrap_or_default();
    let mut found = library::songs(
        conn,
        "WHERE s.missing = 0
         AND (?3 = '' OR s.id IN (SELECT id FROM search WHERE kind = 'song' AND search MATCH ?3))
         AND (?4 = '' OR EXISTS (SELECT 1 FROM song_genres g WHERE g.genre = ?4 AND g.song_id = s.id))
         AND (?5 IS NULL OR s.year BETWEEN ?5 AND ?5 + 9)
         AND (NOT ?6 OR a.starred_at IS NOT NULL)
         AND (NOT ?7 OR s.id NOT IN (SELECT song_id FROM playlist_songs WHERE playlist_id = ?2))
         ORDER BY s.title COLLATE NOCASE, s.id LIMIT ?8 OFFSET ?9",
        &[
            &user.id,
            &id,
            &text,
            &search.genre,
            &search.decade,
            &search.only_favorites,
            &search.only_new,
            &(PAGE + 1),
            &search.offset.max(0) as &dyn ToSql,
        ],
    )?;
    let has_more = found.len() as i64 > PAGE;
    found.truncate(PAGE as usize);
    Ok(json!({ "songs": found, "hasMore": has_more }))
}

/* Covers */

pub enum Cover {
    /// Covers of the albums, one or as a grid.
    Albums(Vec<PathBuf>),
    Color(String),
    /// As it is, for images with transparency.
    File(PathBuf),
    Image(String, Vec<u8>),
}

pub fn save_cover(conn: &mut Connection, user: &User, id: &str, data: &[u8]) -> Done<()> {
    let tx = conn.transaction()?;
    owned(&tx, user, id)?;
    let Some(content_type) = profile::image_type(data) else { return stop(StatusCode::BAD_REQUEST, "invalid_image") };
    tx.execute("INSERT OR REPLACE INTO playlist_covers VALUES (?1, ?2, ?3)", params![id, content_type, data])?;
    tx.execute("UPDATE playlists SET cover = 'image' WHERE id = ?1", [id])?;
    touch(&tx, id)?;
    Ok(tx.commit()?)
}

/// `key` is the id of the playlist, with its version after a `_` so apps request the cover again when it changes.
pub fn cover(conn: &Connection, user_id: &str, key: &str) -> Result<Option<Cover>> {
    let id = key.rsplit_once('_').map_or(key, |(id, _)| id);
    let sql = format!("SELECT p.id, p.cover FROM playlists p WHERE p.id IN (?2, ?3) AND {VISIBLE}");
    let found: Option<(String, String)> =
        conn.query_row(&sql, [user_id, id, key], |row| Ok((row.get(0)?, row.get(1)?))).optional()?;
    let Some((id, style)) = found else { return Ok(None) };
    if style.starts_with('#') {
        return Ok(Some(Cover::Color(style)));
    }
    if style == "image" {
        let sql = "SELECT content_type, data FROM playlist_covers WHERE playlist_id = ?1";
        return Ok(conn.query_row(sql, [&id], |row| Ok(Cover::Image(row.get(0)?, row.get(1)?))).optional()?);
    }
    let mut sources: Vec<PathBuf> = conn
        .prepare(
            "SELECT b.cover_source FROM playlist_songs i JOIN songs s ON s.id = i.song_id JOIN albums b ON b.id = s.album_id
             WHERE i.playlist_id = ?1 AND b.cover_source IS NOT NULL GROUP BY b.cover_source ORDER BY min(i.position) LIMIT 9",
        )?
        .query_map([&id], |row| row.get::<_, String>(0).map(PathBuf::from))?
        .collect::<Result<_, _>>()?;
    let wanted = match style.as_str() {
        "one" => 1,
        "nine" => 9,
        _ => 4,
    };
    // A grid is always complete
    let size = [9, 4, 1].into_iter().find(|size| *size <= wanted && *size <= sources.len()).unwrap_or(0);
    sources.truncate(size);
    Ok((size > 0).then_some(Cover::Albums(sources)))
}
