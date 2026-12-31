//! Smart playlists: songs chosen by rules, such as `{ "match": "all", "rules": [{ "field": "plays", "op": "atMost",
//! "value": 0 }], "sort": "added", "descending": true, "songs": 50, "minutes": null }`.

use anyhow::Result;
use r2d2_sqlite::rusqlite::{Connection, types::Value as Sql};
use serde_json::{Value, json};

use crate::{auth::sha256, db::now_ms};

const MAX_RULES: usize = 20;
const MAX_TEXT: usize = 200;
/// Of any smart playlist, even without a limit of its own.
const MAX_SONGS: u64 = 2000;
const MAX_NUMBER: f64 = 1_000_000.0;
const DAY_MS: i64 = 24 * 60 * 60 * 1000;

const SORTS: [(&str, &str); 8] = [
    ("title", "s.title COLLATE NOCASE"),
    ("artist", "s.artist COLLATE NOCASE"),
    ("year", "coalesce(s.year, 0)"),
    ("duration", "s.duration"),
    ("added", "s.created_at"),
    ("plays", "coalesce(a.play_count, 0)"),
    ("lastPlayed", "coalesce(a.last_played, 0)"),
    ("random", "s.id"),
];

/// Condition of a rule and its value, or `None` if it isn't valid. Nothing the user writes becomes part of the SQL.
fn condition(rule: &Value, now: i64) -> Option<(&'static str, Option<Sql>)> {
    let text = || {
        let text = rule["value"].as_str()?.trim();
        (!text.is_empty() && text.chars().count() <= MAX_TEXT).then(|| Sql::from(text.to_owned()))
    };
    let number = |scale: f64| {
        let number = rule["value"].as_f64().filter(|number| (0.0..=MAX_NUMBER).contains(number))?;
        Some(Sql::from(number * scale))
    };
    let days = || Some(Sql::from(now - rule["value"].as_i64().filter(|days| (1..=36_500).contains(days))? * DAY_MS));
    Some(match (rule["field"].as_str()?, rule["op"].as_str()?) {
        ("genre", "is") => ("EXISTS (SELECT 1 FROM song_genres g WHERE g.song_id = s.id AND g.genre = ?)", Some(text()?)),
        ("genre", "isNot") => ("NOT EXISTS (SELECT 1 FROM song_genres g WHERE g.song_id = s.id AND g.genre = ?)", Some(text()?)),
        ("artist", "is") => ("s.artist = ? COLLATE NOCASE", Some(text()?)),
        ("artist", "isNot") => ("s.artist <> ? COLLATE NOCASE", Some(text()?)),
        ("artist", "contains") => ("instr(lower(s.artist), lower(?)) > 0", Some(text()?)),
        ("year", "is") => ("s.year = ?", Some(number(1.0)?)),
        ("year", "atLeast") => ("s.year >= ?", Some(number(1.0)?)),
        ("year", "atMost") => ("(s.year > 0 AND s.year <= ?)", Some(number(1.0)?)),
        ("plays", "is") => ("coalesce(a.play_count, 0) = ?", Some(number(1.0)?)),
        ("plays", "atLeast") => ("coalesce(a.play_count, 0) >= ?", Some(number(1.0)?)),
        ("plays", "atMost") => ("coalesce(a.play_count, 0) <= ?", Some(number(1.0)?)),
        ("duration", "atLeast") => ("s.duration >= ?", Some(number(60.0)?)),
        ("duration", "atMost") => ("s.duration <= ?", Some(number(60.0)?)),
        ("lastPlayed", "within") => ("coalesce(a.last_played, 0) >= ?", Some(days()?)),
        ("lastPlayed", "notWithin") => ("coalesce(a.last_played, 0) < ?", Some(days()?)),
        ("added", "within") => ("s.created_at >= ?", Some(days()?)),
        ("added", "notWithin") => ("s.created_at < ?", Some(days()?)),
        ("favorite", "yes") => ("a.starred_at IS NOT NULL", None),
        ("favorite", "no") => ("a.starred_at IS NULL", None),
        ("video", "yes") => ("EXISTS (SELECT 1 FROM video_songs v WHERE v.song_id = s.id)", None),
        ("video", "no") => ("NOT EXISTS (SELECT 1 FROM video_songs v WHERE v.song_id = s.id)", None),
        _ => return None,
    })
}

/// The rules with only what is known, ready to be saved. `None` if something isn't valid.
pub fn clean(body: &Value) -> Option<Value> {
    let rules = body["rules"].as_array().filter(|rules| (1..=MAX_RULES).contains(&rules.len()))?;
    let mut kept = Vec::new();
    for rule in rules {
        condition(rule, now_ms())?;
        kept.push(json!({ "field": rule["field"], "op": rule["op"], "value": rule["value"] }));
    }
    let sort = body["sort"].as_str().unwrap_or("title");
    SORTS.iter().find(|(name, _)| *name == sort)?;
    let limit = |name: &str, most: u64| match &body[name] {
        Value::Null => Some(Value::Null),
        value => value.as_u64().filter(|number| (1..=most).contains(number)).map(Value::from),
    };
    Some(json!({
        "match": if body["match"] == "any" { "any" } else { "all" },
        "rules": kept, "sort": sort, "descending": body["descending"] == true,
        "songs": limit("songs", MAX_SONGS)?, "minutes": limit("minutes", 100_000)?,
    }))
}

/// Songs that follow the rules, for the plays and favorites of `owner_id`. `seed` keeps a random order for a day.
pub fn songs(conn: &Connection, owner_id: &str, seed: &str, smart: &Value, most: Option<u64>) -> Result<Vec<String>> {
    let now = now_ms();
    let mut conditions = Vec::new();
    let mut values = vec![Sql::from(owner_id.to_owned())];
    for rule in smart["rules"].as_array().into_iter().flatten() {
        if let Some((sql, value)) = condition(rule, now) {
            conditions.push(sql);
            values.extend(value);
        }
    }
    if conditions.is_empty() {
        return Ok(Vec::new());
    }
    let sort = SORTS.iter().find(|(name, _)| smart["sort"] == *name).unwrap_or(&SORTS[0]);
    let sql = format!(
        "SELECT s.id, s.duration FROM songs s
         LEFT JOIN annotations a ON a.user_id = ? AND a.item_type = 'song' AND a.item_id = s.id
         WHERE s.missing = 0 AND ({}) ORDER BY {} {}, s.title COLLATE NOCASE, s.id",
        conditions.join(if smart["match"] == "any" { " OR " } else { " AND " }),
        sort.1,
        if smart["descending"] == true { "DESC" } else { "ASC" },
    );
    let mut found: Vec<(String, f64)> = conn
        .prepare_cached(&sql)?
        .query_map(r2d2_sqlite::rusqlite::params_from_iter(values), |row| Ok((row.get(0)?, row.get(1)?)))?
        .collect::<Result<_, _>>()?;
    if sort.0 == "random" {
        let day = now / DAY_MS;
        found.sort_by_cached_key(|(id, _)| sha256(&format!("{seed}{day}{id}")));
    }
    let count = smart["songs"].as_u64().unwrap_or(MAX_SONGS).min(most.unwrap_or(MAX_SONGS)).min(MAX_SONGS);
    let mut left = smart["minutes"].as_u64().map_or(f64::INFINITY, |minutes| minutes as f64 * 60.0);
    // The first song that doesn't fit ends the list, so the order is respected
    let fits = found.into_iter().take(count as usize).take_while(|(_, duration)| {
        left -= duration;
        left >= 0.0
    });
    Ok(fits.map(|(id, _)| id).collect())
}
