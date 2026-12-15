---
date: 2026-12-12
start: 2026-12-12T06:35:56.411Z
end: 2026-12-12T06:47:34.139Z
session: 688cf7c2-379e-4923-9251-d02818b9e99b
title: "SPOKE-885 verification for SPOKE-112"
prompts: 1
commits: []
---

# SPOKE-885 verification for SPOKE-112

## Asked for
Brandon's unattended run for SPOKE-112 (Google sign-in for spokes-view) needed an independent verifier for slice SPOKE-885, PR ogl33t/spokes-view#18 on `feat/google-sign-in`. This was round 1 of 3: run the software, check each `Acceptance:` line, try to break it, and record a verdict without changing the repo or the live app.

## What shipped
No code changes or commits. The session produced a **PASS** verdict (tier `full`, no findings) in `.git/run-epic/SPOKE-112/review/SPOKE-885.json`.

Evidence:
- The `Check:` command passed (371 web tests, 76 cargo tests), as did `scripts/verify`, both with no argument and in URL mode against a locally built Docker image.
- Against the real binary, forged, expired, other-email and wrong-purpose cookies got 401. Path tricks without a session returned no tree data, and off-site return paths fell back to `/`.
- Headless Chromium completed full sign-in against a stand-in Google. A lapsed session re-authenticated on the next poll, and another account got the 403 refusal.
- With `SPOKES_VIEW_AUTH=off`, the viewer loaded as before.

## Decisions
- Passed the slice without running two acceptance checks that only exist after merge: `scripts/verify http://kdev3:10060` against the deployed image, and real Google sign-in at https://spokes.ogl33t.com (Brandon's to confirm).
- Used a stand-in Google and test harness kept outside the repo, so sign-in could be exercised end to end without real credentials.

## Open threads
- Run the two post-merge checks above.
- At deploy, `http://kdev3:10060` will stop showing the tree: browsers drop the Secure `__Host-` cookies over plain HTTP. If public sign-in fails, the fallback is a rollback.
- The stacks compose must carry all five sign-in settings along with the image tag, or the container exits at startup and crash-loops.
- Two tabs signing in at once both get the 400 page (follows from the one-cookie pending sign-in); reopening the site works.
- Refusal pages start a throwaway sign-in because Chrome requests the guarded `/favicon.ico`. SPOKE-888's refusal page should link a public icon.
- Safari and the iPad home-screen app were untested.

## Notes
- The Playwright MCP browser failed because Google Chrome isn't installed. The cached "Google Chrome for Testing" (`ms-playwright/chromium-1259`), driven over CDP, worked.
- A debug build reads `web/dist` from disk, so run `npm run build` to pick up front-end changes.
