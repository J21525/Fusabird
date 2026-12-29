//! Limits for the work that competes with other services on the machine, how much space it takes, and maintenance.

use std::{
    fs,
    path::{Path, PathBuf},
    sync::RwLock,
    thread,
    time::Duration,
};

use anyhow::Result;
use axum::http::StatusCode;
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension};
use serde_json::{Value, json};
use tokio::sync::{Semaphore, SemaphorePermit};

use crate::{
    admin::{Outcome, reject},
    config::Config,
    db::now_ms,
    scan,
};

/// Each conversion takes an equal share, so the limit can change while others are running.
const ENCODER_PERMITS: u32 = 4;
const CONVERSIONS: &[u64] = &[1, 2, 4];
const CACHE_GB: &[u64] = &[1, 2, 4, 8, 16];
const SCAN_MINUTES: &[u64] = &[0, 15, 30, 60, 180, 360, 720, 1440];

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Settings {
    /// Audio conversions at the same time.
    conversions: u32,
    pub low_priority: bool,
    cache_gb: u64,
    /// `None` follows `SCAN_INTERVAL_MINUTES`; 0 only scans at startup.
    scan_minutes: Option<u64>,
}

impl Default for Settings {
    fn default() -> Self {
        Self { conversions: 2, low_priority: true, cache_gb: 4, scan_minutes: None }
    }
}

impl Settings {
    /// Size above which the oldest converted songs are deleted.
    pub fn cache_bytes(&self) -> u64 {
        self.cache_gb * 1024 * 1024 * 1024
    }

    /// Applies the values present in `changes`, or returns `None` if any is not allowed.
    fn merge(mut self, changes: &Value) -> Option<Self> {
        let choice = |value: &Value, allowed: &[u64]| value.as_u64().filter(|number| allowed.contains(number));
        if let Some(value) = changes.get("conversions") {
            self.conversions = choice(value, CONVERSIONS)? as u32;
        }
        if let Some(value) = changes.get("lowPriority") {
            self.low_priority = value.as_bool()?;
        }
        if let Some(value) = changes.get("cacheGb") {
            self.cache_gb = choice(value, CACHE_GB)?;
        }
        if let Some(value) = changes.get("scanMinutes") {
            self.scan_minutes = if value.is_null() { None } else { Some(choice(value, SCAN_MINUTES)?) };
        }
        Some(self)
    }

    fn to_json(self) -> Value {
        json!({
            "conversions": self.conversions, "lowPriority": self.low_priority,
            "cacheGb": self.cache_gb, "scanMinutes": self.scan_minutes,
        })
    }
}

/// The settings in use, shared by the whole server.
pub struct Limits {
    settings: RwLock<Settings>,
    encoders: Semaphore,
    pub started_at: i64,
}

impl Limits {
    pub fn load(conn: &Connection) -> Result<Self> {
        let saved: Option<String> =
            conn.query_row("SELECT value FROM server_settings WHERE key = 'performance'", [], |row| row.get(0)).optional()?;
        let saved: Value = saved.and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default();
        Ok(Self {
            settings: RwLock::new(Settings::default().merge(&saved).unwrap_or_default()),
            encoders: Semaphore::new(ENCODER_PERMITS as usize),
            started_at: now_ms(),
        })
    }

    pub fn settings(&self) -> Settings {
        *self.settings.read().unwrap()
    }

    /// Waits for a turn to convert.
    pub async fn encoder(&self) -> Result<SemaphorePermit<'_>> {
        let share = ENCODER_PERMITS / self.settings().conversions;
        Ok(self.encoders.acquire_many(share).await?)
    }

    pub fn scan_interval(&self, config: &Config) -> Option<Duration> {
        match self.settings().scan_minutes {
            None => config.scan_interval,
            Some(0) => None,
            Some(minutes) => Some(Duration::from_secs(minutes * 60)),
        }
    }
}

/// Finished files of a cache folder, with their size.
fn files(dir: &Path) -> Vec<(PathBuf, u64)> {
    fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| scan::extension(&entry.path()) != "part")
        .filter_map(|entry| entry.metadata().ok().filter(|meta| meta.is_file()).map(|meta| (entry.path(), meta.len())))
        .collect()
}

fn usage(dir: &Path) -> Value {
    let files = files(dir);
    json!({ "files": files.len(), "bytes": files.iter().map(|(_, size)| size).sum::<u64>() })
}

/// Only Linux offers these figures. They are left out elsewhere.
fn memory() -> Option<u64> {
    let status = fs::read_to_string("/proc/self/status").ok()?;
    let line = status.lines().find_map(|line| line.strip_prefix("VmRSS:"))?;
    line.split_whitespace().next()?.parse::<u64>().ok().map(|kilobytes| kilobytes * 1024)
}

fn load_average() -> Option<f64> {
    fs::read_to_string("/proc/loadavg").ok()?.split_whitespace().next()?.parse().ok()
}

pub fn status(config: &Config, limits: &Limits) -> Value {
    let size = |name: &str| fs::metadata(config.data_dir.join(name)).map_or(0, |meta| meta.len());
    json!({
        "settings": limits.settings().to_json(),
        "defaultScanMinutes": config.scan_interval.map_or(0, |interval| interval.as_secs() / 60),
        "conversions": usage(&config.data_dir.join("transcodes")),
        "covers": usage(&config.data_dir.join("covers")),
        "databaseBytes": size("library.db") + size("library.db-wal"),
        "memoryBytes": memory(),
        "load": load_average(),
        "cores": thread::available_parallelism().map_or(1, |cores| cores.get()),
    })
}

pub fn update(conn: &Connection, config: &Config, limits: &Limits, changes: &Value) -> Outcome {
    let mut settings = limits.settings.write().unwrap();
    let Some(merged) = settings.merge(changes) else {
        return reject(StatusCode::BAD_REQUEST, "invalid_performance");
    };
    conn.execute(
        "INSERT INTO server_settings (key, value) VALUES ('performance', ?1)
         ON CONFLICT DO UPDATE SET value = excluded.value",
        [merged.to_json().to_string()],
    )?;
    *settings = merged;
    drop(settings);
    Ok(Ok(status(config, limits)))
}

fn clear(dir: &Path) {
    for (path, _) in files(dir) {
        if let Err(error) = fs::remove_file(&path) {
            tracing::warn!(%error, path = %path.display(), "could not delete a cached file");
        }
    }
}

/// Everything deleted here is generated again when it is needed. Music, videos and user data are never touched.
pub fn run(conn: &Connection, config: &Config, limits: &Limits, action: &str) -> Outcome {
    match action {
        "clear-conversions" => clear(&config.data_dir.join("transcodes")),
        "clear-covers" => clear(&config.data_dir.join("covers")),
        "optimize" => {
            // Both need the database for themselves, so they don't run at the same time.
            let Some(_claim) = scan::claim() else { return reject(StatusCode::CONFLICT, "scan_running") };
            conn.execute_batch("PRAGMA optimize; VACUUM; PRAGMA wal_checkpoint(TRUNCATE);")?;
        }
        _ => return reject(StatusCode::NOT_FOUND, "unknown_action"),
    }
    Ok(Ok(status(config, limits)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_offered_values_are_accepted() {
        let changed = Settings::default().merge(&json!({ "conversions": 1, "cacheGb": 8, "scanMinutes": 0 })).unwrap();
        assert_eq!(changed, Settings { conversions: 1, low_priority: true, cache_gb: 8, scan_minutes: Some(0) });
        assert_eq!(changed.merge(&json!({ "scanMinutes": null })).unwrap().scan_minutes, None);
        assert_eq!(Settings::default().merge(&changed.to_json()), Some(changed));
        for wrong in [json!({ "conversions": 3 }), json!({ "cacheGb": 0 }), json!({ "lowPriority": 1 }), json!({ "scanMinutes": 1 })] {
            assert_eq!(changed.merge(&wrong), None, "{wrong}");
        }
    }

    #[tokio::test]
    async fn conversions_wait_for_their_turn() {
        for (conversions, expected) in [(1, 1), (2, 2), (4, 4)] {
            let limits = Limits {
                settings: RwLock::new(Settings { conversions, ..Settings::default() }),
                encoders: Semaphore::new(ENCODER_PERMITS as usize),
                started_at: 0,
            };
            let mut running = Vec::new();
            while let Ok(permit) = tokio::time::timeout(Duration::from_millis(20), limits.encoder()).await {
                running.push(permit.unwrap());
            }
            assert_eq!(running.len(), expected);
        }
    }
}
