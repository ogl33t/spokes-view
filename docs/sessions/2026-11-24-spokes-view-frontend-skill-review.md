---
date: 2026-11-24
start: 2026-11-24T22:11:22.975Z
end: 2026-11-24T22:41:56.393Z
session: 8092c8a8-df73-426c-854d-3ed20aff3bb5
title: "Spokes-view frontend skill review"
prompts: 3
commits: []
---

# Spokes-view frontend skill review

## Asked for
Brandon asked, via `/gsd`, to run the frontend-design skill against spokes-view "to make sure we're creating something that's visually pleasing and easy to use."

## What shipped
Nothing shipped and there were no commits. The session produced:
- SPOKE-258, "Design and usability pass on spokes-view (frontend-design skill)", under SPOKE-109, with stage and notes updated after Brandon confirmed the playback.
- Screenshots of the current app against the live Home tree on kdev3, including the tree, details panel, Kanban, Backlog, light mode and a phone width.
- A written plan with the design brief at `~/.claude/plans/eventual-growing-parnas-of-8092c8a8-df73-426c-854d-3ed20aff3bb5.md`, submitted for approval.

## Decisions
- Brandon kept Tokyo Night as the dark theme and was open to a new identity for everything else: typefaces and type scale, spacing, controls, Kanban and Backlog layout, a signature element in the tree, and a new light theme designed as its own palette. Dark hex values stay unchanged, and any new dark tokens come from Tokyo Night's palette.
- Scope covered every screen, including the phone layout and the loading, empty and error states.
- Excluded: search, editing, auth, backend or API changes, and layout algorithm changes beyond fixing label collisions.
- Fonts were to be self-hosted in `web/public` and embedded in the binary, since the image ships as one file and runs on a LAN.
- The brief was to avoid a decorative display serif, which would clash with a code-editor palette.
- Accessibility floor stayed: 4.5:1 text contrast, visible keyboard focus and reduced motion.

## Open threads
- The plan was awaiting Brandon's approval (gate 2) when the transcript ended. Nothing was built.
- Problems to fix:
  - Tree labels overlap, and fit-to-view clips outer labels.
  - The header lacks hierarchy and wraps on Backlog at 1440px.
  - Native dropdowns look off.
  - The phone tree is cramped and unreadable.
  - Light-mode priority rings are too heavy.
  - Kanban wastes space.
  - Details panel actions wrap.
- After a build: PR, merge, release run, pin `sha-<7>` in `ogl33t/stacks` (`kdev3/spokes`), and Brandon checks it on their iPhone.

## Notes
- To view real data locally: `SPOKES_VIEW_SERVERS="Home=http://kdev3:10050" SPOKES_VIEW_BIND=127.0.0.1:8799 ./target/debug/spokes-view`, after building `web` and running `cargo build`.
- Screenshots were scripted with `playwright-core` and the cached Chromium in `~/Library/Caches/ms-playwright`.
- The server already serves the font MIME type, so self-hosted fonts need no change there.
- `web/src/palette.test.ts` reads `styles.css` and lists the stage names, so check it when changing palettes.
