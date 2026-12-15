---
date: 2026-12-12
start: 2026-12-12T06:13:04.755Z
end: 2026-12-12T07:59:33.085Z
session: 6b8d099c-5165-4843-9d65-54ba507f1238
title: "SPOKE-885 slice build for SPOKE-112"
prompts: 5
commits: [acb92d9, 5af9cf2]
---

# SPOKE-885 slice build for SPOKE-112

## Asked for
An unattended `/go` run of slice 1 of SPOKE-112: take SPOKE-885 (Google sign-in guarding the spokes-view viewer) through to merged, live and recorded. It ended merged but **not live**.

## What shipped
- Google sign-in (authorization code with PKCE and state) guarding the page and `/api` with a signed 30-day session cookie, in `src/auth/`, released as v0.24.0 (acb92d9).
- The page reloads into sign-in when `/api` answers 401, with a guard against reload loops (`web/src/signIn.ts`, acb92d9).
- New `scripts/verify [base-url]`, plus docs, env example and Factory lines (acb92d9). It now refuses to run against a port already in use, the one defect the independent diff review found (5af9cf2).
- PR #18 passed verification in round 1 and was fast-forwarded into `main`; image `sha-5af9cf2` was published.
- Before merge, the full check and local `scripts/verify` (64 checks) passed. A real browser showed the sign-in redirect and the tree with a minted session, and the Docker image reached Google over TLS.

## Decisions
- `/health`, `/assets`, icons, manifest and the callback stay public; `/api` answers 401 JSON without a session.
- Startup refuses partial or missing sign-in configuration unless `SPOKES_VIEW_AUTH=off`, so it can't run unguarded by accident.
- In the stacks compose the public URL is inline and the four secrets come from Arcane, required so a missing one fails the deploy and leaves the old version running.
- After two failed deploys, the compose and `.env.example` were restored (stacks `663c609`). v0.23.0 is serving **without sign-in**.

## Open threads
- SPOKE-885 is parked with a question: are the four `SPOKES_VIEW_*` sign-in values in the kdev3 spokes project's `.env` in Arcane, under those exact names? Their absence is the likely cause, not confirmed.
- To redeploy: `git revert 663c609` in stacks, commit as `spokes: deploy sha-5af9cf2`, then run `scripts/verify http://kdev3:10060`.
- A real Google sign-in at https://spokes.ogl33t.com with the allowed account is still unverified.
- The result file says `BLOCKED`, and SPOKE-112 has the parked line.

## Notes
- Arcane answered `500 Failed to perform GitOps sync` in under a second on both push-triggered deploys (`cd33813`, retry `b1c90bb`). No container was touched.
- A manual `arcane-sync` run at `cd33813` reported success, yet the old build kept serving. A green sync run doesn't prove the new image is up.
- Arcane's own error couldn't be read: this Mac's Keychain has no kdev3 Arcane API key.
- `scripts/verify` against the live URL replaces the old grep of the served JS as the smoke test. It fails 14 checks against v0.23.0, as expected.
