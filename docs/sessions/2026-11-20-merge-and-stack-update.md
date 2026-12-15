---
date: 2026-11-20
start: 2026-11-20T15:47:45.318Z
end: 2026-11-23T15:32:13.708Z
session: 90ed517a-abaa-4923-b492-b8d32010a104
title: "Merge and stack update"
prompts: 6
commits: [d8edd13, 367111c, 1e02f2d]
---

# Merge and stack update

## Asked for
Brandon wanted a click on a node in the default tree view to rotate the whole tree so the node's text reads horizontally, pan it to the centre and zoom in. They later asked to merge and update stacks, open a PR back to the original repo, and merge any upstream changes into the fork.

## What shipped
- Click-to-focus in the radial tree (`web/src/focus.ts`, `web/src/Graph.tsx`), with 16 unit tests, README update and version 0.4.0 (367111c). Plan in `docs/plans/click-to-focus.md` (d8edd13), marked Done (1e02f2d). SPOKE-178 closed.
- PR #3 fast-forwarded into `main`, tagged `v0.4.0`, image `ghcr.io/ogl33t/spokes-view:sha-367111c` published.
- `kdev3/spokes` pinned to that image (ogl33t/stacks#6, 48bd36a).
- Opened brandonnorsworthy/spokes-view#6 with Kanban, Backlog and click-to-focus, from branch `upstream/views-and-focus`.

## Decisions
- The tree turns whichever way is shorter (at most 90°). Clicking the root only centres and zooms, since it has no label angle to level.
- Zoom lands between 1× and 2×, but keeps a user's zoom already past 2×.
- Drag, scroll, pinch or zoom buttons stop the animation; Fit to view restores upright; reduced motion jumps to the end.
- The upstream PR carries all three features because click-to-focus depends on the other two. The fork-specific README commit (images and stacks deployment) was left out.
- Nothing was merged from upstream: `upstream/main` was already an ancestor of the fork's `main`. Brandon chose to leave upstream's four open Dependabot PRs (#1, #2, #4, #5) alone.

## Open threads
- The kdev3 redeploy of v0.4.0 was not verified: neither the sync run nor the live app was checked.
- brandonnorsworthy/spokes-view#6 is open, awaiting the upstream owner.

## Notes
- Opening the detail panel narrows the graph mid-animation, which left the node 210 px off-centre. The target is now recomputed every frame from the current size; headless checks against the LAN Spokes server then landed within 0.2 px.
- Double-clicking to expand a node also starts the focus rotation, because the first click counts as a click.
- The front end (`web/dist`) is embedded in the binary at compile time (`src/assets.rs`), so rebuild with cargo before browser-testing UI changes.
- An earlier upstream PR (#3 there, Kanban) was closed as "Opened against the wrong repo".
- Plan files sent upstream still mention the fork's PRs and the stacks repo.
