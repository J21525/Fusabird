//! Finds the videos that may play badly. It only reads the headers of each .mp4, so it is fast and needs no other program.

use std::{
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::Path,
};

use anyhow::{Context, Result, bail, ensure};
use r2d2_sqlite::rusqlite::{Connection, params};
use serde_json::{Value, json};

/// Above this, Wi-Fi and remote connections may not keep up. The same limits as `tools/video-compressor/check-videos.sh`.
const MAX_KBPS: i64 = 8000;
/// Seconds between keyframes, which is what a browser may have to decode after a jump.
const MAX_KEYFRAME_GAP: f64 = 6.0;
/// The index of a long video takes a few megabytes. Anything larger is a damaged file.
const MAX_INDEX: u64 = 64 * 1024 * 1024;

#[derive(Debug, PartialEq)]
struct Info {
    codec: String,
    width: u16,
    height: u16,
    kbps: i64,
    fps: f64,
    /// `None` when the index doesn't list the frames, as in fragmented files.
    keyframe_gap: Option<f64>,
    is_deep_color: bool,
    index_first: bool,
}

fn number(data: &[u8], at: usize, length: usize) -> Option<u64> {
    Some(data.get(at..at.checked_add(length)?)?.iter().fold(0, |value, byte| value << 8 | u64::from(*byte)))
}

/// The boxes inside another one, as (type, content). Stops at the first one that doesn't make sense.
fn boxes(mut data: &[u8]) -> impl Iterator<Item = (&[u8], &[u8])> {
    std::iter::from_fn(move || {
        let (header, size) = match number(data, 0, 4)? {
            0 => (8, data.len()),
            1 => (16, usize::try_from(number(data, 8, 8)?).ok()?),
            size => (8, size as usize),
        };
        let (kind, content) = (data.get(4..8)?, data.get(header..size)?);
        data = &data[size..];
        Some((kind, content))
    })
}

fn child<'a>(data: &'a [u8], path: &[&[u8; 4]]) -> Option<&'a [u8]> {
    path.iter().try_fold(data, |data, wanted| boxes(data).find(|(kind, _)| kind == *wanted).map(|(_, content)| content))
}

/// Rows of `width` numbers of 32 bits, after the version and the count.
fn rows(table: &[u8], width: usize) -> impl Iterator<Item = Vec<u64>> {
    let count = number(table, 4, 4).unwrap_or(0) as usize;
    table
        .get(8..)
        .unwrap_or_default()
        .chunks_exact(width * 4)
        .take(count)
        .map(|row| row.chunks(4).filter_map(|cell| number(cell, 0, 4)).collect())
}

/// Longest time between keyframes, in the units of the track, with the number of frames and the total time.
fn frames(samples: &[u8]) -> (u64, u64, Option<u64>) {
    let runs: Vec<(u64, u64)> =
        child(samples, &[b"stts"]).into_iter().flat_map(|table| rows(table, 2)).map(|row| (row[0], row[1])).collect();
    let (count, total) = runs.iter().fold((0, 0), |(count, total), (frames, each)| (count + frames, total + frames * each));
    if count == 0 {
        return (0, 0, None);
    }
    // Without this table, every frame is a keyframe
    let Some(keyframes) = child(samples, &[b"stss"]) else { return (count, total, Some(0)) };
    let (mut run, mut before, mut elapsed) = (0, 0, 0);
    let (mut last, mut gap) = (0, 0);
    for frame in rows(keyframes, 1).map(|row| row[0].saturating_sub(1)) {
        while let Some((frames, each)) = runs.get(run).filter(|(frames, _)| before + frames <= frame) {
            before += frames;
            elapsed += frames * each;
            run += 1;
        }
        let time = elapsed + runs.get(run).map_or(0, |(_, each)| frame.saturating_sub(before) * each);
        gap = gap.max(time.saturating_sub(last));
        last = time;
    }
    (count, total, Some(gap.max(total.saturating_sub(last))))
}

fn codec(entry: &[u8], kind: &[u8]) -> (String, bool) {
    let settings = entry.get(78..).unwrap_or_default();
    let byte = |name: &[u8; 4], at: usize| child(settings, &[name]).and_then(|content| content.get(at).copied()).unwrap_or(0);
    match kind {
        // Profiles High 10, High 4:2:2 and High 4:4:4
        b"avc1" | b"avc3" => ("h264".into(), [110, 122, 244].contains(&byte(b"avcC", 1))),
        b"hvc1" | b"hev1" => ("hevc".into(), byte(b"hvcC", 17) & 7 > 0),
        b"av01" => ("av1".into(), byte(b"av1C", 2) & 0x40 > 0),
        b"vp09" => ("vp9".into(), byte(b"vpcC", 6) >> 4 > 8),
        b"mp4v" => ("mpeg4".into(), false),
        other => (String::from_utf8_lossy(other).trim().to_lowercase(), false),
    }
}

fn describe(index: &[u8], size: u64, index_first: bool) -> Option<Info> {
    let track = boxes(index)
        .filter(|(kind, _)| kind == b"trak")
        .filter_map(|(_, track)| child(track, &[b"mdia"]))
        .find(|media| child(media, &[b"hdlr"]).and_then(|handler| handler.get(8..12)) == Some(b"vide"))?;
    let samples = child(track, &[b"minf", b"stbl"])?;
    let (kind, entry) = boxes(child(samples, &[b"stsd"])?.get(8..)?).next()?;
    let (codec, is_deep_color) = codec(entry, kind);

    let header = child(track, &[b"mdhd"])?;
    let scale = number(header, if header.first() == Some(&1) { 20 } else { 12 }, 4).filter(|scale| *scale > 0)? as f64;
    let (count, total, gap) = frames(samples);
    let seconds = total as f64 / scale;
    let per_second = |amount: f64| if seconds > 0.0 { amount / seconds } else { 0.0 };
    Some(Info {
        codec,
        width: number(entry, 24, 2)? as u16,
        height: number(entry, 26, 2)? as u16,
        kbps: per_second(size as f64 * 8.0 / 1000.0) as i64,
        fps: per_second(count as f64),
        keyframe_gap: gap.map(|gap| gap as f64 / scale),
        is_deep_color,
        index_first,
    })
}

fn read(path: &Path) -> Result<Info> {
    let mut file = File::open(path)?;
    let size = file.metadata()?.len();
    let (mut position, mut index_first) = (0, true);
    while position + 8 <= size {
        let mut header = [0; 16];
        file.seek(SeekFrom::Start(position))?;
        let available = (size - position).min(16) as usize;
        file.read_exact(&mut header[..available])?;
        let (start, length) = match number(&header, 0, 4).unwrap_or(0) {
            0 => (8, size - position),
            1 => (16, number(&header, 8, 8).unwrap_or(0)),
            length => (8, length),
        };
        ensure!(length >= start && length <= size - position, "damaged file");
        match &header[4..8] {
            b"moov" => {
                ensure!(length <= MAX_INDEX, "the index is too large");
                let mut index = vec![0; (length - start) as usize];
                file.seek(SeekFrom::Start(position + start))?;
                file.read_exact(&mut index)?;
                return describe(&index, size, index_first).context("no video track");
            }
            b"mdat" => index_first = false,
            _ => {}
        }
        position += length;
    }
    bail!("no index")
}

/// Checks the videos that are new or have changed. Each one is saved on its own, so nothing else has to wait.
pub fn check(conn: &Connection, videos_dir: &Path) -> Result<()> {
    conn.execute("DELETE FROM video_health WHERE path NOT IN (SELECT path FROM videos)", [])?;
    let pending: Vec<(String, i64, i64)> = conn
        .prepare(
            "SELECT v.path, v.size, v.mtime FROM videos v LEFT JOIN video_health h ON h.path = v.path AND h.size = v.size AND h.mtime = v.mtime
             WHERE h.path IS NULL ORDER BY v.path",
        )?
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
        .collect::<Result<_, _>>()?;
    for (path, size, mtime) in pending {
        let info =
            read(&videos_dir.join(&path)).inspect_err(|error| tracing::warn!(path, %error, "this video can't be read")).ok();
        let mut save = conn.prepare_cached(
            "INSERT OR REPLACE INTO video_health (path, size, mtime, codec, width, height, kbps, fps, keyframe_gap, is_deep_color, index_first)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        )?;
        match info {
            None => save.execute(params![path, size, mtime, None::<String>, 0, 0, 0, 0, None::<f64>, false, true])?,
            Some(info) => save.execute(params![
                path,
                size,
                mtime,
                info.codec,
                info.width,
                info.height,
                info.kbps,
                info.fps,
                info.keyframe_gap,
                info.is_deep_color,
                info.index_first
            ])?,
        };
    }
    Ok(())
}

/// Every checked video with its problems: `unreadable`, `codec`, `color`, `index`, `bitrate` and `keyframes`.
pub fn list(conn: &Connection) -> Result<Value> {
    let videos = conn
        .prepare("SELECT path, codec, width, height, kbps, fps, keyframe_gap, is_deep_color, index_first FROM video_health ORDER BY path")?
        .query_map([], |row| {
            let codec: Option<String> = row.get(1)?;
            let (kbps, gap): (i64, Option<f64>) = (row.get(4)?, row.get(6)?);
            let (is_deep_color, index_first): (bool, bool) = (row.get(7)?, row.get(8)?);
            let problems: Vec<&str> = match codec.as_deref() {
                None => vec!["unreadable"],
                Some(codec) => [
                    (codec != "h264", "codec"),
                    (is_deep_color, "color"),
                    (!index_first, "index"),
                    (kbps > MAX_KBPS, "bitrate"),
                    (gap.is_some_and(|gap| gap > MAX_KEYFRAME_GAP), "keyframes"),
                ]
                .into_iter()
                .filter_map(|(is_wrong, name)| is_wrong.then_some(name))
                .collect(),
            };
            Ok(json!({
                "path": row.get::<_, String>(0)?, "codec": codec, "width": row.get::<_, i64>(2)?, "height": row.get::<_, i64>(3)?,
                "kbps": kbps, "fps": row.get::<_, f64>(5)?, "keyframeGap": gap, "problems": problems,
            }))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(json!({ "videos": videos }))
}

#[cfg(test)]
pub mod tests {
    use super::*;

    fn pack(kind: &[u8; 4], content: &[&[u8]]) -> Vec<u8> {
        let content = content.concat();
        [&(content.len() as u32 + 8).to_be_bytes()[..], kind, &content].concat()
    }

    fn table(count: u32, numbers: &[u32]) -> Vec<u8> {
        [0, count].iter().chain(numbers).flat_map(|number| number.to_be_bytes()).collect()
    }

    /// 100 frames at 25 per second, with keyframes at 0 and 1 s, so 3 s are left without one.
    pub fn sample(kind: &[u8; 4], profile: u8, index_first: bool) -> Vec<u8> {
        let mut entry = vec![0; 78];
        entry[24..28].copy_from_slice(&[0x07, 0x80, 0x04, 0x38]);
        let settings = pack(b"avcC", &[&[1, profile]]);
        let stbl = pack(
            b"stbl",
            &[
                &pack(b"stsd", &[&table(1, &[]), &pack(kind, &[&entry, &settings])]),
                &pack(b"stts", &[&table(2, &[50, 40, 50, 40])]),
                &pack(b"stss", &[&table(2, &[1, 26])]),
            ],
        );
        let media = |handler: &[u8; 4], rest: &[u8]| {
            pack(
                b"trak",
                &[&pack(b"mdia", &[&pack(b"mdhd", &[&table(0, &[0, 1000, 4000])]), &pack(b"hdlr", &[&[0; 8], handler]), rest])],
            )
        };
        let moov = pack(b"moov", &[&media(b"soun", &[]), &media(b"vide", &pack(b"minf", &[&stbl]))]);
        let (ftyp, mdat) = (pack(b"ftyp", &[b"isom"]), pack(b"mdat", &[&[0; 50_000]]));
        if index_first { [ftyp, moov, mdat].concat() } else { [ftyp, mdat, moov].concat() }
    }

    #[test]
    fn reads_the_headers() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.mp4");
        let good = sample(b"avc1", 100, true);
        std::fs::write(&path, &good).unwrap();
        let info = read(&path).unwrap();
        assert_eq!((info.codec.as_str(), info.width, info.height, info.fps), ("h264", 1920, 1080, 25.0));
        assert_eq!(
            (info.keyframe_gap, info.is_deep_color, info.index_first, info.kbps),
            (Some(3.0), false, true, good.len() as i64 * 8 / 4000)
        );

        std::fs::write(&path, sample(b"hvc1", 0, false)).unwrap();
        let info = read(&path).unwrap();
        assert_eq!((info.codec.as_str(), info.index_first), ("hevc", false));
        std::fs::write(&path, sample(b"avc1", 110, true)).unwrap();
        assert!(read(&path).unwrap().is_deep_color);
    }

    #[test]
    fn damaged_files_are_reported_and_never_panic() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.mp4");
        let good = sample(b"avc1", 100, true);
        let index_end = good.len() - 50_008;
        for length in (0..index_end).step_by(7) {
            std::fs::write(&path, &good[..length]).unwrap();
            assert!(read(&path).is_err(), "{length}");
        }
        // Any byte of the index can be wrong
        for at in 0..index_end {
            for value in [0, 1, 0x7f, 0xff] {
                let mut wrong = good[..index_end].to_vec();
                wrong[at] = value;
                std::fs::write(&path, wrong).unwrap();
                let _ = read(&path);
            }
        }
    }
}
