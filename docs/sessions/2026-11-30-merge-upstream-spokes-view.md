---
date: 2026-11-30
start: 2026-11-30T18:14:09.639Z
end: 2026-11-30T20:48:45.281Z
session: 32cc2d3b-24bc-47c7-b0f3-c9b9672e3953
title: "merge-upstream-spokes-view"
prompts: 22
commits: [83cdd30, 8feb86a, 65a719b, 740dcac, fc37875, 74d45fc, f2a1456, c752938, 9c19db5, ea86937, 80bee03, 806b77c, 1cf35ed, 2b0e118]
---

# merge-upstream-spokes-view

## Asked for
Brandon wanted the `merge-upstream-workbench` plan (SPOKE-389) built: merge upstream spokes-view 0.15.0 into the fork, keep the Workbench UI, and port upstream's features and nav styling. After deploying, they wanted a full PR back upstream.

## What shipped
- Plan copied into `docs/plans/` (83cdd30).
- Upstream merge: Rust, tests and CI from upstream, `web/` unchanged, version 0.16.0 (8feb86a, 65a719b).
- Refinement replaced Stage; added spike type, search/history/tracked API calls and URL helpers (740dcac).
- New nav icons and logo; phones got five tabs and a filter bottom sheet instead of the drawer (fc37875).
- Show done / Show dropped, with filters kept in the URL (74d45fc).
- Source section (f2a1456), Tracked page (c752938), full server search (9c19db5), Replay and "Expand all below" (ea86937), epic styling (80bee03).
- Tracked links keep filters and Tracked search uses the server (806b77c); Kanban cards stay inside columns, a bug also in 0.7.1 (1cf35ed).
- Shipped-work record (2b0e118).
- PR #8 merged and `sha-2b0e118` deployed to kdev3:10060 via `ogl33t/stacks`. Gate (285 web, 27 Rust tests) and production browser checks passed.
- Captured SPOKE-455 and wrote its plan (uncommitted, in `~/.claude/plans/`).

## Decisions
- Brandon kept the Workbench over upstream's mobile-first UI, porting features rather than upstream's components.
- Upstream's closed-task refinement rule (`0214d2f`) and npm patch bump were left out of 0.16.0.
- Brandon chose a full upstream PR, believing the Workbench covered the mobile changes. A check found gaps, so porting them comes first (SPOKE-455).
- Brandon added upstream's collapsible Kanban columns and paging to that scope.
- The upstream PR will come from a separate branch without fork-specific README lines and plan docs.

## Open threads
- Brandon's iPhone check of 0.16.0; then update the README and mark the plan and SPOKE-389 Done.
- SPOKE-455's plan awaited approval.
- Source section and spike styling were unverified in production (no such nodes).
- `treeUrl` is defined in both `api.ts` and `urlState.ts`.
- SPOKE-389 was marked tracked as a test; undo with `tracked: false`.

## Notes
- Upstream's web build breaks on macOS: `search.ts` and `Search.tsx` collide on a case-insensitive disk. The fork uses `searchQuery.ts`.
- `ogl33t/spokes-view` *is* a GitHub fork. `gh repo view --json parent` returned empty and misled; `gh api repos/...` shows the parent.
- `playwright-core` was not installed; browser checks drove Chrome for Testing over DevTools.
- The MCP tool sent `tracked` as a string, so it was set through the Spokes HTTP endpoint.
