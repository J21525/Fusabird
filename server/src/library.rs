//! Read queries shared by the Subsonic and native APIs. Rows come out as JSON objects in the shape clients expect.

use r2d2_sqlite::rusqlite::{Connection, Result, Row, ToSql, types::ValueRef};
use serde_json::{Map, Value, json};

/// Formats a millisecond column as RFC 3339, the date format of both APIs.
macro_rules! iso {
    ($column:literal) => {
        concat!("strftime('%Y-%m-%dT%H:%M:%SZ', ", $column, " / 1000, 'unixepoch')")
    };
}

const SONG: &str = concat!(
    "SELECT s.id, s.title, s.artist, s.artist_id AS artistId, s.album, s.album_id AS albumId, s.album_artist AS albumArtist,
        s.track, s.disc AS discNumber, s.year, s.genre, s.duration, s.bit_rate AS bitRate, s.sample_rate AS sampleRate,
        s.bit_depth AS bitDepth, s.channels, s.suffix, s.size, s.path, coalesce(a.play_count, 0) AS playCount, ",
    iso!("a.last_played"),
    " AS played, ",
    iso!("a.starred_at"),
    " AS starred, ",
    iso!("s.created_at"),
    " AS created
     FROM songs s LEFT JOIN annotations a ON a.user_id = ?1 AND a.item_type = 'song' AND a.item_id = s.id "
);

const ALBUM: &str = concat!(
    "SELECT b.id, b.name, b.artist, b.artist_id AS artistId, b.song_count AS songCount, b.duration, b.year, b.genre,
        coalesce(a.play_count, 0) AS playCount, 'al-' || b.id AS coverArt, ",
    iso!("a.last_played"),
    " AS played, ",
    iso!("a.starred_at"),
    " AS starred, ",
    iso!("b.created_at"),
    " AS created
     FROM albums b LEFT JOIN annotations a ON a.user_id = ?1 AND a.item_type = 'album' AND a.item_id = b.id "
);

const ARTIST: &str = concat!(
    "SELECT r.id, r.name, 'ar-' || r.id || coalesce('_' || (SELECT max(i.id) FROM artist_images i
            WHERE i.artist_id = r.id AND i.kind = 'photo'), '') AS coverArt,
        (SELECT count(*) FROM albums b WHERE b.artist_id = r.id AND b.song_count > 0) AS albumCount, ",
    iso!("a.starred_at"),
    " AS starred
     FROM artists r LEFT JOIN annotations a ON a.user_id = ?1 AND a.item_type = 'artist' AND a.item_id = r.id "
);

const PLAYLIST: &str = concat!(
    "SELECT p.id, p.name, p.comment, p.public, u.username AS owner, 'pl-' || p.id || '_' || p.updated_at AS coverArt,
        (SELECT count(*) FROM playlist_songs i WHERE i.playlist_id = p.id) AS songCount,
        (SELECT CAST(coalesce(sum(s.duration), 0) AS INTEGER) FROM playlist_songs i JOIN songs s ON s.id = i.song_id
         WHERE i.playlist_id = p.id) AS duration, ",
    iso!("p.created_at"),
    " AS created, ",
    iso!("p.updated_at"),
    " AS changed
     FROM playlists p JOIN users u ON u.id = p.user_id "
);

/// Null columns are left out, as the Subsonic schema treats them as absent attributes.
fn object(row: &Row) -> Result<Value> {
    let mut map = Map::new();
    for (index, name) in row.as_ref().column_names().into_iter().enumerate() {
        let value = match row.get_ref(index)? {
            ValueRef::Integer(number) if name == "public" => json!(number != 0),
            ValueRef::Integer(number) => json!(number),
            ValueRef::Real(number) if name == "duration" => json!(number.round() as i64),
            ValueRef::Real(number) => json!(number),
            ValueRef::Text(text) => json!(String::from_utf8_lossy(text)),
            ValueRef::Null | ValueRef::Blob(_) => continue,
        };
        map.insert(name.into(), value);
    }
    Ok(Value::Object(map))
}

pub fn rows(conn: &Connection, sql: &str, args: &[&dyn ToSql]) -> Result<Vec<Value>> {
    conn.prepare_cached(sql)?.query_map(args, object)?.collect()
}

pub fn content_type(suffix: &str) -> &'static str {
    match suffix {
        "mp3" => "audio/mpeg",
        "flac" => "audio/flac",
        "ogg" | "opus" => "audio/ogg",
        "m4a" => "audio/mp4",
        "aac" => "audio/aac",
        "wav" => "audio/wav",
        "aiff" | "aif" => "audio/aiff",
        _ => "application/octet-stream",
    }
}

pub fn songs(conn: &Connection, tail: &str, args: &[&dyn ToSql]) -> Result<Vec<Value>> {
    let mut songs = rows(conn, &format!("{SONG}{tail}"), args)?;
    for song in &mut songs {
        let cover = format!("al-{}", song["albumId"].as_str().unwrap_or_default());
        song["contentType"] = json!(content_type(song["suffix"].as_str().unwrap_or_default()));
        song["parent"] = song["albumId"].clone();
        song["coverArt"] = json!(cover);
        song["isDir"] = json!(false);
        song["isVideo"] = json!(false);
        song["type"] = json!("music");
        song["mediaType"] = json!("song");
    }
    Ok(songs)
}

pub fn albums(conn: &Connection, tail: &str, args: &[&dyn ToSql]) -> Result<Vec<Value>> {
    rows(conn, &format!("{ALBUM}{tail}"), args)
}

pub fn artists(conn: &Connection, tail: &str, args: &[&dyn ToSql]) -> Result<Vec<Value>> {
    rows(conn, &format!("{ARTIST}{tail}"), args)
}

pub fn playlists(conn: &Connection, tail: &str, args: &[&dyn ToSql]) -> Result<Vec<Value>> {
    rows(conn, &format!("{PLAYLIST}{tail}"), args)
}

/// Same record with the field names of Navidrome's native API.
pub fn to_native(mut song: Value) -> Value {
    if let Some(map) = song.as_object_mut() {
        for (from, to) in [("track", "trackNumber"), ("played", "playDate"), ("starred", "starredAt"), ("created", "createdAt")] {
            if let Some(value) = map.remove(from) {
                map.insert(to.into(), value);
            }
        }
        let starred = map.contains_key("starredAt");
        map.insert("starred".into(), json!(starred));
    }
    song
}

/// Turns free text into an FTS5 prefix query. `None` when there is nothing to search for.
pub fn fts_query(text: &str) -> Option<String> {
    let terms: Vec<String> =
        text.split(|c: char| !c.is_alphanumeric()).filter(|term| !term.is_empty()).map(|term| format!("\"{term}\"*")).collect();
    (!terms.is_empty()).then(|| terms.join(" "))
}

/// Parses LRC. Returns the lines and whether they are timed; untimed text is returned as is.
pub fn parse_lyrics(text: &str) -> (Vec<(i64, String)>, bool) {
    let timestamp = |tag: &str| {
        let (minutes, seconds) = tag.split_once(':')?;
        let seconds: f64 = seconds.replace(':', ".").parse().ok()?;
        Some(minutes.parse::<i64>().ok()? * 60_000 + (seconds * 1000.0).round() as i64)
    };
    let mut timed = Vec::new();
    for line in text.lines() {
        let mut rest = line.trim();
        let mut starts = Vec::new();
        while let Some((tag, after)) = rest.strip_prefix('[').and_then(|inner| inner.split_once(']')) {
            let Some(start) = timestamp(tag) else { break };
            starts.push(start);
            rest = after.trim_start();
        }
        timed.extend(starts.into_iter().map(|start| (start, rest.to_owned())));
    }
    if timed.is_empty() {
        return (text.lines().map(|line| (0, line.trim().to_owned())).collect(), false);
    }
    timed.sort_by_key(|(start, _)| *start);
    (timed, true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn search_text_is_never_interpreted_as_fts_syntax() {
        assert_eq!(fts_query("ac/dc \"live\" OR*"), Some("\"ac\"* \"dc\"* \"live\"* \"OR\"*".into()));
        assert_eq!(fts_query(" \"' "), None);
    }

    #[test]
    fn lyrics_support_repeated_and_missing_timestamps() {
        let (lines, synced) = parse_lyrics("[ar:Someone]\n[00:10.50][00:01.00]Hey\n[01:00]End");
        assert!(synced);
        assert_eq!(lines, vec![(1000, "Hey".into()), (10_500, "Hey".into()), (60_000, "End".into())]);
        assert_eq!(parse_lyrics("One\nTwo"), (vec![(0, "One".into()), (0, "Two".into())], false));
    }
}
