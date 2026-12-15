---
date: 2026-11-30
start: 2026-11-30T16:42:22.021Z
end: 2026-11-30T18:13:55.696Z
session: a28cb1e6-69db-4ffc-b8c6-7f1460a26eb4
title: "merge-upstream-spokes-refinement"
prompts: 16
commits: [d5aed63]
---

# merge-upstream-spokes-refinement

## Asked for
Implement the SPOKE-388 plan, `spoke-388-merge-upstream.md`: merge upstream `brandonnorsworthy/spokes` 0.34.0 into the ogl33t fork, bridge the production database to upstream's refinement/status model, and patch spokes-view to match. Brandon then asked to tackle merging upstream spokes-view (SPOKE-389).

## What shipped
- spokes 0.35.0: upstream merge (4b4da7b) and new `src/db/fork_bridge.rs` migrating fork schema v4 to upstream's (c05f97d). Merged as ogl33t/spokes#2 and deployed on kdev3 as `sha-c3ecc7d`.
- spokes-view 0.7.1: reads `refinement` before `stage`, and the Kanban columns and Backlog filter follow the data (d5aed63). Merged as #7 and deployed first.
- Production check: 398 → 398 nodes, 0 mismatches in status, refinement, type and claims; 15 started nodes moved to `in_progress`.
- SPOKE-389: wrote a plan (status Planned, uncommitted, in `~/.claude/plans/`). No code.

## Decisions
- Adopted upstream's model (refinement for readiness, status for execution), since the two schemas had diverged at v4.
- The bridge runs before the normal migration steps, leaving upstream's `STEPS` unchanged.
- SPOKE-389: Brandon chose to keep the Workbench UI, finding it more sophisticated, and port upstream's features (Tracked, etc.) into it.
- Brandon wants upstream's nav icons and logo, Search in the phone bottom nav, and a top-bar filter button opening a bottom-sheet form. (The assistant initially misread the icons/logo preference in the request as the fork's; the playback took upstream's and Brandon accepted it.)
- Drop the phone hamburger drawer; Areas move into the filter sheet.
- Planned: a real `git merge` so later syncs stay small, "Stage" renamed to "Refinement", version 0.16.0.

## Open threads
- SPOKE-389 plan awaits approval, then `/build`.
- Rollback for 0.35.0: pin `sha-9ce051e` and restore `pre-0.35.0.db` with the container stopped; later writes would be lost.
- Unaddressed triage items: a selected Backlog stage filter may hide every row; upstream's libzstd CVE waiver (until 2026-12-26), `base-image-watch.yml` and `docker/login-action` bump.
- Kanban cards overlap the next column in long columns (pre-existing).
- `Legend.tsx` still lists the old stages (left for SPOKE-389).
- Preview servers on ports 8790 (upstream) and 8799 (Workbench) were left running.

## Notes
- Upstream spokes-view doesn't build on macOS: `search.ts` and `Search.tsx` collide on the case-insensitive disk. Renaming to `searchQuery.ts` fixes it.
- A trial merge conflicted in 24 files; upstream's server-side changes merged cleanly.
- Sessions keep cached MCP tool schemas after a server upgrade; new fields were checked over HTTP.
- Port 8797 was held by another local spokes instance.
