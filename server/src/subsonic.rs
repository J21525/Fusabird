//! Subsonic API. Responses are built as JSON and converted to XML for clients that ask for it.

use std::collections::BTreeMap;

use anyhow::Result;
use axum::{
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, ToSql, params};
use serde_json::{Value, json};

use crate::{
    admin::Rejection,
    auth::User,
    db::now_ms,
    library,
    playlists::{self, Stop},
    scan,
};

pub const API_VERSION: &str = "1.16.1";
const MAX_RESULTS: u32 = 500;

/// Query or form parameters. Some, such as `songId`, can be repeated.
pub struct Params(pub Vec<(String, String)>);

impl Params {
    pub fn get(&self, name: &str) -> Option<&str> {
        self.0.iter().find(|(key, value)| key == name && !value.is_empty()).map(|(_, value)| value.as_str())
    }

    pub fn all(&self, name: &str) -> Vec<&str> {
        self.0.iter().filter(|(key, value)| key == name && !value.is_empty()).map(|(_, value)| value.as_str()).collect()
    }

    pub fn number(&self, name: &str, default: u32) -> u32 {
        self.get(name).and_then(|value| value.parse().ok()).unwrap_or(default)
    }

    fn count(&self, name: &str, default: u32) -> u32 {
        self.number(name, default).min(MAX_RESULTS)
    }

    fn require(&self, name: &str) -> Result<&str, Failure> {
        self.get(name).ok_or_else(|| Failure::new(10, format!("Required parameter is missing: {name}")))
    }
}

#[derive(Debug)]
pub struct Failure {
    pub code: u32,
    pub message: String,
}

impl Failure {
    pub fn new(code: u32, message: impl Into<String>) -> Self {
        Self { code, message: message.into() }
    }

    fn not_found(what: &str) -> Self {
        Self::new(70, format!("{what} not found"))
    }
}

impl<E: std::error::Error> From<E> for Failure {
    fn from(error: E) -> Self {
        tracing::error!(%error, "request failed");
        Self::new(0, "Internal server error")
    }
}

/* Envelope */

fn escape(text: &str) -> String {
    text.chars().fold(String::with_capacity(text.len()), |mut out, c| {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\n' | '\r' | '\t' => out.push_str(&format!("&#{};", c as u32)),
            c if c < ' ' => {}
            c => out.push(c),
        }
        out
    })
}

fn scalar(value: &Value) -> String {
    escape(&value.as_str().map_or_else(|| value.to_string(), str::to_owned))
}

/// Scalars become attributes, objects and arrays become child elements, and `value` becomes the text content.
fn write_xml(out: &mut String, name: &str, value: &Value) {
    match value {
        Value::Array(items) => items.iter().for_each(|item| write_xml(out, name, item)),
        Value::Object(map) => {
            out.push_str(&format!("<{name}"));
            let (nested, flat): (Vec<_>, Vec<_>) = map.iter().partition(|(_, value)| value.is_array() || value.is_object());
            for (key, value) in flat.iter().filter(|(key, value)| *key != "value" && !value.is_null()) {
                out.push_str(&format!(" {key}=\"{}\"", scalar(value)));
            }
            out.push('>');
            if let Some(text) = map.get("value") {
                out.push_str(&scalar(text));
            }
            nested.iter().for_each(|(key, value)| write_xml(out, key, value));
            out.push_str(&format!("</{name}>"));
        }
        other => out.push_str(&format!("<{name}>{}</{name}>", scalar(other))),
    }
}

pub fn respond(params: &Params, result: Result<Value, Failure>) -> Response {
    let (status, mut body) = match result {
        Ok(body) => ("ok", body),
        Err(failure) => ("failed", json!({ "error": { "code": failure.code, "message": failure.message } })),
    };
    body["status"] = json!(status);
    body["version"] = json!(API_VERSION);
    body["type"] = json!("fusabird");
    body["serverVersion"] = json!(env!("CARGO_PKG_VERSION"));
    body["openSubsonic"] = json!(true);

    // Subsonic reports errors inside the envelope, always with status 200.
    if params.get("f") == Some("json") {
        return axum::Json(json!({ "subsonic-response": body })).into_response();
    }
    body["xmlns"] = json!("http://subsonic.org/restapi");
    let mut xml = String::from("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
    write_xml(&mut xml, "subsonic-response", &body);
    (StatusCode::OK, [(header::CONTENT_TYPE, "application/xml; charset=utf-8")], xml).into_response()
}

/* Endpoints */

fn album_list(conn: &Connection, user: &User, params: &Params) -> Result<Vec<Value>, Failure> {
    let (size, offset) = (params.count("size", 10), params.number("offset", 0));
    let (from, to) = (params.number("fromYear", 0), params.number("toYear", 9999));
    let genre = params.get("genre").unwrap_or_default();
    let (filter, order) = match params.get("type").unwrap_or("newest") {
        "random" => ("", "random()"),
        "newest" => ("", "b.created_at DESC, b.name COLLATE NOCASE"),
        "recent" => ("AND a.last_played IS NOT NULL", "a.last_played DESC"),
        "frequent" => ("AND a.play_count > 0", "a.play_count DESC"),
        "starred" => ("AND a.starred_at IS NOT NULL", "a.starred_at DESC"),
        "alphabeticalByName" => ("", "b.name COLLATE NOCASE"),
        "alphabeticalByArtist" => ("", "b.artist COLLATE NOCASE, b.year, b.name COLLATE NOCASE"),
        "byYear" if from > to => ("AND b.year BETWEEN ?5 AND ?4", "b.year DESC, b.name COLLATE NOCASE"),
        "byYear" => ("AND b.year BETWEEN ?4 AND ?5", "b.year, b.name COLLATE NOCASE"),
        "byGenre" => (
            "AND b.id IN (SELECT s.album_id FROM song_genres g JOIN songs s ON s.id = g.song_id WHERE g.genre = ?6 AND s.missing = 0)",
            "b.name COLLATE NOCASE",
        ),
        _ => return Err(Failure::new(0, "Unknown list type")),
    };
    // The last condition references every parameter, so the statement is valid for all the variants.
    let tail =
        format!("WHERE b.song_count > 0 {filter} AND coalesce(?4, ?5, ?6) IS NOT NULL ORDER BY {order} LIMIT ?2 OFFSET ?3");
    Ok(library::albums(conn, &tail, &[&user.id, &size, &offset, &from, &to, &genre])?)
}

fn search(conn: &Connection, user: &User, params: &Params) -> Result<Value, Failure> {
    let query = library::fts_query(params.get("query").unwrap_or_default());
    let range = |kind: &str| (params.count(&format!("{kind}Count"), 20), params.number(&format!("{kind}Offset"), 0));
    let tail = |kind: &str, id: &str, present: &str, name: &str| match query {
        // Details are read only for the best matches
        Some(_) => format!(
            "JOIN (SELECT id, rank AS position FROM search WHERE search MATCH ?4 AND kind = '{kind}' ORDER BY rank LIMIT ?2 OFFSET ?3) k
             ON k.id = {id} WHERE {present} ORDER BY k.position, {name}"
        ),
        // An empty query lists everything: clients use it to synchronize the whole library.
        None if kind == "song" => "JOIN (SELECT id FROM songs WHERE missing = 0 AND ?4 IS NULL
                 ORDER BY title COLLATE NOCASE, id LIMIT ?2 OFFSET ?3) k ON k.id = s.id ORDER BY s.title COLLATE NOCASE, s.id"
            .to_owned(),
        None => format!("WHERE {present} AND ?4 IS NULL ORDER BY {name} LIMIT ?2 OFFSET ?3"),
    };
    let (songs, albums, artists) = (range("song"), range("album"), range("artist"));
    Ok(json!({ "searchResult3": {
        "song": library::songs(conn, &tail("song", "s.id", "s.missing = 0", "s.title"), &[&user.id, &songs.0, &songs.1, &query])?,
        "album": library::albums(conn, &tail("album", "b.id", "b.song_count > 0", "b.name"), &[&user.id, &albums.0, &albums.1, &query])?,
        "artist": library::artists(conn, &tail("artist", "r.id", "1", "r.name"), &[&user.id, &artists.0, &artists.1, &query])?,
    } }))
}

fn artist_index(conn: &Connection, user: &User) -> Result<Value, Failure> {
    let artists = library::artists(
        conn,
        "WHERE EXISTS (SELECT 1 FROM albums b WHERE b.artist_id = r.id AND b.song_count > 0) ORDER BY r.name COLLATE NOCASE",
        &[&user.id],
    )?;
    let mut groups: BTreeMap<String, Vec<Value>> = BTreeMap::new();
    for artist in artists {
        let initial = artist["name"].as_str().and_then(|name| name.chars().next()).filter(|c| c.is_alphabetic());
        groups.entry(initial.map_or("#".into(), |c| c.to_uppercase().to_string())).or_default().push(artist);
    }
    let index: Vec<_> = groups.into_iter().map(|(name, artist)| json!({ "name": name, "artist": artist })).collect();
    Ok(json!({ "artists": { "ignoredArticles": "", "index": index } }))
}

fn random_songs(conn: &Connection, user: &User, params: &Params) -> Result<Vec<Value>, Failure> {
    Ok(library::songs(
        conn,
        "JOIN (SELECT id FROM songs WHERE missing = 0 AND (?3 IS NULL OR id IN (SELECT song_id FROM song_genres WHERE genre = ?3))
               AND (?4 = 0 OR year >= ?4) AND (?5 = 0 OR year <= ?5) ORDER BY random() LIMIT ?2) k ON k.id = s.id ORDER BY random()",
        &[&user.id, &params.count("size", 10), &params.get("genre"), &params.number("fromYear", 0), &params.number("toYear", 0)],
    )?)
}

/// The id may be the one of a song or an album of the artist.
fn artist_info(conn: &Connection, _user: &User, params: &Params) -> Result<Value, Failure> {
    let found = library::rows(
        conn,
        "SELECT nullif(bio, '') AS biography, nullif(musicbrainz_id, '') AS musicBrainzId FROM artist_profiles
         WHERE artist_id IN (SELECT ?1 UNION SELECT artist_id FROM songs WHERE id = ?1 UNION SELECT artist_id FROM albums WHERE id = ?1)",
        &[&params.require("id")?],
    )?;
    Ok(found.into_iter().next().unwrap_or_else(|| json!({})))
}

/// Same artist first, then the same genre.
fn similar_songs(conn: &Connection, user: &User, params: &Params) -> Result<Vec<Value>, Failure> {
    let id = params.require("id")?;
    Ok(library::songs(
        conn,
        "WHERE s.missing = 0 AND s.id <> ?2 AND (
            s.artist_id IN (SELECT artist_id FROM songs WHERE id = ?2 UNION SELECT ?2)
            OR s.id IN (SELECT song_id FROM song_genres WHERE genre IN (SELECT genre FROM song_genres WHERE song_id = ?2)))
         ORDER BY s.artist_id IN (SELECT artist_id FROM songs WHERE id = ?2) DESC, random() LIMIT ?3",
        &[&user.id, &id, &params.count("count", 50)],
    )?)
}

fn set_star(conn: &mut Connection, user: &User, params: &Params, starred: bool) -> Result<Value, Failure> {
    let tx = conn.transaction()?;
    for (name, kind, table) in [("id", "song", "songs"), ("albumId", "album", "albums"), ("artistId", "artist", "artists")] {
        for id in params.all(name) {
            tx.execute(
                &format!(
                    "INSERT INTO annotations (user_id, item_type, item_id, starred_at) SELECT ?1, ?2, id, ?4 FROM {table} WHERE id = ?3
                     ON CONFLICT DO UPDATE SET starred_at = CASE WHEN ?4 IS NULL THEN NULL ELSE coalesce(starred_at, ?4) END"
                ),
                params![user.id, kind, id, starred.then(now_ms)],
            )?;
        }
    }
    tx.commit()?;
    Ok(json!({}))
}

fn scrobble(conn: &mut Connection, user: &User, params: &Params) -> Result<Value, Failure> {
    if params.get("submission") == Some("false") {
        return Ok(json!({})); // "now playing" notice, not a listen
    }
    let times = params.all("time");
    let tx = conn.transaction()?;
    for (index, id) in params.all("id").into_iter().enumerate() {
        let played_at = times.get(index).and_then(|time| time.parse::<i64>().ok()).unwrap_or_else(now_ms);
        let ids: Option<(String, String)> = tx
            .query_row("SELECT album_id, artist_id FROM songs WHERE id = ?1", [id], |row| Ok((row.get(0)?, row.get(1)?)))
            .optional()?;
        let Some((album_id, artist_id)) = ids else { return Err(Failure::not_found("Song")) };
        tx.execute("INSERT INTO plays (user_id, song_id, played_at) VALUES (?1, ?2, ?3)", params![user.id, id, played_at])?;
        for (kind, item) in [("song", id), ("album", &album_id), ("artist", &artist_id)] {
            tx.execute(
                "INSERT INTO annotations (user_id, item_type, item_id, play_count, last_played) VALUES (?1, ?2, ?3, 1, ?4)
                 ON CONFLICT DO UPDATE SET play_count = play_count + 1, last_played = max(coalesce(last_played, 0), ?4)",
                params![user.id, kind, item, played_at],
            )?;
        }
    }
    tx.commit()?;
    Ok(json!({}))
}

fn playlist(conn: &Connection, user: &User, id: &str) -> Result<Value, Failure> {
    playlists::refresh_visible(conn, user, Some(id)).map_err(refused)?;
    let mut playlist = library::playlists(conn, &format!("WHERE p.id = ?2 AND {}", playlists::VISIBLE), &[&user.id, &id])?
        .pop()
        .ok_or_else(|| Failure::not_found("Playlist"))?;
    // Missing songs are included: removals are by position, so hiding them would shift the indexes.
    playlist["entry"] = library::songs(
        conn,
        "JOIN playlist_songs i ON i.song_id = s.id WHERE i.playlist_id = ?2 ORDER BY i.position",
        &[&user.id, &id],
    )?
    .into();
    Ok(json!({ "playlist": playlist }))
}

/// The rules are the ones of the web client. These apps only need to know what kind of refusal it was.
fn refused(stop: Stop) -> Failure {
    match stop {
        Stop::Rejected(Rejection(StatusCode::NOT_FOUND, _)) => Failure::not_found("Playlist"),
        Stop::Rejected(Rejection(StatusCode::FORBIDDEN, _)) => Failure::new(50, "You can't make this change to playlists"),
        Stop::Rejected(Rejection(_, "too_many_songs")) => Failure::new(0, "The playlist reached the limit of songs"),
        Stop::Rejected(Rejection(_, "too_many_playlists")) => Failure::new(0, "You reached the limit of playlists"),
        Stop::Rejected(Rejection(_, code)) => Failure::new(0, code),
        Stop::Broken(error) => {
            tracing::error!(%error, "request failed");
            Failure::new(0, "Internal server error")
        }
    }
}

fn texts(params: &Params, name: &str) -> Vec<String> {
    params.all(name).into_iter().map(str::to_owned).collect()
}

fn create_playlist(conn: &mut Connection, user: &User, params: &Params) -> Result<Value, Failure> {
    let songs = texts(params, "songId");
    let id = match params.get("playlistId") {
        Some(id) => {
            playlists::replace(conn, user, id, &songs).map_err(refused)?;
            id.to_owned()
        }
        None => playlists::create(conn, user, params.require("name")?, &songs).map_err(refused)?,
    };
    playlist(conn, user, &id)
}

fn update_playlist(conn: &mut Connection, user: &User, params: &Params) -> Result<Value, Failure> {
    let id = params.require("playlistId")?;
    let mut changes = json!({});
    for name in ["name", "comment"] {
        if let Some(text) = params.get(name) {
            changes[name] = json!(text);
        }
    }
    // "false" doesn't take away the people it is shared with, which these apps don't know about
    if let Some(public) = params.get("public") {
        changes["visibility"] = json!(if public == "true" { "public" } else { "shared" });
    }
    if changes.as_object().is_some_and(|changes| !changes.is_empty()) {
        playlists::update(conn, user, id, &changes).map_err(refused)?;
    }
    let remove: Vec<usize> = params.all("songIndexToRemove").iter().filter_map(|index| index.parse().ok()).collect();
    let add = texts(params, "songIdToAdd");
    if !remove.is_empty() || !add.is_empty() {
        playlists::edit(conn, user, id, &remove, &add, None).map_err(refused)?;
    }
    Ok(json!({}))
}

fn lyrics(conn: &Connection, params: &Params) -> Result<Value, Failure> {
    let text: Option<String> = conn
        .query_row("SELECT lyrics FROM song_lyrics WHERE song_id = ?1", [params.require("id")?], |row| row.get(0))
        .optional()?;
    let structured: Vec<Value> = text
        .map(|text| {
            let (lines, synced) = library::parse_lyrics(&text);
            let line: Vec<_> = lines
                .into_iter()
                .map(|(start, value)| if synced { json!({ "start": start, "value": value }) } else { json!({ "value": value }) })
                .collect();
            json!({ "lang": "xxx", "synced": synced, "line": line })
        })
        .into_iter()
        .collect();
    Ok(json!({ "lyricsList": { "structuredLyrics": structured } }))
}

fn scan_status(conn: &Connection) -> Result<Value, Failure> {
    let count: i64 = conn.query_row("SELECT count(*) FROM songs WHERE missing = 0", [], |row| row.get(0))?;
    Ok(json!({ "scanStatus": { "scanning": scan::is_running(), "count": count } }))
}

/// Runs every endpoint that only needs the database. Media and scan requests are handled by the router.
pub fn dispatch(conn: &mut Connection, user: &User, endpoint: &str, params: &Params) -> Result<Value, Failure> {
    let first = |items: Vec<Value>, what: &str| items.into_iter().next().ok_or_else(|| Failure::not_found(what));
    let by_track = "WHERE s.album_id = ?2 AND s.missing = 0 ORDER BY coalesce(s.disc, 1), s.track, s.title";
    // Starts from the favorites instead of checking every song
    let starred = |id: &str, kind: &str| {
        format!(
            "{id} IN (SELECT item_id FROM annotations WHERE user_id = ?1 AND item_type = '{kind}' AND starred_at IS NOT NULL)
             ORDER BY a.starred_at DESC"
        )
    };

    Ok(match endpoint {
        "ping" => json!({}),
        "getLicense" => json!({ "license": { "valid": true } }),
        "getOpenSubsonicExtensions" => json!({ "openSubsonicExtensions": [
            { "name": "formPost", "versions": [1] }, { "name": "songLyrics", "versions": [1] },
        ] }),
        "getMusicFolders" => json!({ "musicFolders": { "musicFolder": [{ "id": 1, "name": "Music" }] } }),
        "getUser" => json!({ "user": {
            "username": user.username, "adminRole": user.is_admin, "scrobblingEnabled": true, "streamRole": true,
            "downloadRole": true, "playlistRole": true, "coverArtRole": false, "settingsRole": false, "uploadRole": false,
            "commentRole": false, "podcastRole": false, "jukeboxRole": false, "shareRole": false, "folder": [1],
        } }),
        "getScanStatus" => scan_status(conn)?,

        "getAlbumList2" => json!({ "albumList2": { "album": album_list(conn, user, params)? } }),
        "getAlbum" => {
            let id = params.require("id")?;
            let mut album = first(library::albums(conn, "WHERE b.id = ?2", &[&user.id, &id])?, "Album")?;
            album["song"] = library::songs(conn, by_track, &[&user.id, &id])?.into();
            json!({ "album": album })
        }
        "getArtists" => artist_index(conn, user)?,
        "getArtist" => {
            let id = params.require("id")?;
            let mut artist = first(library::artists(conn, "WHERE r.id = ?2", &[&user.id, &id])?, "Artist")?;
            // Includes albums where the artist only appears on some tracks.
            artist["album"] = library::albums(
                conn,
                "WHERE b.song_count > 0 AND (b.artist_id = ?2 OR b.id IN (SELECT album_id FROM songs WHERE artist_id = ?2 AND missing = 0))
                 ORDER BY b.year DESC, b.name COLLATE NOCASE",
                &[&user.id, &id],
            )?
            .into();
            json!({ "artist": artist })
        }
        "getArtistInfo" => json!({ "artistInfo": artist_info(conn, user, params)? }),
        "getArtistInfo2" => json!({ "artistInfo2": artist_info(conn, user, params)? }),

        "getSong" => {
            let id = params.require("id")?;
            json!({ "song": first(library::songs(conn, "WHERE s.id = ?2", &[&user.id, &id])?, "Song")? })
        }
        "getRandomSongs" => json!({ "randomSongs": { "song": random_songs(conn, user, params)? } }),
        "getSimilarSongs" => json!({ "similarSongs": { "song": similar_songs(conn, user, params)? } }),
        "getSimilarSongs2" => json!({ "similarSongs2": { "song": similar_songs(conn, user, params)? } }),
        "getSongsByGenre" => json!({ "songsByGenre": { "song": library::songs(
            conn,
            "JOIN song_genres g ON g.song_id = s.id WHERE g.genre = ?2 AND s.missing = 0 ORDER BY s.title COLLATE NOCASE LIMIT ?3 OFFSET ?4",
            &[&user.id, &params.require("genre")?, &params.count("count", 10), &params.number("offset", 0)],
        )? } }),
        "getGenres" => json!({ "genres": { "genre": library::rows(
            conn,
            "SELECT g.genre AS value, count(*) AS songCount, count(DISTINCT s.album_id) AS albumCount
             FROM song_genres g JOIN songs s ON s.id = g.song_id WHERE s.missing = 0 GROUP BY g.genre ORDER BY g.genre",
            &[],
        )? } }),
        "search3" => search(conn, user, params)?,
        "getLyricsBySongId" => lyrics(conn, params)?,

        "getStarred2" => json!({ "starred2": {
            "song": library::songs(conn, &format!("WHERE s.missing = 0 AND {}", starred("s.id", "song")), &[&user.id])?,
            "album": library::albums(conn, &format!("WHERE b.song_count > 0 AND {}", starred("b.id", "album")), &[&user.id])?,
            "artist": library::artists(conn, &format!("WHERE {}", starred("r.id", "artist")), &[&user.id])?,
        } }),
        "star" => set_star(conn, user, params, true)?,
        "unstar" => set_star(conn, user, params, false)?,
        "scrobble" => scrobble(conn, user, params)?,

        "getPlaylists" => {
            playlists::refresh_visible(conn, user, None).map_err(refused)?;
            let sql = format!("WHERE {} ORDER BY p.name COLLATE NOCASE", playlists::VISIBLE);
            json!({ "playlists": { "playlist": library::playlists(conn, &sql, &[&user.id])? } })
        }
        "getPlaylist" => playlist(conn, user, params.require("id")?)?,
        "createPlaylist" => create_playlist(conn, user, params)?,
        "updatePlaylist" => update_playlist(conn, user, params)?,
        "deletePlaylist" => {
            let id = params.require("id")?;
            playlists::delete(conn, user, id).map_err(refused)?;
            json!({})
        }

        "getVideos" => {
            let mut videos = library::rows(
                conn,
                "SELECT id, title, artist, album, size, path FROM videos ORDER BY artist COLLATE NOCASE, title COLLATE NOCASE",
                &[] as &[&dyn ToSql],
            )?;
            for video in &mut videos {
                video["isVideo"] = json!(true);
                video["isDir"] = json!(false);
                video["type"] = json!("video");
                video["suffix"] = json!("mp4");
                video["contentType"] = json!("video/mp4");
            }
            json!({ "videos": { "video": videos } })
        }
        _ => return Err(Failure::new(0, format!("Not implemented: {endpoint}"))),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn xml_uses_attributes_children_and_text() {
        let mut xml = String::new();
        write_xml(&mut xml, "genres", &json!({ "genre": [{ "songCount": 2, "value": "R&B" }], "note": "a \"b\"\n" }));
        assert_eq!(xml, "<genres note=\"a &quot;b&quot;&#10;\"><genre songCount=\"2\">R&amp;B</genre></genres>");
    }
}
