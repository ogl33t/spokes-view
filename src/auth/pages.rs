//! The two pages the sign-in shows itself: "you are signed out" and "this account
//! is not allowed". Plain HTML with one stylesheet of their own (the CSP allows no
//! inline styles); they hold no tree data.

use axum::http::{StatusCode, header};
use axum::response::{IntoResponse, Response};

/// Where the pages' stylesheet is served.
pub const STYLESHEET_PATH: &str = "/auth/page.css";

const STYLESHEET: &str = include_str!("page.css");

/// The stylesheet of the sign-in's own pages.
pub async fn stylesheet() -> Response {
    (
        [
            (header::CONTENT_TYPE, "text/css; charset=utf-8"),
            (header::CACHE_CONTROL, "no-cache"),
        ],
        STYLESHEET,
    )
        .into_response()
}

/// The page a sign-out lands on.
pub fn signed_out() -> Response {
    page(
        StatusCode::OK,
        "Signed out",
        "<p>You are signed out of this viewer.</p>\
         <p><a class=\"action\" href=\"/\">Sign in again</a></p>",
    )
}

/// The refusal of a verified Google account that is not the allowed one. `retry`
/// is a page of this site; asking for it again opens Google's account chooser.
pub fn not_allowed(email: &str, retry: &str) -> Response {
    let body = format!(
        "<p><strong class=\"account\">{}</strong> is not allowed to use this viewer.</p>\
         <p><a class=\"action\" href=\"{}\">Use another account</a></p>",
        escape(email),
        escape(retry),
    );
    page(StatusCode::FORBIDDEN, "Account not allowed", &body)
}

fn page(status: StatusCode, title: &str, body: &str) -> Response {
    let html = format!(
        "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n\
         <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n\
         <title>{title} · Spokes View</title>\n\
         <link rel=\"icon\" href=\"/favicon.svg\" type=\"image/svg+xml\">\n\
         <link rel=\"stylesheet\" href=\"{STYLESHEET_PATH}\">\n</head>\n\
         <body>\n<main>\n<h1>{title}</h1>\n{body}\n</main>\n</body>\n</html>\n"
    );
    (
        status,
        [
            (header::CONTENT_TYPE, "text/html; charset=utf-8"),
            (header::CACHE_CONTROL, "no-store"),
        ],
        html,
    )
        .into_response()
}

/// `text` safe to place in HTML text or a quoted attribute.
fn escape(text: &str) -> String {
    text.chars()
        .map(|c| match c {
            '&' => "&amp;".to_string(),
            '<' => "&lt;".to_string(),
            '>' => "&gt;".to_string(),
            '"' => "&quot;".to_string(),
            '\'' => "&#39;".to_string(),
            other => other.to_string(),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_cannot_become_markup() {
        assert_eq!(
            escape(r#"<a href="x">&'"#),
            "&lt;a href=&quot;x&quot;&gt;&amp;&#39;"
        );
        assert_eq!(escape("owner@example.com"), "owner@example.com");
    }
}
