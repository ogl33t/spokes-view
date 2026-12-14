//! Google sign-in in front of the viewer.
//!
//! Without a session, a page request is sent straight to Google and comes back to
//! the page it asked for; `/api` answers 401 JSON (the page then reloads into
//! sign-in). A few paths hold no tree data and stay public: `/health`, the hashed
//! files under `/assets/`, the icons and the web manifest (iOS and Chrome fetch
//! icons without cookies), Google's way back (`/auth/google/callback`), signing
//! out (`POST /auth/logout`) and the sign-in's own pages (`pages.rs`).
//!
//! Nothing is stored: the session and the sign-in under way are signed cookies
//! (`session.rs`).

pub mod google;
mod pages;
pub mod pkce;
pub mod session;
pub mod settings;

use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use axum::Router;
use axum::extract::{Query, Request, State};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use serde::Deserialize;

use self::google::{GoogleEndpoints, GoogleSignIn};
use self::session::{
    PendingSignIn, SESSION_COOKIE, SESSION_TTL_SECS, SIGN_IN_COOKIE, SIGN_IN_TTL_SECS, Session,
    clear_cookie, cookie_value, same_email, set_cookie,
};
pub use self::settings::{Auth, SignInSettings};

/// Where Google sends the browser back to.
pub const CALLBACK_PATH: &str = "/auth/google/callback";
/// Where the sidebar's Sign out form posts.
pub const LOGOUT_PATH: &str = "/auth/logout";
/// The page a sign-out lands on.
pub const SIGNED_OUT_PATH: &str = "/auth/signed-out";

/// Files in the site's root that hold no tree data.
const PUBLIC_FILES: [&str; 5] = [
    "/health",
    "/favicon.svg",
    "/favicon-32.png",
    "/apple-touch-icon.png",
    "/manifest.webmanifest",
];

/// Signs the visitor in and checks the session on every request.
#[derive(Clone)]
struct SignIn(Arc<Inner>);

struct Inner {
    settings: SignInSettings,
    google: GoogleSignIn,
    callback_uri: String,
}

/// Puts Google sign-in in front of every route of `router`.
pub fn guard(
    router: Router,
    settings: &SignInSettings,
    endpoints: GoogleEndpoints,
) -> anyhow::Result<Router> {
    let sign_in = SignIn(Arc::new(Inner {
        google: GoogleSignIn::new(&settings.client_id, &settings.client_secret, endpoints)?,
        callback_uri: format!("{}{CALLBACK_PATH}", settings.public_url),
        settings: settings.clone(),
    }));
    Ok(router
        .merge(
            Router::new()
                .route(CALLBACK_PATH, get(callback))
                .route(LOGOUT_PATH, post(logout))
                .route(SIGNED_OUT_PATH, get(|| async { pages::signed_out() }))
                .route(pages::STYLESHEET_PATH, get(pages::stylesheet))
                .with_state(sign_in.clone()),
        )
        .layer(middleware::from_fn_with_state(sign_in, require_session)))
}

/// Whether `path` is served without a session.
pub fn is_public(path: &str) -> bool {
    PUBLIC_FILES.contains(&path)
        || [
            CALLBACK_PATH,
            LOGOUT_PATH,
            SIGNED_OUT_PATH,
            pages::STYLESHEET_PATH,
        ]
        .contains(&path)
        || path.strip_prefix("/assets/").is_some_and(is_file_name)
        || path
            .strip_prefix("/icon-")
            .and_then(|rest| rest.strip_suffix(".png"))
            .is_some_and(is_file_name)
}

/// One plain file name: no `/`, no `..`, nothing percent-encoded, so a public
/// prefix can never reach another path.
fn is_file_name(name: &str) -> bool {
    !name.is_empty()
        && !name.contains("..")
        && name
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_' | b'.'))
}

fn is_api(path: &str) -> bool {
    path == "/api" || path.starts_with("/api/")
}

fn unix_now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_secs()).unwrap_or(i64::MAX))
}

async fn require_session(State(sign_in): State<SignIn>, mut req: Request, next: Next) -> Response {
    if is_public(req.uri().path()) {
        return next.run(req).await;
    }
    if let Some(session) = sign_in.session(req.headers()) {
        // Handlers behind the guard can ask who is signed in.
        req.extensions_mut().insert(session);
        return next.run(req).await;
    }
    let path = req.uri().path();
    if is_api(path) {
        return crate::api::unauthorized();
    }
    if req.method() == Method::GET || req.method() == Method::HEAD {
        let asked_for = req.uri().path_and_query().map_or("/", |pq| pq.as_str());
        return sign_in.send_to_google(asked_for);
    }
    plain(StatusCode::UNAUTHORIZED, "Sign in first.")
}

impl SignIn {
    /// The session the request's cookie holds, when it is one to accept.
    fn session(&self, headers: &HeaderMap) -> Option<Session> {
        let settings = &self.0.settings;
        cookie_value(headers, SESSION_COOKIE).and_then(|cookie| {
            Session::open(
                &settings.session_key,
                cookie,
                &settings.allowed_email,
                unix_now(),
            )
        })
    }

    /// Starts a sign-in that returns to `asked_for` and redirects to Google.
    fn send_to_google(&self, asked_for: &str) -> Response {
        let pending = match PendingSignIn::starting(asked_for, unix_now()) {
            Ok(pending) => pending,
            Err(error) => {
                tracing::error!(%error, "the operating system's random source failed");
                return plain(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "Sign-in could not start.",
                );
            }
        };
        let url = self.0.google.authorization_url(
            &self.0.callback_uri,
            &pending.state,
            &pending.nonce,
            &pkce::challenge_for(&pending.verifier),
        );
        let cookie = set_cookie(
            SIGN_IN_COOKIE,
            &pending.seal(&self.0.settings.session_key),
            SIGN_IN_TTL_SECS,
        );
        let mut res = StatusCode::FOUND.into_response();
        set_header(&mut res, header::LOCATION, url.as_str());
        set_header(&mut res, header::SET_COOKIE, &cookie);
        no_store(res)
    }

    /// A refusal that also ends the sign-in under way.
    fn refuse(status: StatusCode, message: &str) -> Response {
        let mut res = plain(status, message);
        set_header(&mut res, header::SET_COOKIE, &clear_cookie(SIGN_IN_COOKIE));
        res
    }

    fn start_again(&self) -> Response {
        Self::refuse(
            StatusCode::BAD_REQUEST,
            &format!(
                "This sign-in did not start in this browser, or took too long. Open {} to \
                 start again.",
                self.0.settings.public_url
            ),
        )
    }
}

/// What Google adds to the callback URL.
#[derive(Deserialize)]
struct CallbackQuery {
    state: Option<String>,
    code: Option<String>,
    error: Option<String>,
}

/// Google sends the browser back here: finish the sign-in and issue the session.
async fn callback(
    State(sign_in): State<SignIn>,
    headers: HeaderMap,
    query: Result<Query<CallbackQuery>, axum::extract::rejection::QueryRejection>,
) -> Response {
    let settings = &sign_in.0.settings;
    let now = unix_now();
    let Ok(Query(query)) = query else {
        return sign_in.start_again();
    };
    let pending = cookie_value(&headers, SIGN_IN_COOKIE)
        .and_then(|cookie| PendingSignIn::open(&settings.session_key, cookie, now));
    let Some(pending) = pending else {
        return sign_in.start_again();
    };
    if query.state.as_deref() != Some(pending.state.as_str()) {
        tracing::warn!("sign-in refused: the callback's state is not the one this browser began");
        return sign_in.start_again();
    }
    let (Some(code), None) = (query.code.as_deref(), query.error.as_deref()) else {
        tracing::info!("sign-in cancelled or refused at Google");
        return SignIn::refuse(
            StatusCode::FORBIDDEN,
            "Sign-in was cancelled or refused at Google.",
        );
    };
    let email = match sign_in
        .0
        .google
        .exchange(
            code,
            &pending.verifier,
            &sign_in.0.callback_uri,
            &pending.nonce,
            now,
        )
        .await
    {
        Ok(email) => email,
        Err(error) if error.is_unreachable() => {
            tracing::warn!(%error, "Google sign-in failed");
            return SignIn::refuse(
                StatusCode::BAD_GATEWAY,
                "Google could not be reached. Try again in a moment.",
            );
        }
        Err(error) => {
            tracing::warn!(%error, "Google sign-in failed");
            return SignIn::refuse(StatusCode::FORBIDDEN, "Google did not confirm the sign-in.");
        }
    };
    // The path was checked when the sign-in began; check again before trusting it.
    let return_to = session::safe_return_path(&pending.return_to).unwrap_or("/");
    if !same_email(&email, &settings.allowed_email) {
        tracing::info!("sign-in refused: not the allowed account");
        let mut res = pages::not_allowed(&email, return_to);
        set_header(&mut res, header::SET_COOKIE, &clear_cookie(SIGN_IN_COOKIE));
        return res;
    }

    tracing::info!("sign-in succeeded: session issued");
    let session = Session::starting(&settings.allowed_email, now).seal(&settings.session_key);
    let mut res = StatusCode::SEE_OTHER.into_response();
    set_header(&mut res, header::LOCATION, return_to);
    let cookies = res.headers_mut();
    for cookie in [
        set_cookie(SESSION_COOKIE, &session, SESSION_TTL_SECS),
        clear_cookie(SIGN_IN_COOKIE),
    ] {
        if let Ok(value) = HeaderValue::from_str(&cookie) {
            cookies.append(header::SET_COOKIE, value);
        }
    }
    no_store(res)
}

/// Ends the session in this browser. Refused when the browser says another site
/// sent the request, so a page elsewhere cannot sign the visitor out.
async fn logout(headers: HeaderMap) -> Response {
    let from_elsewhere = headers
        .get("sec-fetch-site")
        .is_some_and(|site| site != "same-origin" && site != "none");
    if from_elsewhere {
        return plain(StatusCode::FORBIDDEN, "Sign out from the viewer itself.");
    }
    tracing::info!("signed out");
    let mut res = StatusCode::SEE_OTHER.into_response();
    set_header(&mut res, header::LOCATION, SIGNED_OUT_PATH);
    for name in [SESSION_COOKIE, SIGN_IN_COOKIE] {
        set_header(&mut res, header::SET_COOKIE, &clear_cookie(name));
    }
    no_store(res)
}

fn plain(status: StatusCode, message: &str) -> Response {
    let res = (
        status,
        [(header::CONTENT_TYPE, "text/plain; charset=utf-8")],
        message.to_string(),
    )
        .into_response();
    no_store(res)
}

fn no_store(mut res: Response) -> Response {
    res.headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    res
}

fn set_header(res: &mut Response, name: header::HeaderName, value: &str) {
    if let Ok(value) = HeaderValue::from_str(value) {
        res.headers_mut().append(name, value);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_files_without_tree_data_are_public() {
        for public in [
            "/health",
            "/favicon.svg",
            "/favicon-32.png",
            "/apple-touch-icon.png",
            "/icon-192.png",
            "/icon-512.png",
            "/icon-maskable-512.png",
            "/manifest.webmanifest",
            "/assets/index-BCBtwjar.js",
            "/assets/martian-mono-latin-wdth-normal-1TqSgyfh.woff2",
            "/auth/google/callback",
            "/auth/logout",
            "/auth/signed-out",
            "/auth/page.css",
        ] {
            assert!(is_public(public), "{public}");
        }
        for guarded in [
            "/",
            "/index.html",
            "/api",
            "/api/servers",
            "/api/servers/Home/tree",
            "/assets",
            "/assets/",
            "/assets/../index.html",
            "/assets/../api/servers",
            "/assets/%2e%2e/api/servers",
            "/assets/a/b.js",
            "/assets/..",
            "/icon-.png",
            "/icon-/../api/servers.png",
            "/icon.svg",
            "/health/",
            "/healthz",
            "/auth/google/callback/",
            "/auth/google",
            "/auth/logout/",
            "/api/me",
            "/favicon.ico",
        ] {
            assert!(!is_public(guarded), "{guarded}");
        }
    }
}
