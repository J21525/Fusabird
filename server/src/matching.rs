//! Which video belongs to each song. Artist and album come from the folders, and the file is named after the song:
//! `Artist/Album/Title.mp4`, `Artist/Singles/Title.mp4`, `Artist/Title.mp4` or `Artist - Title.mp4`.
//!
//! - Exact: artist and title must equal the song's, including parentheses and text such as "Remastered 2014"; only
//!   case, accents and punctuation are ignored. A video in an album folder is only for songs from that album.
//! - Flexible: also ignores "remaster", tries the title without parentheses, and accepts other albums and files
//!   without an artist.
//!
//! A song chosen by an administrator always wins.

use std::collections::{HashMap, HashSet};

use anyhow::Result;
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, params};

/// Accented Latin letters and their plain form.
const FOLD: &[(char, &str)] = &[
    ('a', "àáâãäåāăąǎǟǡǻȁȃȧḁạảấầẩẫậắằẳẵặ"),
    ('b', "ḃḅḇ"),
    ('c', "çćĉċčḉ"),
    ('d', "ďḋḍḏḑḓ"),
    ('e', "èéêëēĕėęěȅȇȩḕḗḙḛḝẹẻẽếềểễệ"),
    ('f', "ḟ"),
    ('g', "ĝğġģǧǵḡ"),
    ('h', "ĥȟḣḥḧḩḫẖ"),
    ('i', "ìíîïĩīĭįǐȉȋḭḯỉị"),
    ('j', "ĵǰ"),
    ('k', "ķǩḱḳḵ"),
    ('l', "ĺļľḷḹḻḽ"),
    ('m', "ḿṁṃ"),
    ('n', "ñńņňǹṅṇṉṋ"),
    ('o', "òóôõöōŏőơǒǫǭȍȏȫȭȯȱṍṏṑṓọỏốồổỗộớờởỡợ"),
    ('p', "ṕṗ"),
    ('r', "ŕŗřȑȓṙṛṝṟ"),
    ('s', "śŝşšșṡṣṥṧṩ"),
    ('t', "ţťțṫṭṯṱẗ"),
    ('u', "ùúûüũūŭůűųưǔǖǘǚǜȕȗṳṵṷṹṻụủứừửữự"),
    ('v', "ṽṿ"),
    ('w', "ŵẁẃẅẇẉẘ"),
    ('x', "ẋẍ"),
    ('y', "ýÿŷȳẏẙỳỵỷỹ"),
    ('z', "źżžẑẓẕ"),
];

fn fold(c: char) -> char {
    if c.is_ascii() { c } else { FOLD.iter().find(|(_, accented)| accented.contains(c)).map_or(c, |(plain, _)| *plain) }
}

fn words(text: &str, any_script: bool) -> String {
    let mut out = String::with_capacity(text.len());
    let mut space = false;
    for c in text.to_lowercase().chars() {
        let word = match c {
            '\u{300}'..='\u{36f}' | '\'' | '’' | '`' => continue,
            '&' => {
                if !out.is_empty() {
                    out.push(' ');
                }
                out.push_str("and");
                space = true;
                continue;
            }
            c => fold(c),
        };
        if word.is_ascii_alphanumeric() || any_script && word.is_alphanumeric() {
            if space && !out.is_empty() {
                out.push(' ');
            }
            out.push(word);
            space = false;
        } else {
            space = true;
        }
    }
    out
}

/// Text to compare names with. Names without any Latin letter or digit keep their own script.
pub fn normalize(text: &str) -> String {
    let latin = words(text, false);
    if latin.is_empty() { words(text, true) } else { latin }
}

/// Settings that versions before 2.3.0 read from the file name.
#[derive(Debug, Default, PartialEq)]
pub struct Tags {
    pub offset: Option<f64>,
    pub rate: Option<f64>,
    pub loops: bool,
    pub year: Option<i64>,
    pub album: Option<String>,
}

/// The number a text starts with: `9`, `-1.5`, `1,05`, `9s`.
fn number(text: &str) -> Option<f64> {
    let text = text.trim().replace(',', ".");
    let mut end = 0;
    let mut dot = false;
    for (index, c) in text.char_indices() {
        match c {
            '-' | '+' if index == 0 => {}
            '.' if !dot => dot = true,
            c if c.is_ascii_digit() => {}
            _ => break,
        }
        end = index + 1;
    }
    text[..end].trim_end_matches('.').parse().ok()
}

impl Tags {
    /// Reads the content of a bracket. False when it is part of the title, like "[Take 18]".
    fn read(&mut self, content: &str) -> bool {
        let tokens: Vec<(String, &str)> = content
            .split(';')
            .map(str::trim)
            .filter(|token| !token.is_empty())
            .map(|token| {
                let (key, value) = token.split_once('=').unwrap_or((token, ""));
                (key.trim().to_lowercase(), value.trim())
            })
            .collect();
        if tokens.is_empty() || !tokens.iter().all(|(key, _)| ["year", "album", "offset", "rate", "loop"].contains(&key.as_str())) {
            return false;
        }
        for (key, value) in tokens {
            match key.as_str() {
                "loop" => self.loops = true,
                "offset" => self.offset = number(value).or(self.offset),
                "rate" => self.rate = number(value).filter(|rate| *rate > 0.0).or(self.rate),
                "year" => self.year = number(value).map(|year| year.round() as i64).or(self.year),
                _ if !value.is_empty() => self.album = Some(value.into()),
                _ => {}
            }
        }
        true
    }
}

#[derive(Debug, PartialEq)]
pub struct Name {
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub tags: Tags,
}

/// Splits at every dash surrounded by spaces.
fn split_dashes(text: &str) -> Vec<&str> {
    let chars: Vec<(usize, char)> = text.char_indices().collect();
    let mut parts = Vec::new();
    let (mut start, mut index) = (0, 0);
    while index + 2 < chars.len() {
        let [(from, before), (_, dash), (last, after)] = [chars[index], chars[index + 1], chars[index + 2]];
        if before.is_whitespace() && ['-', '–', '—'].contains(&dash) && after.is_whitespace() {
            parts.push(&text[start..from]);
            start = last + after.len_utf8();
            index += 3;
        } else {
            index += 1;
        }
    }
    parts.push(&text[start..]);
    parts
}

pub fn parse_path(path: &str) -> Name {
    let segments: Vec<&str> = path.split('/').collect();
    let (file, folders) = segments.split_last().unwrap_or((&path, &[]));
    let stem = file.rsplit_once('.').map_or(*file, |(stem, _)| stem);

    let mut tags = Tags::default();
    let mut clean = String::new();
    let mut rest = stem;
    while let Some(start) = rest.find('[') {
        let Some(length) = rest[start..].find(']') else { break };
        let after = start + length + 1;
        clean.push_str(if tags.read(&rest[start + 1..after - 1]) { rest[..start].trim_end() } else { &rest[..after] });
        rest = &rest[after..];
    }
    clean.push_str(rest);
    let clean = clean.trim();

    let is_singles = |folder: &str| {
        let singles = ["single", "singles", "no album", "sencillo", "sencillos", "sin album", "sin álbum"];
        singles.contains(&folder.to_lowercase().as_str())
    };
    let mut artist = folders.first().map(|folder| folder.to_string());
    let album = folders.get(1).filter(|folder| !is_singles(folder)).map(|folder| folder.to_string());
    let mut title = clean.to_string();
    let parts = split_dashes(clean);
    if parts.len() > 1 {
        let same_artist = artist.as_ref().is_some_and(|artist| normalize(parts[0]) == normalize(artist));
        if artist.is_none() || same_artist {
            title = parts[1..].join(" - ");
        }
        artist.get_or_insert_with(|| parts[0].into());
    }
    Name { title, artist: artist.filter(|artist| !artist.is_empty()), album, tags }
}

/// Replaces every "(2009 Remastered)" and similar with a space.
fn without_remaster(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let is = |index: usize, word: &str| {
        word.chars().enumerate().all(|(offset, c)| chars.get(index + offset).is_some_and(|found| found.to_ascii_lowercase() == c))
    };
    let is_year = |from: usize| (from..from + 4).all(|index| chars.get(index).is_some_and(char::is_ascii_digit));
    let spaces_after = |mut index: usize| {
        while chars.get(index).is_some_and(|c| c.is_whitespace()) {
            index += 1;
        }
        index
    };
    let mut out = String::new();
    let (mut copied, mut index) = (0, 0);
    while index < chars.len() {
        if !is(index, "remaster") {
            index += 1;
            continue;
        }
        let spaces_before = |mut index: usize| {
            while index > copied && chars[index - 1].is_whitespace() {
                index -= 1;
            }
            index
        };
        let mut start = spaces_before(index);
        if start < index && start >= copied + 4 && is_year(start - 4) {
            start = spaces_before(start - 4);
        }
        if start > copied && ['(', '['].contains(&chars[start - 1]) {
            start -= 1;
        }
        let mut end = index + "remaster".len();
        if is(end, "ed") {
            end += 2;
        }
        let year = spaces_after(end);
        if year > end && is_year(year) {
            end = year + 4;
        }
        end = spaces_after(end);
        if chars.get(end).is_some_and(|c| [')', ']'].contains(c)) {
            end += 1;
        }
        out.extend(&chars[copied..start]);
        out.push(' ');
        (copied, index) = (end, end);
    }
    out.extend(&chars[copied..]);
    out
}

fn without_brackets(text: &str) -> String {
    let mut out = String::new();
    let mut rest = text;
    while let Some(start) = rest.find(['(', '[']) {
        let Some(length) = rest[start..].find([')', ']']) else { break };
        out.push_str(&rest[..start]);
        out.push(' ');
        rest = &rest[start + length + 1..];
    }
    out + rest
}

fn loose_titles(title: &str) -> Vec<String> {
    let clean = without_remaster(title);
    let trimmed = clean.trim_end();
    let clean = match trimmed.strip_suffix(['-', '–', '—']) {
        Some(before) if before.ends_with(char::is_whitespace) => before,
        _ => clean.as_str(),
    };
    let mut titles = vec![normalize(clean), normalize(&without_brackets(clean))];
    titles.dedup();
    titles.retain(|title| !title.is_empty());
    titles
}

struct Video {
    path: String,
    title: String,
    artist: String,
    folder_album: Option<String>,
    only_year: Option<i64>,
    only_album: Option<String>,
}

impl Video {
    fn new(path: &str, only_year: Option<i64>, only_album: Option<&str>) -> Self {
        let name = parse_path(path);
        Self {
            path: path.into(),
            title: name.title,
            artist: normalize(name.artist.as_deref().unwrap_or_default()),
            folder_album: name.album.as_deref().map(normalize),
            only_year,
            only_album: only_album.map(normalize),
        }
    }

    fn accepts(&self, year: Option<i64>, album: &str, check_folder: bool) -> bool {
        (self.only_year.is_none() || self.only_year == year)
            && self.only_album.as_ref().is_none_or(|only| only == album)
            && (!check_folder || self.folder_album.as_ref().is_none_or(|folder| folder == album))
    }

    fn specificity(&self) -> usize {
        usize::from(self.only_year.is_some()) + usize::from(self.only_album.is_some()) + usize::from(self.folder_album.is_some())
    }
}

struct Index {
    videos: Vec<Video>,
    /// Keys are (artist, title), normalized.
    exact: HashMap<(String, String), Vec<usize>>,
    loose: HashMap<(String, String), Vec<usize>>,
}

impl Index {
    fn new(videos: Vec<Video>) -> Self {
        let (mut exact, mut loose) = (HashMap::<_, Vec<usize>>::new(), HashMap::<_, Vec<usize>>::new());
        for (index, video) in videos.iter().enumerate() {
            if !video.artist.is_empty() {
                exact.entry((video.artist.clone(), normalize(&video.title))).or_default().push(index);
            }
            for title in loose_titles(&video.title) {
                loose.entry((video.artist.clone(), title)).or_default().push(index);
            }
        }
        Self { videos, exact, loose }
    }

    /// Among videos with the same name, the most specific one that accepts the song.
    fn pick(&self, found: Option<&Vec<usize>>, year: Option<i64>, album: &str, flexible: bool) -> Option<&Video> {
        let found = found?;
        let album = normalize(album);
        let mut best: Option<&Video> = None;
        for video in found.iter().map(|index| &self.videos[*index]).filter(|video| video.accepts(year, &album, true)) {
            if best.is_none_or(|best| video.specificity() > best.specificity()) {
                best = Some(video);
            }
        }
        best.or_else(|| {
            let mut others = found.iter().map(|index| &self.videos[*index]);
            if flexible { others.find(|video| video.accepts(year, &album, false)) } else { None }
        })
    }

    fn find(&self, title: &str, artist: &str, album: &str, year: Option<i64>, flexible: bool) -> Option<&Video> {
        let artist = normalize(artist);
        let exact = self.exact.get(&(artist.clone(), normalize(title)));
        let hit = self.pick(exact, year, album, flexible);
        if hit.is_some() || !flexible {
            return hit;
        }
        let titles = loose_titles(title);
        [artist, String::new()].iter().find_map(|artist| {
            titles.iter().find_map(|title| self.pick(self.loose.get(&(artist.clone(), title.clone())), year, album, true))
        })
    }
}

/// Works out the video of every song again. Nothing is written when the result is the same.
pub fn link(conn: &Connection) -> Result<()> {
    let sql = "SELECT value FROM server_settings WHERE key = 'video_matching'";
    let matching: Option<String> = conn.query_row(sql, [], |row| row.get(0)).optional()?;
    let flexible = matching.as_deref() == Some("flexible");

    let mut videos = Vec::new();
    let mut chosen = HashMap::new();
    let mut statement = conn.prepare(
        "SELECT v.path, d.only_year, d.only_album, d.linked_song FROM videos v LEFT JOIN video_details d ON d.path = v.path
         ORDER BY v.path",
    )?;
    let mut rows = statement.query([])?;
    while let Some(row) = rows.next()? {
        let path: String = row.get(0)?;
        match row.get::<_, Option<String>>(3)? {
            Some(song) => drop(chosen.insert(song, path)),
            None => videos.push(Video::new(&path, row.get(1)?, row.get::<_, Option<String>>(2)?.as_deref())),
        }
    }

    let index = Index::new(videos);
    let mut links = HashSet::new();
    let mut statement = conn.prepare("SELECT id, title, artist, album, year FROM songs WHERE missing = 0")?;
    let mut rows = statement.query([])?;
    while let Some(row) = rows.next()? {
        let id: String = row.get(0)?;
        let (title, artist, album): (String, String, String) = (row.get(1)?, row.get(2)?, row.get(3)?);
        let path = match chosen.remove(&id) {
            Some(path) => Some(path),
            None => index.find(&title, &artist, &album, row.get(4)?, flexible).map(|video| video.path.clone()),
        };
        links.extend(path.map(|path| (id, path)));
    }

    let current: HashSet<(String, String)> = conn
        .prepare("SELECT song_id, path FROM video_songs")?
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
        .collect::<Result<_, _>>()?;
    for (song, _) in current.difference(&links) {
        conn.prepare_cached("DELETE FROM video_songs WHERE song_id = ?1")?.execute([song])?;
    }
    for (song, path) in links.difference(&current) {
        conn.prepare_cached("INSERT OR REPLACE INTO video_songs (song_id, path) VALUES (?1, ?2)")?.execute(params![song, path])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;

    /// Results of the browser code used until 2.2.0, so moving the matching to the server changes nothing.
    #[test]
    fn results_are_the_same_as_before() {
        let data: Value = serde_json::from_str(include_str!("../testdata/video_matching.json")).unwrap();
        for case in data["norm"].as_array().unwrap() {
            // Text without Latin letters used to become empty; `normalize` keeps it, as the next test checks
            assert_eq!(json!(words(case[0].as_str().unwrap(), false)), case[1], "{case}");
        }
        for case in data["names"].as_array().unwrap() {
            let name = parse_path(case[0].as_str().unwrap());
            let tags = name.tags;
            assert_eq!(json!([name.title, name.artist, name.album]), json!([case[1], case[2], case[3]]), "{case}");
            assert_eq!((tags.offset, tags.rate), (case[4].as_f64(), case[5].as_f64()), "{case}");
            assert_eq!(json!([tags.loops, tags.year, tags.album.as_deref().map(normalize)]), json!([case[6], case[7], case[8]]), "{case}");
        }
        for case in data["cases"].as_array().unwrap() {
            let videos = case["videos"].as_array().unwrap().iter().map(|path| {
                let path = path.as_str().unwrap();
                let tags = parse_path(path).tags;
                Video::new(path, tags.year, tags.album.as_deref())
            });
            let index = Index::new(videos.collect());
            for song in case["songs"].as_array().unwrap() {
                for (flexible, expected) in [(false, &song[4]), (true, &song[5])] {
                    let text = |index: usize| song[index].as_str().unwrap();
                    let found = index.find(text(0), text(1), text(2), song[3].as_i64(), flexible).map(|video| video.path.as_str());
                    let expected = expected.as_u64().map(|index| case["videos"][index as usize].as_str().unwrap());
                    assert_eq!(found, expected, "{song} flexible: {flexible}");
                }
            }
        }
    }

    #[test]
    fn names_in_other_scripts_are_kept_apart() {
        assert_ne!(normalize("夜に駆ける"), normalize("群青"));
        assert_eq!(normalize("ДДТ!"), "ддт");
        assert_eq!(normalize("ø ß"), "ø ß");
    }
}
