---
date: 2026-11-30
start: 2026-11-30T20:50:37.500Z
end: 2026-12-03T22:06:14.825Z
session: 9f36d164-66db-43cd-b523-27fa6e3b61b0
title: "port-upstream-mobile-features"
prompts: 17
commits: [6b7e5cc, 04e1da0, d2e4920, e12431e, e7e7d6e, 5e065c2, 6973e3c, 488a3a0, b22c001, 6d3262e, 818b923, b947594, 1c83267]
---

# port-upstream-mobile-features

## Asked for
Brandon asked to implement the SPOKE-455 plan (`docs/plans/upstream-parity.md`): port upstream's remaining mobile and Kanban features into the fork's Workbench UI, deploy 0.17.0, then open a PR offering the Workbench to `brandonnorsworthy/spokes-view`.

## What shipped
- Plan copied into the repo (6b7e5cc); `vitest` and `typescript-eslint` bumped to upstream's specifiers (04e1da0).
- Closed tasks show and filter no refinement (d2e4920).
- Phone details sheet drags between half and full height; swipe down closes it (e12431e).
- Kanban: one column on phones, collapsible columns and 50-card paging on desktop (e7e7d6e), then swipe between phone columns (6973e3c).
- Isolate a branch (`isolate=<id>`) with an Exit bar (5e065c2).
- Long-press action sheet with Copy ID, Copy link and Isolate (488a3a0).
- Picked cards and rows are paged in, scrolled to and glow; details panel gained an Actions button (b22c001).
- 0.17.0 (6d3262e). Fork PR #9 was merged and `sha-818b923` deployed to kdev3:10060; production browser checks found no regressions.
- README updated and delivery recorded (818b923, b947594, 1c83267).
- Opened [upstream PR #28](https://github.com/brandonnorsworthy/spokes-view/pull/28) from a `workbench` branch without fork links or the fork's plans.

## Decisions
- Brandon chose to add phone Kanban swipe rather than ship tabs only, so upstream users lose nothing.
- The details Actions button was added on the same reasoning, though it wasn't in the plan.
- Isolate appears only on nodes with children, as upstream does; isolating a leaf gives a one-node tree.
- A guard swallows the finger-lift click after a long press, which was otherwise closing the sheet immediately.
- Copy link always gives the tree link centred on the node, matching upstream.

## Open threads
- iPhone check (sheet drag, long press, Kanban swipe, pasting a copied ID) was never explicitly confirmed; PR #28 was opened on the assumption it passed.
- PR #28 awaits upstream review; any fix goes on a new branch, then onto `workbench`.
- On 2026-12-03 Brandon asked whether the PR was on the "origin" repo. It is on upstream (local `origin` is the fork); the assistant offered to move it to the fork if that was intended. No reply.
- Triage rated #9 `risk:full`, flagging the isolate effect and the window-level click guard for careful reading.

## Notes
- kdev3 is plain HTTP, so Copy uses the fallback path; clipboard contents weren't verified in production.
- The regression script's "View options sheet didn't open" was a false alarm: it tested a property that is always empty for fixed-position elements.
- On phones, `.shell-panel`'s `max-height: 70vh` clipped the full-height sheet; `panel.css` overrides it.
