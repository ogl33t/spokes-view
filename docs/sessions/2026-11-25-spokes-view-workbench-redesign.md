---
date: 2026-11-25
start: 2026-11-25T00:18:56.093Z
end: 2026-11-30T16:42:09.429Z
session: 903a2eb6-5d85-4784-b62a-3df23b2039e0
title: "spokes-view-workbench-redesign"
prompts: 26
commits: [e7a1629, 079c4fa, e12e50a, c58b7aa, 74fec0d, 3666366, b38ead1, 9253f36, 94e5b6a, 4e89ee3, 353462f, 0fdedf1, f0cb824, 2b1dc59, f86d32b, 2928c25, b04cfc0, 09bc0e3, dc88d4e, 56baef2, 9529580, 511678b, b8470b1, 0214d2f, 5b2ac94, 6722c88, 06ee44e, 9379fee, c790c24, 7b1add2, 1409218, 86f42c3, be54bba]
---

# spokes-view-workbench-redesign

## Asked for
Brandon wanted the plan "spokes-view: direction A (Workbench)" (`docs/plans/workbench.md`, SPOKE-258) implemented on `design-pass`, then merged and deployed. Later they asked to pull in upstream changes to the forks, starting with `spokes`.

## What shipped
- Area colours, "Only what's next" filter, saved view preferences (e12e50a)
- Ringless tree with area pills, progress rings and status dots (3666366)
- Docked details panel (c58b7aa); shell with sidebar, phone drawer/sheet/tab bar and find/jump (74fec0d)
- Tree, Backlog and Kanban moved onto the shell (94e5b6a, b38ead1, 9253f36)
- Deep "next" loading (353462f), panel and phone-fit fixes (0fdedf1, f0cb824), old header and modal removed (2b1dc59), README (4e89ee3)
- PR #6 merged and deployed to kdev3:10060 as `sha-f86d32b` (stacks f1eb927); Brandon's iPhone check passed and the plan was closed (be54bba)
- Added SPOKE-388 (spokes merge) and SPOKE-389 (spokes-view merge); wrote a SPOKE-388 plan (uncommitted, in `~/.claude/plans/`)

## Decisions
- "Only what's next" loads the tree to depth 10 (Brandon's choice), because next steps sat below the initial depth 3.
- Version stayed 0.7.0.
- Spokes merge: Brandon chose upstream's model (`refinement` for readiness, status for execution) over keeping our `stage` field.
- Mapping: idea, brainstormed, understood and planned carry over; backlog → idea; in_progress and in_review → ready; done → none. Open in_progress/in_review nodes also get status `in_progress`.
- A migration built into the server will bridge our schema v4, tested on a copy of the production database. Upstream's code wins overlaps.
- spokes-view gets a small patch reading either field, deployed before spokes.

## Open threads
- SPOKE-388 plan awaits approval.
- SPOKE-389 direction undecided: keep Workbench and port features, adopt upstream's mobile-first design, or hand-merge.
- Workbench: longest phone labels still clip slightly; "Only what's next" is untested at the node cap.

## Notes
- Running upstream spokes unbridged on our database would skip its `source` column and fail on a duplicate `work_type`.
- After the upgrade, the 0.4.0 image refuses the database. Rollback means `spokes restore` from a pre-deploy backup, losing later writes.
- Upstream refuses the `stage` argument, so callers such as `/idea` must switch to `refinement`.
- Upstream spokes-view independently redesigned the same screens (24 conflicting files).
