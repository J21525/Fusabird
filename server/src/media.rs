//! Audio, covers and videos. Everything is served from files, so range requests always work.

use std::{
    collections::HashMap,
    fs,
    io::Cursor,
    path::{Path, PathBuf},
    process::Stdio,
    sync::{Arc, LazyLock, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};

use anyhow::{Context, Result, bail};
use axum::{
    body::Body,
    http::{HeaderValue, Request, StatusCode, header},
    response::{IntoResponse, Response},
};
use lofty::{file::TaggedFileExt, probe::Probe};
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension};
use serde_json::{Value, json};
use tokio::{process::Command, sync::Semaphore};
use tower::ServiceExt;
use tower_http::services::ServeFile;

use crate::{config::Config, db::random_hex, performance::Limits, scan};

const COVER_SIZES: &[u32] = &[100, 200, 300, 400, 500, 800, 1200];

pub static RESIZERS: Semaphore = Semaphore::const_new(4);
static IN_FLIGHT: LazyLock<Mutex<HashMap<PathBuf, Arc<tokio::sync::Mutex<()>>>>> = LazyLock::new(Default::default);

pub async fn serve(path: &Path, content_type: Option<&'static str>, cache: &'static str, request: Request<Body>) -> Response {
    let mut response = match ServeFile::new(path).oneshot(request).await {
        Ok(response) => response.map(Body::new),
        Err(never) => match never {},
    };
    if response.status().is_success() {
        if let Some(content_type) = content_type {
            response.headers_mut().insert(header::CONTENT_TYPE, HeaderValue::from_static(content_type));
        }
        response.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static(cache));
    }
    response
}

/* Transcoding */

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Target {
    extension: &'static str,
    pub content_type: &'static str,
    args: &'static [&'static str],
    pub bit_rate: u32,
}

/// `None` means the original file should be sent.
pub fn target(format: Option<&str>, max_bit_rate: u32, original_bit_rate: u32) -> Option<Target> {
    let limit = if max_bit_rate == 0 { 320 } else { max_bit_rate.clamp(32, 320) };
    let (extension, content_type, args): (_, _, &'static [&'static str]) = match format {
        Some("raw") => return None,
        Some("opus") => ("ogg", "audio/ogg", &["-c:a", "libopus", "-f", "ogg"]),
        Some("aac" | "m4a") => ("m4a", "audio/mp4", &["-c:a", "aac", "-movflags", "+faststart", "-f", "ipod"]),
        Some("mp3") => ("mp3", "audio/mpeg", &["-c:a", "libmp3lame", "-f", "mp3"]),
        _ if max_bit_rate == 0 || original_bit_rate <= limit => return None,
        _ => ("mp3", "audio/mpeg", &["-c:a", "libmp3lame", "-f", "mp3"]),
    };
    // Rounded so arbitrary values can't fill the cache with near-identical files.
    Some(Target { extension, content_type, args, bit_rate: limit.div_ceil(16) * 16 })
}

/// Converts once and keeps the result, so seeking is exact and replays cost nothing.
pub async fn transcode(
    config: Arc<Config>,
    limits: Arc<Limits>,
    song_id: String,
    source: PathBuf,
    target: Target,
) -> Result<PathBuf> {
    // Detached from the request: a client that skips the song doesn't throw the work away.
    tokio::spawn(async move {
        let mtime = tokio::fs::metadata(&source).await?.modified()?.duration_since(UNIX_EPOCH)?.as_millis();
        let dir = config.data_dir.join("transcodes");
        let output = dir.join(format!("{song_id}-{mtime}-{}.{}", target.bit_rate, target.extension));

        let lock = IN_FLIGHT.lock().unwrap().entry(output.clone()).or_default().clone();
        let result = async {
            let _guard = lock.lock().await;
            if tokio::fs::try_exists(&output).await? {
                let file = fs::File::options().append(true).open(&output)?;
                let _ = file.set_modified(SystemTime::now()); // marks it as recently used
                return Ok(output.clone());
            }
            let _permit = limits.encoder().await?;
            let partial = dir.join(format!("{}.part", random_hex::<8>()));
            // Other programs go first; on an idle machine it takes the same time
            let mut command = if cfg!(unix) && limits.settings().low_priority {
                let mut nice = Command::new("nice");
                nice.args(["-n", "19"]).arg(&config.ffmpeg);
                nice
            } else {
                Command::new(&config.ffmpeg)
            };
            let status = command
                .args(["-nostdin", "-v", "error", "-i"])
                .arg(&source)
                .args(["-map", "0:a:0", "-map_metadata", "-1", "-b:a", &format!("{}k", target.bit_rate)])
                .args(target.args)
                .arg(&partial)
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .kill_on_drop(true)
                .status()
                .await
                .with_context(|| format!("could not run {}", config.ffmpeg))?;
            if !status.success() {
                let _ = tokio::fs::remove_file(&partial).await;
                bail!("ffmpeg could not convert {}", source.display());
            }
            tokio::fs::rename(&partial, &output).await?;
            prune(&dir, limits.settings().cache_bytes(), &output);
            Ok(output.clone())
        }
        .await;
        IN_FLIGHT.lock().unwrap().remove(&output);
        result
    })
    .await?
}

fn prune(dir: &Path, limit: u64, keep: &Path) {
    let mut files: Vec<_> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| scan::extension(&entry.path()) != "part")
        .filter_map(|entry| entry.metadata().ok().and_then(|meta| Some((meta.modified().ok()?, meta.len(), entry.path()))))
        .collect();
    files.sort();
    let mut total: u64 = files.iter().map(|(_, size, _)| size).sum();
    for (_, size, path) in files {
        if total <= limit {
            break;
        }
        if path != keep && fs::remove_file(&path).is_ok() {
            total -= size;
        }
    }
}

/// Creates the cache folders and clears conversions interrupted by a restart.
pub fn prepare(config: &Config) -> Result<()> {
    for name in ["covers", "transcodes"] {
        let dir = config.data_dir.join(name);
        fs::create_dir_all(&dir).with_context(|| format!("could not create {}", dir.display()))?;
        for entry in fs::read_dir(&dir)?.flatten().filter(|entry| scan::extension(&entry.path()) == "part") {
            fs::remove_file(entry.path())?;
        }
    }
    Ok(())
}

/* Covers */

/// Image file, or audio file with embedded art, for a cover id.
pub fn cover_source(conn: &Connection, id: &str, user_id: &str) -> Result<Option<PathBuf>> {
    let (kind, key) = id.split_once('-').unwrap_or(("", id));
    // The photo of an artist has the version of its image after a `_`
    let key = if kind == "ar" { key.split('_').next().unwrap_or(key) } else { key };
    let sql = match kind {
        "al" => "SELECT cover_source FROM albums WHERE id = ?1 AND ?2 <> ''",
        "ar" => {
            "SELECT cover_source FROM albums WHERE artist_id = ?1 AND song_count > 0 AND cover_source IS NOT NULL AND ?2 <> ''
             ORDER BY year DESC LIMIT 1"
        }
        _ => "SELECT b.cover_source FROM songs s JOIN albums b ON b.id = s.album_id WHERE s.id = ?1 AND ?2 <> ''",
    };
    let source: Option<Option<String>> = conn.query_row(sql, [key, user_id], |row| row.get(0)).optional()?;
    Ok(source.flatten().map(PathBuf::from))
}

/// Resized JPEG, generated on first use. Blocking.
pub fn cover(config: &Config, source: &Path, size: u32) -> Result<PathBuf> {
    let size = COVER_SIZES.iter().copied().find(|step| *step >= size).unwrap_or(1200);
    let mtime = fs::metadata(source)?.modified()?.duration_since(UNIX_EPOCH)?.as_millis();
    let key = crate::auth::sha256(&format!("{}\0{mtime}", source.display()));
    let dir = config.data_dir.join("covers");
    let output = dir.join(format!("{}-{size}.jpg", &key[..32]));
    if output.is_file() {
        return Ok(output);
    }

    let is_image = ["jpg", "jpeg", "png", "webp"].contains(&scan::extension(source).as_str());
    let data = if is_image {
        fs::read(source)?
    } else {
        let tagged = Probe::open(source)?.guess_file_type()?.read()?;
        let picture = tagged.tags().iter().find_map(|tag| tag.pictures().first());
        picture.context("the file has no embedded cover")?.data().to_vec()
    };
    let mut reader = image::ImageReader::new(Cursor::new(data)).with_guessed_format()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(12_000);
    limits.max_image_height = Some(12_000);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let image = reader.decode()?;
    let image = if image.width().max(image.height()) > size { image.thumbnail(size, size) } else { image };

    save_jpeg(&dir, output, &image.to_rgb8())
}

fn save_jpeg(dir: &Path, output: PathBuf, image: &image::RgbImage) -> Result<PathBuf> {
    let mut jpeg = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, 85).encode_image(image)?;
    let partial = dir.join(format!("{}.part", random_hex::<8>()));
    fs::write(&partial, jpeg)?;
    fs::rename(&partial, &output)?;
    Ok(output)
}

/// 4 or 9 covers in a square. One that can't be read leaves its place dark. Blocking.
pub fn collage(config: &Config, sources: &[PathBuf], size: u32) -> Result<PathBuf> {
    if let [source] = sources {
        return cover(config, source, size);
    }
    let size = COVER_SIZES.iter().copied().find(|step| *step >= size).unwrap_or(1200);
    let names: Vec<String> = sources
        .iter()
        .map(|source| {
            let mtime = fs::metadata(source).and_then(|meta| meta.modified()).ok();
            let mtime = mtime.and_then(|time| time.duration_since(UNIX_EPOCH).ok()).map_or(0, |time| time.as_millis());
            format!("{}\0{mtime}", source.display())
        })
        .collect();
    let dir = config.data_dir.join("covers");
    let output = dir.join(format!("{}-{size}.jpg", &crate::auth::sha256(&names.join("\0"))[..32]));
    if output.is_file() {
        return Ok(output);
    }
    let side = if sources.len() >= 9 { 3 } else { 2 };
    let cell = size.div_ceil(side);
    let mut canvas = image::RgbImage::from_pixel(size, size, image::Rgb([29, 48, 53]));
    for (index, source) in sources.iter().enumerate() {
        let (column, row) = (index as u32 % side, index as u32 / side);
        match cover(config, source, cell).and_then(|file| Ok(image::open(file)?)) {
            Ok(image) => {
                let image = image.resize_to_fill(cell, cell, image::imageops::FilterType::Triangle).to_rgb8();
                image::imageops::replace(&mut canvas, &image, i64::from(column * cell), i64::from(row * cell));
            }
            Err(error) => tracing::warn!(%error, "a cover is missing in a collage"),
        }
    }
    save_jpeg(&dir, output, &canvas)
}

/// The color, darker towards the bottom.
pub fn color_cover(color: &str) -> Response {
    let svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="{color}"/><stop offset="1" stop-color="{color}" stop-opacity=".45"/></linearGradient></defs><path d="M0 0h96v96H0z"/><path fill="url(#a)" d="M0 0h96v96H0z"/></svg>"##
    );
    ([(header::CONTENT_TYPE, "image/svg+xml"), (header::CACHE_CONTROL, "private, max-age=604800")], svg).into_response()
}

/// Browsers draw the body of a 404 image, and the web client doesn't cache it, so a cover added later shows up.
pub fn placeholder() -> Response {
    const SVG: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><path fill="#1d3035" d="M0 0h96v96H0z"/><g fill="none" stroke="#54707a" stroke-width="2"><circle cx="48" cy="48" r="26"/><circle cx="48" cy="48" r="8"/></g></svg>"##;
    (StatusCode::NOT_FOUND, [(header::CONTENT_TYPE, "image/svg+xml"), (header::CACHE_CONTROL, "no-store")], SVG).into_response()
}

/* Videos */

/// Resolves a decoded URL path inside `root`. Rejects anything that isn't a plain, visible name.
pub fn resolve(root: &Path, relative: &str) -> Option<PathBuf> {
    let mut path = root.to_path_buf();
    for segment in relative.split('/').filter(|segment| !segment.is_empty()) {
        if segment.starts_with('.') || segment.contains(['\\', ':', '\0']) {
            return None;
        }
        path.push(segment);
    }
    Some(path)
}

/// Same shape as nginx's JSON autoindex, which the web client walks to build its catalog.
pub fn list_dir(dir: &Path) -> Vec<Value> {
    let mut items: Vec<(String, Value)> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().into_string().ok().filter(|name| !name.starts_with('.'))?;
            let meta = fs::metadata(entry.path()).ok()?;
            let mtime = httpdate(meta.modified().ok()?);
            let item = if meta.is_dir() {
                json!({ "name": name, "type": "directory", "mtime": mtime })
            } else if scan::extension(&entry.path()) == scan::VIDEO {
                json!({ "name": name, "type": "file", "mtime": mtime, "size": meta.len() })
            } else {
                return None;
            };
            Some((name, item))
        })
        .collect();
    items.sort_by(|a, b| a.0.cmp(&b.0));
    items.into_iter().map(|(_, item)| item).collect()
}

fn httpdate(time: SystemTime) -> String {
    httpdate::fmt_http_date(time)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn video_paths_stay_inside_the_folder() {
        let root = Path::new("videos");
        assert_eq!(resolve(root, "Queen/Jazz/"), Some(root.join("Queen").join("Jazz")));
        for path in ["../secret", "a/../../b", "C:/Windows", "a\\..\\b", ".hidden/x", "a/\0"] {
            assert_eq!(resolve(root, path), None, "{path:?}");
        }
    }

    #[test]
    fn originals_are_sent_unless_a_conversion_is_needed() {
        assert_eq!(target(Some("raw"), 128, 900), None);
        assert_eq!(target(None, 0, 900), None);
        assert_eq!(target(None, 192, 128), None);
        assert_eq!(target(None, 192, 900).unwrap().content_type, "audio/mpeg");
        assert_eq!(target(Some("opus"), 9999, 900).unwrap().bit_rate, 320);
        assert_eq!(target(Some("mp3"), 100, 900).unwrap().bit_rate, 112);
    }

    #[test]
    fn the_transcode_cache_drops_the_oldest_files_first() {
        let dir = tempfile::tempdir().unwrap();
        for (index, name) in ["a", "b", "c"].iter().enumerate() {
            let path = dir.path().join(name);
            fs::write(&path, [0; 10]).unwrap();
            let time = UNIX_EPOCH + std::time::Duration::from_secs(1000 + index as u64);
            fs::File::options().append(true).open(path).unwrap().set_modified(time).unwrap();
        }
        prune(dir.path(), 20, &dir.path().join("a"));
        assert!(dir.path().join("a").exists() && !dir.path().join("b").exists() && dir.path().join("c").exists());
    }
}
