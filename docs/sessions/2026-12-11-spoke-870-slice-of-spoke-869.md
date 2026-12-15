---
date: 2026-12-11
start: 2026-12-11T16:07:47.780Z
end: 2026-12-11T16:27:01.272Z
session: e56f17c5-c8ac-49c4-b93b-e645b7a5e9c9
title: "SPOKE-870 slice of SPOKE-869"
prompts: 2
commits: [efd9a67, 1ad1594]
---

# SPOKE-870 slice of SPOKE-869

## Asked for
An unattended run of slice 1 of the SPOKE-869 spec, SPOKE-870 only: a notes reader overlay in spokes-view, opened from the detail panel and kept in the URL, taken through to merged, live and recorded.

## What shipped
- Notes reader overlay (`NotesReader.tsx`, `readerHistory.ts`): an **Expand** control on the panel's Notes heading, shown only when there are notes, in the graph, backlog and kanban views. It shows the title, Source and Notes as plain text and fills the screen on phones. State lives in `notes=<id>` (efd9a67).
- Panel notes lost their 22rem height cap (efd9a67).
- Review fixes: dragging a text selection onto the backdrop no longer closes the reader, focus returns to Expand in Safari and Firefox, and a fast double close goes Back only once (1ad1594).
- Version 0.20.0; PR #14 fast-forwarded to main and deployed to kdev3 as `sha-1ad1594`. The full check and CI passed (333 tests). Browser checks against the live URL covered the acceptance points.

## Decisions
- Opening the reader pushes a history entry, so closing it and pressing Back do the same thing.
- The reader fetches its own node, so a reload or shared link works with no panel open.
- The reader grows with its content to nearly full height and scrolls as a whole.
- Source in the side panel kept its 22rem cap, because the spec only named notes.

## Open threads
- After a reload with the reader open, closing it reloads the page underneath and loses panel and tree state.
- The "Expand" label sits near the branch's "Expand (N beneath)" button; Brandon may want to check that it reads clearly.
- SPOKE-871 (Markdown rendering) is unblocked.
- Rollback: set `sha-b31ec71` in `kdev3/spokes/compose.yaml` in the stacks repo.
- Screenshots and `live.log` are in `.git/run-epic/SPOKE-869/evidence/SPOKE-870/`; the review file is marked `light`.

## Notes
- macOS's case-insensitive filesystem made `notesReader.ts` collide with `NotesReader.tsx`, hence the name `readerHistory.ts`.
- The front-end is embedded from `web/dist` with `rust_embed`; debug builds read it from disk, so `npm run build` is enough without recompiling.
- Replay starts at step 0, so testing that keys are blocked needs a control such as End outside the reader; ArrowLeft proves nothing.
