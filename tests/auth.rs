//! Starts the real service with Google sign-in on, against a stand-in for Google's
//! token endpoint, and drives it over HTTP the way a browser would.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use axum::Router;
use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use reqwest::Url;
use reqwest::header::{COOKIE, LOCATION, SET_COOKIE};
use serde_json::{Value, json};
use spokes_view::auth::google::GoogleEndpoints;
use spokes_view::auth::session::{
    PendingSignIn, SESSION_COOKIE, SESSION_TTL_SECS, SIGN_IN_COOKIE, Session, SessionKey,
};
use spokes_view::auth::{Auth, SignInSettings, pkce};
use spokes_view::config::{Config, parse_servers};

const PUBLIC_URL: &str = "https://spokes.example.com";
const CLIENT_ID: &str = "client-123.apps.googleusercontent.com";
const CLIENT_SECRET: &str = "the-client-secret";
const OWNER: &str = "owner@example.com";
/// base64 of 32 bytes.
const KEY: &str = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=";

/// What the stand-in for Google answers, and what it was asked.
struct FakeGoogle {
    /// The account that "signed in".
    email: String,
    email_verified: bool,
    /// The nonce to put in the ID token (the test copies it from the sign-in URL).
    nonce: String,
    /// The PKCE challenge the sign-in URL carried; the verifier must hash to it.
    challenge: String,
    /// The forms the token endpoint received.
    exchanges: Vec<HashMap<String, String>>,
}

type Google = Arc<Mutex<FakeGoogle>>;

fn now() -> i64 {
    i64::try_from(
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_secs(),
    )
    .unwrap()
}

/// Google's token endpoint: checks the secret and the PKCE verifier as Google
/// does, then answers with an ID token for the configured account.
async fn token(State(google): State<Google>, body: String) -> Response {
    let form: HashMap<String, String> = url::form_urlencoded::parse(body.as_bytes())
        .into_owned()
        .collect();
    let mut google = google.lock().unwrap();
    google.exchanges.push(form.clone());
    let field = |name: &str| form.get(name).map(String::as_str).unwrap_or_default();
    let ok = field("grant_type") == "authorization_code"
        && field("code") == "good-code"
        && field("client_id") == CLIENT_ID
        && field("client_secret") == CLIENT_SECRET
        && field("redirect_uri") == format!("{PUBLIC_URL}/auth/google/callback")
        && pkce::challenge_for(field("code_verifier")) == google.challenge;
    if !ok {
        return (
            StatusCode::BAD_REQUEST,
            axum::Json(json!({"error": "invalid_grant"})),
        )
            .into_response();
    }
    let claims = json!({
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "exp": now() + 300,
        "nonce": google.nonce,
        "email": google.email,
        "email_verified": google.email_verified,
    });
    let id_token = format!(
        "{}.{}.signature",
        URL_SAFE_NO_PAD.encode(br#"{"alg":"RS256"}"#),
        URL_SAFE_NO_PAD.encode(claims.to_string())
    );
    axum::Json(json!({"access_token": "unused", "id_token": id_token})).into_response()
}

async fn spawn(router: Router) -> SocketAddr {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
    addr
}

/// An address nothing listens on.
async fn dead_addr() -> SocketAddr {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    listener.local_addr().unwrap()
}

struct Env {
    base: String,
    google: Google,
    http: reqwest::Client,
}

fn key() -> SessionKey {
    SessionKey::from_base64(KEY).unwrap()
}

async fn start() -> Env {
    let google: Google = Arc::new(Mutex::new(FakeGoogle {
        email: OWNER.into(),
        email_verified: true,
        nonce: String::new(),
        challenge: String::new(),
        exchanges: Vec::new(),
    }));
    let google_addr = spawn(
        Router::new()
            .route("/token", post(token))
            .with_state(google.clone()),
    )
    .await;
    start_with_token_endpoint(google, google_addr).await
}

async fn start_with_token_endpoint(google: Google, token_addr: SocketAddr) -> Env {
    let dead = dead_addr().await;
    let config = Config {
        bind: "127.0.0.1:0".parse().unwrap(),
        servers: parse_servers(&format!("Dead=http://{dead}")).unwrap(),
        auth: Auth::Google(SignInSettings {
            public_url: PUBLIC_URL.into(),
            client_id: CLIENT_ID.into(),
            client_secret: CLIENT_SECRET.into(),
            allowed_email: OWNER.into(),
            session_key: key(),
        }),
    };
    let endpoints = GoogleEndpoints {
        authorization_endpoint: Url::parse("https://accounts.google.com/o/oauth2/v2/auth").unwrap(),
        token_endpoint: Url::parse(&format!("http://{token_addr}/token")).unwrap(),
        issuers: vec!["https://accounts.google.com".into()],
    };
    let app = spokes_view::app_with_google(&config, endpoints).unwrap();
    let addr = spawn(app).await;
    Env {
        base: format!("http://{addr}"),
        google,
        // Redirects are never followed: each test looks at them.
        http: reqwest::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .unwrap(),
    }
}

/// The value a response sets for the cookie `name` (`""` when it clears it).
fn set_cookie(res: &reqwest::Response, name: &str) -> Option<String> {
    res.headers()
        .get_all(SET_COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .find_map(|line| {
            let (key, rest) = line.split_once('=')?;
            (key == name).then(|| rest.split(';').next().unwrap_or_default().to_string())
        })
}

/// The whole `Set-Cookie` line for `name`.
fn set_cookie_line(res: &reqwest::Response, name: &str) -> String {
    res.headers()
        .get_all(SET_COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .find(|line| line.starts_with(&format!("{name}=")))
        .unwrap_or_default()
        .to_string()
}

fn location(res: &reqwest::Response) -> String {
    res.headers()[LOCATION].to_str().unwrap().to_string()
}

/// A sign-in on its way to Google: the cookie the browser holds and what the
/// redirect told Google.
struct Begun {
    cookie: String,
    state: String,
}

impl Env {
    async fn get(&self, path: &str) -> reqwest::Response {
        self.http
            .get(format!("{}{path}", self.base))
            .send()
            .await
            .unwrap()
    }

    async fn get_with(&self, path: &str, cookie: &str) -> reqwest::Response {
        self.http
            .get(format!("{}{path}", self.base))
            .header(COOKIE, cookie)
            .send()
            .await
            .unwrap()
    }

    /// Asks for `page` without a session, as a browser would, and tells the fake
    /// Google what the redirect carried.
    async fn begin(&self, page: &str) -> Begun {
        let res = self.get(page).await;
        assert_eq!(res.status(), 302, "{page}");
        let url = Url::parse(&location(&res)).unwrap();
        let params: HashMap<String, String> = url.query_pairs().into_owned().collect();
        let mut google = self.google.lock().unwrap();
        google.nonce.clone_from(&params["nonce"]);
        google.challenge.clone_from(&params["code_challenge"]);
        Begun {
            cookie: format!(
                "{SIGN_IN_COOKIE}={}",
                set_cookie(&res, SIGN_IN_COOKIE).unwrap()
            ),
            state: params["state"].clone(),
        }
    }

    async fn callback(&self, begun: &Begun, query: &str) -> reqwest::Response {
        self.get_with(&format!("/auth/google/callback?{query}"), &begun.cookie)
            .await
    }

    fn exchanges(&self) -> usize {
        self.google.lock().unwrap().exchanges.len()
    }

    /// The API with this session cookie value: 200 when the session is accepted.
    async fn api_status(&self, session: &str) -> u16 {
        self.get_with("/api/servers", &format!("{SESSION_COOKIE}={session}"))
            .await
            .status()
            .as_u16()
    }
}

#[tokio::test]
async fn public_paths_need_no_cookie() {
    let env = start().await;
    let res = env.get("/health").await;
    assert_eq!(res.status(), 200);
    assert_eq!(res.text().await.unwrap(), "ok");
    // The icons, the manifest and the hashed assets are let through to the file
    // handler (200 when the front-end is built, 404 when it is not), never sent to
    // sign in.
    for path in [
        "/favicon.svg",
        "/favicon-32.png",
        "/apple-touch-icon.png",
        "/icon-192.png",
        "/icon-512.png",
        "/icon-maskable-512.png",
        "/manifest.webmanifest",
        "/assets/index-abc123.js",
    ] {
        let res = env.get(path).await;
        let status = res.status().as_u16();
        assert!(status == 200 || status == 404, "{path}: {status}");
        assert!(res.headers().get(SET_COOKIE).is_none(), "{path}");
    }
}

#[tokio::test]
async fn api_without_a_cookie_is_401_json() {
    let env = start().await;
    for path in [
        "/api/servers",
        "/api/servers/Dead/tree",
        "/api/servers/Dead/nodes/3",
        "/api/servers/Dead/search?q=x",
        "/api/nope",
        "/api",
    ] {
        let res = env.get(path).await;
        assert_eq!(res.status(), 401, "{path}");
        assert!(res.headers().get(LOCATION).is_none(), "{path}");
        assert_eq!(res.headers()["cache-control"], "no-store", "{path}");
        let body: Value = serde_json::from_str(&res.text().await.unwrap()).unwrap();
        assert_eq!(body["code"], "unauthorized", "{path}");
    }
    // Writes are refused the same way, before the read-only answer.
    let res = env
        .http
        .post(format!("{}/api/servers", env.base))
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), 401);
}

#[tokio::test]
async fn a_page_without_a_cookie_goes_straight_to_google() {
    let env = start().await;
    for page in ["/", "/?server=Home&kanban=12", "/index.html", "/icon.svg"] {
        let res = env.get(page).await;
        assert_eq!(res.status(), 302, "{page}");
        let url = Url::parse(&location(&res)).unwrap();
        assert_eq!(url.host_str(), Some("accounts.google.com"), "{page}");
        assert_eq!(url.path(), "/o/oauth2/v2/auth");
        let params: HashMap<String, String> = url.query_pairs().into_owned().collect();
        assert_eq!(params["client_id"], CLIENT_ID);
        assert_eq!(
            params["redirect_uri"],
            "https://spokes.example.com/auth/google/callback"
        );
        assert_eq!(params["response_type"], "code");
        assert_eq!(params["scope"], "openid email");
        assert_eq!(params["code_challenge_method"], "S256");
        assert_eq!(params["state"].len(), 43);
        assert!(!location(&res).contains(CLIENT_SECRET));

        let cookie = set_cookie_line(&res, SIGN_IN_COOKIE);
        for attribute in [
            "Path=/",
            "Max-Age=600",
            "HttpOnly",
            "Secure",
            "SameSite=Lax",
        ] {
            assert!(cookie.contains(attribute), "{cookie}");
        }
        // The cookie holds what the callback must see again, signed.
        let pending =
            PendingSignIn::open(&key(), &set_cookie(&res, SIGN_IN_COOKIE).unwrap(), now()).unwrap();
        assert_eq!(pending.state, params["state"]);
        assert_eq!(pending.nonce, params["nonce"]);
        assert_eq!(
            pkce::challenge_for(&pending.verifier),
            params["code_challenge"]
        );
        assert_eq!(pending.return_to, page);
        assert!(set_cookie(&res, SESSION_COOKIE).is_none());
    }
    // Anything but a navigation cannot follow a redirect to Google.
    let res = env
        .http
        .post(format!("{}/", env.base))
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), 401);
}

#[tokio::test]
async fn signing_in_with_the_allowed_account_returns_to_the_page_asked_for() {
    let env = start().await;
    // Google reports the address in another case; it is the same account.
    env.google.lock().unwrap().email = "Owner@Example.com".into();
    let begun = env.begin("/?server=Home&backlog=7").await;
    let res = env
        .callback(&begun, &format!("state={}&code=good-code", begun.state))
        .await;
    assert_eq!(res.status(), 303);
    assert_eq!(location(&res), "/?server=Home&backlog=7");
    assert_eq!(set_cookie(&res, SIGN_IN_COOKIE).as_deref(), Some(""));
    let line = set_cookie_line(&res, SESSION_COOKIE);
    for attribute in [
        "Path=/",
        "Max-Age=2592000",
        "HttpOnly",
        "Secure",
        "SameSite=Lax",
    ] {
        assert!(line.contains(attribute), "{line}");
    }
    let session = set_cookie(&res, SESSION_COOKIE).unwrap();
    let opened = Session::open(&key(), &session, OWNER, now()).unwrap();
    assert!((opened.exp - now() - SESSION_TTL_SECS).abs() < 60);

    // Google was asked once, with the secret, the code and the verifier.
    {
        let google = env.google.lock().unwrap();
        assert_eq!(google.exchanges.len(), 1);
        assert_eq!(google.exchanges[0]["client_secret"], CLIENT_SECRET);
        assert_eq!(google.exchanges[0]["code"], "good-code");
    }

    // The session opens the API and the page.
    let cookie = format!("{SESSION_COOKIE}={session}");
    let res = env.get_with("/api/servers", &cookie).await;
    assert_eq!(res.status(), 200);
    let body: Value = serde_json::from_str(&res.text().await.unwrap()).unwrap();
    assert_eq!(body["servers"][0]["name"], "Dead");
    let res = env.get_with("/?server=Home&backlog=7", &cookie).await;
    assert!(res.headers().get(LOCATION).is_none());
    assert_ne!(res.status(), 302);
    assert_ne!(res.status(), 401);
}

#[tokio::test]
async fn a_state_mismatch_on_the_callback_is_refused() {
    let env = start().await;
    let begun = env.begin("/").await;
    // Another sign-in's state (a cross-site request forged into this browser).
    let other = env.begin("/").await;
    assert_ne!(begun.state, other.state);
    for query in [
        format!("state={}&code=good-code", other.state),
        "state=&code=good-code".to_string(),
        "code=good-code".to_string(),
        format!("state={}x&code=good-code", begun.state),
    ] {
        let res = env.callback(&begun, &query).await;
        assert_eq!(res.status(), 400, "{query}");
        assert!(set_cookie(&res, SESSION_COOKIE).is_none(), "{query}");
        assert_eq!(set_cookie(&res, SIGN_IN_COOKIE).as_deref(), Some(""));
        let text = res.text().await.unwrap();
        assert!(text.contains("https://spokes.example.com"), "{text}");
    }
    // Google is never asked about a code that came with the wrong state.
    assert_eq!(env.exchanges(), 0);
}

#[tokio::test]
async fn a_callback_without_its_sign_in_cookie_is_refused() {
    let env = start().await;
    let begun = env.begin("/").await;
    let query = format!("/auth/google/callback?state={}&code=good-code", begun.state);
    // No cookie at all.
    let res = env.get(&query).await;
    assert_eq!(res.status(), 400);
    assert!(set_cookie(&res, SESSION_COOKIE).is_none());
    // A cookie this server did not sign.
    let forged = PendingSignIn {
        state: begun.state.clone(),
        nonce: "n".into(),
        verifier: "v".into(),
        return_to: "/".into(),
        exp: now() + 600,
    }
    .seal(&SessionKey::from_base64("QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUE=").unwrap());
    let res = env
        .get_with(&query, &format!("{SIGN_IN_COOKIE}={forged}"))
        .await;
    assert_eq!(res.status(), 400);
    // One that expired while the visitor sat at Google.
    let expired = PendingSignIn {
        state: begun.state.clone(),
        nonce: "n".into(),
        verifier: "v".into(),
        return_to: "/".into(),
        exp: now() - 1,
    }
    .seal(&key());
    let res = env
        .get_with(&query, &format!("{SIGN_IN_COOKIE}={expired}"))
        .await;
    assert_eq!(res.status(), 400);
    // A session cookie is not a sign-in.
    let session = Session::starting(OWNER, now()).seal(&key());
    let res = env
        .get_with(&query, &format!("{SIGN_IN_COOKIE}={session}"))
        .await;
    assert_eq!(res.status(), 400);
    assert_eq!(env.exchanges(), 0);
}

#[tokio::test]
async fn any_other_google_account_is_refused() {
    let env = start().await;
    env.google.lock().unwrap().email = "someone.else@example.com".into();
    let begun = env.begin("/").await;
    let res = env
        .callback(&begun, &format!("state={}&code=good-code", begun.state))
        .await;
    assert_eq!(res.status(), 403);
    assert!(set_cookie(&res, SESSION_COOKIE).is_none());
    assert_eq!(set_cookie(&res, SIGN_IN_COOKIE).as_deref(), Some(""));
    assert_eq!(env.exchanges(), 1);
    assert_eq!(res.headers()["content-type"], "text/html; charset=utf-8");
    assert_eq!(res.headers()["cache-control"], "no-store");
    let text = res.text().await.unwrap();
    assert!(text.contains("someone.else@example.com"), "{text}");
    assert!(text.contains("is not allowed"), "{text}");
    assert!(text.contains("Use another account"), "{text}");
}

#[tokio::test]
async fn the_refusal_page_retries_the_page_asked_for_through_the_account_chooser() {
    let env = start().await;
    env.google.lock().unwrap().email = "\"<img>\"@example.com".into();
    let begun = env.begin("/?server=Home&kanban=12").await;
    let res = env
        .callback(&begun, &format!("state={}&code=good-code", begun.state))
        .await;
    assert_eq!(res.status(), 403);
    let text = res.text().await.unwrap();
    // The address Google reports is text, never markup.
    assert!(!text.contains("<img>"), "{text}");
    assert!(
        text.contains("&quot;&lt;img&gt;&quot;@example.com"),
        "{text}"
    );
    assert!(
        text.contains("href=\"/?server=Home&amp;kanban=12\""),
        "{text}"
    );
    // Its link is a page without a session, so Google asks which account.
    let res = env.get("/?server=Home&kanban=12").await;
    assert_eq!(res.status(), 302);
    assert!(location(&res).contains("prompt=select_account"));
    // The pages' stylesheet needs no session.
    let res = env.get("/auth/page.css").await;
    assert_eq!(res.status(), 200);
    assert_eq!(res.headers()["content-type"], "text/css; charset=utf-8");
}

/// The `Cookie` header a browser would send after `res`, starting from `jar`.
fn cookies_after(mut jar: HashMap<String, String>, res: &reqwest::Response) -> String {
    for line in res.headers().get_all(SET_COOKIE) {
        let line = line.to_str().unwrap();
        let (name, rest) = line.split_once('=').unwrap();
        if line.contains("Max-Age=0") {
            jar.remove(name);
        } else {
            jar.insert(name.into(), rest.split(';').next().unwrap().into());
        }
    }
    jar.iter()
        .map(|(name, value)| format!("{name}={value}"))
        .collect::<Vec<_>>()
        .join("; ")
}

#[tokio::test]
async fn signing_out_removes_the_session_cookie_and_the_api_is_401_again() {
    let env = start().await;
    let session = Session::starting(OWNER, now()).seal(&key());
    assert_eq!(env.api_status(&session).await, 200);

    let res = env
        .http
        .post(format!("{}/auth/logout", env.base))
        .header(COOKIE, format!("{SESSION_COOKIE}={session}"))
        .header("Sec-Fetch-Site", "same-origin")
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), 303);
    assert_eq!(location(&res), "/auth/signed-out");
    let line = set_cookie_line(&res, SESSION_COOKIE);
    for attribute in ["Max-Age=0", "Path=/", "Secure", "HttpOnly"] {
        assert!(line.contains(attribute), "{line}");
    }
    let jar = HashMap::from([(SESSION_COOKIE.to_string(), session)]);
    let left = cookies_after(jar, &res);
    assert_eq!(left, "");
    assert_eq!(env.get_with("/api/servers", &left).await.status(), 401);
    // And a later visit goes back through Google.
    assert_eq!(env.get_with("/", &left).await.status(), 302);

    let res = env.get("/auth/signed-out").await;
    assert_eq!(res.status(), 200);
    assert!(res.headers().get(SET_COOKIE).is_none());
    let text = res.text().await.unwrap();
    assert!(text.contains("You are signed out"), "{text}");
}

#[tokio::test]
async fn another_site_cannot_sign_the_visitor_out() {
    let env = start().await;
    for site in ["cross-site", "same-site"] {
        let res = env
            .http
            .post(format!("{}/auth/logout", env.base))
            .header("Sec-Fetch-Site", site)
            .send()
            .await
            .unwrap();
        assert_eq!(res.status(), 403, "{site}");
        assert!(res.headers().get(SET_COOKIE).is_none(), "{site}");
    }
    // Nor can a link: signing out is a POST.
    let res = env.get("/auth/logout").await;
    assert_eq!(res.status(), 405);
    assert!(res.headers().get(SET_COOKIE).is_none());
}

#[tokio::test]
async fn the_api_says_who_is_signed_in() {
    let env = start().await;
    assert_eq!(env.get("/api/me").await.status(), 401);
    let session = Session::starting(OWNER, now()).seal(&key());
    let res = env
        .get_with("/api/me", &format!("{SESSION_COOKIE}={session}"))
        .await;
    assert_eq!(res.status(), 200);
    assert_eq!(res.headers()["cache-control"], "no-store");
    let body: Value = serde_json::from_str(&res.text().await.unwrap()).unwrap();
    assert_eq!(body, json!({ "email": OWNER }));
}

#[tokio::test]
async fn an_unverified_email_is_refused() {
    let env = start().await;
    env.google.lock().unwrap().email_verified = false;
    let begun = env.begin("/").await;
    let res = env
        .callback(&begun, &format!("state={}&code=good-code", begun.state))
        .await;
    assert_eq!(res.status(), 403);
    assert!(set_cookie(&res, SESSION_COOKIE).is_none());
}

#[tokio::test]
async fn an_id_token_for_another_sign_in_is_refused() {
    let env = start().await;
    let begun = env.begin("/").await;
    // Google answers with a token minted for a different sign-in.
    env.google.lock().unwrap().nonce = "another-nonce".into();
    let res = env
        .callback(&begun, &format!("state={}&code=good-code", begun.state))
        .await;
    assert_eq!(res.status(), 403);
    assert!(set_cookie(&res, SESSION_COOKIE).is_none());
}

#[tokio::test]
async fn a_cancelled_or_refused_sign_in_issues_no_session() {
    let env = start().await;
    let begun = env.begin("/").await;
    // The visitor pressed Cancel at Google.
    let res = env
        .callback(
            &begun,
            &format!("state={}&error=access_denied", begun.state),
        )
        .await;
    assert_eq!(res.status(), 403);
    assert!(set_cookie(&res, SESSION_COOKIE).is_none());
    assert_eq!(env.exchanges(), 0);
    // Google refuses the code.
    let begun = env.begin("/").await;
    let res = env
        .callback(&begun, &format!("state={}&code=stale-code", begun.state))
        .await;
    assert_eq!(res.status(), 403);
    assert!(set_cookie(&res, SESSION_COOKIE).is_none());
    assert_eq!(env.exchanges(), 1);
}

#[tokio::test]
async fn an_unreachable_google_is_a_502_and_no_session() {
    let google: Google = Arc::new(Mutex::new(FakeGoogle {
        email: OWNER.into(),
        email_verified: true,
        nonce: String::new(),
        challenge: String::new(),
        exchanges: Vec::new(),
    }));
    let env = start_with_token_endpoint(google, dead_addr().await).await;
    let begun = env.begin("/").await;
    let res = env
        .callback(&begun, &format!("state={}&code=good-code", begun.state))
        .await;
    assert_eq!(res.status(), 502);
    assert!(set_cookie(&res, SESSION_COOKIE).is_none());
}

#[tokio::test]
async fn forged_expired_and_foreign_session_cookies_are_refused() {
    let env = start().await;
    let good = Session::starting(OWNER, now()).seal(&key());
    assert_eq!(env.api_status(&good).await, 200);

    let (payload, tag) = good.split_once('.').unwrap();
    let longer = URL_SAFE_NO_PAD.encode(
        serde_json::to_vec(&Session {
            email: OWNER.into(),
            exp: now() + 10 * SESSION_TTL_SECS,
        })
        .unwrap(),
    );
    let other_key =
        SessionKey::from_base64("QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUE=").unwrap();
    let refused = [
        // Forged: the payload changed under the old signature.
        format!("{longer}.{tag}"),
        // Forged: no signature, or one from another key.
        payload.to_string(),
        format!("{payload}."),
        Session::starting(OWNER, now()).seal(&other_key),
        // Expired.
        Session {
            email: OWNER.into(),
            exp: now() - 1,
        }
        .seal(&key()),
        // Signed by this server, but for another email.
        Session::starting("someone.else@example.com", now()).seal(&key()),
        // A sign-in cookie in the session's place.
        PendingSignIn::starting("/", now()).unwrap().seal(&key()),
        String::new(),
    ];
    for cookie in &refused {
        assert_eq!(env.api_status(cookie).await, 401, "{cookie}");
        // And a page asks Google again.
        let res = env
            .get_with("/", &format!("{SESSION_COOKIE}={cookie}"))
            .await;
        assert_eq!(res.status(), 302, "{cookie}");
    }
    // The session cookie must come under its own name.
    let res = env
        .get_with("/api/servers", &format!("session={good}"))
        .await;
    assert_eq!(res.status(), 401);
}

#[tokio::test]
async fn the_return_page_never_leaves_this_site() {
    let env = start().await;
    for (asked, lands) in [("//evil.example/", "/"), ("/x//evil.example", "/")] {
        let begun = env.begin(asked).await;
        let res = env
            .callback(&begun, &format!("state={}&code=good-code", begun.state))
            .await;
        assert_eq!(res.status(), 303, "{asked}");
        assert_eq!(location(&res), lands, "{asked}");
    }
}

#[tokio::test]
async fn responses_keep_the_security_headers_behind_sign_in() {
    let env = start().await;
    let res = env.get("/").await;
    assert_eq!(res.headers()["x-frame-options"], "DENY");
    assert_eq!(res.headers()["referrer-policy"], "no-referrer");
    assert_eq!(res.headers()["cache-control"], "no-store");
}
