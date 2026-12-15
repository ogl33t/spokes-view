---
date: 2026-12-11
start: 2026-12-11T14:59:03.275Z
end: 2026-12-11T15:09:17.202Z
session: 3c5231ba-9b4d-4800-8bfc-dbf93381b092
title: "SPOKE-868 slice for SPOKE-862"
prompts: 1
commits: [b31ec71]
---

# SPOKE-868 slice for SPOKE-862

## Asked for
Brandon asked for slice 2 of SPOKE-862 in spokes-view, run unattended: take SPOKE-868 (ancestors in a kanban card's path open that ancestor's details) from its parked state to merged, live and recorded.

## What shipped
- Kanban card path crumbs: each ancestor is now its own button that opens it in the docked details panel without opening the card. The rest of the card still opens the card (PR 13, merged).
- `main` merged into `feat/card-path-crumbs`, the `docs/reference.md` conflict resolved and version set to 0.19.0 (b31ec71).
- Deployed to `kdev3:10060` as `sha-b31ec71` through a stacks commit, `spokes: deploy sha-b31ec71` (in `ogl33t/stacks`; hash not listed).
- Verified: the full check passed (318 web tests), and 10 browser checks passed locally and again on the live board.
- SPOKE-868 marked done, with notes, review record, result file and project memory updated.

## Decisions
- No second independent review, because the `web/` changes matched line for line what the earlier review had covered (it found no correctness bugs).
- SPOKE-862 was left open although both slices are done, since this session covered only SPOKE-868.

## Open threads
- SPOKE-862 still needs closing.
- Phone tap and long-press passed before the merge of `main` but were not rechecked on the live URL.
- Behaviour Brandon may want to change:
  - Long card paths now shorten each long ancestor title instead of cutting off the end, so every ancestor stays clickable.
  - A crumb opens the details panel only; the board does not scroll to that ancestor's card.
  - Right-clicking a crumb opens the card's menu, not the ancestor's.

## Notes
- PR 13 had been parked because `ci` failed on dependency review (403). It passed once the dependency graph was turned on.
