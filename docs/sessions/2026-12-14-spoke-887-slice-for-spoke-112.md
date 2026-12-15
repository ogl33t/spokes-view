---
date: 2026-12-14
start: 2026-12-14T18:49:50.354Z
end: 2026-12-14T18:51:17.208Z
session: 7ebb9463-3815-45f6-b4bf-ad3f997a61bb
title: "SPOKE-887 slice for SPOKE-112"
prompts: 1
commits: []
---

# SPOKE-887 slice for SPOKE-112

## Asked for
An unattended verification (round 1 of 3) of SPOKE-887, part of SPOKE-112 (Google sign-in for spokes-view). The slice cuts `spokes.ogl33t.com` over to Google sign-in and closes the LAN port. PR #20 was built by another session and could merge only on a PASS verdict.

## What shipped
- No code or commits this session. It produced a PASS record for PR #20 at `.git/run-epic/SPOKE-112/review/SPOKE-887.json`, tier light.
- Evidence on branch `spoke-887-cutover` (head `5933bc4`):
  - The Factory `Check:` command passed, with 375 web tests and the Rust tests.
  - Local `scripts/verify` passed.
  - On the live site without a cookie, icons and manifest returned 200, `/` redirected to Google rather than Cloudflare Access, and `POST /mcp` was refused with 403.
  - The new cutover check in `scripts/verify` failed against a stub `/mcp` answering 200, failed while the old LAN address still answered, and passed once that address was closed.

## Decisions
- PASS despite `kdev3:10060` still answering: the change removing that port is a separate `ogl33t/stacks` commit made after the merge.
- The iPad tab and Home Screen icons did not block the slice and were left unchecked for Brandon.

## Open threads
- After merging, the stacks commit closing the LAN port must land before the smoke test. Until it does, `scripts/verify https://spokes.ogl33t.com` exits 1 with only "kdev3:10060 still answers", which could roll back a good image.
- Brandon's call: the builder found that with Cloudflare Access off, an unauthenticated request got the full Spokes MCP tool list, because the tunnel's `/mcp` route does not check the token. Pointing the route at `http://spokes:8790` would add that check. Until then, only Access protects MCP on the public host.
- `/.well-known/*` and `/oauth/*` reach the viewer instead of Spokes; this belongs to SPOKE-898.
- Brandon still needs to check the iPad tab and Home Screen icons.
