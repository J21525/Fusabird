mod admin;
mod artists;
mod auth;
mod config;
mod db;
mod health;
mod history;
mod library;
mod matching;
mod media;
mod navidrome;
mod performance;
mod playlists;
mod profile;
mod scan;
mod smart;
mod subsonic;
mod videos;
mod web;

use std::{
    env, fs, io,
    path::Path,
    sync::Arc,
    time::{Duration, Instant},
};

use anyhow::{Context, Result, bail};

const USAGE: &str = "Usage:
  fusabird                              Start the server
  fusabird reset-password <name>        Set a user's password (read from standard input)
  fusabird import-navidrome <file>      Import users, plays, favorites and playlists from a navidrome.db";

/// The first start needs an administrator: from the environment, or with a generated password shown once.
fn ensure_admin(conn: &mut db::Connection) -> Result<()> {
    if auth::has_users(conn)? {
        return Ok(());
    }
    let username = env::var("ADMIN_USERNAME").ok().filter(|value| !value.is_empty()).unwrap_or_else(|| "admin".into());
    match env::var("ADMIN_PASSWORD").ok().filter(|value| !value.is_empty()) {
        Some(password) => auth::create_user(conn, &username, &password, true).map(drop).context("ADMIN_PASSWORD"),
        None => {
            let password = db::random_hex::<9>();
            auth::create_user(conn, &username, &password, true)?;
            println!("\n  First start: administrator created\n  Username: {username}\n  Password: {password}\n");
            Ok(())
        }
    }
}

#[tokio::main]
async fn main() -> Result<()> {
    let filter = tracing_subscriber::EnvFilter::try_from_env("LOG_LEVEL").unwrap_or_else(|_| "info".into());
    tracing_subscriber::fmt().with_env_filter(filter).init();

    let config = config::Config::from_env()?;
    fs::create_dir_all(&config.data_dir).with_context(|| format!("could not create {}", config.data_dir.display()))?;
    let pool = db::open(&config.data_dir.join("library.db"))?;

    let args: Vec<String> = env::args().skip(1).collect();
    match args.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        [] => {}
        // Users are created in the administration page. This is the way back in for a locked out administrator.
        ["reset-password", name] => {
            let mut password = String::new();
            io::stdin().read_line(&mut password)?;
            if !auth::change_password(&mut *pool.get()?, name, password.trim_end_matches(['\r', '\n']), None)? {
                bail!("there is no user called {name}");
            }
            println!("Password changed for {name}");
            return Ok(());
        }
        ["import-navidrome", file] => {
            navidrome::import(&mut *pool.get()?, Path::new(file), &config.data_dir)?.print();
            return Ok(());
        }
        _ => bail!("{USAGE}"),
    }

    ensure_admin(&mut *pool.get()?)?;
    media::prepare(&config)?;

    let addr = config.addr;
    let limits = Arc::new(performance::Limits::load(&*pool.get()?)?);
    let app = web::App { pool, config: Arc::new(config), guard: Arc::default(), limits };

    let scanner = app.clone();
    tokio::spawn(async move {
        web::spawn_scan(scanner.clone());
        let mut last = Instant::now();
        // Checked often because administrators can change the interval at any time
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;
            if scanner.limits.scan_interval(&scanner.config).is_some_and(|interval| last.elapsed() >= interval) {
                last = Instant::now();
                web::spawn_scan(scanner.clone());
            }
        }
    });
    web::listen(app, addr).await
}
