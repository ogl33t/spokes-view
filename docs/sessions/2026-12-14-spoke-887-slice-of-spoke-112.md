---
date: 2026-12-14
start: 2026-12-14T18:49:15.550Z
end: 2026-12-14T18:57:35.879Z
session: 1daa762f-2303-48f0-baf4-2a6f3eb1bcf2
title: "SPOKE-887 slice of SPOKE-112"
prompts: 2
commits: []
---

# SPOKE-887 slice of SPOKE-112

## Asked for
Build SPOKE-887, slice 1 of SPOKE-112, in an unattended run: cut `spokes.ogl33t.com` over to Google sign-in, close the LAN port, and take it to merged, live and recorded. An earlier session had left PR #20 green but had not handed it to the verifier.

## What shipped
- PR #20 passed verification in round 1 of 3 and was fast-forwarded to main (5933bc4, version 0.25.1). `scripts/verify` now checks that `/mcp` is refused and the LAN port is closed, and the Factory section points at the public URL. The branch was deleted.
- In `ogl33t/stacks`, removed the `10060:8788` port from `kdev3/spokes/compose.yaml`, updated its README, and deployed `sha-5933bc4`. The container came up healthy with no published ports.
- `scripts/verify https://spokes.ogl33t.com` exited 0. Without a cookie:
  - Icons and manifest returned 200.
  - `/` redirected to Google.
  - `/mcp` returned 403.
  - `kdev3:10060` refused the connection.
- SPOKE-887 was marked done, SPOKE-112 was noted, and the run's result file was written. The deploy memory now uses the public URL for smoke tests.

## Decisions
- The smoke test now targets `https://spokes.ogl33t.com`, because the LAN address no longer exists.

## Open threads
- Brandon still needs to check the tab icon and Add to Home Screen icon on the iPad. This acceptance item is unconfirmed but non-blocking.
- Cloudflare Access is the only protection on the Spokes MCP at `/mcp`. Pointing the tunnel's `/mcp` route at `http://spokes:8790` would add a token check. This is Brandon's call.
- SPOKE-898: `/.well-known/*` and `/oauth/*` on this host go to the viewer, not Spokes. That matters for Claude's connector signing in to Spokes there.

## Notes
- With Access off earlier, an unauthenticated `/mcp` call returned the full tool list, so the server behind that route does not check the token itself.
- There is no version endpoint. Confirm a deploy with `scripts/verify` and `docker inspect` on kdev3.
