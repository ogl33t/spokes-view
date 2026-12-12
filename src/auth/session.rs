//! The signed cookies: the 30-day session and the short-lived pending sign-in.
//!
//! A cookie value is `<payload>.<mac>`: the payload is JSON, the mac is
//! HMAC-SHA256 over a purpose label and the payload, both base64url without
//! padding. Nothing is stored on the server; rotating the key signs everyone out.

use std::fmt;

use base64::Engine as _;
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use hmac::{Hmac, KeyInit, Mac};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use sha2::Sha256;

use super::pkce;

/// The session cookie. `__Host-` makes the browser refuse it over plain HTTP,
/// with a `Domain`, or with a path other than `/`.
pub const SESSION_COOKIE: &str = "__Host-spokes-view-session";
/// The cookie that carries a sign-in while the visitor is at Google.
pub const SIGN_IN_COOKIE: &str = "__Host-spokes-view-signin";

/// How long a session is accepted: 30 days.
pub const SESSION_TTL_SECS: i64 = 30 * 24 * 60 * 60;
/// How long a sign-in may stay at Google.
pub const SIGN_IN_TTL_SECS: i64 = 10 * 60;

/// Fewest bytes `SPOKES_VIEW_SESSION_KEY` may decode to.
pub const MIN_KEY_BYTES: usize = 32;

/// Longest return path carried through a sign-in.
const MAX_RETURN_PATH_CHARS: usize = 1500;

/// The key the cookies are signed with. Debug output never shows it.
#[derive(Clone)]
pub struct SessionKey(Vec<u8>);

impl fmt::Debug for SessionKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("SessionKey(<redacted>)")
    }
}

/// What a cookie is for. Part of what is signed, so a pending sign-in can never
/// pass as a session.
#[derive(Clone, Copy)]
enum Purpose {
    Session,
    SignIn,
}

impl Purpose {
    fn label(self) -> &'static [u8] {
        match self {
            Purpose::Session => b"spokes-view session v1\n",
            Purpose::SignIn => b"spokes-view sign-in v1\n",
        }
    }
}

impl SessionKey {
    /// The key from `SPOKES_VIEW_SESSION_KEY`: standard base64 of at least 32
    /// bytes (`openssl rand -base64 32`).
    pub fn from_base64(value: &str) -> Result<SessionKey, String> {
        let bytes = STANDARD
            .decode(value.trim())
            .map_err(|_| "is not standard base64 (generate one with `openssl rand -base64 32`)")?;
        if bytes.len() < MIN_KEY_BYTES {
            return Err(format!(
                "decodes to {} bytes; at least {MIN_KEY_BYTES} are needed \
                 (generate one with `openssl rand -base64 32`)",
                bytes.len()
            ));
        }
        Ok(SessionKey(bytes))
    }

    fn mac(&self, purpose: Purpose, payload: &str) -> Hmac<Sha256> {
        let mut mac =
            Hmac::<Sha256>::new_from_slice(&self.0).expect("HMAC accepts a key of any length");
        mac.update(purpose.label());
        mac.update(payload.as_bytes());
        mac
    }

    fn seal<T: Serialize>(&self, purpose: Purpose, value: &T) -> String {
        let json = serde_json::to_vec(value).expect("cookie payloads are plain structs");
        let payload = URL_SAFE_NO_PAD.encode(json);
        let tag = URL_SAFE_NO_PAD.encode(self.mac(purpose, &payload).finalize().into_bytes());
        format!("{payload}.{tag}")
    }

    /// The value inside `cookie`, when this key signed it for `purpose`.
    fn open<T: DeserializeOwned>(&self, purpose: Purpose, cookie: &str) -> Option<T> {
        let (payload, tag) = cookie.split_once('.')?;
        let tag = URL_SAFE_NO_PAD.decode(tag).ok()?;
        // Constant-time comparison.
        self.mac(purpose, payload).verify_slice(&tag).ok()?;
        serde_json::from_slice(&URL_SAFE_NO_PAD.decode(payload).ok()?).ok()
    }
}

/// A signed-in visitor: who, and until when (Unix seconds).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Session {
    pub email: String,
    pub exp: i64,
}

impl Session {
    /// A session for `email` that starts at `now`.
    pub fn starting(email: &str, now: i64) -> Session {
        Session {
            email: email.to_string(),
            exp: now + SESSION_TTL_SECS,
        }
    }

    /// The cookie value for this session.
    pub fn seal(&self, key: &SessionKey) -> String {
        key.seal(Purpose::Session, self)
    }

    /// The session in `cookie`, when `key` signed it, it has not expired and it
    /// belongs to `allowed_email` (so changing the allowed account ends old sessions).
    pub fn open(key: &SessionKey, cookie: &str, allowed_email: &str, now: i64) -> Option<Session> {
        let session: Session = key.open(Purpose::Session, cookie)?;
        (session.exp > now && same_email(&session.email, allowed_email)).then_some(session)
    }
}

/// Whether two addresses name the same account (case and outer spaces ignored).
pub fn same_email(a: &str, b: &str) -> bool {
    a.trim().eq_ignore_ascii_case(b.trim())
}

/// A sign-in under way at Google: what the callback must see again.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PendingSignIn {
    /// Echoed by Google in the callback's `state`.
    pub state: String,
    /// Echoed by Google inside the ID token.
    pub nonce: String,
    /// The PKCE verifier whose challenge went to Google.
    pub verifier: String,
    /// The page the visitor asked for.
    pub return_to: String,
    pub exp: i64,
}

impl PendingSignIn {
    /// A fresh sign-in that returns to `path_and_query` (or `/` when that is not
    /// a safe page of this site).
    pub fn starting(path_and_query: &str, now: i64) -> Result<PendingSignIn, getrandom::Error> {
        Ok(PendingSignIn {
            state: pkce::random_token()?,
            nonce: pkce::random_token()?,
            verifier: pkce::random_token()?,
            return_to: safe_return_path(path_and_query).unwrap_or("/").to_string(),
            exp: now + SIGN_IN_TTL_SECS,
        })
    }

    /// The cookie value for this sign-in.
    pub fn seal(&self, key: &SessionKey) -> String {
        key.seal(Purpose::SignIn, self)
    }

    /// The sign-in in `cookie`, when `key` signed it and it has not expired.
    pub fn open(key: &SessionKey, cookie: &str, now: i64) -> Option<PendingSignIn> {
        let pending: PendingSignIn = key.open(Purpose::SignIn, cookie)?;
        (pending.exp > now).then_some(pending)
    }
}

/// `path_and_query` when it is a page of this site: one leading `/`, no `//` or
/// `\` (which browsers read as another host), no control characters, not the API
/// or the sign-in's own paths, and short enough for a cookie.
pub fn safe_return_path(path_and_query: &str) -> Option<&str> {
    let path = path_and_query.split('?').next().unwrap_or_default();
    let is_page = !["/api", "/auth"].iter().any(|prefix| {
        path.strip_prefix(prefix)
            .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
    });
    let safe = path_and_query.starts_with('/')
        && is_page
        && !path.contains("//")
        && !path_and_query.contains('\\')
        && !path_and_query.chars().any(char::is_control)
        && path_and_query.chars().count() <= MAX_RETURN_PATH_CHARS;
    safe.then_some(path_and_query)
}

/// The value of the cookie `name` in a request's `Cookie` headers.
pub fn cookie_value<'a>(headers: &'a axum::http::HeaderMap, name: &str) -> Option<&'a str> {
    headers
        .get_all(axum::http::header::COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|line| line.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find_map(|(key, value)| (key == name).then_some(value))
}

/// A `Set-Cookie` value that stores `value` for `max_age_secs`.
pub fn set_cookie(name: &str, value: &str, max_age_secs: i64) -> String {
    format!("{name}={value}; Path=/; Max-Age={max_age_secs}; HttpOnly; Secure; SameSite=Lax")
}

/// A `Set-Cookie` value that removes the cookie `name`.
pub fn clear_cookie(name: &str) -> String {
    set_cookie(name, "", 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_800_000_000;
    const OWNER: &str = "owner@example.com";

    fn key(fill: u8) -> SessionKey {
        SessionKey::from_base64(&STANDARD.encode([fill; 32])).unwrap()
    }

    #[test]
    fn a_session_opens_with_its_own_key_until_it_expires() {
        let cookie = Session::starting(OWNER, NOW).seal(&key(1));
        let opened = Session::open(&key(1), &cookie, OWNER, NOW + 60).unwrap();
        assert_eq!(opened.email, OWNER);
        assert_eq!(opened.exp, NOW + 30 * 24 * 60 * 60);
        assert!(Session::open(&key(1), &cookie, OWNER, NOW + SESSION_TTL_SECS - 1).is_some());
    }

    #[test]
    fn an_expired_session_is_refused() {
        let cookie = Session::starting(OWNER, NOW).seal(&key(1));
        assert!(Session::open(&key(1), &cookie, OWNER, NOW + SESSION_TTL_SECS).is_none());
        assert!(Session::open(&key(1), &cookie, OWNER, NOW + SESSION_TTL_SECS + 1).is_none());
    }

    #[test]
    fn a_forged_session_is_refused() {
        let good = Session::starting(OWNER, NOW).seal(&key(1));
        // Signed with another key.
        let other_key = Session::starting(OWNER, NOW).seal(&key(2));
        assert!(Session::open(&key(1), &other_key, OWNER, NOW).is_none());
        // The payload swapped for a longer-lived one, the signature kept.
        let (_, tag) = good.split_once('.').unwrap();
        let forged_payload = URL_SAFE_NO_PAD.encode(
            serde_json::to_vec(&Session {
                email: OWNER.into(),
                exp: NOW + 10 * SESSION_TTL_SECS,
            })
            .unwrap(),
        );
        assert!(Session::open(&key(1), &format!("{forged_payload}.{tag}"), OWNER, NOW).is_none());
        // No signature, a truncated one, and junk.
        let (payload, _) = good.split_once('.').unwrap();
        for bad in [
            payload.to_string(),
            format!("{payload}."),
            format!("{payload}.{}", &tag[..tag.len() - 2]),
            format!("{payload}.AAAA"),
            String::new(),
            ".".to_string(),
            "not a cookie".to_string(),
        ] {
            assert!(Session::open(&key(1), &bad, OWNER, NOW).is_none(), "{bad}");
        }
        assert!(Session::open(&key(1), &good, OWNER, NOW).is_some());
    }

    #[test]
    fn a_session_for_another_email_is_refused() {
        let cookie = Session::starting("someone@example.com", NOW).seal(&key(1));
        assert!(Session::open(&key(1), &cookie, OWNER, NOW).is_none());
        // The allowed address is compared without case.
        let cookie = Session::starting("Owner@Example.com", NOW).seal(&key(1));
        assert!(Session::open(&key(1), &cookie, OWNER, NOW).is_some());
    }

    #[test]
    fn a_pending_sign_in_never_passes_as_a_session() {
        let pending = PendingSignIn::starting("/", NOW).unwrap();
        let cookie = pending.seal(&key(1));
        assert_eq!(
            PendingSignIn::open(&key(1), &cookie, NOW),
            Some(pending.clone())
        );
        assert!(Session::open(&key(1), &cookie, OWNER, NOW).is_none());
        // Nor a session as a pending sign-in.
        let session = Session::starting(OWNER, NOW).seal(&key(1));
        assert!(PendingSignIn::open(&key(1), &session, NOW).is_none());
        // And it stops working after ten minutes.
        assert!(PendingSignIn::open(&key(1), &cookie, NOW + SIGN_IN_TTL_SECS).is_none());
        assert!(PendingSignIn::open(&key(2), &cookie, NOW).is_none());
    }

    #[test]
    fn each_sign_in_gets_its_own_secrets() {
        let a = PendingSignIn::starting("/?kanban=5", NOW).unwrap();
        let b = PendingSignIn::starting("/?kanban=5", NOW).unwrap();
        assert_eq!(a.return_to, "/?kanban=5");
        assert_ne!(a.state, b.state);
        assert_ne!(a.nonce, b.nonce);
        assert_ne!(a.verifier, b.verifier);
        assert_ne!(a.state, a.nonce);
        assert_ne!(a.state, a.verifier);
    }

    #[test]
    fn the_key_must_be_base64_of_32_bytes_or_more() {
        assert!(SessionKey::from_base64(&STANDARD.encode([7u8; 32])).is_ok());
        assert!(SessionKey::from_base64(&STANDARD.encode([7u8; 64])).is_ok());
        assert!(SessionKey::from_base64(&format!(" {}\n", STANDARD.encode([7u8; 32]))).is_ok());
        let short = SessionKey::from_base64(&STANDARD.encode([7u8; 31])).unwrap_err();
        assert!(short.contains("31 bytes"), "{short}");
        for bad in ["", "not base64!", "hunter2", "aGVsbG8"] {
            assert!(SessionKey::from_base64(bad).is_err(), "{bad}");
        }
        // base64url is not standard base64.
        let url_safe = URL_SAFE_NO_PAD.encode([0xfbu8; 32]);
        assert!(SessionKey::from_base64(&url_safe).is_err());
    }

    #[test]
    fn debug_never_shows_the_key() {
        let shown = format!("{:?}", key(0x41));
        assert_eq!(shown, "SessionKey(<redacted>)");
    }

    #[test]
    fn return_paths_stay_on_this_site() {
        for ok in [
            "/",
            "/?server=Home&kanban=12",
            "/?ref=https://x.example",
            "/apiary",
        ] {
            assert_eq!(safe_return_path(ok), Some(ok), "{ok}");
        }
        for bad in [
            "",
            "//evil.example",
            "/a//evil",
            "https://evil.example/",
            "evil.example",
            "/\\evil.example",
            "/\t/evil",
            "/x\n",
            "/api",
            "/api/servers",
            "/auth/google/callback?code=x",
        ] {
            assert_eq!(safe_return_path(bad), None, "{bad:?}");
        }
        let at_limit = format!("/?q={}", "a".repeat(MAX_RETURN_PATH_CHARS - 4));
        assert!(safe_return_path(&at_limit).is_some());
        let too_long = format!("/?q={}", "a".repeat(MAX_RETURN_PATH_CHARS - 3));
        assert_eq!(safe_return_path(&too_long), None);
        // An unsafe page falls back to the front page instead of failing the sign-in.
        let pending = PendingSignIn::starting("//evil.example", NOW).unwrap();
        assert_eq!(pending.return_to, "/");
    }

    #[test]
    fn cookies_are_read_by_exact_name() {
        let mut headers = axum::http::HeaderMap::new();
        headers.append(
            axum::http::header::COOKIE,
            "other=1; __Host-spokes-view-session=abc.def"
                .parse()
                .unwrap(),
        );
        headers.append(
            axum::http::header::COOKIE,
            "x__Host-spokes-view-signin=no; __Host-spokes-view-signin=pending"
                .parse()
                .unwrap(),
        );
        assert_eq!(cookie_value(&headers, SESSION_COOKIE), Some("abc.def"));
        assert_eq!(cookie_value(&headers, SIGN_IN_COOKIE), Some("pending"));
        assert_eq!(cookie_value(&headers, "missing"), None);
    }

    #[test]
    fn cookies_are_host_only_http_only_secure_and_lax() {
        let set = set_cookie(SESSION_COOKIE, "v", SESSION_TTL_SECS);
        assert_eq!(
            set,
            "__Host-spokes-view-session=v; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax"
        );
        assert!(clear_cookie(SIGN_IN_COOKIE).contains("Max-Age=0"));
    }
}
