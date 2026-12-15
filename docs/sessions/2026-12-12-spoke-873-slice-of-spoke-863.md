---
date: 2026-12-12
start: 2026-12-12T05:23:06.474Z
end: 2026-12-12T05:34:09.825Z
session: 7888814a-26ef-458a-9a46-97957e883688
title: "SPOKE-873 slice of SPOKE-863"
prompts: 2
commits: [93dbd87]
---

# SPOKE-873 slice of SPOKE-863

## Asked for
Brandon wanted SPOKE-873, slice 2 of SPOKE-863 (favicon from the spokes-view logo), built in an unattended run and taken through to merged, live and recorded. The slice was an installable web app with a manifest and home-screen icons.

## What shipped
- A web manifest; 192px, 512px and maskable 512px icons; a 180px `apple-touch-icon`; and links plus `theme-color` metas in `index.html` (93dbd87).
- `src/assets.rs` now serves `.webmanifest` as `application/manifest+json` (93dbd87).
- Tests in `web/src/installable.test.ts` and a MIME test in `assets.rs`. Icons are regenerated with `npm run icons` (93dbd87).
- Version v0.23.0 merged via PR #17 and deployed to http://kdev3:10060 as `sha-93dbd87` (stacks commit 521d727).

## Decisions
- No service worker, so the app is installable but the change adds no offline support.

## Open threads
- Installing from the Cloudflare tunnel HTTPS URL has not been tried.
- "Add to Home Screen" on a real iPhone has not been tried.
- SPOKE-863 was left open for the run to close, with both of its slices done.

## Notes
- The full check, PR CI and independent review passed (366 front-end tests plus Rust checks); the review found no correctness bugs.
- `gh pr checks --watch` reported no checks right after the PR was opened; the `ci` check appeared and passed afterwards.
- Headless Chromium reported no installability errors against the live app relayed through localhost, which made it count as a secure origin.
