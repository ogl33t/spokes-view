//! The sign-in settings, from the environment.
//!
//! - `SPOKES_VIEW_PUBLIC_URL`: the https address visitors use, e.g.
//!   `https://spokes.example.com`. Google sends the browser back to
//!   `<that>/auth/google/callback`.
//! - `SPOKES_VIEW_GOOGLE_CLIENT_ID`, `SPOKES_VIEW_GOOGLE_CLIENT_SECRET`: the Google
//!   OAuth client.
//! - `SPOKES_VIEW_ALLOWED_EMAIL`: the one Google account that may sign in.
//! - `SPOKES_VIEW_SESSION_KEY`: standard base64 of at least 32 random bytes; signs
//!   the cookies.
//! - `SPOKES_VIEW_AUTH=off`: no sign-in at all (local development and tests).
//!
//! All five, or none with `SPOKES_VIEW_AUTH=off`. Anything else stops startup, so a
//! deploy that loses its secrets fails closed instead of serving the tree openly.

use std::fmt;

use reqwest::Url;

use super::session::SessionKey;

/// The five settings Google sign-in needs, in the order they are reported.
pub const SIGN_IN_VARS: [&str; 5] = [
    "SPOKES_VIEW_PUBLIC_URL",
    "SPOKES_VIEW_GOOGLE_CLIENT_ID",
    "SPOKES_VIEW_GOOGLE_CLIENT_SECRET",
    "SPOKES_VIEW_ALLOWED_EMAIL",
    "SPOKES_VIEW_SESSION_KEY",
];

/// Who may see the viewer.
#[derive(Debug, Clone)]
pub enum Auth {
    /// Anyone who can reach the port (`SPOKES_VIEW_AUTH=off`).
    Off,
    /// The one allowed Google account.
    Google(SignInSettings),
}

/// What Google sign-in needs. Debug output never shows the secret or the key.
#[derive(Clone)]
pub struct SignInSettings {
    /// The public origin without a trailing slash, e.g. `https://spokes.example.com`.
    pub public_url: String,
    pub client_id: String,
    pub client_secret: String,
    pub allowed_email: String,
    pub session_key: SessionKey,
}

impl fmt::Debug for SignInSettings {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("SignInSettings")
            .field("public_url", &self.public_url)
            .field("client_id", &self.client_id)
            .field("client_secret", &"<redacted>")
            .field("allowed_email", &"<set>")
            .field("session_key", &self.session_key)
            .finish()
    }
}

impl Auth {
    /// Reads the sign-in settings through `get` (the environment, or a map in tests).
    pub fn from_vars(get: impl Fn(&str) -> Option<String>) -> anyhow::Result<Auth> {
        let set = |name: &str| {
            get(name)
                .map(|v| v.trim().to_string())
                .filter(|v| !v.is_empty())
        };
        let off = match set("SPOKES_VIEW_AUTH") {
            None => false,
            Some(v) if v.eq_ignore_ascii_case("off") => true,
            Some(v) => anyhow::bail!(
                "SPOKES_VIEW_AUTH is '{v}'; the only value it takes is 'off' (no sign-in). \
                 Leave it unset to sign in with Google"
            ),
        };
        let values = SIGN_IN_VARS.map(set);
        let missing: Vec<&str> = SIGN_IN_VARS
            .iter()
            .zip(&values)
            .filter(|(_, value)| value.is_none())
            .map(|(name, _)| *name)
            .collect();

        if missing.len() == SIGN_IN_VARS.len() {
            if off {
                return Ok(Auth::Off);
            }
            anyhow::bail!(
                "Google sign-in is not configured; set {}, or set SPOKES_VIEW_AUTH=off to run \
                 without sign-in (anyone who can reach the port then reads every tree)",
                SIGN_IN_VARS.join(", ")
            );
        }
        if off {
            anyhow::bail!(
                "SPOKES_VIEW_AUTH=off is set together with Google sign-in settings; remove one \
                 or the other"
            );
        }
        if !missing.is_empty() {
            anyhow::bail!(
                "Google sign-in is only partly configured; also set {}",
                missing.join(", ")
            );
        }

        let [
            public_url,
            client_id,
            client_secret,
            allowed_email,
            session_key,
        ] = values.map(|v| v.expect("none is missing"));
        let public_url = check_public_url(&public_url)
            .map_err(|e| anyhow::anyhow!("SPOKES_VIEW_PUBLIC_URL is invalid: {e}"))?;
        if !allowed_email.contains('@') {
            anyhow::bail!("SPOKES_VIEW_ALLOWED_EMAIL is not an email address");
        }
        let session_key = SessionKey::from_base64(&session_key)
            .map_err(|e| anyhow::anyhow!("SPOKES_VIEW_SESSION_KEY {e}"))?;
        Ok(Auth::Google(SignInSettings {
            public_url,
            client_id,
            client_secret,
            allowed_email,
            session_key,
        }))
    }
}

/// An https origin: no user info, path, query or fragment. Returned without a
/// trailing slash. https only, because the cookies are `Secure`: over plain http
/// the browser would drop them and every page would loop back to Google.
fn check_public_url(raw: &str) -> Result<String, String> {
    let url = Url::parse(raw).map_err(|e| format!("'{raw}' is not a URL ({e})"))?;
    if url.scheme() != "https" {
        return Err(format!("'{raw}' must start with https://"));
    }
    if url.host_str().is_none_or(str::is_empty) {
        return Err(format!("'{raw}' has no host"));
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("the URL must not carry a user name or password".into());
    }
    if url.path() != "/" || url.query().is_some() || url.fragment().is_some() {
        return Err(format!(
            "'{raw}' must be only the site's address, like https://spokes.example.com"
        ));
    }
    Ok(url.as_str().trim_end_matches('/').to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    /// base64 of 32 bytes.
    const KEY: &str = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=";

    fn all() -> HashMap<&'static str, &'static str> {
        HashMap::from([
            ("SPOKES_VIEW_PUBLIC_URL", "https://spokes.example.com"),
            (
                "SPOKES_VIEW_GOOGLE_CLIENT_ID",
                "id.apps.googleusercontent.com",
            ),
            ("SPOKES_VIEW_GOOGLE_CLIENT_SECRET", "hunter2-secret"),
            ("SPOKES_VIEW_ALLOWED_EMAIL", "owner@example.com"),
            ("SPOKES_VIEW_SESSION_KEY", KEY),
        ])
    }

    fn read(map: &HashMap<&'static str, &'static str>) -> anyhow::Result<Auth> {
        Auth::from_vars(|k| map.get(k).map(ToString::to_string))
    }

    fn refusal(map: &HashMap<&'static str, &'static str>) -> String {
        read(map).unwrap_err().to_string()
    }

    #[test]
    fn all_five_settings_turn_sign_in_on() {
        let Auth::Google(s) = read(&all()).unwrap() else {
            panic!("expected Google sign-in");
        };
        assert_eq!(s.public_url, "https://spokes.example.com");
        assert_eq!(s.client_id, "id.apps.googleusercontent.com");
        assert_eq!(s.client_secret, "hunter2-secret");
        assert_eq!(s.allowed_email, "owner@example.com");
    }

    #[test]
    fn no_settings_refuse_to_start_unless_auth_is_off() {
        let none = HashMap::new();
        let e = refusal(&none);
        assert!(e.contains("Google sign-in is not configured"), "{e}");
        assert!(e.contains("SPOKES_VIEW_AUTH=off"), "{e}");
        // Blank values count as unset.
        let blank = HashMap::from([("SPOKES_VIEW_SESSION_KEY", "  "), ("SPOKES_VIEW_AUTH", "")]);
        assert!(refusal(&blank).contains("is not configured"));

        for off in ["off", "OFF", " Off "] {
            let map = HashMap::from([("SPOKES_VIEW_AUTH", off)]);
            assert!(matches!(read(&map).unwrap(), Auth::Off), "{off}");
        }
    }

    #[test]
    fn partial_settings_refuse_to_start_and_name_what_is_missing() {
        for missing in SIGN_IN_VARS {
            let mut map = all();
            map.remove(missing);
            let e = refusal(&map);
            assert!(e.contains("only partly configured"), "{e}");
            assert!(e.contains(missing), "{e}");
            let named = SIGN_IN_VARS.iter().filter(|v| e.contains(*v)).count();
            assert_eq!(named, 1, "{e}");
        }
        let one = HashMap::from([("SPOKES_VIEW_ALLOWED_EMAIL", "owner@example.com")]);
        let e = refusal(&one);
        assert!(e.contains("only partly configured"), "{e}");
        assert!(!e.contains("SPOKES_VIEW_ALLOWED_EMAIL"), "{e}");
        assert!(e.contains("SPOKES_VIEW_SESSION_KEY"), "{e}");
    }

    #[test]
    fn auth_off_never_overrides_sign_in_settings() {
        let mut map = all();
        map.insert("SPOKES_VIEW_AUTH", "off");
        assert!(refusal(&map).contains("together with Google sign-in settings"));
        // Not with a partial set either.
        let partial = HashMap::from([
            ("SPOKES_VIEW_AUTH", "off"),
            ("SPOKES_VIEW_GOOGLE_CLIENT_ID", "id"),
        ]);
        assert!(refusal(&partial).contains("together with Google sign-in settings"));
    }

    #[test]
    fn auth_takes_only_off() {
        for bad in ["on", "google", "false", "0"] {
            let mut map = all();
            map.insert("SPOKES_VIEW_AUTH", bad);
            let e = refusal(&map);
            assert!(e.contains("the only value it takes is 'off'"), "{e}");
        }
    }

    #[test]
    fn a_short_or_non_base64_key_refuses_to_start() {
        for bad in ["hunter2", "not base64 at all!", "c2hvcnQ="] {
            let mut map = all();
            map.insert("SPOKES_VIEW_SESSION_KEY", bad);
            let e = refusal(&map);
            assert!(e.starts_with("SPOKES_VIEW_SESSION_KEY "), "{e}");
            assert!(!e.contains(bad), "the message must not repeat the key: {e}");
        }
    }

    #[test]
    fn the_public_url_must_be_an_https_origin() {
        let with_url = |url: &'static str| {
            let mut map = all();
            map.insert("SPOKES_VIEW_PUBLIC_URL", url);
            map
        };
        let Auth::Google(s) = read(&with_url("https://spokes.example.com/")).unwrap() else {
            panic!("expected Google sign-in");
        };
        assert_eq!(s.public_url, "https://spokes.example.com");
        for bad in [
            "http://spokes.example.com",
            "spokes.example.com",
            "https://spokes.example.com/view",
            "https://spokes.example.com/?x=1",
            "https://spokes.example.com/#top",
            "https://user:pw@spokes.example.com",
        ] {
            let e = refusal(&with_url(bad));
            assert!(
                e.starts_with("SPOKES_VIEW_PUBLIC_URL is invalid"),
                "{bad}: {e}"
            );
        }
    }

    #[test]
    fn the_allowed_email_must_look_like_one() {
        let mut map = all();
        map.insert("SPOKES_VIEW_ALLOWED_EMAIL", "owner");
        assert!(refusal(&map).contains("SPOKES_VIEW_ALLOWED_EMAIL"));
    }

    #[test]
    fn debug_never_shows_the_secret_the_key_or_the_email() {
        let shown = format!("{:?}", read(&all()).unwrap());
        assert!(!shown.contains("hunter2-secret"), "{shown}");
        assert!(!shown.contains("owner@example.com"), "{shown}");
        assert!(!shown.contains(KEY), "{shown}");
    }
}
