use std::{env, net::SocketAddr, path::PathBuf, time::Duration};

use anyhow::{Context, Result};

#[derive(Clone, Debug)]
pub struct Config {
    pub addr: SocketAddr,
    pub music_dir: PathBuf,
    pub videos_dir: PathBuf,
    pub data_dir: PathBuf,
    pub web_dir: PathBuf,
    pub ffmpeg: String,
    /// `None` disables periodic scans; the startup scan always runs.
    pub scan_interval: Option<Duration>,
}

fn dir(name: &str, default: &str) -> Result<PathBuf> {
    let value = env::var(name).unwrap_or_else(|_| default.into());
    std::path::absolute(&value).with_context(|| format!("{name}: invalid path {value:?}"))
}

impl Config {
    pub fn from_env() -> Result<Self> {
        let addr = env::var("LISTEN_ADDR").unwrap_or_else(|_| "0.0.0.0:4534".into());
        let minutes = env::var("SCAN_INTERVAL_MINUTES").unwrap_or_else(|_| "60".into());
        let minutes: u64 = minutes.parse().context("SCAN_INTERVAL_MINUTES must be a number")?;
        Ok(Self {
            addr: addr.parse().with_context(|| format!("LISTEN_ADDR: invalid address {addr:?}"))?,
            music_dir: dir("MUSIC_DIR", "./Music")?,
            videos_dir: dir("VIDEOS_DIR", "./MusicVideos")?,
            data_dir: dir("DATA_DIR", "./data")?,
            web_dir: dir("WEB_DIR", "./dist")?,
            ffmpeg: env::var("FFMPEG_PATH").unwrap_or_else(|_| "ffmpeg".into()),
            scan_interval: (minutes > 0).then(|| Duration::from_secs(minutes * 60)),
        })
    }
}
