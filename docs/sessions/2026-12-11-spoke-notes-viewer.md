---
date: 2026-12-11
start: 2026-12-11T16:02:28.643Z
end: 2026-12-11T17:07:18.011Z
session: c9c7b0a5-85ae-4b33-a6c5-db9a84413c5d
title: "Spoke notes viewer"
prompts: 7
commits: [efd9a67, 1ad1594, 17d71c8, 21ed83c, c9cb937]
---

# Spoke notes viewer

## Asked for
Brandon wanted a better way to view the notes on a spoke in spokes-view, because they were shown in too small an area. They went through `/grill` to spec it (SPOKE-869, slices SPOKE-870 and SPOKE-871), then ran `/go SPOKE-869`.

## What shipped
- Notes reader overlay: an **Expand** button on the side panel's Notes heading (graph, backlog and kanban views) opens a large reader, full screen on a phone, kept in the URL as `?notes=<id>`. The panel's notes height limit was removed (efd9a67).
- Reader fixes: a dragged selection keeps it open, focus returns in every browser, and it closes once (1ad1594).
- Notes render as Markdown in both the reader and the side panel (17d71c8).
- Panel tables keep whole words and scroll; list items lost the paragraph gap (21ed83c).
- Links within a note became plain text, and a lone CR breaks the line (c9cb937).
- PRs #14 and #15 merged and deployed as v0.21.0 (`sha-c9cb937`) at http://kdev3:10060, checked in a headless browser on the live site. SPOKE-869 closed.

## Decisions
Chosen by Brandon:
- A large overlay rather than a wider panel, with formatted Markdown and the reader state in the URL, so reload reopens it and Back closes it.

Made for Brandon:
- `react-markdown` with `remark-gfm` rather than `marked` plus an HTML cleaner: no sanitizer to maintain.
- HTML in notes shows as text, so prose like `<id>` keeps its words; Markdown images show as links, so opening a note loads nothing from other sites.
- Single line breaks are preserved so `Decision:` lines don't run together. Strikethrough needs `~~`, since a single `~` usually means a home folder.
- External links open in a new tab.
- Source stays plain text, as Brandon's exact words. In the panel it keeps the 22rem limit because the spec named only notes.
- Keys pressed in the reader don't reach the view behind it.
- No reader in the tracked view, which has no side panel.
- Out of scope: editing notes, a resizable panel, dark theme.

## Open threads
- A node with children now shows both "Expand" (notes) and "Expand (N beneath)" (tree); Brandon may want different wording.
- Any new page-wide shortcut will also be blocked while the reader is open.
- The JS bundle is 527 kB (162 kB compressed) and the build warns; split out the Markdown code if it grows.
- A comment-only commit's sync run in the stacks repo failed, cause unread because of GitHub's rate limit; the real deploy synced fine: https://github.com/ogl33t/stacks/actions/runs/48830731149

## Notes
- After opening a reader link fresh, Back goes to the previous page and the view loses its selection.
