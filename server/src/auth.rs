//! Passwords are hashed with Argon2. Signing in issues a random bearer token plus a Subsonic salt/token pair
//! that is random too, so the server never needs a recoverable copy of the password.

use std::{
    collections::HashMap,
    sync::{LazyLock, Mutex},
    time::{Duration, Instant},
};

use anyhow::{Result, anyhow};
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier, password_hash::SaltString};
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension, params, params_from_iter};
use sha2::{Digest, Sha256};

use crate::db::{now_ms, random_hex};

/// The web client's guest account (`src/config/authConfig.js`). Its password is public.
pub const GUEST_USERNAME: &str = "guess";
pub const MIN_PASSWORD: usize = 8;
const SESSION_DAYS: i64 = 30;
const DAY_MS: i64 = 86_400_000;
const FREE_ATTEMPTS: u32 = 5;
const LOCK: Duration = Duration::from_secs(30);
const VERIFIED_TTL: Duration = Duration::from_secs(300);
const MAX_TRACKED: usize = 10_000;

#[derive(Clone, Debug)]
pub struct User {
    pub id: String,
    pub username: String,
    pub is_admin: bool,
}

pub struct Session {
    pub user: User,
    pub token: String,
    pub subsonic_salt: String,
    pub subsonic_token: String,
}

#[derive(Debug, PartialEq)]
pub enum AuthError {
    BadCredentials,
    RateLimited,
    /// Subsonic `t`/`s` pairs derived from the real password can't be checked against an Argon2 hash.
    TokenUnsupported,
    Internal,
}

impl<E: std::error::Error> From<E> for AuthError {
    fn from(error: E) -> Self {
        tracing::error!(%error, "authentication failed unexpectedly");
        Self::Internal
    }
}

#[derive(Default)]
pub struct Guard {
    failures: Mutex<HashMap<String, (u32, Instant)>>,
    /// Clients that send the password on every request would otherwise pay for Argon2 each time.
    verified: Mutex<HashMap<String, Instant>>,
}

pub fn sha256(value: &str) -> String {
    hex::encode(Sha256::digest(value.as_bytes()))
}

fn hash_password(password: &str) -> Result<String> {
    let salt = SaltString::encode_b64(&rand::random::<[u8; 16]>()).map_err(|error| anyhow!("{error}"))?;
    Ok(Argon2::default().hash_password(password.as_bytes(), &salt).map_err(|error| anyhow!("{error}"))?.to_string())
}

fn verify(password: &str, hash: &str) -> bool {
    PasswordHash::new(hash).is_ok_and(|hash| Argon2::default().verify_password(password.as_bytes(), &hash).is_ok())
}

/// Creates the user, or changes the password and closes the open sessions if it already exists.
pub fn set_password(conn: &mut Connection, username: &str, password: &str, admin: bool) -> Result<()> {
    if !create_user(conn, username, password, admin)? {
        change_password(conn, username, password, None)?;
    }
    Ok(())
}

/// Returns `false` if the username is taken.
pub fn create_user(conn: &Connection, username: &str, password: &str, admin: bool) -> Result<bool> {
    anyhow::ensure!(!username.trim().is_empty(), "the username can't be empty");
    ensure_length(password)?;
    let created = conn.execute(
        "INSERT INTO users (id, username, password_hash, is_admin, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (username) DO NOTHING",
        params![random_hex::<11>(), username.trim(), hash_password(password)?, admin, now_ms()],
    )?;
    Ok(created == 1)
}

/// Closes the user's sessions, except `keep` (a bearer token).
pub fn change_password(conn: &mut Connection, username: &str, password: &str, keep: Option<&str>) -> Result<()> {
    ensure_length(password)?;
    let hash = hash_password(password)?;
    let tx = conn.transaction()?;
    tx.execute("UPDATE users SET password_hash = ?2 WHERE username = ?1", params![username.trim(), hash])?;
    tx.execute(
        "DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = ?1) AND token_hash <> ?2",
        params![username.trim(), keep.map(sha256).unwrap_or_default()],
    )?;
    tx.commit()?;
    Ok(())
}

fn ensure_length(password: &str) -> Result<()> {
    anyhow::ensure!(password.chars().count() >= MIN_PASSWORD, "the password needs at least {MIN_PASSWORD} characters");
    Ok(())
}

pub fn has_users(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS (SELECT 1 FROM users)", [], |row| row.get(0))?)
}

impl Guard {
    pub fn check_password(&self, conn: &Connection, username: &str, password: &str) -> Result<User, AuthError> {
        // Unknown users are verified against this hash so response times don't reveal which accounts exist.
        static DUMMY: LazyLock<String> = LazyLock::new(|| hash_password("placeholder").unwrap_or_default());

        let key = username.trim().to_lowercase();
        if let Some((count, last)) = self.failures.lock().unwrap().get(&key)
            && *count >= FREE_ATTEMPTS
            && last.elapsed() < LOCK
        {
            return Err(AuthError::RateLimited);
        }

        let found = conn
            .query_row("SELECT id, username, is_admin, password_hash FROM users WHERE username = ?1", [username.trim()], |row| {
                Ok((User { id: row.get(0)?, username: row.get(1)?, is_admin: row.get(2)? }, row.get::<_, String>(3)?))
            })
            .optional()?;
        let hash = found.as_ref().map_or(DUMMY.as_str(), |(_, hash)| hash);

        // The stored hash is part of the key, so changing the password invalidates the entry.
        let proof = sha256(&format!("{hash}\0{password}"));
        let known = self.verified.lock().unwrap().get(&proof).is_some_and(|at| at.elapsed() < VERIFIED_TTL);
        if !known && !verify(password, hash) || found.is_none() {
            let mut failures = self.failures.lock().unwrap();
            if failures.len() >= MAX_TRACKED {
                failures.retain(|_, (_, last)| last.elapsed() < LOCK);
            }
            let entry = failures.entry(key).or_insert((0, Instant::now()));
            *entry = (if entry.1.elapsed() > LOCK { 1 } else { entry.0 + 1 }, Instant::now());
            return Err(AuthError::BadCredentials);
        }

        self.failures.lock().unwrap().remove(&key);
        let mut verified = self.verified.lock().unwrap();
        verified.retain(|_, at| at.elapsed() < VERIFIED_TTL);
        verified.entry(proof).or_insert_with(Instant::now);
        found.map(|(user, _)| user).ok_or(AuthError::BadCredentials)
    }
}

pub fn create_session(conn: &Connection, user: User) -> Result<Session, AuthError> {
    let session =
        Session { user, token: random_hex::<32>(), subsonic_salt: random_hex::<8>(), subsonic_token: random_hex::<16>() };
    conn.execute("DELETE FROM sessions WHERE expires_at < ?1", [now_ms()])?;
    conn.execute(
        "INSERT INTO sessions (token_hash, user_id, subsonic_salt, subsonic_token_hash, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            sha256(&session.token),
            session.user.id,
            session.subsonic_salt,
            sha256(&session.subsonic_token),
            now_ms() + SESSION_DAYS * DAY_MS
        ],
    )?;
    Ok(session)
}

pub fn delete_session(conn: &Connection, token: &str) -> Result<(), AuthError> {
    conn.execute("DELETE FROM sessions WHERE token_hash = ?1", [sha256(token)])?;
    Ok(())
}

fn session_user(conn: &Connection, filter: &str, args: &[&str]) -> Result<Option<User>, AuthError> {
    let sql = format!(
        "SELECT u.id, u.username, u.is_admin, s.expires_at, s.token_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE {filter}"
    );
    let found = conn
        .prepare_cached(&sql)?
        .query_row(params_from_iter(args), |row| {
            let user = User { id: row.get(0)?, username: row.get(1)?, is_admin: row.get(2)? };
            Ok((user, row.get::<_, i64>(3)?, row.get::<_, String>(4)?))
        })
        .optional()?;
    let Some((user, expires_at, token_hash)) = found.filter(|(_, expires_at, _)| *expires_at > now_ms()) else {
        return Ok(None);
    };
    // Sessions in use are extended, at most once a day.
    let renewed = now_ms() + SESSION_DAYS * DAY_MS;
    if renewed - expires_at > DAY_MS {
        conn.execute("UPDATE sessions SET expires_at = ?2 WHERE token_hash = ?1", params![token_hash, renewed])?;
    }
    Ok(Some(user))
}

pub fn from_bearer(conn: &Connection, token: &str) -> Result<User, AuthError> {
    session_user(conn, "s.token_hash = ?1", &[&sha256(token)])?.ok_or(AuthError::BadCredentials)
}

pub fn from_subsonic_token(conn: &Connection, username: &str, token: &str, salt: &str) -> Result<User, AuthError> {
    session_user(
        conn,
        "u.username = ?1 AND s.subsonic_salt = ?2 AND s.subsonic_token_hash = ?3",
        &[username, salt, &sha256(token)],
    )?
    .ok_or(AuthError::TokenUnsupported)
}

/// Same pair as `from_subsonic_token`, as stored in the cookie that authorizes videos.
pub fn from_cookie(conn: &Connection, token: &str, salt: &str) -> Result<User, AuthError> {
    session_user(conn, "s.subsonic_salt = ?1 AND s.subsonic_token_hash = ?2", &[salt, &sha256(token)])?
        .ok_or(AuthError::BadCredentials)
}
