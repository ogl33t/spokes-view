//! Google sign-in: the `OpenID` Connect authorization-code flow with PKCE.
//!
//! The ID token comes straight from Google's token endpoint over TLS, in answer to
//! a request that carries the client secret, so its claims are trusted without
//! checking its signature (`OpenID` Connect Core 3.1.3.7). Google's access token
//! is dropped as soon as the response is read.

use std::fmt;
use std::time::Duration;

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use reqwest::header::{ACCEPT, CONTENT_TYPE};
use reqwest::{Url, redirect};
use serde::Deserialize;
use serde_json::Value;

/// Seconds of clock skew allowed when checking `exp`.
const EXP_LEEWAY_SECS: i64 = 60;

/// How long a call to Google's token endpoint may take.
const TOKEN_TIMEOUT: Duration = Duration::from_secs(15);

/// Where Google's endpoints are and which issuers its ID tokens may name.
#[derive(Debug, Clone)]
pub struct GoogleEndpoints {
    pub authorization_endpoint: Url,
    pub token_endpoint: Url,
    pub issuers: Vec<String>,
}

impl GoogleEndpoints {
    /// Google's production endpoints.
    pub fn google() -> GoogleEndpoints {
        GoogleEndpoints {
            authorization_endpoint: Url::parse("https://accounts.google.com/o/oauth2/v2/auth")
                .expect("constant URL"),
            token_endpoint: Url::parse("https://oauth2.googleapis.com/token")
                .expect("constant URL"),
            issuers: vec![
                "https://accounts.google.com".to_owned(),
                "accounts.google.com".to_owned(),
            ],
        }
    }
}

/// Signing in with Google failed.
#[derive(Debug, PartialEq, Eq)]
pub enum GoogleError {
    Unreachable(String),
    Rejected(u16),
    MalformedResponse,
    MissingIdToken,
    MalformedIdToken,
    WrongIssuer,
    WrongAudience,
    Expired,
    NonceMismatch,
    EmailNotVerified,
    MissingEmail,
}

impl fmt::Display for GoogleError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Unreachable(why) => {
                write!(f, "Google's token endpoint could not be reached: {why}")
            }
            Self::Rejected(status) => {
                write!(
                    f,
                    "Google's token endpoint refused the code (HTTP {status})"
                )
            }
            Self::MalformedResponse => {
                f.write_str("Google's token response is not the expected JSON")
            }
            Self::MissingIdToken => f.write_str("Google's token response has no id_token"),
            Self::MalformedIdToken => f.write_str("the ID token is not a readable JWT"),
            Self::WrongIssuer => f.write_str("the ID token names an unexpected issuer"),
            Self::WrongAudience => f.write_str("the ID token was issued for another client"),
            Self::Expired => f.write_str("the ID token has expired"),
            Self::NonceMismatch => f.write_str("the ID token's nonce does not match"),
            Self::EmailNotVerified => f.write_str("the ID token's email is not verified"),
            Self::MissingEmail => f.write_str("the ID token has no email"),
        }
    }
}

impl GoogleError {
    /// Whether Google could not be reached at all (as opposed to refusing).
    pub fn is_unreachable(&self) -> bool {
        matches!(self, Self::Unreachable(_))
    }
}

/// The Google OAuth client the viewer signs its visitor in with. Cheap to clone;
/// Debug output never shows the secret.
#[derive(Clone)]
pub struct GoogleSignIn {
    client_id: String,
    client_secret: String,
    endpoints: GoogleEndpoints,
    http: reqwest::Client,
}

impl fmt::Debug for GoogleSignIn {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("GoogleSignIn")
            .field("client_id", &self.client_id)
            .field("client_secret", &"<redacted>")
            .field("endpoints", &self.endpoints)
            .finish_non_exhaustive()
    }
}

/// The ID token claims that are checked.
#[derive(Deserialize)]
struct Claims {
    iss: Option<String>,
    aud: Option<Value>,
    exp: Option<i64>,
    nonce: Option<String>,
    email: Option<String>,
    email_verified: Option<Value>,
}

#[derive(Deserialize)]
struct TokenResponse {
    id_token: Option<String>,
}

impl GoogleSignIn {
    pub fn new(
        client_id: &str,
        client_secret: &str,
        endpoints: GoogleEndpoints,
    ) -> anyhow::Result<GoogleSignIn> {
        let http = reqwest::Client::builder()
            .timeout(TOKEN_TIMEOUT)
            .redirect(redirect::Policy::none())
            .user_agent(concat!("spokes-view/", env!("CARGO_PKG_VERSION")))
            .build()?;
        Ok(GoogleSignIn {
            client_id: client_id.to_owned(),
            client_secret: client_secret.to_owned(),
            endpoints,
            http,
        })
    }

    /// The Google URL that starts a sign-in.
    pub fn authorization_url(
        &self,
        redirect_uri: &str,
        state: &str,
        nonce: &str,
        code_challenge: &str,
    ) -> Url {
        let mut url = self.endpoints.authorization_endpoint.clone();
        url.query_pairs_mut()
            .append_pair("client_id", &self.client_id)
            .append_pair("redirect_uri", redirect_uri)
            .append_pair("response_type", "code")
            .append_pair("scope", "openid email")
            .append_pair("state", state)
            .append_pair("nonce", nonce)
            .append_pair("code_challenge", code_challenge)
            .append_pair("code_challenge_method", "S256")
            .append_pair("prompt", "select_account");
        url
    }

    /// Trades Google's code for an ID token, checks its claims and returns the
    /// verified email.
    pub async fn exchange(
        &self,
        code: &str,
        code_verifier: &str,
        redirect_uri: &str,
        expected_nonce: &str,
        now: i64,
    ) -> Result<String, GoogleError> {
        let body = url::form_urlencoded::Serializer::new(String::new())
            .append_pair("grant_type", "authorization_code")
            .append_pair("code", code)
            .append_pair("code_verifier", code_verifier)
            .append_pair("redirect_uri", redirect_uri)
            .append_pair("client_id", &self.client_id)
            .append_pair("client_secret", &self.client_secret)
            .finish();
        let unreachable =
            |error: reqwest::Error| GoogleError::Unreachable(error.without_url().to_string());
        let response = self
            .http
            .post(self.endpoints.token_endpoint.clone())
            .header(CONTENT_TYPE, "application/x-www-form-urlencoded")
            .header(ACCEPT, "application/json")
            .body(body)
            .send()
            .await
            .map_err(unreachable)?;
        let status = response.status();
        if !status.is_success() {
            return Err(GoogleError::Rejected(status.as_u16()));
        }
        let bytes = response.bytes().await.map_err(unreachable)?;
        let token: TokenResponse =
            serde_json::from_slice(&bytes).map_err(|_| GoogleError::MalformedResponse)?;
        let id_token = token.id_token.ok_or(GoogleError::MissingIdToken)?;
        let expected = Expected {
            issuers: &self.endpoints.issuers,
            client_id: &self.client_id,
            nonce: expected_nonce,
            now,
        };
        check_id_token(&id_token, &expected)
    }
}

/// What a valid ID token must say.
struct Expected<'a> {
    issuers: &'a [String],
    client_id: &'a str,
    nonce: &'a str,
    now: i64,
}

/// Decodes the JWT payload and checks `iss`, `aud`, `exp`, `nonce` and
/// `email_verified`; returns the email.
fn check_id_token(id_token: &str, expected: &Expected<'_>) -> Result<String, GoogleError> {
    let claims = decode_payload(id_token)?;
    let issuer_ok = claims
        .iss
        .as_deref()
        .is_some_and(|iss| expected.issuers.iter().any(|known| known == iss));
    if !issuer_ok {
        return Err(GoogleError::WrongIssuer);
    }
    if !audience_contains(claims.aud.as_ref(), expected.client_id) {
        return Err(GoogleError::WrongAudience);
    }
    match claims.exp {
        Some(exp) if exp + EXP_LEEWAY_SECS > expected.now => {}
        _ => return Err(GoogleError::Expired),
    }
    if claims.nonce.as_deref() != Some(expected.nonce) {
        return Err(GoogleError::NonceMismatch);
    }
    if !is_true(claims.email_verified.as_ref()) {
        return Err(GoogleError::EmailNotVerified);
    }
    claims
        .email
        .filter(|email| !email.trim().is_empty())
        .ok_or(GoogleError::MissingEmail)
}

fn decode_payload(id_token: &str) -> Result<Claims, GoogleError> {
    let mut parts = id_token.split('.');
    let (Some(_header), Some(payload), Some(_signature), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return Err(GoogleError::MalformedIdToken);
    };
    let json = URL_SAFE_NO_PAD
        .decode(payload)
        .map_err(|_| GoogleError::MalformedIdToken)?;
    serde_json::from_slice(&json).map_err(|_| GoogleError::MalformedIdToken)
}

/// `aud` is a string or an array of strings.
fn audience_contains(aud: Option<&Value>, client_id: &str) -> bool {
    match aud {
        Some(Value::String(aud)) => aud == client_id,
        Some(Value::Array(auds)) => auds.iter().any(|aud| aud.as_str() == Some(client_id)),
        _ => false,
    }
}

/// `email_verified` is `true`, or the string `"true"` as Google once sent it.
fn is_true(value: Option<&Value>) -> bool {
    match value {
        Some(Value::Bool(flag)) => *flag,
        Some(Value::String(flag)) => flag == "true",
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const CLIENT: &str = "client-123.apps.googleusercontent.com";
    const NONCE: &str = "nonce-abc";
    const NOW: i64 = 1_800_000_000;

    fn token(claims: &Value) -> String {
        let header = URL_SAFE_NO_PAD.encode(br#"{"alg":"RS256","typ":"JWT"}"#);
        let payload = URL_SAFE_NO_PAD.encode(claims.to_string());
        format!("{header}.{payload}.signature-not-checked")
    }

    fn good() -> Value {
        json!({
            "iss": "https://accounts.google.com",
            "aud": CLIENT,
            "exp": NOW + 300,
            "nonce": NONCE,
            "email": "owner@example.com",
            "email_verified": true
        })
    }

    fn check(claims: &Value) -> Result<String, GoogleError> {
        let issuers = GoogleEndpoints::google().issuers;
        let expected = Expected {
            issuers: &issuers,
            client_id: CLIENT,
            nonce: NONCE,
            now: NOW,
        };
        check_id_token(&token(claims), &expected)
    }

    fn with(key: &str, value: Value) -> Value {
        let mut claims = good();
        claims[key] = value;
        claims
    }

    fn without(key: &str) -> Value {
        let mut claims = good();
        claims.as_object_mut().unwrap().remove(key);
        claims
    }

    #[test]
    fn a_good_token_yields_the_email() {
        assert_eq!(check(&good()).unwrap(), "owner@example.com");
    }

    #[test]
    fn only_googles_issuers_are_accepted() {
        assert!(check(&with("iss", json!("accounts.google.com"))).is_ok());
        assert_eq!(
            check(&with("iss", json!("https://evil.example"))),
            Err(GoogleError::WrongIssuer)
        );
        assert_eq!(check(&without("iss")), Err(GoogleError::WrongIssuer));
    }

    #[test]
    fn the_token_must_be_for_this_client() {
        assert!(check(&with("aud", json!(["other", CLIENT]))).is_ok());
        assert_eq!(
            check(&with("aud", json!("other"))),
            Err(GoogleError::WrongAudience)
        );
        assert_eq!(
            check(&with("aud", json!(["other"]))),
            Err(GoogleError::WrongAudience)
        );
        assert_eq!(check(&without("aud")), Err(GoogleError::WrongAudience));
    }

    #[test]
    fn expiry_has_a_minute_of_leeway() {
        assert!(check(&with("exp", json!(NOW - 30))).is_ok());
        assert_eq!(
            check(&with("exp", json!(NOW - 61))),
            Err(GoogleError::Expired)
        );
        assert_eq!(check(&without("exp")), Err(GoogleError::Expired));
    }

    #[test]
    fn the_nonce_must_match() {
        assert_eq!(
            check(&with("nonce", json!("other"))),
            Err(GoogleError::NonceMismatch)
        );
        assert_eq!(check(&without("nonce")), Err(GoogleError::NonceMismatch));
    }

    #[test]
    fn the_email_must_be_verified_and_present() {
        assert!(check(&with("email_verified", json!("true"))).is_ok());
        assert_eq!(
            check(&with("email_verified", json!(false))),
            Err(GoogleError::EmailNotVerified)
        );
        assert_eq!(
            check(&without("email_verified")),
            Err(GoogleError::EmailNotVerified)
        );
        assert_eq!(check(&without("email")), Err(GoogleError::MissingEmail));
        assert_eq!(
            check(&with("email", json!("  "))),
            Err(GoogleError::MissingEmail)
        );
    }

    #[test]
    fn malformed_tokens_are_refused() {
        let issuers = GoogleEndpoints::google().issuers;
        let expected = Expected {
            issuers: &issuers,
            client_id: CLIENT,
            nonce: NONCE,
            now: NOW,
        };
        for bad in ["", "a.b", "a.b.c.d", "a.!!!.c", "a.bm90LWpzb24.c"] {
            assert_eq!(
                check_id_token(bad, &expected),
                Err(GoogleError::MalformedIdToken),
                "{bad}"
            );
        }
    }

    #[test]
    fn the_authorization_url_asks_for_a_code_with_pkce() {
        let google = GoogleSignIn::new(CLIENT, "secret", GoogleEndpoints::google()).unwrap();
        let url = google.authorization_url(
            "https://spokes.example/auth/google/callback",
            "st",
            "no",
            "ch",
        );
        assert!(
            url.as_str()
                .starts_with("https://accounts.google.com/o/oauth2/v2/auth?")
        );
        let pairs: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();
        assert_eq!(pairs["response_type"], "code");
        assert_eq!(pairs["scope"], "openid email");
        assert_eq!(pairs["code_challenge_method"], "S256");
        assert_eq!(pairs["prompt"], "select_account");
        assert_eq!(pairs["state"], "st");
        assert_eq!(pairs["nonce"], "no");
        assert_eq!(pairs["code_challenge"], "ch");
        assert_eq!(pairs["client_id"], CLIENT);
        assert_eq!(
            pairs["redirect_uri"],
            "https://spokes.example/auth/google/callback"
        );
    }

    #[test]
    fn debug_never_shows_the_secret() {
        let google =
            GoogleSignIn::new(CLIENT, "hunter2-secret", GoogleEndpoints::google()).unwrap();
        assert!(!format!("{google:?}").contains("hunter2-secret"));
    }
}
