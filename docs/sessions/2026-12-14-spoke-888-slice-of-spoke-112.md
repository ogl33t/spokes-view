---
date: 2026-12-14
start: 2026-12-14T18:12:06.727Z
end: 2026-12-14T18:27:49.146Z
session: 4ed1ab0a-088b-48fa-be14-8d7294733e5f
title: "SPOKE-888 slice of SPOKE-112"
prompts: 3
commits: [7d86a20, ff362dc]
---

# SPOKE-888 slice of SPOKE-112

## Asked for
An unattended run of slice 3 of SPOKE-112 (Google sign-in for spokes-view): take SPOKE-888, "Sign out, and a clear page for a refused account", through to merged, live and recorded.

## What shipped
- Sign out and a signed-in email display in the sidebar and phone filter sheet, backed by `/api/me` and `/auth/logout` (`web/src/Account.tsx`, `src/auth/mod.rs`) (7d86a20).
- A page for a disallowed Google account that names it and offers "Use another account" (`src/auth/pages.rs`, `src/auth/page.css`), plus a signed-out page (7d86a20).
- A page restored from the browser's back/forward cache after sign-out now goes back through sign-in (ff362dc).
- PR #19 merged by fast-forward, branch deleted, deployed to kdev3 as `sha-ff362dc` (v0.25.0). SPOKE-888 marked done.

## Decisions
- Fixed the Back-button leak found by independent review by re-checking the session when a page is restored, rather than only setting `no-store` on the page shell; the reviewer judged this more reliable across browsers.
- `/auth/logout` accepts only POST and refuses requests marked `cross-site` or `same-site`, so another site can't sign the visitor out. A browser sending no `Sec-Fetch-Site` header is let through, which the review judged low-harm.
- No separate verifier was queued for this slice, so the go-ahead made green checks the merge gate.

## Open threads
- Signed-in behaviour has only been run locally against a stand-in for Google; the live smoke check doesn't sign in. Brandon still needs to sign in at https://spokes.ogl33t.com to confirm it.

## Notes
- The full check and `scripts/verify` passed (375 web tests before the merge); `scripts/verify http://kdev3:10060` also passed after deploy.
- Without the restore re-check, Back after Sign out showed the tree; with it, Back went to the account chooser (reproduced in headless Chromium). Status-code and cookie checks alone would not catch this.
- The stand-in for Google was a temporary `examples/tmp_fake_google.rs`, removed and not committed.
- The stacks image line in `kdev3/spokes/compose.yaml` is still pinned by hand; its comment says spokes-view CI lacks a bump step.
