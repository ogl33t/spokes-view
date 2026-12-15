---
date: 2026-12-11
start: 2026-12-11T03:09:02.708Z
end: 2026-12-11T03:17:05.445Z
session: e1845fb7-28dd-4e7c-b6f2-db58ed818cfe
title: "SPOKE-868 slice of SPOKE-862"
prompts: 3
commits: [860bdf3]
---

# SPOKE-868 slice of SPOKE-862

## Asked for
Brandon launched an unattended run for slice 2 of SPOKE-862 (clickable breadcrumbs in the backlog and kanban views): take SPOKE-868 only, so each ancestor in a kanban card's path opens that ancestor's details, through to merged, live and recorded.

## What shipped
Nothing merged or deployed. [PR 13](https://github.com/ogl33t/spokes-view/pull/13), branch `feat/card-path-crumbs`, is open and parked:
- Each path ancestor on a card is its own button that opens it in the docked details panel; clicking elsewhere still opens the card (860bdf3).
- `KanbanCard` moved into `web/src/KanbanCard.tsx` with tests (860bdf3).
- Local evidence: full repo check passed (315 web tests), the Docker image built, 20 real-app mouse, keyboard and touch checks passed, and an independent review found no correctness bugs. Screenshots are in `.git/run-epic/SPOKE-862/evidence/`.

## Decisions
- The card became a container with a `.card-open` button around title and meta, so no button nests inside another.
- Long paths now keep short ancestor names whole and ellipsize the long ones, instead of cutting off the end, so no ancestor becomes unclickable.
- The reviewer's two minor points (a very deep path scrolls sideways on a phone; a padding click no longer takes focus) were judged not worth changing.
- Did not merge over the red check; asked Brandon on SPOKE-868.

## Open threads
- `ci` is red on PR 13, as on PR 12 (SPOKE-867): dependency review returns 403 because the fork has no dependency graph, so CI ran no lint, tests or image build. One answer covers both:
  - A (recommended): Brandon enables Dependency graph on `ogl33t/spokes-view`, under Advanced Security.
  - B: Brandon approves changing `ci.yml` to skip that step on forks.
  - C: Brandon approves merging both with the check red.
- PRs 12 and 13 conflict in `docs/reference.md` and both bump to 0.18.0; whichever merges second needs `main` merged in and a bump to 0.19.0.
- Deploy and live smoke test still to do after merge.

## Notes
- Building the Docker image locally covers the step CI never reaches while dependency review fails.
- The run recorded `BLOCKED` in `.git/run-epic/SPOKE-862/results/SPOKE-868.txt` and updated the `spokes-view-repo-quirks` memory.
