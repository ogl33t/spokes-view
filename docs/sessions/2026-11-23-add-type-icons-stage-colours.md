---
date: 2026-11-23
start: 2026-11-23T21:00:16.081Z
end: 2026-11-24T21:53:35.974Z
session: 037dbea1-7e62-462f-a7c1-fb610799c653
title: "add-type-icons-stage-colours"
prompts: 23
commits: [56460c8, 54dbd84, 36c9c9a, 88b641e, f364045, edc4965, f0d4a95, 584f860, 040f241, 2d5cbab, a9722b4]
---

# add-type-icons-stage-colours

## Asked for
Brandon asked to implement the SPOKE-209 plan, "Type icons and stage colours in the spokes-view UI" (`docs/plans/type-icons-stage-colours.md`). During review they added a larger font, a "Close others" menu item, better zoom balance, a maximum sibling spread and area squares always square to their spoke. They then asked to merge, set types in Spokes, deploy, and open PRs to the original repos for the fork's `spokes` and `spokes-view` changes.

## What shipped
- Type icons (`TypeIcon.tsx`), per-stage colours with a contrast test (`palette.test.ts`), Kanban stage dots, Legend Type and Stage sections, version 0.6.0 (54dbd84).
- Base font raised from 15px to 16px (36c9c9a).
- "Close others" in the radial tree's right-click menu, `closeOthers` in `treeStore.ts` (88b641e).
- `zoomScale.ts` so glyphs and labels grow together past 1×; `maxSpread: 66` in `layout.ts`; area squares and alert dots rotated to their spoke (f364045).
- Plan marked Done (edc4965); PR #5 merged.
- `sha-edc4965` pinned in `ogl33t/stacks` (60605c6) and confirmed live on kdev3.
- Types set on the Batch nodes and stages on finished steps in Spokes.
- Upstream PRs opened: brandonnorsworthy/spokes#6 (type and stage fields) and brandonnorsworthy/spokes-view#8 (all fork features, rebased over upstream replay and search).

## Decisions
- "Close others" leaves a collapsed picked node collapsed; Brandon approved the merge without changing it.
- The spread cap was reworked to a branch's "comfortable width" (66 units per leaf, summed), because the first version packed the overview into unlabelled clumps.
- Zoom growth is `k^0.4` past 1×; zoomed-out behaviour was left unchanged.
- The stacks pin went straight to main with only the image line changed, per that repo's new rule (ebbb94a). The stack README still says v0.5.0.
- Upstream search jump now uses the fork's animated click-to-focus, since the old centring would be wrong on a rotated tree. The replay graph got no right-click menu.
- The upstream `/api/search` endpoint ignores the new type and stage filters.

## Open threads
- spokes-view#8 supersedes the still-open #6, which Brandon may want to close.
- Final upstream version number is left to the maintainer.
- No `v0.6.0` tag was added.
- No real node had type bug, chore or idea, so those icons were seen only in the Legend and preview.

## Notes
- Upstream branches: `upstream/type-and-stage` (spokes) and `upstream/type-stage-icons` (spokes-view); fork-only README commits were left out. All checks passed on both, including 106 front-end tests.
- The live redeploy took about 315s.
- `palette.test.ts` needs `/// <reference types="node" />` because `tsconfig.app.json` limits `types`.
- Headless right-click on graph nodes needed a dispatched `contextmenu` event.
