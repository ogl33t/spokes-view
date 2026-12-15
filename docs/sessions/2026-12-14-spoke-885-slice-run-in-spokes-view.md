---
date: 2026-12-14
start: 2026-12-14T17:53:55.548Z
end: 2026-12-14T18:10:53.179Z
session: e2180482-1154-4576-b6ef-5c768bec09a8
title: "SPOKE-885 slice run in spokes-view"
prompts: 3
commits: []
---

# SPOKE-885 slice run in spokes-view

## Asked for
An unattended run of slice 1 of SPOKE-112: take SPOKE-885 (Google sign-in guards the spokes-view viewer) from its current state to merged, live and recorded. This session covered the redeploy of `sha-5af9cf2` (v0.24.0).

## What shipped
- spokes-view v0.24.0 with Google sign-in is live on kdev3 (stacks `d5f7e8f`). `scripts/verify http://kdev3:10060` passed, and the live redirect reaches Google's sign-in page. The output is in a comment on PR #18.
- `kdev3/spokes` in `ogl33t/stacks` (compose, `.env.example`, README) now carries the sign-in settings, including a fallback to the Spokes server's Google values.
- SPOKE-885 was marked done, SPOKE-112 noted, the result file written and the release/deploy memory updated.

## Decisions
- The viewer's Google client ID, secret and allowed email come from `SPOKES_VIEW_*`, else from `SPOKES_GOOGLE_*` and `SPOKES_OAUTH_ALLOWED_EMAIL`, so either naming works. Recorded on SPOKE-885.
- Failed deploys that needed it were rolled back to `sha-93dbd87`, restoring the old compose as well as the image tag.
- After `redirect_uri_mismatch`, the new version stayed up for a 15-minute watch instead of another rollback and redeploy. Brandon added the callback URL within that window.

## Open threads
- A real sign-in at https://spokes.ogl33t.com with Brandon's account is unconfirmed.
- If it fails, run `git revert d5f7e8f` in `~/dev/stacks` and commit it as `spokes: deploy sha-93dbd87`.
- The run was set to continue with SPOKE-887.

## Notes
- Three deploy attempts failed before the successful one:
  - Arcane rejected two because required variables were missing from the server's `.env`.
  - The third started but restart-looped because `SPOKES_VIEW_SESSION_KEY` was not standard base64. Generate it with `openssl rand -base64 32`.
- The viewer was down for about a minute around 18:01 UTC, and led to Google's error page from about 18:05 to 18:10.
- `ssh kdev3 'docker logs arcane'` shows the actual cause of a failed Arcane sync.
- An attempt to list the variable names in the server's `.env` was blocked by the permission classifier.
- `scripts/verify` passed while Google was still rejecting the callback, so it does not catch an unregistered redirect URI. The callback is `https://spokes.ogl33t.com/auth/google/callback` (`/auth/`, not the MCP server's `/oauth/`).
- The LAN address now only redirects to Google and cannot hold a session; use the public address.
