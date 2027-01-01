//! HTTP routes: accounts under `/auth`, the web client's own API under `/api`, the Subsonic API under `/rest`,
//! videos under `/music-videos`, and the web client everywhere else.

use std::{net::SocketAddr, sync::Arc};

use anyhow::Result;
use axum::{
    Json, Router,
    body::{Body, Bytes},
    extract::{DefaultBodyLimit, Path as UrlPath, RawQuery, Request, State},
    http::{HeaderMap, HeaderValue, Method, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{any, delete, get, patch, post, put},
};
use r2d2_sqlite::rusqlite::{Connection, OptionalExtension};
use serde_json::{Value, json};
use tower_http::{
    compression::{CompressionLayer, DefaultPredicate, Predicate, predicate::NotForContentType},
    services::{ServeDir, ServeFile},
};

use crate::{
    admin::{self, Outcome, Rejection},
    artists,
    auth::{self, AuthError, Guard, User},
    config::Config,
    db::Pool,
    health, history, library, media, performance,
    performance::Limits,
    playlists::{self, Cover},
    profile, scan,
    subsonic::{self, Failure, Params},
    videos,
};

const COOKIE: &str = "media_session";
const PRIVATE_CACHE: &str = "private, max-age=604800";

#[derive(Clone)]
pub struct App {
    pub pool: Pool,
    pub config: Arc<Config>,
    pub guard: Arc<Guard>,
    pub limits: Arc<Limits>,
}

impl App {
    /// Runs database work on the blocking pool, so queries never stall the network threads.
    async fn db<T: Send + 'static>(&self, work: impl FnOnce(&mut Connection, &Guard) -> T + Send + 'static) -> Result<T> {
        let app = self.clone();
        tokio::task::spawn_blocking(move || Ok(work(&mut *app.pool.get()?, &app.guard))).await?
    }
}

fn internal(error: anyhow::Error) -> Response {
    tracing::error!(%error, "request failed");
    StatusCode::INTERNAL_SERVER_ERROR.into_response()
}

fn auth_status(error: &AuthError) -> StatusCode {
    match error {
        AuthError::RateLimited => StatusCode::TOO_MANY_REQUESTS,
        AuthError::Internal => StatusCode::INTERNAL_SERVER_ERROR,
        AuthError::BadCredentials | AuthError::TokenUnsupported => StatusCode::UNAUTHORIZED,
    }
}

/* Sign-in */

async fn login(State(app): State<App>, Json(body): Json<Value>) -> Response {
    let field = |name: &str| body[name].as_str().unwrap_or_default().to_owned();
    let (username, password) = (field("username"), field("password"));
    let session = app
        .db(move |conn, guard| {
            let user = guard.check_password(conn, &username, &password)?;
            auth::create_session(conn, user)
        })
        .await;
    match session {
        Err(error) => internal(error),
        Ok(Err(error)) => auth_status(&error).into_response(),
        Ok(Ok(session)) => {
            let cookie = media_cookie(&session.subsonic_salt, &session.subsonic_token);
            let body = json!({
                "id": session.user.id, "username": session.user.username, "name": session.user.username,
                "isAdmin": session.user.is_admin, "token": session.token,
                "subsonicSalt": session.subsonic_salt, "subsonicToken": session.subsonic_token,
            });
            with_cookie(Json(body).into_response(), cookie)
        }
    }
}

async fn logout(State(app): State<App>, headers: HeaderMap) -> Response {
    if let Some(token) = bearer(&headers)
        && let Err(error) = app.db(move |conn, _| auth::delete_session(conn, &token)).await
    {
        return internal(error);
    }
    with_cookie(StatusCode::NO_CONTENT.into_response(), Some(format!("{COOKIE}=; Path=/music-videos; Max-Age=0")))
}

/// `<video>` can't send headers and its URLs carry no token, so videos are authorized with a cookie that is only
/// valid for that path. It lasts as long as the browser session and is renewed by regular API calls.
fn media_cookie(salt: &str, token: &str) -> Option<String> {
    let safe = |value: &str| !value.is_empty() && value.bytes().all(|byte| byte.is_ascii_hexdigit());
    (safe(salt) && safe(token)).then(|| format!("{COOKIE}={salt}.{token}; Path=/music-videos; HttpOnly; SameSite=Strict"))
}

fn with_cookie(mut response: Response, cookie: Option<String>) -> Response {
    if let Some(cookie) = cookie.and_then(|cookie| HeaderValue::from_str(&cookie).ok()) {
        response.headers_mut().append(header::SET_COOKIE, cookie);
    }
    response
}

fn bearer(headers: &HeaderMap) -> Option<String> {
    headers.get(header::AUTHORIZATION)?.to_str().ok()?.strip_prefix("Bearer ").map(str::to_owned)
}

/* Native API */

async fn native(
    app: App,
    headers: HeaderMap,
    work: impl FnOnce(&Connection, User) -> Result<Option<Value>> + Send + 'static,
) -> Response {
    let Some(token) = bearer(&headers) else { return StatusCode::UNAUTHORIZED.into_response() };
    let result = app.db(move |conn, _| auth::from_bearer(conn, &token).map(|user| work(conn, user))).await;
    match result {
        Err(error) | Ok(Ok(Err(error))) => internal(error),
        Ok(Err(error)) => auth_status(&error).into_response(),
        Ok(Ok(Ok(None))) => StatusCode::NOT_FOUND.into_response(),
        Ok(Ok(Ok(Some(value)))) => Json(value).into_response(),
    }
}

async fn native_songs(State(app): State<App>, RawQuery(query): RawQuery, headers: HeaderMap) -> Response {
    let params = Params(serde_urlencoded::from_str(&query.unwrap_or_default()).unwrap_or_default());
    native(app, headers, move |conn, user| {
        let start = params.number("_start", 0);
        let size = params.number("_end", start + 50).saturating_sub(start).min(500);
        let descending = params.get("_order").is_some_and(|order| order.eq_ignore_ascii_case("desc"));
        let column = match params.get("_sort") {
            Some("playCount") => "coalesce(a.play_count, 0)",
            Some("playDate") => "a.last_played",
            Some("createdAt") => "s.created_at",
            Some("artist") => "s.artist COLLATE NOCASE",
            Some("album") => "s.album COLLATE NOCASE",
            _ => "s.title COLLATE NOCASE",
        };
        let order = if descending { "DESC" } else { "ASC" };
        // First which songs, then their details: sorting complete rows is much slower in a large library
        let tail = format!(
            "JOIN (SELECT s.id FROM songs s LEFT JOIN annotations a ON a.user_id = ?1 AND a.item_type = 'song' AND a.item_id = s.id
                   WHERE s.missing = 0 ORDER BY {column} {order}, s.id LIMIT ?2 OFFSET ?3) k ON k.id = s.id
             ORDER BY {column} {order}, s.id"
        );
        let songs = library::songs(conn, &tail, &[&user.id, &size, &start])?;
        Ok(Some(songs.into_iter().map(library::to_native).collect()))
    })
    .await
}

async fn native_song(State(app): State<App>, UrlPath(id): UrlPath<String>, headers: HeaderMap) -> Response {
    native(app, headers, move |conn, user| {
        Ok(library::songs(conn, "WHERE s.id = ?2", &[&user.id, &id])?.pop().map(library::to_native))
    })
    .await
}

/// The current password is required, so an unattended session isn't enough to take over the account. A wrong one
/// isn't a 401: that status tells the client that its session has ended.
async fn change_password(State(app): State<App>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    let Some(token) = bearer(&headers) else { return StatusCode::UNAUTHORIZED.into_response() };
    let result = app
        .db(move |conn, guard| -> Result<Result<Value, Rejection>, AuthError> {
            let user = auth::from_bearer(conn, &token)?;
            // Anyone can sign in as the guest, and one of them could lock out the rest.
            if user.is_guest() {
                return Ok(Err(Rejection(StatusCode::FORBIDDEN, "guest_account")));
            }
            let field = |name: &str| body[name].as_str().unwrap_or_default();
            if !admin::valid_password(field("newPassword")) {
                return Ok(Err(Rejection(StatusCode::BAD_REQUEST, "invalid_password")));
            }
            match guard.check_password(conn, &user.username, field("currentPassword")) {
                Ok(_) => {}
                Err(AuthError::RateLimited) => return Ok(Err(Rejection(StatusCode::TOO_MANY_REQUESTS, "rate_limited"))),
                Err(AuthError::Internal) => return Err(AuthError::Internal),
                Err(_) => return Ok(Err(Rejection(StatusCode::FORBIDDEN, "wrong_password"))),
            }
            auth::change_password(conn, &user.username, field("newPassword"), Some(&token)).map_err(|error| {
                tracing::error!(%error, "could not change the password");
                AuthError::Internal
            })?;
            Ok(Ok(json!({})))
        })
        .await;
    match result {
        Err(error) => internal(error),
        Ok(Err(error)) => auth_status(&error).into_response(),
        Ok(Ok(Err(Rejection(status, code)))) => (status, Json(json!({ "error": code }))).into_response(),
        Ok(Ok(Ok(value))) => Json(value).into_response(),
    }
}

/* Profile */

async fn read_profile(State(app): State<App>, headers: HeaderMap) -> Response {
    signed_in(app, headers, |conn, user, _| Ok(Ok(profile::read(conn, user)?))).await
}

/// The guest account is shared: whatever one person saved would show up for the rest.
async fn personalize(
    app: App,
    headers: HeaderMap,
    work: impl FnOnce(&mut Connection, &User) -> Outcome + Send + 'static,
) -> Response {
    signed_in(app, headers, move |conn, user, _| {
        if user.is_guest() { admin::reject(StatusCode::FORBIDDEN, "guest_account") } else { work(conn, user) }
    })
    .await
}

async fn update_profile(State(app): State<App>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    personalize(app, headers, move |conn, user| profile::update(conn, user, &body)).await
}

async fn save_image(State(app): State<App>, UrlPath(kind): UrlPath<String>, headers: HeaderMap, body: Bytes) -> Response {
    personalize(app, headers, move |conn, user| profile::save_image(conn, user, &kind, &body)).await
}

async fn delete_image(State(app): State<App>, UrlPath(kind): UrlPath<String>, headers: HeaderMap) -> Response {
    personalize(app, headers, move |conn, user| profile::delete_image(conn, user, &kind)).await
}

async fn image(State(app): State<App>, UrlPath(kind): UrlPath<String>, headers: HeaderMap) -> Response {
    let Some(token) = bearer(&headers) else { return StatusCode::UNAUTHORIZED.into_response() };
    image_response(app.db(move |conn, _| auth::from_bearer(conn, &token).map(|user| profile::image(conn, &user, &kind))).await)
}

type FoundImage = Result<Result<Result<Option<(String, Vec<u8>)>>, AuthError>>;

fn image_response(found: FoundImage) -> Response {
    match found {
        Err(error) | Ok(Ok(Err(error))) => internal(error),
        Ok(Err(error)) => auth_status(&error).into_response(),
        Ok(Ok(Ok(None))) => StatusCode::NOT_FOUND.into_response(),
        Ok(Ok(Ok(Some((content_type, data))))) => {
            ([(header::CONTENT_TYPE, content_type), (header::CACHE_CONTROL, "no-store".into())], data).into_response()
        }
    }
}

async fn read_history(State(app): State<App>, RawQuery(query): RawQuery, headers: HeaderMap) -> Response {
    let params = Params(serde_urlencoded::from_str(&query.unwrap_or_default()).unwrap_or_default());
    let after = params.get("after").and_then(|after| after.parse().ok()).unwrap_or(0);
    signed_in(app, headers, move |conn, user, _| Ok(Ok(history::read(conn, user, after, &history::RECENT)?))).await
}

async fn add_history(State(app): State<App>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    personalize(app, headers, move |conn, user| history::add(conn, user, &body)).await
}

/* Artists */

async fn read_artist(State(app): State<App>, UrlPath(id): UrlPath<String>, headers: HeaderMap) -> Response {
    let config = app.config.clone();
    signed_in(app, headers, move |conn, _, _| artists::read(conn, &config.music_dir, &id)).await
}

async fn update_artist(
    State(app): State<App>,
    UrlPath(id): UrlPath<String>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    administer(app, headers, move |conn, _, _| artists::update(conn, &id, &body)).await
}

async fn save_artist_image(
    State(app): State<App>,
    UrlPath((id, kind)): UrlPath<(String, String)>,
    RawQuery(query): RawQuery,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let params = query_params(query);
    administer(app, headers, move |conn, _, _| {
        artists::save_image(conn, &id, &kind, params.get("credit").unwrap_or_default(), &body)
    })
    .await
}

async fn delete_artist_image(State(app): State<App>, UrlPath(image): UrlPath<i64>, headers: HeaderMap) -> Response {
    administer(app, headers, move |conn, _, _| artists::delete_image(conn, image)).await
}

async fn artist_settings(State(app): State<App>, headers: HeaderMap) -> Response {
    administer(app, headers, |conn, _, _| Ok(Ok(json!({ "lookup": artists::lookup(conn)? })))).await
}

async fn update_artist_settings(State(app): State<App>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    administer(app, headers, move |conn, _, _| artists::set_lookup(conn, &body)).await
}

/* Playlists. The rules are in playlists.rs */

fn query_params(query: Option<String>) -> Params {
    Params(serde_urlencoded::from_str(&query.unwrap_or_default()).unwrap_or_default())
}

async fn list_playlists(State(app): State<App>, headers: HeaderMap) -> Response {
    signed_in(app, headers, |conn, user, _| playlists::outcome(playlists::list(conn, user))).await
}

async fn playlist_options(State(app): State<App>, headers: HeaderMap) -> Response {
    signed_in(app, headers, |conn, user, _| playlists::outcome(playlists::options(conn, user))).await
}

async fn create_playlist(State(app): State<App>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    signed_in(app, headers, move |conn, user, _| playlists::outcome(playlists::create_from(conn, user, &body))).await
}

async fn read_playlist(State(app): State<App>, UrlPath(id): UrlPath<String>, headers: HeaderMap) -> Response {
    signed_in(app, headers, move |conn, user, _| playlists::outcome(playlists::read(conn, user, &id))).await
}

async fn update_playlist(
    State(app): State<App>,
    UrlPath(id): UrlPath<String>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    signed_in(app, headers, move |conn, user, _| {
        playlists::outcome(playlists::update(conn, user, &id, &body).and_then(|()| playlists::read(conn, user, &id)))
    })
    .await
}

async fn delete_playlist(State(app): State<App>, UrlPath(id): UrlPath<String>, headers: HeaderMap) -> Response {
    signed_in(app, headers, move |conn, user, _| playlists::outcome(playlists::delete(conn, user, &id).map(|()| json!({})))).await
}

async fn add_to_playlist(
    State(app): State<App>,
    UrlPath(id): UrlPath<String>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    signed_in(app, headers, move |conn, user, _| playlists::outcome(playlists::add(conn, user, &id, &body))).await
}

async fn reorder_playlist(
    State(app): State<App>,
    UrlPath(id): UrlPath<String>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    signed_in(app, headers, move |conn, user, _| {
        playlists::outcome(playlists::reorder(conn, user, &id, &body).map(|()| json!({})))
    })
    .await
}

async fn remove_from_playlist(
    State(app): State<App>,
    UrlPath((id, index)): UrlPath<(String, usize)>,
    RawQuery(query): RawQuery,
    headers: HeaderMap,
) -> Response {
    let params = query_params(query);
    signed_in(app, headers, move |conn, user, _| {
        let song = params.get("song").unwrap_or_default();
        playlists::outcome(playlists::remove(conn, user, &id, index, song).map(|()| json!({})))
    })
    .await
}

async fn playlist_candidates(
    State(app): State<App>,
    UrlPath(id): UrlPath<String>,
    RawQuery(query): RawQuery,
    headers: HeaderMap,
) -> Response {
    let params = query_params(query);
    signed_in(app, headers, move |conn, user, _| {
        let search = playlists::Search {
            text: params.get("text").unwrap_or_default(),
            genre: params.get("genre").unwrap_or_default(),
            decade: params.get("decade").and_then(|decade| decade.parse().ok()),
            only_favorites: params.get("favorites") == Some("true"),
            only_new: params.get("new") == Some("true"),
            offset: params.number("offset", 0).into(),
        };
        playlists::outcome(playlists::candidates(conn, user, &id, &search))
    })
    .await
}

async fn playlist_suggestions(State(app): State<App>, UrlPath(id): UrlPath<String>, headers: HeaderMap) -> Response {
    signed_in(app, headers, move |conn, user, _| playlists::outcome(playlists::suggestions(conn, user, &id))).await
}

async fn preview_playlist(State(app): State<App>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    signed_in(app, headers, move |conn, user, _| playlists::outcome(playlists::preview(conn, user, &body))).await
}

async fn save_playlist_cover(
    State(app): State<App>,
    UrlPath(id): UrlPath<String>,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    signed_in(app, headers, move |conn, user, _| {
        playlists::outcome(playlists::save_cover(conn, user, &id, &body).map(|()| json!({})))
    })
    .await
}

async fn playlist_limits(State(app): State<App>, headers: HeaderMap) -> Response {
    administer(app, headers, |conn, _, _| Ok(Ok(playlists::limits(conn)?))).await
}

async fn update_playlist_limits(State(app): State<App>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    administer(app, headers, move |conn, _, _| playlists::update_limits(conn, &body)).await
}

async fn list_videos(State(app): State<App>, headers: HeaderMap) -> Response {
    signed_in(app, headers, |conn, _, _| Ok(Ok(videos::list(conn)?))).await
}

/* Administration */

/// Runs `work` with the user of the session.
async fn signed_in(
    app: App,
    headers: HeaderMap,
    work: impl FnOnce(&mut Connection, &User, &str) -> Outcome + Send + 'static,
) -> Response {
    let Some(token) = bearer(&headers) else { return StatusCode::UNAUTHORIZED.into_response() };
    let result = app
        .db(move |conn, _| {
            let user = auth::from_bearer(conn, &token)?;
            Ok(work(conn, &user, &token))
        })
        .await;
    match result {
        Err(error) | Ok(Ok(Err(error))) => internal(error),
        Ok(Err(error)) => auth_status(&error).into_response(),
        Ok(Ok(Ok(Err(Rejection(status, code))))) => (status, Json(json!({ "error": code }))).into_response(),
        Ok(Ok(Ok(Ok(value)))) => Json(value).into_response(),
    }
}

/// Runs `work` if the session belongs to an administrator. The role is read on every request, so removing it
/// takes effect at once.
async fn administer(
    app: App,
    headers: HeaderMap,
    work: impl FnOnce(&mut Connection, &User, &str) -> Outcome + Send + 'static,
) -> Response {
    signed_in(app, headers, move |conn, user, token| {
        if user.is_admin { work(conn, user, token) } else { admin::reject(StatusCode::FORBIDDEN, "not_admin") }
    })
    .await
}

async fn update_videos(State(app): State<App>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    administer(app, headers, move |conn, _, _| videos::update(conn, &body)).await
}

async fn video_health(State(app): State<App>, headers: HeaderMap) -> Response {
    administer(app, headers, |conn, _, _| Ok(Ok(health::list(conn)?))).await
}

async fn save_thumbnail(State(app): State<App>, RawQuery(query): RawQuery, headers: HeaderMap, body: Bytes) -> Response {
    let params = Params(serde_urlencoded::from_str(&query.unwrap_or_default()).unwrap_or_default());
    administer(app, headers, move |conn, _, _| videos::save_thumbnail(conn, params.get("path").unwrap_or_default(), &body)).await
}

async fn list_users(State(app): State<App>, headers: HeaderMap) -> Response {
    administer(app, headers, |conn, _, _| Ok(Ok(admin::list_users(conn)?))).await
}

async fn create_user(State(app): State<App>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    administer(app, headers, move |conn, _, _| admin::create_user(conn, &body)).await
}

async fn update_user(
    State(app): State<App>,
    UrlPath(id): UrlPath<String>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    administer(app, headers, move |conn, actor, token| admin::update_user(conn, actor, token, &id, &body)).await
}

async fn delete_user(State(app): State<App>, UrlPath(id): UrlPath<String>, headers: HeaderMap) -> Response {
    administer(app, headers, move |conn, actor, _| admin::delete_user(conn, actor, &id)).await
}

/// Runs `work` with the account `id`, for an administrator. It is the only way to take the data of an account out of the
/// server or to put it back. The guest account has no data of its own.
async fn manage(
    app: App,
    headers: HeaderMap,
    id: String,
    work: impl FnOnce(&mut Connection, &User) -> Outcome + Send + 'static,
) -> Response {
    administer(app, headers, move |conn, _, _| match admin::find_user(conn, &id)? {
        None => admin::reject(StatusCode::NOT_FOUND, "user_not_found"),
        Some(user) if user.is_guest() => admin::reject(StatusCode::FORBIDDEN, "guest_account"),
        Some(user) => work(conn, &user),
    })
    .await
}

async fn read_user_profile(State(app): State<App>, UrlPath(id): UrlPath<String>, headers: HeaderMap) -> Response {
    manage(app, headers, id, |conn, user| Ok(Ok(profile::read(conn, user)?))).await
}

async fn update_user_profile(
    State(app): State<App>,
    UrlPath(id): UrlPath<String>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    manage(app, headers, id, move |conn, user| profile::update(conn, user, &body)).await
}

async fn read_user_history(State(app): State<App>, UrlPath(id): UrlPath<String>, headers: HeaderMap) -> Response {
    manage(app, headers, id, |conn, user| Ok(Ok(history::read(conn, user, 0, &history::EVERYTHING)?))).await
}

async fn add_user_history(
    State(app): State<App>,
    UrlPath(id): UrlPath<String>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    manage(app, headers, id, move |conn, user| history::add(conn, user, &body)).await
}

async fn user_image(
    State(app): State<App>,
    UrlPath((id, kind)): UrlPath<(String, String)>,
    headers: HeaderMap,
) -> Response {
    let Some(token) = bearer(&headers) else { return StatusCode::UNAUTHORIZED.into_response() };
    let find = move |conn: &Connection, actor: &User| -> Result<Option<(String, Vec<u8>)>> {
        match admin::find_user(conn, &id)? {
            Some(user) if actor.is_admin => profile::image(conn, &user, &kind),
            _ => Ok(None),
        }
    };
    image_response(app.db(move |conn, _| auth::from_bearer(conn, &token).map(|actor| find(conn, &actor))).await)
}

async fn save_user_image(
    State(app): State<App>,
    UrlPath((id, kind)): UrlPath<(String, String)>,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    manage(app, headers, id, move |conn, user| profile::save_image(conn, user, &kind, &body)).await
}

async fn library_status(State(app): State<App>, headers: HeaderMap) -> Response {
    administer(app, headers, |conn, _, _| Ok(Ok(admin::library_status(conn)?))).await
}

async fn library_totals(State(app): State<App>, headers: HeaderMap) -> Response {
    administer(app, headers, |conn, _, _| Ok(Ok(admin::library_totals(conn)?))).await
}

async fn start_scan(State(app): State<App>, headers: HeaderMap) -> Response {
    let scanner = app.clone();
    administer(app, headers, move |conn, _, _| {
        spawn_scan(scanner);
        Ok(Ok(admin::library_status(conn)?))
    })
    .await
}

async fn performance_status(State(app): State<App>, headers: HeaderMap) -> Response {
    let server = app.clone();
    administer(app, headers, move |_, _, _| Ok(Ok(performance::status(&server.config, &server.limits)))).await
}

async fn update_performance(State(app): State<App>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    let server = app.clone();
    administer(app, headers, move |conn, _, _| performance::update(conn, &server.config, &server.limits, &body)).await
}

async fn run_maintenance(State(app): State<App>, UrlPath(action): UrlPath<String>, headers: HeaderMap) -> Response {
    let server = app.clone();
    administer(app, headers, move |conn, _, _| performance::run(conn, &server.config, &server.limits, &action)).await
}

/// Open to everyone: the sign-in screen needs it before there is a session.
async fn sign_in_options(State(app): State<App>) -> Response {
    match app.db(|conn, _| admin::sign_in_options(conn)).await {
        Ok(Ok(options)) => Json(options).into_response(),
        Ok(Err(error)) | Err(error) => internal(error),
    }
}

async fn read_sign_in(State(app): State<App>, headers: HeaderMap) -> Response {
    administer(app, headers, |conn, _, _| Ok(Ok(admin::sign_in_options(conn)?))).await
}

async fn update_sign_in(State(app): State<App>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    administer(app, headers, move |conn, _, _| admin::update_sign_in(conn, &body)).await
}

async fn about(State(app): State<App>, headers: HeaderMap) -> Response {
    let started_at = app.limits.started_at;
    administer(app, headers, move |_, _, _| {
        Ok(Ok(json!({
            "version": env!("CARGO_PKG_VERSION"), "startedAt": started_at,
            "system": std::env::consts::OS, "processor": std::env::consts::ARCH,
        })))
    })
    .await
}

/* Subsonic API */

fn authenticate(conn: &Connection, guard: &Guard, params: &Params) -> Result<User, Failure> {
    let username = params.get("u").ok_or_else(|| Failure::new(10, "Required parameter is missing: u"))?;
    let result = match (params.get("p"), params.get("t"), params.get("s")) {
        (Some(password), ..) => {
            let decoded = password.strip_prefix("enc:").and_then(|encoded| String::from_utf8(hex::decode(encoded).ok()?).ok());
            guard.check_password(conn, username, decoded.as_deref().unwrap_or(password))
        }
        (_, Some(token), Some(salt)) => auth::from_subsonic_token(conn, username, token, salt),
        _ => return Err(Failure::new(10, "Required parameter is missing: p, or t and s")),
    };
    result.map_err(|error| match error {
        AuthError::BadCredentials => Failure::new(40, "Wrong username or password"),
        AuthError::TokenUnsupported => {
            Failure::new(41, "The session has expired, or this app must be set to send the password instead of a token")
        }
        AuthError::RateLimited => Failure::new(0, "Too many attempts. Try again in a moment"),
        AuthError::Internal => Failure::new(0, "Internal server error"),
    })
}

async fn rest(
    State(app): State<App>,
    UrlPath(endpoint): UrlPath<String>,
    method: Method,
    RawQuery(query): RawQuery,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let endpoint = endpoint.strip_suffix(".view").unwrap_or(&endpoint).to_owned();
    let mut pairs: Vec<(String, String)> = serde_urlencoded::from_str(&query.unwrap_or_default()).unwrap_or_default();
    if method == Method::POST {
        pairs.extend(serde_urlencoded::from_bytes::<Vec<(String, String)>>(&body).unwrap_or_default());
    }
    let params = Arc::new(Params(pairs));

    let shared = params.clone();
    let user = app.db(move |conn, guard| authenticate(conn, guard, &shared)).await;
    let user = match user {
        Err(error) => return internal(error),
        Ok(Err(failure)) => return subsonic::respond(&params, Err(failure)),
        Ok(Ok(user)) => user,
    };

    let mut request = Request::builder().method(if method == Method::HEAD { Method::HEAD } else { Method::GET });
    for name in [header::RANGE, header::IF_RANGE, header::IF_MODIFIED_SINCE, header::IF_UNMODIFIED_SINCE] {
        if let Some(value) = headers.get(&name) {
            request = request.header(name, value);
        }
    }
    let request = request.body(Body::empty()).unwrap_or_default();

    match endpoint.as_str() {
        "stream" | "download" => stream(app, params, endpoint == "download", request).await,
        "getCoverArt" => cover(app, params, user, request).await,
        "startScan" => {
            if !user.is_admin {
                return subsonic::respond(&params, Err(Failure::new(50, "Only administrators can start a scan")));
            }
            spawn_scan(app);
            subsonic::respond(&params, Ok(json!({ "scanStatus": { "scanning": true } })))
        }
        _ => {
            let cookie = params.get("t").zip(params.get("s")).and_then(|(token, salt)| media_cookie(salt, token));
            let present = headers
                .get_all(header::COOKIE)
                .iter()
                .filter_map(|value| value.to_str().ok())
                .any(|value| value.contains(COOKIE));
            let shared = params.clone();
            match app.db(move |conn, _| subsonic::dispatch(conn, &user, &endpoint, &shared)).await {
                Err(error) => internal(error),
                Ok(result) => with_cookie(subsonic::respond(&params, result), cookie.filter(|_| !present)),
            }
        }
    }
}

async fn stream(app: App, params: Arc<Params>, original: bool, request: Request) -> Response {
    let missing = |params: &Params| subsonic::respond(params, Err(Failure::new(70, "File not found")));
    let Some(id) = params.get("id").map(str::to_owned) else { return missing(&params) };

    let key = id.clone();
    let found = app
        .db(move |conn, _| {
            let sql = if key.starts_with("vi-") {
                "SELECT path, 0, '' FROM videos WHERE id = ?1"
            } else {
                "SELECT path, coalesce(bit_rate, 0), suffix FROM songs WHERE id = ?1 AND missing = 0"
            };
            conn.query_row(sql, [&key], |row| Ok((row.get::<_, String>(0)?, row.get::<_, u32>(1)?, row.get::<_, String>(2)?)))
                .optional()
        })
        .await;
    let (path, bit_rate, suffix) = match found {
        Err(error) => return internal(error),
        Ok(Err(error)) => return internal(error.into()),
        Ok(Ok(None)) => return missing(&params),
        Ok(Ok(Some(row))) => row,
    };
    if id.starts_with("vi-") {
        return media::serve(&app.config.videos_dir.join(path), Some("video/mp4"), PRIVATE_CACHE, request).await;
    }

    let source = app.config.music_dir.join(path);
    let target = if original { None } else { media::target(params.get("format"), params.number("maxBitRate", 0), bit_rate) };
    match target {
        None => media::serve(&source, Some(library::content_type(&suffix)), PRIVATE_CACHE, request).await,
        Some(target) => match media::transcode(app.config.clone(), app.limits.clone(), id, source, target).await {
            Ok(file) => media::serve(&file, Some(target.content_type), PRIVATE_CACHE, request).await,
            Err(error) => internal(error),
        },
    }
}

async fn cover(app: App, params: Arc<Params>, user: User, request: Request) -> Response {
    let Ok(_permit) = media::RESIZERS.acquire().await else { return media::placeholder() };
    let config = app.config.clone();
    let id = params.get("id").unwrap_or_default().to_owned();
    if ["pl-", "ar-", "im-", "if-"].iter().any(|kind| id.starts_with(kind)) {
        return composed_cover(app, params, user, id, request).await;
    }
    let file = app
        .db(move |conn, _| -> Result<_> {
            let source = params.get("id").map(|id| media::cover_source(conn, id, &user.id)).transpose()?.flatten();
            source.map(|source| media::cover(&config, &source, params.number("size", 1200))).transpose()
        })
        .await;
    match file {
        Ok(Ok(Some(file))) => media::serve(&file, None, PRIVATE_CACHE, request).await,
        Ok(Ok(None)) => media::placeholder(),
        Err(error) | Ok(Err(error)) => {
            tracing::warn!(%error, "could not produce a cover");
            media::placeholder()
        }
    }
}

/// Covers of playlists and artists, which may be uploaded images.
async fn composed_cover(app: App, params: Arc<Params>, user: User, id: String, request: Request) -> Response {
    enum Found {
        File(std::path::PathBuf),
        Ready(Response),
    }
    let config = app.config.clone();
    let found = app
        .db(move |conn, _| -> Result<Option<Found>> {
            let found = match id.strip_prefix("pl-") {
                Some(key) => playlists::cover(conn, &user.id, key)?,
                None => match artists::image(conn, &config.music_dir, &id)? {
                    // An artist without a photo has the cover of an album
                    None => media::cover_source(conn, &id, &user.id)?.map(|source| Cover::Albums(vec![source])),
                    found => found,
                },
            };
            Ok(match found {
                None => None,
                Some(Cover::File(file)) => Some(Found::File(file)),
                Some(Cover::Albums(sources)) => {
                    Some(Found::File(media::collage(&config, &sources, params.number("size", 1200))?))
                }
                Some(Cover::Color(color)) => Some(Found::Ready(media::color_cover(&color))),
                Some(Cover::Image(content_type, data)) => {
                    let headers = [(header::CONTENT_TYPE, content_type), (header::CACHE_CONTROL, PRIVATE_CACHE.into())];
                    Some(Found::Ready((headers, data).into_response()))
                }
            })
        })
        .await;
    match found {
        Ok(Ok(Some(Found::File(file)))) => media::serve(&file, None, PRIVATE_CACHE, request).await,
        Ok(Ok(Some(Found::Ready(response)))) => response,
        Ok(Ok(None)) => media::placeholder(),
        Err(error) | Ok(Err(error)) => {
            tracing::warn!(%error, "could not produce a cover");
            media::placeholder()
        }
    }
}

/// Does nothing if a scan is already in progress.
pub fn spawn_scan(app: App) {
    let Some(claim) = scan::claim() else { return };
    tokio::task::spawn_blocking(move || {
        if let Err(error) = scan::run(claim, &app.pool, &app.config) {
            tracing::error!(%error, "the scan failed");
        }
    });
}

/* Videos */

async fn videos_root(state: State<App>, headers: HeaderMap, request: Request) -> Response {
    videos(state, UrlPath(String::new()), headers, request).await
}

/// The response to send when the cookie doesn't belong to an open session.
async fn check_cookie(app: &App, headers: &HeaderMap) -> Result<(), Response> {
    let session = headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(';'))
        .find_map(|pair| pair.trim().strip_prefix(COOKIE)?.strip_prefix('=')?.split_once('.'))
        .map(|(salt, token)| (salt.to_owned(), token.to_owned()));
    let Some((salt, token)) = session else { return Err(StatusCode::UNAUTHORIZED.into_response()) };
    match app.db(move |conn, _| auth::from_cookie(conn, &token, &salt)).await {
        Err(error) => Err(internal(error)),
        Ok(Err(error)) => Err(auth_status(&error).into_response()),
        Ok(Ok(_)) => Ok(()),
    }
}

/// Under `/music-videos` because, like the videos, images are authorized by the cookie of that path.
async fn thumbnail(State(app): State<App>, UrlPath(path): UrlPath<String>, headers: HeaderMap) -> Response {
    if let Err(response) = check_cookie(&app, &headers).await {
        return response;
    }
    match app.db(move |conn, _| videos::thumbnail(conn, &path)).await {
        Err(error) | Ok(Err(error)) => internal(error),
        Ok(Ok(None)) => StatusCode::NOT_FOUND.into_response(),
        Ok(Ok(Some(data))) => {
            ([(header::CONTENT_TYPE, "image/jpeg"), (header::CACHE_CONTROL, PRIVATE_CACHE)], data).into_response()
        }
    }
}

async fn videos(State(app): State<App>, UrlPath(path): UrlPath<String>, headers: HeaderMap, request: Request) -> Response {
    if let Err(response) = check_cookie(&app, &headers).await {
        return response;
    }

    let Some(target) = media::resolve(&app.config.videos_dir, &path) else { return StatusCode::NOT_FOUND.into_response() };
    if scan::extension(&target) == scan::VIDEO && tokio::fs::metadata(&target).await.is_ok_and(|meta| meta.is_file()) {
        return media::serve(&target, Some("video/mp4"), PRIVATE_CACHE, request).await;
    }
    let is_root = path.is_empty();
    match tokio::task::spawn_blocking(move || (is_root || target.is_dir()).then(|| media::list_dir(&target))).await {
        Ok(Some(list)) => ([(header::CACHE_CONTROL, "no-cache")], Json(list)).into_response(),
        Ok(None) => StatusCode::NOT_FOUND.into_response(),
        Err(error) => internal(error.into()),
    }
}

/* Router */

async fn common_headers(request: Request, next: Next) -> Response {
    let hashed = request.uri().path().starts_with("/assets/");
    let page = !["/api/", "/auth/", "/rest/"].iter().any(|prefix| request.uri().path().starts_with(prefix));
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    headers.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    headers.insert(header::REFERRER_POLICY, HeaderValue::from_static("no-referrer"));
    headers.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("SAMEORIGIN"));
    if page && !headers.contains_key(header::CACHE_CONTROL) {
        // Build assets have hashed names; everything else is revalidated so new releases are picked up.
        let value = if hashed { "public, max-age=31536000, immutable" } else { "no-cache" };
        headers.insert(header::CACHE_CONTROL, HeaderValue::from_static(value));
    }
    response
}

pub fn router(app: App) -> Router {
    let index = app.config.web_dir.join("index.html");
    let compress =
        DefaultPredicate::new().and(NotForContentType::const_new("audio/")).and(NotForContentType::const_new("video/"));
    Router::new()
        .route("/health", get(|| async { "ok" }))
        .route("/auth/login", post(login))
        .route("/auth/logout", post(logout))
        .route("/auth/options", get(sign_in_options))
        .route("/api/song", get(native_songs))
        .route("/api/song/{id}", get(native_song))
        .route("/api/password", post(change_password))
        .route("/api/me", get(read_profile).patch(update_profile))
        .route("/api/me/history", get(read_history).post(add_history))
        .route("/api/me/images/{kind}", get(image).put(save_image).delete(delete_image))
        .route("/api/artists/{id}", get(read_artist))
        .route("/api/admin/artists", get(artist_settings).patch(update_artist_settings))
        .route("/api/admin/artists/{id}", patch(update_artist))
        .route("/api/admin/artists/{id}/images/{kind}", put(save_artist_image))
        .route("/api/admin/artist-images/{image}", delete(delete_artist_image))
        .route("/api/playlists", get(list_playlists).post(create_playlist))
        .route("/api/playlists/options", get(playlist_options))
        .route("/api/playlists/{id}", get(read_playlist).patch(update_playlist).delete(delete_playlist))
        .route("/api/playlists/{id}/songs", post(add_to_playlist).put(reorder_playlist))
        .route("/api/playlists/{id}/songs/{index}", delete(remove_from_playlist))
        .route("/api/playlists/{id}/candidates", get(playlist_candidates))
        .route("/api/playlists/preview", post(preview_playlist))
        .route("/api/playlists/{id}/suggestions", get(playlist_suggestions))
        .route("/api/playlists/{id}/cover", put(save_playlist_cover))
        .route("/api/admin/playlists", get(playlist_limits).patch(update_playlist_limits))
        .route("/api/videos", get(list_videos))
        .route("/api/admin/videos", patch(update_videos))
        .route("/api/admin/videos/thumbnail", put(save_thumbnail))
        .route("/api/admin/videos/health", get(video_health))
        .route("/api/admin/users", get(list_users).post(create_user))
        .route("/api/admin/users/{id}", patch(update_user).delete(delete_user))
        .route("/api/admin/users/{id}/profile", get(read_user_profile).patch(update_user_profile))
        .route("/api/admin/users/{id}/history", get(read_user_history).post(add_user_history))
        .route("/api/admin/users/{id}/images/{kind}", get(user_image).put(save_user_image))
        .route("/api/admin/library", get(library_status))
        .route("/api/admin/library/totals", get(library_totals))
        .route("/api/admin/scan", post(start_scan))
        .route("/api/admin/performance", get(performance_status).patch(update_performance))
        .route("/api/admin/performance/{action}", post(run_maintenance))
        .route("/api/admin/sign-in", get(read_sign_in).patch(update_sign_in))
        .route("/api/admin/about", get(about))
        .route("/rest/{endpoint}", any(rest))
        .route("/music-videos/", get(videos_root))
        .route("/music-videos/.thumbnails/{*path}", get(thumbnail))
        .route("/music-videos/{*path}", get(videos))
        .nest_service("/assets", ServeDir::new(app.config.web_dir.join("assets")))
        .fallback_service(ServeDir::new(&app.config.web_dir).fallback(ServeFile::new(index)))
        .layer(DefaultBodyLimit::max(profile::MAX_IMAGE))
        .layer(CompressionLayer::new().compress_when(compress))
        .layer(middleware::from_fn(common_headers))
        .with_state(app)
}

pub async fn listen(app: App, addr: SocketAddr) -> Result<()> {
    let listener = tokio::net::TcpListener::bind(addr).await?;
    tracing::info!(addr = %listener.local_addr()?, "listening");
    axum::serve(listener, router(app)).with_graceful_shutdown(shutdown()).await?;
    Ok(())
}

async fn shutdown() {
    #[cfg(unix)]
    {
        use tokio::signal::unix::{SignalKind, signal};
        if let Ok(mut terminate) = signal(SignalKind::terminate()) {
            tokio::select! { _ = terminate.recv() => {}, _ = tokio::signal::ctrl_c() => {} }
            return;
        }
    }
    let _ = tokio::signal::ctrl_c().await;
}

#[cfg(test)]
mod tests {
    use std::{fs, path::Path};

    use tower::ServiceExt;

    use super::*;
    use crate::db;

    /// One second of silence, 8 kHz mono, 8 bits.
    fn wav(path: &Path) {
        let samples = 8000u32;
        let mut data = b"RIFF".to_vec();
        data.extend((36 + samples).to_le_bytes());
        data.extend(b"WAVEfmt \x10\0\0\0\x01\0\x01\0");
        data.extend(samples.to_le_bytes());
        data.extend(samples.to_le_bytes());
        data.extend(b"\x01\0\x08\0data");
        data.extend(samples.to_le_bytes());
        data.resize(44 + samples as usize, 128);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, data).unwrap();
    }

    struct Fixture {
        app: App,
        dir: tempfile::TempDir,
    }

    impl Fixture {
        fn new() -> Self {
            let dir = tempfile::tempdir().unwrap();
            let path = |name: &str| dir.path().join(name);
            wav(&path("music/First.wav"));
            wav(&path("music/Second.wav"));
            fs::create_dir_all(path("videos/Artist")).unwrap();
            fs::write(path("videos/Artist/Clip.mp4"), b"0123456789").unwrap();
            fs::write(path("videos/Artist/Clip.webm"), b"other").unwrap();
            fs::write(path("secret.mp4"), b"secret").unwrap();
            fs::create_dir_all(path("web")).unwrap();
            fs::write(path("web/index.html"), "<title>app</title>").unwrap();
            let config = Config {
                addr: ([127, 0, 0, 1], 0).into(),
                music_dir: path("music"),
                videos_dir: path("videos"),
                data_dir: path("data"),
                web_dir: path("web"),
                ffmpeg: "ffmpeg".into(),
                scan_interval: None,
            };
            media::prepare(&config).unwrap();
            let pool = db::open(&path("data/library.db")).unwrap();
            auth::create_user(&pool.get().unwrap(), "ana", "correct horse", true).unwrap();
            auth::create_user(&pool.get().unwrap(), "leo", "battery staple", false).unwrap();
            let limits = Arc::new(Limits::load(&pool.get().unwrap()).unwrap());
            Self { app: App { pool, config: Arc::new(config), guard: Arc::default(), limits }, dir }
        }

        async fn send(&self, request: axum::http::request::Builder, body: impl Into<Body>) -> (StatusCode, HeaderMap, Vec<u8>) {
            let response = router(self.app.clone()).oneshot(request.body(body.into()).unwrap()).await.unwrap();
            let (parts, body) = response.into_parts();
            (parts.status, parts.headers, axum::body::to_bytes(body, usize::MAX).await.unwrap().to_vec())
        }

        async fn login(&self, username: &str, password: &str) -> (StatusCode, HeaderMap, Value) {
            let request = Request::builder().method("POST").uri("/auth/login").header("content-type", "application/json");
            let body = json!({ "username": username, "password": password }).to_string();
            let (status, headers, body) = self.send(request, body).await;
            (status, headers, serde_json::from_slice(&body).unwrap_or_default())
        }

        async fn rest(&self, session: &Value, call: &str) -> Value {
            let auth = format!(
                "u={}&t={}&s={}&f=json",
                session["username"].as_str().unwrap(),
                session["subsonicToken"].as_str().unwrap(),
                session["subsonicSalt"].as_str().unwrap()
            );
            let separator = if call.contains('?') { '&' } else { '?' };
            let request = Request::builder().uri(format!("/rest/{call}{separator}{auth}"));
            let (status, _, body) = self.send(request, Body::empty()).await;
            assert_eq!(status, StatusCode::OK);
            serde_json::from_slice::<Value>(&body).unwrap()["subsonic-response"].take()
        }

        fn scan(&self) -> scan::Report {
            // Scans share a process-wide flag, so tests running in parallel take turns.
            loop {
                if let Some(claim) = scan::claim() {
                    return scan::run(claim, &self.app.pool, &self.app.config).unwrap();
                }
                std::thread::sleep(std::time::Duration::from_millis(5));
            }
        }
    }

    #[tokio::test]
    async fn sign_in_is_required_and_throttled() {
        let server = Fixture::new();
        let wrong = json!({ "username": "ana", "subsonicToken": "x", "subsonicSalt": "y" });
        assert_eq!(server.rest(&wrong, "ping").await["error"]["code"], 41);
        assert_eq!(server.send(Request::builder().uri("/api/song"), Body::empty()).await.0, StatusCode::UNAUTHORIZED);
        assert_eq!(server.login("nobody", "whatever1").await.0, StatusCode::UNAUTHORIZED);

        let (status, headers, session) = server.login("ana", "correct horse").await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(server.rest(&session, "ping").await["status"], "ok");
        let token = session["token"].as_str().unwrap();
        let logout = Request::builder().method("POST").uri("/auth/logout").header("authorization", format!("Bearer {token}"));
        assert!(headers.contains_key(header::SET_COOKIE));
        assert_eq!(server.send(logout, Body::empty()).await.0, StatusCode::NO_CONTENT);
        assert_eq!(server.rest(&session, "ping").await["error"]["code"], 41);

        for _ in 0..5 {
            assert_eq!(server.login("leo", "wrong password").await.0, StatusCode::UNAUTHORIZED);
        }
        assert_eq!(server.login("leo", "battery staple").await.0, StatusCode::TOO_MANY_REQUESTS);
    }

    #[tokio::test]
    async fn songs_are_scanned_played_and_streamed() {
        let server = Fixture::new();
        assert_eq!(server.scan().added, 2);
        assert_eq!(server.scan(), scan::Report { videos: 1, ignored_videos: 1, ..Default::default() });
        let session = server.login("ana", "correct horse").await.2;

        let found = server.rest(&session, "search3?query=fir").await;
        let song = &found["searchResult3"]["song"][0];
        assert_eq!((song["title"].as_str(), song["duration"].as_i64()), (Some("First"), Some(1)));
        let id = song["id"].as_str().unwrap();

        server.rest(&session, &format!("scrobble?id={id}&submission=true")).await;
        server.rest(&session, &format!("star?id={id}")).await;
        let native = |query: &str| {
            let token = session["token"].as_str().unwrap();
            Request::builder().uri(format!("/api/song{query}")).header("authorization", format!("Bearer {token}"))
        };
        let (_, _, body) = server.send(native("?_start=0&_end=1&_sort=playCount&_order=DESC"), Body::empty()).await;
        let top: Value = serde_json::from_slice(&body).unwrap();
        assert_eq!((&top[0]["title"], &top[0]["playCount"], &top[0]["starred"]), (&json!("First"), &json!(1), &json!(true)));
        assert!(top[0]["playDate"].as_str().unwrap().ends_with('Z'));
        assert_eq!(server.rest(&session, "getStarred2").await["starred2"]["song"].as_array().unwrap().len(), 1);

        // Another user sees the same library, but none of this activity.
        let other = server.login("leo", "battery staple").await.2;
        assert!(server.rest(&other, "getStarred2").await["starred2"]["song"].as_array().unwrap().is_empty());

        let uri = format!(
            "/rest/stream.view?id={id}&format=raw&u=ana&t={}&s={}",
            session["subsonicToken"].as_str().unwrap(),
            session["subsonicSalt"].as_str().unwrap()
        );
        let (status, headers, body) = server.send(Request::builder().uri(uri).header("range", "bytes=0-3"), Body::empty()).await;
        assert_eq!((status, body.as_slice()), (StatusCode::PARTIAL_CONTENT, b"RIFF".as_slice()));
        assert_eq!(headers[header::CONTENT_TYPE], "audio/wav");
    }

    #[tokio::test]
    async fn lists_come_in_pages_and_lyrics_apart() {
        let server = Fixture::new();
        let music = server.dir.path().join("music");
        fs::write(music.join("First.lrc"), "[00:01.00]La la").unwrap();
        wav(&music.join("third.wav"));
        server.scan();
        let session = server.login("ana", "correct horse").await.2;

        let mut ids = Vec::new();
        for page in 0..4 {
            let found = server.rest(&session, &format!("search3?query=&songCount=1&songOffset={page}")).await;
            let native = server.api(&session, "GET", &format!("song?_start={page}&_end={}&_sort=title", page + 1), "").await.1;
            let songs = found["searchResult3"]["song"].as_array().unwrap().clone();
            assert_eq!(songs.len(), usize::from(page < 3));
            assert_eq!(songs.first().map(|song| &song["title"]), native.as_array().unwrap().first().map(|song| &song["title"]));
            ids.extend(songs.into_iter().map(|song| song["title"].as_str().unwrap().to_owned()));
        }
        assert_eq!(ids, ["First", "Second", "third"]);

        let first = server.rest(&session, "search3?query=first&songCount=1").await["searchResult3"]["song"][0].take();
        let lyrics = server.rest(&session, &format!("getLyricsBySongId?id={}", first["id"].as_str().unwrap())).await;
        assert_eq!(lyrics["lyricsList"]["structuredLyrics"][0]["line"][0], json!({ "start": 1000, "value": "La la" }));
        assert_eq!(server.rest(&session, "getRandomSongs?size=2").await["randomSongs"]["song"].as_array().unwrap().len(), 2);
    }

    #[tokio::test]
    async fn moved_and_missing_files_keep_their_history() {
        let server = Fixture::new();
        server.scan();
        let session = server.login("ana", "correct horse").await.2;
        let ids = |found: &Value| -> Vec<String> {
            let songs = found["searchResult3"]["song"].as_array().unwrap();
            songs.iter().map(|song| song["id"].as_str().unwrap().to_owned()).collect()
        };
        let before = ids(&server.rest(&session, "search3?query=first").await);

        let music = server.dir.path().join("music");
        fs::create_dir(music.join("moved")).unwrap();
        fs::rename(music.join("First.wav"), music.join("moved/First.wav")).unwrap();
        assert_eq!(server.scan(), scan::Report { moved: 1, videos: 1, ignored_videos: 1, ..Default::default() });
        assert_eq!(ids(&server.rest(&session, "search3?query=first").await), before);

        // An unmounted disk looks like an empty folder: the library must survive it.
        fs::rename(&music, server.dir.path().join("unmounted")).unwrap();
        fs::create_dir(&music).unwrap();
        server.scan();
        assert_eq!(ids(&server.rest(&session, "search3?query=first").await), before);
    }

    #[tokio::test]
    async fn playlists_belong_to_their_owner() {
        let server = Fixture::new();
        server.scan();
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("leo", "battery staple").await.2;
        let songs = server.rest(&ana, "getRandomSongs").await;
        let id = |index: usize| songs["randomSongs"]["song"][index]["id"].as_str().unwrap().to_owned();

        let created = server.rest(&ana, &format!("createPlaylist?name=Mix&songId={}", id(0))).await;
        let list = created["playlist"]["id"].as_str().unwrap().to_owned();
        server.rest(&ana, &format!("updatePlaylist?playlistId={list}&songIdToAdd={}&songIdToAdd={}", id(1), id(0))).await;
        server.rest(&ana, &format!("updatePlaylist?playlistId={list}&songIndexToRemove=0")).await;
        let entries = server.rest(&ana, &format!("getPlaylist?id={list}")).await;
        let entries: Vec<_> = entries["playlist"]["entry"].as_array().unwrap().iter().map(|song| song["id"].clone()).collect();
        assert_eq!(entries, [json!(id(1)), json!(id(0))]);

        assert_eq!(server.rest(&leo, &format!("getPlaylist?id={list}")).await["error"]["code"], 70);
        assert_eq!(server.rest(&leo, &format!("deletePlaylist?id={list}")).await["error"]["code"], 70);
        assert_eq!(server.rest(&ana, &format!("deletePlaylist?id={list}")).await["status"], "ok");
    }

    #[tokio::test]
    async fn playlists_are_shared_only_with_whom_their_owner_wants() {
        let server = Fixture::new();
        server.scan();
        auth::create_user(&server.app.pool.get().unwrap(), "eva", "purple monkey", false).unwrap();
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("leo", "battery staple").await.2;
        let eva = server.login("eva", "purple monkey").await.2;
        let found = server.rest(&ana, "search3?query=").await["searchResult3"]["song"].take();
        let (one, two) = (found[0]["id"].clone(), found[1]["id"].clone());

        let made = server.api(&leo, "POST", "playlists", json!({ "name": " Mix ", "songs": [one] }).to_string()).await.1;
        let (id, eva_id) = (made["id"].as_str().unwrap().to_owned(), eva["id"].clone());
        let path = format!("playlists/{id}");
        assert_eq!((&made["name"], &made["visibility"], &made["entry"][0]["addedBy"]), (&json!("Mix"), &json!("private"), &json!("leo")));

        // Private: it doesn't exist for anybody else, administrators included
        for other in [&ana, &eva] {
            assert_eq!(server.api(other, "GET", &path, "").await.0, 404);
            assert_eq!(server.api(other, "GET", "playlists", "").await.1, json!([]));
            assert_eq!(server.rest(other, &format!("getPlaylist?id={id}")).await["error"]["code"], 70);
        }

        // Shared to listen
        let share = |can_add: bool| json!({ "visibility": "shared", "members": [{ "id": eva_id, "canAdd": can_add }] }).to_string();
        assert_eq!(server.api(&leo, "PATCH", &path, share(false)).await.1["visibility"], "shared");
        let seen = server.api(&eva, "GET", &path, "").await.1;
        assert_eq!((&seen["canAdd"], &seen["isOwner"], &seen["members"]), (&json!(false), &json!(false), &Value::Null));
        assert_eq!(server.rest(&eva, "getPlaylists").await["playlists"]["playlist"][0]["public"], false);
        assert_eq!(server.api(&ana, "GET", &path, "").await.0, 404);
        let add = |songs: Value, duplicates: &str| json!({ "songs": songs, "duplicates": duplicates }).to_string();
        let songs = format!("{path}/songs");
        assert_eq!(server.api(&eva, "POST", &songs, add(json!([two]), "add")).await.0, 403);
        assert_eq!(server.rest(&eva, &format!("updatePlaylist?playlistId={id}&songIdToAdd={}", two.as_str().unwrap())).await["error"]["code"], 50);

        // Shared to add: only their own songs can be removed, and nothing else changes
        server.api(&leo, "PATCH", &path, share(true)).await;
        assert_eq!(server.api(&eva, "POST", &songs, add(json!([one, two]), "ask")).await.1, json!({ "added": 0, "duplicates": 1 }));
        assert_eq!(server.api(&eva, "POST", &songs, add(json!([one, two]), "skip")).await.1["added"], 1);
        let seen = server.api(&eva, "GET", &path, "").await.1;
        assert_eq!((&seen["entry"][1]["addedBy"], &seen["entry"][0]["canRemove"], &seen["entry"][1]["canRemove"]), (&json!("eva"), &json!(false), &json!(true)));
        let song = |index: usize, id: &Value| format!("{path}/songs/{index}?song={}", id.as_str().unwrap());
        assert_eq!(server.api(&eva, "DELETE", &song(0, &one), "").await.0, 403);
        assert_eq!(server.rest(&eva, &format!("updatePlaylist?playlistId={id}&songIndexToRemove=0")).await["error"]["code"], 50);
        assert_eq!(server.rest(&eva, &format!("createPlaylist?playlistId={id}")).await["error"]["code"], 50);
        for body in [json!({ "name": "Mine" }), json!({ "visibility": "public" })] {
            assert_eq!(server.api(&eva, "PATCH", &path, body.to_string()).await.0, 403);
        }
        assert_eq!(server.api(&eva, "DELETE", &path, "").await.0, 403);
        assert_eq!(server.api(&eva, "PUT", &format!("{path}/cover"), JPEG).await.0, 403);

        // The new order keeps who added each song, and only works on what the owner saw
        let order = |songs: Value| json!({ "songs": songs }).to_string();
        assert_eq!(server.api(&leo, "PUT", &songs, order(json!([two]))).await.0, 409);
        assert_eq!(server.api(&eva, "PUT", &songs, order(json!([two, one]))).await.0, 403);
        assert_eq!(server.api(&leo, "PUT", &songs, order(json!([two, one]))).await.0, 200);
        let seen = server.api(&leo, "GET", &path, "").await.1;
        assert_eq!((&seen["entry"][0]["id"], &seen["entry"][0]["addedBy"]), (&two, &json!("eva")));
        assert_eq!(server.api(&leo, "DELETE", &song(0, &one), "").await.0, 409);
        assert_eq!(server.api(&eva, "DELETE", &song(0, &two), "").await.0, 200);

        // Another app that makes it "not public" doesn't take it away from anybody; private does
        server.rest(&leo, &format!("updatePlaylist?playlistId={id}&public=false")).await;
        assert_eq!(server.api(&eva, "GET", &path, "").await.0, 200);
        server.api(&leo, "PATCH", &path, json!({ "visibility": "private" }).to_string()).await;
        assert_eq!(server.api(&eva, "GET", &path, "").await.0, 404);
        server.api(&leo, "PATCH", &path, json!({ "visibility": "public" }).to_string()).await;
        assert_eq!(server.api(&ana, "GET", &path, "").await.1["canAdd"], false);
    }

    #[tokio::test]
    async fn administrators_limit_playlists() {
        let server = Fixture::new();
        server.scan();
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("leo", "battery staple").await.2;
        let found = server.rest(&ana, "search3?query=").await["searchResult3"]["song"].take();
        let both = json!([found[0]["id"], found[1]["id"]]);
        let limits = json!({ "songs": 1, "playlists": 1 }).to_string();
        assert_eq!(server.api(&leo, "PATCH", "admin/playlists", limits.clone()).await.0, 403);
        assert_eq!(server.api(&ana, "PATCH", "admin/playlists", json!({ "songs": 0 }).to_string()).await.0, 400);
        assert_eq!(server.api(&ana, "PATCH", "admin/playlists", limits).await.0, 200);

        let with = |songs: &Value| json!({ "name": "Mix", "songs": songs }).to_string();
        assert_eq!(server.api(&leo, "POST", "playlists", with(&both)).await, (409, json!({ "error": "too_many_songs" })));
        let made = server.api(&leo, "POST", "playlists", with(&json!([both[0]]))).await.1;
        assert_eq!(server.api(&leo, "POST", "playlists", with(&json!([]))).await, (409, json!({ "error": "too_many_playlists" })));
        assert_eq!(server.rest(&leo, "createPlaylist?name=Other").await["status"], "failed");
        let id = made["id"].as_str().unwrap();
        let more = format!("updatePlaylist?playlistId={id}&songIdToAdd={}", both[1].as_str().unwrap());
        assert_eq!(server.rest(&leo, &more).await["status"], "failed");
        // Administrators have no limits, and null takes one away without touching the other
        assert_eq!(server.api(&ana, "POST", "playlists", with(&both)).await.0, 200);
        let left = server.api(&ana, "PATCH", "admin/playlists", json!({ "songs": null }).to_string()).await.1;
        assert_eq!(left, json!({ "songs": null, "playlists": 1 }));
        assert_eq!(server.rest(&leo, &more).await["status"], "ok");

        // Permissions
        let user = format!("admin/users/{}", leo["id"].as_str().unwrap());
        let deny = json!({ "permissions": { "createPlaylists": false, "sharePlaylists": false, "publishPlaylists": false } }).to_string();
        assert_eq!(server.api(&ana, "PATCH", &user, deny).await.0, 200);
        assert_eq!(server.api(&ana, "GET", "admin/users", "").await.1[1]["permissions"]["sharePlaylists"], false);
        let options = server.api(&leo, "GET", "playlists/options", "").await.1;
        assert_eq!((&options["permissions"]["createPlaylists"], &options["people"]), (&json!(false), &json!([])));
        assert_eq!(server.api(&leo, "POST", "playlists", with(&json!([]))).await, (403, json!({ "error": "not_allowed" })));
        let path = format!("playlists/{id}");
        let share = json!({ "visibility": "shared", "members": [{ "id": ana["id"], "canAdd": true }] }).to_string();
        assert_eq!(server.api(&leo, "PATCH", &path, share).await.0, 403);
        assert_eq!(server.rest(&leo, &format!("updatePlaylist?playlistId={id}&public=true")).await["error"]["code"], 50);
        assert_eq!(server.api(&leo, "GET", &path, "").await.1["visibility"], "private");
    }

    #[tokio::test]
    async fn playlists_have_details_covers_and_songs_to_add() {
        let server = Fixture::new();
        server.scan();
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("leo", "battery staple").await.2;
        let first = server.rest(&ana, "search3?query=First").await["searchResult3"]["song"][0]["id"].take();
        let made = server.api(&ana, "POST", "playlists", json!({ "name": "Mix", "songs": [first] }).to_string()).await.1;
        let path = format!("playlists/{}", made["id"].as_str().unwrap());

        let find = async |query: &str| {
            let found = server.api(&ana, "GET", &format!("{path}/candidates?{query}"), "").await.1;
            found["songs"].as_array().unwrap().iter().map(|song| song["title"].as_str().unwrap().to_owned()).collect::<Vec<_>>()
        };
        assert_eq!(find("").await, ["First", "Second"]);
        assert_eq!(find("new=true").await, ["Second"]);
        assert_eq!(find("text=fir").await, ["First"]);
        assert!(find("favorites=true").await.is_empty() && find("decade=1980").await.is_empty() && find("genre=Rock").await.is_empty());
        server.rest(&ana, &format!("star?id={}", first.as_str().unwrap())).await;
        assert_eq!(find("favorites=true").await, ["First"]);
        assert_eq!(server.api(&leo, "GET", &format!("{path}/candidates"), "").await.0, 404);

        for body in [json!({ "name": " " }), json!({ "cover": "red" }), json!({ "cover": "#12345é" }), json!({ "visibility": "all" })] {
            assert_eq!(server.api(&ana, "PATCH", &path, body.to_string()).await.0, 400, "{body}");
        }
        let changed = server.api(&ana, "PATCH", &path, json!({ "comment": "For the road", "cover": "#a1b2c3" }).to_string()).await.1;
        assert_eq!((&changed["comment"], &changed["cover"]), (&json!("For the road"), &json!("#a1b2c3")));
        assert_ne!(changed["coverArt"], made["coverArt"]);

        let art = async |session: &Value, id: &Value| {
            let field = |name: &str| session[name].as_str().unwrap().to_owned();
            let (u, t, s) = (field("username"), field("subsonicToken"), field("subsonicSalt"));
            let uri = format!("/rest/getCoverArt?id={}&u={u}&t={t}&s={s}", id.as_str().unwrap());
            let (status, headers, _) = server.send(Request::builder().uri(uri), Body::empty()).await;
            (status.as_u16(), headers[header::CONTENT_TYPE].to_str().unwrap().to_owned())
        };
        assert_eq!(art(&ana, &changed["coverArt"]).await, (200, "image/svg+xml".into()));
        assert_eq!(art(&leo, &changed["coverArt"]).await.0, 404);
        assert_eq!(server.api(&ana, "PUT", &format!("{path}/cover"), "<svg/>").await.0, 400);
        assert_eq!(server.api(&ana, "PUT", &format!("{path}/cover"), JPEG).await.0, 200);
        let changed = server.api(&ana, "GET", &path, "").await.1;
        assert_eq!((&changed["cover"], art(&ana, &changed["coverArt"]).await), (&json!("image"), (200, "image/jpeg".into())));
        assert_eq!(server.api(&ana, "PATCH", &path, json!({ "comment": "" }).to_string()).await.1["comment"], Value::Null);
        assert_eq!(server.api(&ana, "DELETE", &path, "").await.0, 200);
        assert_eq!(server.api(&ana, "GET", &path, "").await.0, 404);
    }

    #[tokio::test]
    async fn smart_playlists_follow_their_rules() {
        let server = Fixture::new();
        server.scan();
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("leo", "battery staple").await.2;
        let found = server.rest(&ana, "search3?query=").await["searchResult3"]["song"].take();
        let (first, second) = (found[0]["id"].as_str().unwrap().to_owned(), found[1]["id"].as_str().unwrap().to_owned());
        let rule = |field: &str, op: &str, value: Value| json!({ "field": field, "op": op, "value": value });
        let smart = |rules: Vec<Value>, any: bool| json!({ "match": if any { "any" } else { "all" }, "rules": rules, "sort": "title" });
        let count = async |rules: Value| server.api(&leo, "POST", "playlists/preview", rules.to_string()).await.1["count"].clone();

        server.rest(&leo, &format!("star?id={first}")).await;
        server.rest(&leo, &format!("scrobble?id={second}&submission=true")).await;
        let (favorite, played) = (rule("favorite", "yes", Value::Null), rule("plays", "atLeast", json!(1)));
        assert_eq!(count(smart(vec![favorite.clone(), played.clone()], false)).await, 0);
        assert_eq!(count(smart(vec![favorite.clone(), played.clone()], true)).await, 2);
        // Every rule makes a valid query, and together with its opposite covers the library
        for (field, op, opposite, value) in [
            ("genre", "is", "isNot", json!("Rock")), ("artist", "is", "isNot", json!("nobody")), ("favorite", "yes", "no", Value::Null),
            ("video", "yes", "no", Value::Null), ("lastPlayed", "within", "notWithin", json!(7)), ("added", "within", "notWithin", json!(7)),
            ("plays", "atLeast", "atMost", json!(0.5)), ("duration", "atLeast", "atMost", json!(3)),
        ] {
            let either = smart(vec![rule(field, op, value.clone()), rule(field, opposite, value.clone())], true);
            assert_eq!(count(either).await, 2, "{field}");
        }
        for (field, op, value) in [("artist", "contains", json!("a")), ("year", "is", json!(1990)), ("year", "atLeast", json!(1)), ("year", "atMost", json!(3000)), ("plays", "is", json!(0))] {
            assert_eq!(server.api(&leo, "POST", "playlists/preview", smart(vec![rule(field, op, value)], false).to_string()).await.0, 200, "{field}");
        }
        for wrong in [json!({}), smart(vec![], false), smart(vec![rule("genre", "is", json!(""))], false), smart(vec![rule("path", "is", json!("x"))], false), smart(vec![rule("added", "within", json!(0))], false)] {
            assert_eq!(server.api(&leo, "POST", "playlists", json!({ "name": "Bad", "smart": wrong }).to_string()).await.0, 400);
        }
        assert_eq!(server.api(&leo, "GET", "playlists", "").await.1, json!([]));

        // It changes by itself, for every app, and nobody edits its songs
        let body = json!({ "name": "Mine", "smart": smart(vec![favorite], false) }).to_string();
        let made = server.api(&leo, "POST", "playlists", body).await.1;
        assert_eq!((&made["isSmart"], &made["canAdd"], &made["songCount"], &made["smart"]["match"]), (&json!(true), &json!(false), &json!(1), &json!("all")));
        let path = format!("playlists/{}", made["id"].as_str().unwrap());
        let id = made["id"].as_str().unwrap();
        server.rest(&leo, &format!("star?id={second}")).await;
        assert_eq!(server.rest(&leo, "getPlaylists").await["playlists"]["playlist"][0]["songCount"], 2);
        server.rest(&leo, &format!("unstar?id={first}")).await;
        assert_eq!(server.rest(&leo, &format!("getPlaylist?id={id}")).await["playlist"]["entry"][0]["id"], json!(second));
        let add = json!({ "songs": [first] }).to_string();
        assert_eq!(server.api(&leo, "POST", &format!("{path}/songs"), add).await, (403, json!({ "error": "smart_playlist" })));
        assert_eq!(server.rest(&leo, &format!("createPlaylist?playlistId={id}")).await["error"]["code"], 50);

        // Whoever it is shared with hears the songs of its owner, and doesn't see the rules
        server.api(&leo, "PATCH", &path, json!({ "visibility": "public" }).to_string()).await;
        let seen = server.api(&ana, "GET", &path, "").await.1;
        assert_eq!((&seen["entry"][0]["id"], &seen["smart"]), (&json!(second), &Value::Null));
        // The rules can change, but a playlist made by hand can't become a smart one
        let never = json!({ "smart": smart(vec![played], false) }).to_string();
        assert_eq!(server.api(&leo, "PATCH", &path, never.clone()).await.1["songCount"], 1);
        let normal = server.api(&leo, "POST", "playlists", json!({ "name": "By hand", "songs": [first] }).to_string()).await.1;
        let normal = format!("playlists/{}", normal["id"].as_str().unwrap());
        assert_eq!(server.api(&leo, "PATCH", &normal, never).await.0, 409);

        // Suggestions: only what isn't there, and only for whoever can add
        let ideas = server.api(&leo, "GET", &format!("{normal}/suggestions"), "").await.1;
        assert!(ideas["songs"].as_array().unwrap().iter().all(|song| song["id"] != json!(first)));
        assert_eq!(server.api(&ana, "GET", &format!("{normal}/suggestions"), "").await.0, 404);

        // An empty one has ideas too: from what its owner listens to, or any song for someone who starts
        for session in [&leo, &ana] {
            let empty = server.api(session, "POST", "playlists", json!({ "name": "Empty" }).to_string()).await.1;
            let ideas = server.api(session, "GET", &format!("playlists/{}/suggestions", empty["id"].as_str().unwrap()), "").await.1;
            assert!(!ideas["songs"].as_array().unwrap().is_empty());
        }
    }

    #[test]
    fn smart_playlists_have_an_end() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE songs (id TEXT, title TEXT, artist TEXT, year INTEGER, duration REAL, created_at INTEGER, missing INTEGER DEFAULT 0);
             CREATE TABLE annotations (user_id TEXT, item_type TEXT, item_id TEXT, play_count INTEGER, last_played INTEGER, starred_at INTEGER);
             INSERT INTO songs (id, title, artist, year, duration, created_at) VALUES
               ('a', 'A', 'X', 1990, 60, 1), ('b', 'B', 'X', 1991, 60, 2), ('c', 'C', 'X', 1992, 60, 3), ('d', 'D', 'Y', NULL, 60, 4);",
        )
        .unwrap();
        let find = |extra: Value, most: Option<u64>| {
            let mut rules = json!({ "match": "all", "rules": [{ "field": "year", "op": "atMost", "value": 2000 }], "sort": "year", "descending": true });
            for (key, value) in extra.as_object().unwrap() {
                rules[key] = value.clone();
            }
            crate::smart::songs(&conn, "u", "seed", &crate::smart::clean(&rules).unwrap(), most).unwrap().join("")
        };
        assert_eq!(find(json!({}), None), "cba");
        assert_eq!(find(json!({ "songs": 2 }), None), "cb");
        assert_eq!(find(json!({ "songs": 2 }), Some(1)), "c");
        assert_eq!(find(json!({ "minutes": 2 }), None), "cb");
        let random = find(json!({ "sort": "random" }), None);
        assert_eq!((random.len(), find(json!({ "sort": "random" }), None)), (3, random));
    }

    #[tokio::test]
    async fn administrators_write_the_profile_of_an_artist() {
        let server = Fixture::new();
        // Artist/Album/song, with images in the folder of the artist
        let music = server.dir.path().join("music");
        fs::create_dir_all(music.join("Band/Album")).unwrap();
        fs::create_dir_all(music.join("Band/gallery")).unwrap();
        fs::rename(music.join("First.wav"), music.join("Band/Album/First.wav")).unwrap();
        for name in ["banner.png", "logo.png", "gallery/live.png", "private.png"] {
            image::RgbImage::new(4, 4).save(music.join("Band").join(name)).unwrap();
        }
        server.scan();
        // The songs of the fixture have no tags, so each one gets its own artist here
        {
            let conn = server.app.pool.get().unwrap();
            for (path, name) in [("Band/Album/First.wav", "AC/DC"), ("Second.wav", "ACDC")] {
                let id = scan::name_id(&[name]);
                let album = scan::name_id(&[name, "Album"]);
                conn.execute("INSERT INTO artists (id, name) VALUES (?1, ?2)", [&id, name]).unwrap();
                conn.execute("INSERT INTO albums (id, name, artist_id, artist, song_count, created_at) VALUES (?1, 'Album', ?2, ?3, 1, 1)", [&album, &id, name]).unwrap();
                conn.execute("UPDATE songs SET artist = ?1, album_artist = ?1, artist_id = ?2, album_id = ?3 WHERE path = ?4", [name, &id, &album, path]).unwrap();
            }
        }
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("leo", "battery staple").await.2;
        let (band, other) = (scan::name_id(&["AC/DC"]), scan::name_id(&["ACDC"]));
        let (path, admin_path) = (format!("artists/{band}"), format!("admin/artists/{band}"));
        let art = async |id: &str| {
            let field = |name: &str| leo[name].as_str().unwrap().to_owned();
            let uri = format!("/rest/getCoverArt?id={id}&u={}&t={}&s={}", field("username"), field("subsonicToken"), field("subsonicSalt"));
            let (status, headers, body) = server.send(Request::builder().uri(uri), Body::empty()).await;
            (status.as_u16(), headers[header::CONTENT_TYPE].to_str().unwrap().to_owned(), body)
        };

        // The folder, and nothing else from it
        let read = server.api(&leo, "GET", &path, "").await.1;
        assert_eq!((&read["bio"], &read["photo"], read["gallery"].as_array().unwrap().len()), (&json!(""), &Value::Null, 1));
        assert_eq!(art(read["banner"]["cover"].as_str().unwrap()).await.1, "image/jpeg");
        assert_eq!(art(read["logo"]["cover"].as_str().unwrap()).await.1, "image/png");
        for name in ["private.png", "../Second.wav", "Album/First.wav"] {
            assert_eq!(art(&format!("if-{band}:1:{name}")).await.0, 404, "{name}");
        }

        // Only administrators write
        let changes = json!({ "bio": " Rock. ", "bioSource": "https://example.org/a", "links": [{ "label": "Web", "url": "https://example.org" }] }).to_string();
        assert_eq!(server.api(&leo, "PATCH", &admin_path, changes.clone()).await.0, 403);
        assert_eq!(server.api(&leo, "PUT", &format!("{admin_path}/images/photo"), JPEG).await.0, 403);
        assert_eq!(server.api(&ana, "PATCH", &admin_path, changes).await.0, 200);
        let read = server.api(&leo, "GET", &path, "").await.1;
        assert_eq!((&read["bio"], &read["links"][0]["label"]), (&json!("Rock."), &json!("Web")));
        assert_eq!(server.rest(&leo, &format!("getArtistInfo2?id={band}")).await["artistInfo2"]["biography"], "Rock.");
        for wrong in [
            json!({ "bioSource": "javascript:alert(1)" }), json!({ "links": [{ "label": "x", "url": "data:text/html,x" }] }),
            json!({ "links": [{ "label": "", "url": "https://a.b" }] }), json!({ "musicBrainzId": "x" }), json!({ "aliases": ["ac/dc"] }),
            json!({ "bio": "a".repeat(10_001) }),
        ] {
            assert_eq!(server.api(&ana, "PATCH", &admin_path, wrong.to_string()).await.0, 400, "{wrong}");
        }

        // An uploaded photo changes the id of the cover, and the one before is gone
        let cover = async || server.rest(&leo, &format!("getArtist?id={band}")).await["artist"]["coverArt"].as_str().unwrap().to_owned();
        let before = cover().await;
        assert_eq!(server.api(&ana, "PUT", &format!("{admin_path}/images/photo?credit=Ana"), JPEG).await.0, 200);
        let after = cover().await;
        assert_ne!(before, after);
        assert_eq!(art(&after).await.2, JPEG);
        server.api(&ana, "PUT", &format!("{admin_path}/images/photo"), JPEG).await;
        let photo = server.api(&leo, "GET", &path, "").await.1["photo"].take();
        assert_eq!(server.app.pool.get().unwrap().query_row("SELECT count(*) FROM artist_images", [], |row| row.get::<_, i64>(0)).unwrap(), 1);
        assert_eq!(server.api(&ana, "PUT", &format!("{admin_path}/images/photo"), "<svg/>").await.0, 400);
        assert_eq!(server.api(&ana, "DELETE", &format!("admin/artist-images/{}", photo["id"]), "").await.0, 200);
        assert_eq!(cover().await, before);

        // Joining two names, and going back
        server.rest(&leo, &format!("star?artistId={other}")).await;
        let names = |list: Value| json!({ "aliases": list }).to_string();
        let albums = async |id: &str| server.rest(&leo, &format!("getArtist?id={id}")).await["artist"]["album"].as_array().map_or(0, Vec::len);
        let search = async || server.rest(&leo, "search3?query=acdc").await["searchResult3"]["artist"].clone();
        assert_eq!(server.api(&ana, "PATCH", &admin_path, names(json!(["ACDC"]))).await.0, 200);
        assert_eq!((albums(&band).await, albums(&other).await), (2, 0));
        assert_eq!((search().await[0]["id"].clone(), search().await.as_array().unwrap().len()), (json!(band), 1));
        assert!(server.rest(&leo, &format!("getArtist?id={band}")).await["artist"]["starred"].is_string());
        // The one that was joined can't have names of its own
        assert_eq!(server.api(&ana, "PATCH", &format!("admin/artists/{other}"), names(json!(["Else"]))).await.0, 400);
        assert_eq!(server.api(&ana, "PATCH", &admin_path, names(json!([]))).await.0, 200);
        assert_eq!((albums(&band).await, albums(&other).await), (1, 1));

        assert_eq!(server.api(&ana, "GET", "admin/artists", "").await.1, json!({ "lookup": false }));
        assert_eq!(server.api(&leo, "PATCH", "admin/artists", json!({ "lookup": true }).to_string()).await.0, 403);
        assert_eq!(server.api(&ana, "PATCH", "admin/artists", json!({ "lookup": true }).to_string()).await.1, json!({ "lookup": true }));
        assert_eq!(server.api(&leo, "GET", "artists/nobody", "").await.0, 404);
    }

    #[tokio::test]
    async fn every_read_endpoint_answers() {
        let server = Fixture::new();
        server.scan();
        let session = server.login("ana", "correct horse").await.2;
        let song = server.rest(&session, "getRandomSongs").await["randomSongs"]["song"][0].take();
        let (id, album, artist) =
            (song["id"].as_str().unwrap(), song["albumId"].as_str().unwrap(), song["artistId"].as_str().unwrap());
        let mut calls: Vec<String> = [
            "getLicense",
            "getOpenSubsonicExtensions",
            "getMusicFolders",
            "getUser",
            "getScanStatus",
            "getArtists",
            "getGenres",
            "getStarred2",
            "getPlaylists",
            "getVideos",
            "search3?query=",
            "getSongsByGenre?genre=Rock",
            "getRandomSongs?genre=Rock&fromYear=1990&toYear=2000",
        ]
        .map(str::to_owned)
        .into();
        let kinds = [
            "random",
            "newest",
            "recent",
            "frequent",
            "starred",
            "alphabeticalByName",
            "alphabeticalByArtist",
            "byGenre&genre=Rock",
            "byYear&fromYear=1990&toYear=2000",
            "byYear&fromYear=2000&toYear=1990",
        ];
        calls.extend(kinds.map(|kind| format!("getAlbumList2?type={kind}")));
        calls.push(format!("getAlbum?id={album}"));
        calls.extend([format!("getArtist?id={artist}"), format!("getArtistInfo2?id={artist}")]);
        calls.extend(["getSong", "getSimilarSongs2", "getLyricsBySongId"].map(|name| format!("{name}?id={id}")));
        for call in calls {
            assert_eq!(server.rest(&session, &call).await["status"], "ok", "{call}");
        }
        assert_eq!(server.rest(&session, "search3?query=").await["searchResult3"]["song"].as_array().unwrap().len(), 2);
    }

    #[tokio::test]
    async fn videos_need_a_session_and_stay_in_their_folder() {
        let server = Fixture::new();
        let cookie = server.login("leo", "battery staple").await.1[header::SET_COOKIE].to_str().unwrap().to_owned();
        assert!(cookie.contains("HttpOnly"));
        let cookie = cookie.split(';').next().unwrap();
        let get = |path: &str| Request::builder().uri(format!("/music-videos/{path}")).header("cookie", cookie);

        assert_eq!(
            server.send(Request::builder().uri("/music-videos/Artist/Clip.mp4"), Body::empty()).await.0,
            StatusCode::UNAUTHORIZED
        );
        assert_eq!(server.send(Request::builder().uri("/music-videos/"), Body::empty()).await.0, StatusCode::UNAUTHORIZED);

        let (_, _, body) = server.send(get("Artist/"), Body::empty()).await;
        let list: Value = serde_json::from_slice(&body).unwrap();
        assert_eq!((list.as_array().unwrap().len(), &list[0]["name"]), (1, &json!("Clip.mp4")));

        let (status, headers, body) = server.send(get("Artist/Clip.mp4").header("range", "bytes=2-4"), Body::empty()).await;
        assert_eq!((status, body.as_slice()), (StatusCode::PARTIAL_CONTENT, b"234".as_slice()));
        assert_eq!(headers[header::CONTENT_TYPE], "video/mp4");
        for path in ["%2e%2e/secret.mp4", "..%2fsecret.mp4", "Artist/..%5c..%5csecret.mp4", "Artist/Clip.webm"] {
            assert_eq!(server.send(get(path), Body::empty()).await.0, StatusCode::NOT_FOUND, "{path}");
        }
    }

    #[tokio::test]
    async fn users_change_their_own_password() {
        let server = Fixture::new();
        let here = server.login("leo", "battery staple").await.2;
        let elsewhere = server.login("leo", "battery staple").await.2;
        let change = async |session: &Value, current: &str, new: &str| {
            let request = Request::builder()
                .method("POST")
                .uri("/api/password")
                .header("content-type", "application/json")
                .header("authorization", format!("Bearer {}", session["token"].as_str().unwrap()));
            let body = json!({ "currentPassword": current, "newPassword": new }).to_string();
            let (status, _, body) = server.send(request, body).await;
            (status.as_u16(), serde_json::from_slice::<Value>(&body).unwrap_or_default()["error"].take())
        };
        assert_eq!(change(&json!({ "token": "x" }), "battery staple", "new password").await.0, 401);
        assert_eq!(change(&here, "battery staple", "short").await, (400, json!("invalid_password")));
        assert_eq!(change(&here, "wrong one", "new password").await, (403, json!("wrong_password")));
        assert_eq!(change(&here, "battery staple", "new password").await.0, 200);

        assert_eq!(server.rest(&here, "ping").await["status"], "ok");
        assert_eq!(server.rest(&elsewhere, "ping").await["error"]["code"], 41);
        assert_eq!(server.login("leo", "battery staple").await.0, StatusCode::UNAUTHORIZED);
        assert_eq!(server.login("leo", "new password").await.0, StatusCode::OK);
        assert_eq!(server.login("ana", "correct horse").await.0, StatusCode::OK);

        // The guest's password is public, so only administrators can change it.
        auth::create_user(&server.app.pool.get().unwrap(), "Guess", "defaultpass", false).unwrap();
        let guest = server.login("guess", "defaultpass").await.2;
        assert_eq!(change(&guest, "defaultpass", "new password").await, (403, json!("guest_account")));
        assert_eq!(server.login("guess", "defaultpass").await.0, StatusCode::OK);

        for _ in 0..5 {
            assert_eq!(change(&here, "guess", "new password 2").await.0, 403);
        }
        assert_eq!(change(&here, "new password", "new password 2").await, (429, json!("rate_limited")));
    }

    #[tokio::test]
    async fn administrators_manage_users_and_scans() {
        let server = Fixture::new();
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("leo", "battery staple").await.2;
        let call = async |session: &Value, method: &str, path: &str, body: Value| {
            let request = Request::builder()
                .method(method)
                .uri(format!("/api/admin/{path}"))
                .header("content-type", "application/json")
                .header("authorization", format!("Bearer {}", session["token"].as_str().unwrap()));
            let (status, _, body) = server.send(request, body.to_string()).await;
            (status.as_u16(), serde_json::from_slice::<Value>(&body).unwrap_or_default())
        };
        let id_of = async |name: &str| {
            let users = call(&ana, "GET", "users", json!({})).await.1;
            let user = users.as_array().unwrap().iter().find(|user| user["username"] == name).cloned();
            user.map(|user| format!("users/{}", user["id"].as_str().unwrap()))
        };

        // Every route is closed to other users and to requests without a session.
        let leo_path = id_of("leo").await.unwrap();
        for (method, path) in [
            ("GET", "users"),
            ("POST", "users"),
            ("PATCH", &leo_path),
            ("DELETE", &leo_path),
            ("GET", "library"),
            ("GET", "library/totals"),
            ("GET", "sign-in"),
            ("PATCH", "sign-in"),
            ("POST", "scan"),
        ] {
            let body = json!({ "username": "eve", "password": "long enough", "isAdmin": true });
            assert_eq!(call(&leo, method, path, body.clone()).await.0, 403, "{method} {path}");
            assert_eq!(call(&json!({ "token": "x" }), method, path, body).await.0, 401, "{method} {path}");
        }
        assert_eq!(id_of("eve").await, None);

        let create = |name: &str, password: &str| json!({ "username": name, "password": password });
        assert_eq!(call(&ana, "POST", "users", create(" eva ", "long enough")).await.0, 200);
        assert_eq!(call(&ana, "POST", "users", create("EVA", "long enough")).await, (409, json!({ "error": "username_taken" })));
        assert_eq!(call(&ana, "POST", "users", create("bob", "short")).await.1["error"], "invalid_password");
        assert_eq!(call(&ana, "POST", "users", create("  ", "long enough")).await.1["error"], "invalid_username");
        assert_eq!(server.login("eva", "long enough").await.2["isAdmin"], false);

        // A new password closes that user's sessions, but not the one of the administrator changing their own.
        assert_eq!(call(&ana, "PATCH", &leo_path, json!({ "password": "new password" })).await.0, 200);
        assert_eq!(server.rest(&leo, "ping").await["error"]["code"], 41);
        assert_eq!(server.login("leo", "battery staple").await.0, StatusCode::UNAUTHORIZED);
        let leo = server.login("leo", "new password").await.2;
        let ana_path = id_of("ana").await.unwrap();
        let elsewhere = server.login("ana", "correct horse").await.2;
        assert_eq!(call(&ana, "PATCH", &ana_path, json!({ "password": "another horse" })).await.0, 200);
        assert_eq!(call(&ana, "GET", "users", json!({})).await.0, 200);
        assert_eq!(call(&elsewhere, "GET", "users", json!({})).await.0, 401);

        // Nobody can lock themselves out; roles apply to open sessions.
        assert_eq!(call(&ana, "PATCH", &ana_path, json!({ "isAdmin": false })).await.1["error"], "own_account");
        assert_eq!(call(&ana, "DELETE", &ana_path, json!({})).await.1["error"], "own_account");
        assert_eq!(call(&ana, "PATCH", &leo_path, json!({ "isAdmin": true })).await.0, 200);
        assert_eq!(call(&leo, "GET", "users", json!({})).await.0, 200);
        assert_eq!(call(&ana, "PATCH", &leo_path, json!({ "isAdmin": false })).await.0, 200);
        assert_eq!(call(&leo, "GET", "users", json!({})).await.0, 403);

        server.scan();
        server.rest(&leo, "createPlaylist?name=Mine").await;
        assert_eq!(call(&ana, "DELETE", &leo_path, json!({})).await.0, 200);
        assert_eq!(call(&ana, "DELETE", &leo_path, json!({})).await.0, 404);
        assert_eq!(server.rest(&leo, "ping").await["error"]["code"], 41);
        let left: i64 = server.app.pool.get().unwrap().query_row("SELECT count(*) FROM playlists", [], |row| row.get(0)).unwrap();
        assert_eq!(left, 0);

        let status = call(&ana, "POST", "scan", json!({})).await.1;
        assert_eq!(status["counts"], json!({ "songs": 2, "missing": 0, "albums": 1, "videos": 1 }));
        assert!(status["lastScan"]["finishedAt"].is_i64());
    }

    #[tokio::test]
    async fn the_sign_in_language_is_public_and_only_administrators_change_it() {
        let server = Fixture::new();
        let ana = server.login("ana", "correct horse").await.2;
        let public = async || {
            let (status, _, body) = server.send(Request::builder().uri("/auth/options"), Body::empty()).await;
            (status.as_u16(), serde_json::from_slice::<Value>(&body).unwrap())
        };
        assert_eq!(public().await, (200, json!({ "language": null })));
        for code in ["es", "pt-BR"] {
            let body = json!({ "language": code });
            assert_eq!(server.api(&ana, "PATCH", "admin/sign-in", body.to_string()).await, (200, body.clone()));
            assert_eq!(public().await.1, body);
        }
        for wrong in [json!({ "language": "<b>" }), json!({ "language": 1 }), json!({ "language": "" })] {
            assert_eq!(server.api(&ana, "PATCH", "admin/sign-in", wrong.to_string()).await.0, 400, "{wrong}");
        }
        server.api(&ana, "PATCH", "admin/sign-in", r#"{"language":null}"#).await;
        assert_eq!(public().await.1, json!({ "language": null }));
    }

    #[tokio::test]
    async fn library_totals_leave_out_missing_files() {
        let server = Fixture::new();
        let ana = server.login("ana", "correct horse").await.2;
        let empty = server.api(&ana, "GET", "admin/library/totals", "").await;
        assert_eq!((empty.0, &empty.1["songs"], &empty.1["oldestYear"]), (200, &json!(0), &Value::Null));

        server.scan();
        let conn = server.app.pool.get().unwrap();
        conn.execute("UPDATE albums SET year = 1994", []).unwrap();
        conn.execute("INSERT INTO song_genres SELECT id, 'Rock' FROM songs", []).unwrap();
        drop(conn);
        let totals = server.api(&ana, "GET", "admin/library/totals", "").await.1;
        assert_eq!((&totals["songs"], &totals["albums"], &totals["genres"]), (&json!(2), &json!(1), &json!(1)));
        assert_eq!(totals["topGenres"], json!([{ "name": "Rock", "songs": 2 }]));
        assert_eq!(totals["topArtists"][0]["songs"], 2);
        assert_eq!(totals["decades"], json!([{ "decade": 1990, "songs": 2 }]));

        fs::remove_file(server.dir.path().join("music/Second.wav")).unwrap();
        server.scan();
        let totals = server.api(&ana, "GET", "admin/library/totals", "").await.1;
        assert_eq!((&totals["songs"], &totals["topGenres"][0]["songs"]), (&json!(1), &json!(1)));
    }

    impl Fixture {
        async fn api(&self, session: &Value, method: &str, path: &str, body: impl Into<Body>) -> (u16, Value) {
            let request = Request::builder()
                .method(method)
                .uri(format!("/api/{path}"))
                .header("content-type", "application/json")
                .header("authorization", format!("Bearer {}", session["token"].as_str().unwrap()));
            let (status, _, body) = self.send(request, body).await;
            (status.as_u16(), serde_json::from_slice(&body).unwrap_or_default())
        }
    }

    const JPEG: &[u8] = &[0xff, 0xd8, 0xff, 0xe0, 1, 2, 3];

    #[tokio::test]
    async fn profiles_follow_their_user() {
        let server = Fixture::new();
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("LEO", "battery staple").await.2;
        let empty = server.api(&leo, "GET", "me", "").await.1;
        assert_eq!((&empty["username"], &empty["isAdmin"], &empty["profile"]), (&json!("leo"), &json!(false), &Value::Null));

        let profile = json!({
            "alias": " Leo ", "avatarId": "jazz", "photo": "data:image/jpeg;base64,AAAA", "bio": "Hi", "color": "#a1B2c3",
            "banner": "custom",
        });
        let body = json!({ "profile": profile, "settings": { "theme": "wine" } }).to_string();
        assert_eq!(server.api(&leo, "PATCH", "me", body).await.0, 200);
        assert_eq!(server.api(&leo, "PATCH", "me", json!({ "audio": { "speed": 1 } }).to_string()).await.0, 200);
        assert_eq!(server.api(&leo, "PUT", "me/images/banner", JPEG).await.0, 200);

        // Another device of the same user gets everything; other users get nothing.
        let phone = server.login("leo", "battery staple").await.2;
        let saved = server.api(&phone, "GET", "me", "").await.1;
        assert_eq!((&saved["profile"]["alias"], &saved["profile"]["photo"]), (&json!("Leo"), &profile["photo"]));
        assert_eq!((&saved["settings"]["theme"], &saved["audio"]["speed"]), (&json!("wine"), &json!(1)));
        assert!(saved["images"]["banner"].is_i64() && saved["images"]["wallpaper"].is_null());
        assert_eq!(server.api(&ana, "GET", "me", "").await.1["profile"], Value::Null);
        assert_eq!(server.api(&ana, "GET", "me/images/banner", "").await.0, 404);
        assert_eq!(server.api(&ana, "GET", "admin/users", "").await.1[1]["alias"], "Leo");

        for (field, value) in [
            ("alias", json!("x".repeat(25))),
            ("alias", json!("a\nb")),
            ("photo", json!("https://example.com/a.jpg")),
            ("color", json!("red")),
            ("bio", json!(5)),
        ] {
            let mut changed = profile.clone();
            changed[field] = value;
            assert_eq!(server.api(&leo, "PATCH", "me", json!({ "profile": changed }).to_string()).await.0, 400, "{field}");
        }
        let huge = json!({ "settings": { "x": "x".repeat(40_000) } }).to_string();
        assert_eq!(server.api(&leo, "PATCH", "me", huge).await.0, 413);
        assert_eq!(server.api(&leo, "PUT", "me/images/banner", "<svg onload=alert(1)>").await.0, 400);
        assert_eq!(server.api(&leo, "PUT", "me/images/other", JPEG).await.0, 400);
        assert_eq!(server.api(&leo, "GET", "me", "").await.1["profile"]["alias"], "Leo");

        assert_eq!(server.api(&leo, "DELETE", "me/images/banner", "").await.0, 200);
        assert_eq!(server.api(&leo, "GET", "me/images/banner", "").await.0, 404);

        // Nothing sticks to the shared guest account.
        auth::create_user(&server.app.pool.get().unwrap(), "guess", "defaultpass", false).unwrap();
        let guest = server.login("guess", "defaultpass").await.2;
        assert_eq!(server.api(&guest, "GET", "me", "").await.1["isGuest"], true);
        assert_eq!(server.api(&guest, "PATCH", "me", json!({ "settings": {} }).to_string()).await.0, 403);
        assert_eq!(server.api(&guest, "PUT", "me/images/banner", JPEG).await.0, 403);
    }

    #[tokio::test]
    async fn administrators_prepare_videos_for_everyone() {
        let server = Fixture::new();
        fs::write(server.dir.path().join("videos/Artist/Clip.lite.mp4"), b"lite").unwrap();
        server.scan();
        let (_, headers, ana) = server.login("ana", "correct horse").await;
        let leo = server.login("leo", "battery staple").await.2;
        let path = "Artist/Clip.mp4";
        let list = server.api(&leo, "GET", "videos", "").await.1;
        assert_eq!((list["videos"].as_array().unwrap().len(), &list["matching"]), (1, &json!("exact")));
        assert_eq!((&list["videos"][0]["path"], &list["videos"][0]["hasLite"]), (&json!(path), &json!(true)));

        let sync = json!({ "status": "ok", "offset": -1.5, "rate": 1.0, "confidence": 0.9, "mtime": 5 });
        let changes = json!({
            "matching": "flexible",
            "items": [
                { "path": path, "adjust": 0.3, "probe": { "duration": 61.5, "mtime": 5 }, "sync": sync },
                { "path": "gone.mp4", "adjust": 1 },
            ],
        })
        .to_string();
        let thumbnail = "admin/videos/thumbnail?path=Artist%2FClip.mp4";
        assert_eq!(server.api(&leo, "PATCH", "admin/videos", changes.clone()).await.0, 403);
        assert_eq!(server.api(&leo, "PUT", thumbnail, JPEG).await.0, 403);
        assert_eq!(server.api(&ana, "PATCH", "admin/videos", changes).await.0, 200);
        assert_eq!(server.api(&ana, "PUT", thumbnail, JPEG).await.0, 200);
        assert_eq!(server.api(&ana, "PUT", "admin/videos/thumbnail?path=gone.mp4", JPEG).await.0, 404);
        for wrong in [
            json!({ "matching": "none" }),
            json!({ "items": [{ "path": path, "adjust": "1" }] }),
            json!({ "items": [{ "path": path, "adjust": 9, "sync": { "status": "ok", "offset": 0, "rate": 0 } }] }),
        ] {
            assert_eq!(server.api(&ana, "PATCH", "admin/videos", wrong.to_string()).await.0, 400, "{wrong}");
        }

        server.scan();
        let list = server.api(&leo, "GET", "videos", "").await.1;
        let video = &list["videos"][0];
        assert_eq!((&list["matching"], &video["adjust"], &video["duration"]), (&json!("flexible"), &json!(0.3), &json!(61.5)));
        assert_eq!((&video["sync"]["offset"], &video["sync"]["status"]), (&json!(-1.5), &json!("ok")));
        assert!(video["thumbnail"].is_i64());

        let image = || Request::builder().uri("/music-videos/.thumbnails/Artist/Clip.mp4");
        assert_eq!(server.send(image(), Body::empty()).await.0, StatusCode::UNAUTHORIZED);
        let cookie = headers[header::SET_COOKIE].to_str().unwrap().split(';').next().unwrap();
        let (status, headers, body) = server.send(image().header("cookie", cookie), Body::empty()).await;
        assert_eq!(
            (status, body.as_slice(), &headers[header::CONTENT_TYPE]),
            (StatusCode::OK, JPEG, &HeaderValue::from_static("image/jpeg"))
        );
    }

    #[tokio::test]
    async fn heavy_videos_are_reported_to_administrators() {
        let server = Fixture::new();
        let file = |name: &str| server.dir.path().join("videos/Artist").join(name);
        fs::write(file("Good.mp4"), crate::health::tests::sample(b"avc1", 100, true)).unwrap();
        fs::write(file("Bad.mp4"), crate::health::tests::sample(b"hvc1", 0, false)).unwrap();
        fs::write(file("Good.medium.mp4"), b"medium").unwrap();
        server.scan();
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("leo", "battery staple").await.2;
        assert_eq!(server.api(&leo, "GET", "admin/videos/health", "").await.0, 403);

        let problems = async || {
            let list = server.api(&ana, "GET", "admin/videos/health", "").await.1;
            let videos = list["videos"].as_array().unwrap().iter();
            videos.map(|video| json!([video["path"], video["problems"]])).collect::<Vec<_>>()
        };
        let clip = json!(["Artist/Clip.mp4", ["unreadable"]]);
        let good = json!(["Artist/Good.mp4", []]);
        assert_eq!(problems().await, [json!(["Artist/Bad.mp4", ["codec", "index"]]), clip.clone(), good.clone()]);
        let list = server.api(&leo, "GET", "videos", "").await.1;
        let medium = |title: &str| {
            list["videos"].as_array().unwrap().iter().find(|video| video["title"] == title).unwrap()["hasMedium"].clone()
        };
        assert_eq!((list["videos"].as_array().unwrap().len(), medium("Good"), medium("Bad")), (3, json!(true), json!(false)));

        // A file that is replaced is checked again, and one that is gone is forgotten
        fs::write(file("Bad.mp4"), crate::health::tests::sample(b"avc1", 110, true)).unwrap();
        fs::remove_file(file("Good.mp4")).unwrap();
        server.scan();
        assert_eq!(problems().await, [json!(["Artist/Bad.mp4", ["color"]]), clip]);
    }

    #[tokio::test]
    async fn video_sync_lives_in_the_database() {
        let server = Fixture::new();
        let file = |name: &str| server.dir.path().join("videos/Artist").join(name);
        let tagged = file("Old [offset=9][rate=1.05][loop][year=2019].mp4");
        fs::write(&tagged, b"another video").unwrap();
        server.scan();
        let ana = server.login("ana", "correct horse").await.2;
        let conn = server.app.pool.get().unwrap();
        conn.execute("UPDATE songs SET title = 'Clip', artist = 'Artist' WHERE path = 'First.wav'", []).unwrap();
        conn.execute("UPDATE songs SET title = 'old', artist = 'ARTIST', year = 2019 WHERE path = 'Second.wav'", []).unwrap();
        let id =
            |path: &str| conn.query_row("SELECT id FROM songs WHERE path = ?1", [path], |row| row.get::<_, String>(0)).unwrap();
        let (first, second) = (id("First.wav"), id("Second.wav"));
        let video = async |title: &str| {
            let list = server.api(&ana, "GET", "videos", "").await.1;
            list["videos"].as_array().unwrap().iter().find(|video| video["title"] == title).unwrap().clone()
        };
        let save = async |item: Value| server.api(&ana, "PATCH", "admin/videos", json!({ "items": [item] }).to_string()).await.0;

        // The tags of old file names are copied, and stay when the file is renamed without them
        for name in ["Old [offset=9][rate=1.05][loop][year=2019].mp4", "Old.mp4"] {
            if name == "Old.mp4" {
                fs::rename(&tagged, file(name)).unwrap();
            }
            server.scan();
            let old = video("Old").await;
            assert_eq!(old["path"], format!("Artist/{name}"));
            assert_eq!(
                json!([old["source"], old["offset"], old["rate"], old["loop"], old["onlyYear"], old["songs"]]),
                json!(["manual", 9.0, 1.05, true, 2019, [second]]),
                "{name}"
            );
        }
        assert_eq!(video("Clip").await["songs"], json!([first]));

        // The database wins from then on, also after another scan
        let path = "Artist/Old.mp4";
        let sync = json!({ "status": "ok", "offset": 3, "rate": 1, "songId": second, "mtime": 1 });
        assert_eq!(save(json!({ "path": path, "sync": sync, "adjust": 0.4 })).await, 200);
        assert_eq!(
            save(json!({ "path": path, "manual": { "offset": -2, "rate": 1 }, "loop": false, "limits": null })).await,
            200
        );
        server.scan();
        let old = video("Old").await;
        assert_eq!(json!([old["offset"], old["adjust"], old["loop"], old["onlyYear"]]), json!([-2.0, 0.0, false, null]));
        assert_eq!(save(json!({ "path": path, "manual": null })).await, 200);
        let old = video("Old").await;
        assert_eq!(json!([old["source"], old["offset"]]), json!(["auto", 3.0]));

        // A chosen song replaces the match by name, and its sync has to be measured again
        assert_eq!(save(json!({ "path": path, "song": first })).await, 200);
        let old = video("Old").await;
        assert_eq!(json!([old["songs"], old["linkedSong"], old["sync"]]), json!([[first], first, null]));
        assert_eq!(video("Clip").await["songs"], json!([]));
        assert_eq!(save(json!({ "path": path, "song": null })).await, 200);
        assert_eq!(
            (video("Clip").await["songs"].clone(), video("Old").await["songs"].clone()),
            (json!([first]), json!([second]))
        );

        for wrong in [
            json!({ "path": path, "song": "nope" }),
            json!({ "path": path, "manual": { "offset": 1 } }),
            json!({ "path": path, "manual": { "offset": 1, "rate": 0 } }),
        ] {
            assert_eq!(save(wrong.clone()).await, 400, "{wrong}");
        }
    }

    #[tokio::test]
    async fn the_listening_history_is_shared_without_duplicates() {
        let server = Fixture::new();
        server.scan();
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("leo", "battery staple").await.2;
        let songs = server.rest(&ana, "search3?query=").await["searchResult3"]["song"].take();
        let find = |title: &str| {
            let song = songs.as_array().unwrap().iter().find(|song| song["title"] == title).unwrap();
            (song["id"].as_str().unwrap().to_owned(), song["artist"].clone())
        };
        let ((first, _), (second, artist)) = (find("First"), find("Second"));
        let now = db::now_ms();
        let hour = 3_600_000;

        // The browser sends the time it noted
        server.rest(&ana, &format!("scrobble?id={first}&time={}", now - hour)).await;
        let start = server.api(&ana, "GET", "me/history", "").await.1;
        assert_eq!((start["plays"].as_array().unwrap().len(), &start["reset"]), (1, &json!(false)));
        assert_eq!((&start["plays"][0]["s"], &start["plays"][0]["ts"]), (&json!(first), &json!(now - hour)));

        let body = json!({
            "now": now,
            "plays": [
                { "s": first, "ts": now - hour + 5000 },
                { "s": "other-server", "t": "second", "a": artist, "b": "", "ts": now - 2 * hour },
                { "s": "gone", "t": "Gone", "a": "Nobody", "ts": now - 3 * hour },
                { "s": first, "ts": -5 },
            ],
            "playlists": [{ "id": "p1", "name": "Mix", "ts": now - hour }],
        })
        .to_string();
        for _ in 0..2 {
            assert_eq!(server.api(&ana, "POST", "me/history", body.clone()).await, (200, json!({ "missing": [2, 3] })));
        }
        // A browser whose clock is a day behind noted the first play a day earlier
        let day = 24 * hour;
        let late = json!({ "now": now - day, "plays": [{ "s": first, "ts": now - hour - day }] }).to_string();
        server.api(&ana, "POST", "me/history", late).await;

        let news = server.api(&ana, "GET", &format!("me/history?after={}", start["last"]), "").await.1;
        assert_eq!((news["plays"].as_array().unwrap().len(), &news["plays"][0]["s"]), (1, &json!(second)));
        assert_eq!(news["playlists"], json!([{ "id": "p1", "name": "Mix", "ts": now - hour }]));
        let again = server.api(&ana, "GET", &format!("me/history?after={}", news["last"]), "").await.1;
        assert_eq!((&again["plays"], &again["reset"]), (&json!([]), &json!(false)));
        // Counts only come from the scrobble
        assert!(server.rest(&ana, &format!("getSong?id={second}")).await["song"]["playCount"].as_i64().unwrap_or(0) == 0);

        // A copy made with another database starts over
        let other = server.api(&ana, "GET", "me/history?after=999", "").await.1;
        assert_eq!((other["plays"].as_array().unwrap().len(), &other["reset"]), (2, &json!(true)));

        assert_eq!(server.api(&leo, "GET", "me/history", "").await.1["plays"], json!([]));
        let many = json!({ "plays": vec![json!({}); 1001] }).to_string();
        assert_eq!(server.api(&leo, "POST", "me/history", many).await.0, 413);
        auth::create_user(&server.app.pool.get().unwrap(), "guess", "defaultpass", false).unwrap();
        let guest = server.login("guess", "defaultpass").await.2;
        assert_eq!(server.api(&guest, "POST", "me/history", body).await.0, 403);
    }

    #[tokio::test]
    async fn only_administrators_move_the_data_of_an_account() {
        let server = Fixture::new();
        server.scan();
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("leo", "battery staple").await.2;
        let data = format!("admin/users/{}", leo["id"].as_str().unwrap());
        let own = format!("admin/users/{}", ana["id"].as_str().unwrap());
        let song = server.rest(&ana, "search3?query=First").await["searchResult3"]["song"][0]["id"].take();
        let now = db::now_ms();
        let body = json!({ "settings": { "theme": "wine" } }).to_string();
        let plays = json!({ "plays": [{ "s": song, "ts": now - 5000 }], "playlists": [] }).to_string();

        // Nobody else, not even for their own account
        for account in [&data, &own] {
            assert_eq!(server.api(&leo, "GET", &format!("{account}/profile"), "").await.0, 403);
            assert_eq!(server.api(&leo, "PATCH", &format!("{account}/profile"), body.clone()).await.0, 403);
            assert_eq!(server.api(&leo, "GET", &format!("{account}/history"), "").await.0, 403);
            assert_eq!(server.api(&leo, "POST", &format!("{account}/history"), plays.clone()).await.0, 403);
            assert_eq!(server.api(&leo, "PUT", &format!("{account}/images/banner"), JPEG).await.0, 403);
        }

        assert_eq!(server.api(&ana, "PATCH", &format!("{data}/profile"), body.clone()).await.0, 200);
        assert_eq!(server.api(&ana, "PUT", &format!("{data}/images/banner"), JPEG).await.0, 200);
        for _ in 0..2 {
            let added = server.api(&ana, "POST", &format!("{data}/history"), plays.clone()).await;
            assert_eq!(added, (200, json!({ "missing": [] })));
        }
        // It is in the account of the user, and not in the one of the administrator
        assert_eq!(server.api(&leo, "GET", "me", "").await.1["settings"]["theme"], "wine");
        assert_eq!(server.api(&leo, "GET", "me/history", "").await.1["plays"].as_array().unwrap().len(), 1);
        assert_eq!(server.api(&ana, "GET", "me", "").await.1["settings"], Value::Null);
        assert_eq!(server.api(&ana, "GET", "me/history", "").await.1["plays"], json!([]));

        let saved = server.api(&ana, "GET", &format!("{data}/profile"), "").await.1;
        assert_eq!((&saved["username"], &saved["settings"]["theme"]), (&json!("leo"), &json!("wine")));
        assert_eq!(server.api(&ana, "GET", &format!("{data}/history"), "").await.1["plays"].as_array().unwrap().len(), 1);
        assert_eq!(server.api(&ana, "GET", &format!("{data}/images/banner"), "").await.0, 200);
        // A picture of someone else looks like one that doesn't exist
        assert_eq!(server.api(&leo, "GET", &format!("{data}/images/banner"), "").await.0, 404);

        assert_eq!(server.api(&ana, "GET", "admin/users/nobody/profile", "").await.0, 404);
        auth::create_user(&server.app.pool.get().unwrap(), "guess", "defaultpass", false).unwrap();
        let guest = server.login("guess", "defaultpass").await.2;
        let path = format!("admin/users/{}/profile", guest["id"].as_str().unwrap());
        assert_eq!(server.api(&ana, "PATCH", &path, body).await.0, 403);
    }

    #[tokio::test]
    async fn administrators_control_the_load_of_the_server() {
        let server = Fixture::new();
        let ana = server.login("ana", "correct horse").await.2;
        let leo = server.login("leo", "battery staple").await.2;
        assert_eq!(server.api(&ana, "GET", "admin/about", "").await.1["version"], env!("CARGO_PKG_VERSION"));
        for (method, path) in
            [("GET", "about"), ("GET", "performance"), ("PATCH", "performance"), ("POST", "performance/optimize")]
        {
            assert_eq!(server.api(&leo, method, &format!("admin/{path}"), "{}").await.0, 403, "{path}");
        }

        let changes = json!({ "conversions": 1, "scanMinutes": 180 }).to_string();
        let (status, saved) = server.api(&ana, "PATCH", "admin/performance", changes).await;
        assert_eq!((status, &saved["settings"]["conversions"], &saved["settings"]["cacheGb"]), (200, &json!(1), &json!(4)));
        assert_eq!(server.api(&ana, "PATCH", "admin/performance", json!({ "conversions": 9 }).to_string()).await.0, 400);
        // They are still there after a restart
        let reloaded = Limits::load(&server.app.pool.get().unwrap()).unwrap();
        assert_eq!(reloaded.settings(), server.app.limits.settings());
        assert_eq!(reloaded.scan_interval(&server.app.config), Some(std::time::Duration::from_secs(180 * 60)));

        let cached = server.dir.path().join("data/transcodes/song.mp3");
        let converting = server.dir.path().join("data/transcodes/other.part");
        fs::write(&cached, [0; 10]).unwrap();
        fs::write(&converting, [0; 10]).unwrap();
        let before = server.api(&ana, "GET", "admin/performance", "").await.1;
        assert_eq!(before["conversions"], json!({ "files": 1, "bytes": 10 }));
        let after = server.api(&ana, "POST", "admin/performance/clear-conversions", "").await.1;
        assert_eq!(after["conversions"], json!({ "files": 0, "bytes": 0 }));
        assert!(!cached.exists() && converting.exists() && server.dir.path().join("music/First.wav").exists());
        assert_eq!(server.api(&ana, "POST", "admin/performance/other", "").await.0, 404);

        // Tests running in parallel may be scanning
        while server.api(&ana, "POST", "admin/performance/optimize", "").await.0 == 409 {
            tokio::time::sleep(std::time::Duration::from_millis(5)).await;
        }
        assert_eq!(server.api(&ana, "GET", "admin/users", "").await.1.as_array().unwrap().len(), 2);
    }

    #[tokio::test]
    async fn client_routes_fall_back_to_the_app() {
        let server = Fixture::new();
        let (status, headers, body) = server.send(Request::builder().uri("/album/123"), Body::empty()).await;
        assert_eq!((status, body.as_slice()), (StatusCode::OK, b"<title>app</title>".as_slice()));
        assert_eq!(headers[header::CACHE_CONTROL], "no-cache");
        assert_eq!(server.send(Request::builder().uri("/assets/missing.js"), Body::empty()).await.0, StatusCode::NOT_FOUND);
    }
}
