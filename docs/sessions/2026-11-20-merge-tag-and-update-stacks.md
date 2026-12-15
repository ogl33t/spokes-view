---
date: 2026-11-20
start: 2026-11-20T03:53:58.256Z
end: 2026-11-20T04:32:20.477Z
session: 5ae44a45-1eca-4a98-8d4a-97b05d151b87
title: "Merge, tag and update stacks"
prompts: 4
commits: [b612956, db9198e, 5a4a58b]
---

# Merge, tag and update stacks

## Asked for
Brandon wanted a "backlog"-style list view of everything in Spokes, to make it easier to navigate and see, reached by a right-click option like Kanban's. They didn't like Kanban opening in a new tab, so both should be normal links that they can open in a tab if they choose. Once it was built, they asked to "merge, tag and update stacks". Plan: `docs/plans/backlog-view.md` (SPOKE-138).

## What shipped
- Backlog page (`/?server=<name>&backlog=<id>`): indented, collapsible outline of a spoke's descendants, with a title/`SPOKE-N` filter that keeps parents, Show closed, Expand/Collapse all, auto-refresh and the shared `NodeModal`. Reached from the right-click menu, node details and a header **Backlog** button for the whole tree (db9198e).
- Kanban and Backlog became same-tab `<a href>` links; `ContextMenu` gained link items, and each page links to the other (db9198e).
- Pure logic in `backlog.ts` with 7 tests, loading shared with Kanban via `useSubtree.ts`, README updated, version 0.3.0 (db9198e).
- Plan committed (b612956) and marked Done (5a4a58b).
- PR ogl33t/spokes-view#2 merged and tagged `v0.3.0`; `sha-db9198e` pinned in ogl33t/stacks `kdev3/spokes` (stacks f7be676, PR #5). kdev3:10060 served the new bundle.
- Lint, format, typecheck, 34 Vitest tests and build passed; headless Chromium against the LAN Spokes server showed the menu links, same-tab navigation, filtering and phone width working.

## Decisions
- The `/goal` Stop hook said not to pause, so both approval gates were skipped (noted on SPOKE-138).
- The Backlog is scoped to a subtree, like Kanban, and needed no backend change.
- It loads one slice (up to 10 levels, node-capped) with a truncation notice; paging was left out.
- Filtering covers only loaded nodes; full search and deep links stay in Phase 1 (SPOKE-110).
- Editing from the page was left to Phase 2.
- The work was done in the main session rather than through `plan-executor`, because the steps were small and interdependent.

## Open threads
- Brandon had not yet tried it by hand.
- The stacks `sha-<7>` pin is still manual; an automatic bump step in the release workflow was offered, and needs a `STACKS_TOKEN` secret from Brandon.
- Very large trees would need paging.

## Notes
- A doubled header in a phone screenshot did not show on a fresh page at 390 px; it was presumably a resize capture artefact.
