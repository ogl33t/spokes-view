---
date: 2026-12-12
start: 2026-12-12T05:02:34.599Z
end: 2026-12-14T20:05:55.860Z
session: 21a4efbb-b666-4ca4-8f8b-7966127bc7b7
title: "SPOKE-863 grill interview spec"
prompts: 52
commits: [367f94b, 8586677, 93dbd87, acb92d9, 5af9cf2, 7d86a20, ff362dc, 86c8271, 5933bc4]
---

# SPOKE-863 grill interview spec

## Asked for
Brandon wanted a favicon based on the logo (SPOKE-863). After the icons failed on an iPad through the Cloudflare tunnel, they asked for Google sign-in like recipe-vault's (SPOKE-112). Both went through `/grill` and `/go`. They also captured the same for MCP (SPOKE-898) and asked how to route its OAuth paths.

## What shipped
- 16px favicon with a 32px PNG fallback (367f94b); `render-icons` no longer hangs if Chromium exits early (8586677).
- Web manifest and home-screen icons (93dbd87).
- Google sign-in guarding the viewer (acb92d9); `verify` refuses a busy port (5af9cf2).
- Sign-out, signed-in email and a refused-account page (7d86a20); restored pages go back through sign-in (ff362dc).
- Cutover to `spokes.ogl33t.com`: LAN port 10060 closed, `verify` checks `/mcp` is refused (86c8271), version 0.25.1 (5933bc4).

## Decisions
- Favicon: five spokes and an amber hub, because the full mark blurred at 16px.
- Sessions: signed cookies, 30 days, no database, since the viewer stores nothing.
- Missing auth config stops startup unless `SPOKES_VIEW_AUTH=off`, so a lost secret can't expose the tree.
- Icons, manifest, assets and `/health` are public because iOS fetches icons without cookies.
- Google credentials fall back to the Spokes server's values; `SPOKES_VIEW_SESSION_KEY` must be set separately.
- SPOKE-888 merged without independent verification (bk-flow 2.11 rule for sonnet slices).

## Open threads
- **Security:** `/mcp` still routes to the unauthenticated `spokes:8787`, so Cloudflare Access is its only guard. It was exposed for about a minute when Brandon removed the whole Access entry.
- Proposed tunnel change: send `/mcp`, `/oauth` and `/.well-known` to `spokes:8790`. Remove Access only after verifying, and check how Claude Code authenticates first.
- Asked whether OAuth could live under `/mcp/`: the endpoints and Google callback can, but `/.well-known` discovery should stay at the root. Capturing this as a Spokes node was offered.
- SPOKE-898 looked largely built as SPOKE-900.
- Untested: a full real sign-in, iPad icons and home-screen app, Safari.
- Two simultaneous sign-ins both fail once.

## Notes
- Arcane secrets belong in the spokes project's `.env`. Wrong guidance to set them on the service likely contributed to two HTTP 500 deploy failures and a rollback; Brandon also had to fix the names, key format and callback URI.
- `spokes-view.ogl33t.com` isn't the viewer's route; `spokes.ogl33t.com` is path-routed in the dashboard-managed tunnel.
- The first SPOKE-887 rerun session exited after opening PR #20, leaving its claim held. Check the herdr tab actually exists before assuming a slice is running.
