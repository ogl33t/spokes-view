---
date: 2026-12-12
start: 2026-12-12T05:06:57.432Z
end: 2026-12-12T05:22:56.317Z
session: 8f213c24-6a58-4457-bc24-b9188af72e48
title: "SPOKE-872 slice of SPOKE-863"
prompts: 5
commits: [367f94b, 8586677]
---

# SPOKE-872 slice of SPOKE-863

## Asked for
An unattended run of slice 1 of SPOKE-863, building only SPOKE-872 in spokes-view: replace the favicon with a simplified version of the logo mark that reads at 16px, then take it to merged, live and recorded.

## What shipped
- Redrawn `web/public/favicon.svg`: five thicker spokes, bigger coloured nodes, solid amber hub in place of the ring (367f94b).
- 32px PNG fallback `web/public/favicon-32.png`, linked in `web/index.html` (367f94b).
- `npm run icons` (`web/scripts/render-icons.mjs`) renders the PNG with Playwright's Chromium, with no new dependency (367f94b).
- Eight tests in `web/src/favicon.test.ts` (four fail on the old icon), a docs update, a before/after sheet at `docs/screenshots/favicon-sizes.png`, and version 0.22.0 (367f94b).
- Fixed a hang that swallowed the error when Chromium exited early, found by independent review (8586677).
- PR #16 merged. `sha-8586677` was deployed via stacks `kdev3/spokes` and is live at http://kdev3:10060. Both icons were byte-identical to the repo's, and headless Chromium stored the new mark for the live tab. SPOKE-872 was marked done.

## Decisions
- Five evenly spaced spokes, because the other drafts read as a flower or were less legible at 16px.
- Dropped the amber and cyan nodes: amber clashed with the hub, and cyan was too close to blue.
- Spoke grey darkened to `#7a829e` so it stays visible on a white tab bar.
- SVG link placed after the PNG, so browsers that support SVG favicons use it.
- Review tier rated `light`.

## Open threads
- Brandon to judge whether the five-spoke mark still reads as their logo.
- Safari and Firefox icon selection was not checked; only Chromium was tested.
- SPOKE-873 (installable app) remains; its icon sizes can be added to the render script's list.

## Notes
- `CHROME=/usr/bin/false npm run icons` reproduces the early-exit failure.
- Chromium's stored tab icon can be checked in the profile's `Default/Favicons` SQLite database (`favicons`, `favicon_bitmaps`).
