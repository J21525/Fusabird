mod admin;
mod auth;
mod config;
mod db;
mod library;
mod media;
mod navidrome;
mod profile;
mod scan;
mod subsonic;
mod videos;
mod web;

use std::{env, fs, io, path::Path, sync::Arc};

use anyhow::{Context, Result, bail};

const USAGE: &str = "Usage:
  mixvault                              Start the server
  mixvault reset-password <name>        Set a user's password (read from standard input)
  mixvault import-navidrome <file>      Import users, plays, favorites and playlists from a navidrome.db";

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
    let interval = config.scan_interval;
    let app = web::App { pool, config: Arc::new(config), guard: Arc::default() };

    let scanner = app.clone();
    tokio::spawn(async move {
        loop {
            web::spawn_scan(scanner.clone());
            let Some(interval) = interval else { break };
            tokio::time::sleep(interval).await;
        }
    });
    web::listen(app, addr).await
}
