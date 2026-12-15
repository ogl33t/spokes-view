---
date: 2026-11-24
start: 2026-11-24T22:42:10.833Z
end: 2026-11-24T23:41:32.124Z
session: 0a49cddd-6ea1-4567-9d17-7da07f939151
title: "spokes-view-design-pass"
prompts: 19
commits: [6388424, d255da0, 6cf40dd, abd190c, ecbd945, 09060b2, 5fc6505, 1ac3b33, 46121b8, 61162cd]
---

# spokes-view-design-pass

## Asked for
Brandon wanted the approved `docs/plans/design-pass.md` plan (SPOKE-258) built: a design and usability pass on spokes-view that kept Tokyo Night as the dark palette. After seeing the result, they said the interface had hardly changed and disliked the numbered tree rings, so the session turned to a redesign.

## What shipped
Version 0.7.0 is on branch `design-pass`, in [PR #6](https://github.com/ogl33t/spokes-view/pull/6). It is **not merged or deployed**.
- Plan committed to main (6388424).
- `styles.css` split by area (d255da0).
- Self-hosted Atkinson Hyperlegible Next and Martian Mono, design tokens, Overcast light theme, new controls and chips (6cf40dd).
- Shared `AppBar` with hub mark, view switch and phone header (abd190c).
- Restyled details panel, legend, menu, modal and phone sheet (ecbd945).
- Kanban columns (09060b2) and Backlog toolbar, rows and "Clear filter" (5fc6505).
- Tree hub and depth rims, label-collision hiding, new fit (1ac3b33).
- Critique fixes, README, version bump (46121b8); "What shipped" notes (61162cd).

After the rejection: [mockups](https://claude.ai/artifact/B9hi4g1sn4sPfFpXcXBzRP) of three tree directions, then Backlog, Kanban and iPhone versions of direction A, and a new implementation plan (uncommitted, in `~/.claude/plans/`).

## Decisions
- Tree fit: Brandon chose shorter leaf labels (18 characters below 1×) over hiding them or letting long ones clip; area labels always show.
- Brandon picked direction A (Workbench): left sidebar, full-bleed wheel, docked details panel. No rings at all. Tokyo Night stays.
- All four new features are in scope: find/jump, area filters with per-area colours, "Only what's next", richer details panel.
- Build on `design-pass` and update PR #6, keeping fonts, tokens, light theme, fit work and tests; replace header and rings.
- Find searches loaded titles only (SPOKE-N always jumps), because server search (SPOKE-257) doesn't exist.
- iPhone follows the mockup: only areas and projects labelled at first fit, reversing the earlier leaf-label choice there.
- Light colours were darkened to 4.5:1 contrast, per the brief.

## Open threads
- The new direction A plan awaits Brandon's approval.
- PR #6 triaged risk:full, mostly for size.
- Untested on a real iPhone or with pan/zoom at 2,500 nodes.
- Header tab order doesn't match visual order on desktop; the refresh caption is hidden from phone screen readers.
- On the phone tree, six Home labels still overflow the sides.

## Notes
- The first plan passed its own checks but kept layout and tree drawing, so it read as the same app.
- An approved plan may not have been copied into `docs/plans/`; check before `/build`.
- For visual no-change checks, screenshot main and branch back to back on the same data.
- Martian Mono's Fontsource `wdth.css` carries both weight and width axes.
