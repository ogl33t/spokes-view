---
date: 2026-12-11
start: 2026-12-11T16:27:09.526Z
end: 2026-12-11T17:03:56.055Z
session: d4dec0e7-a3d2-4bcd-b503-470fc8a355d8
title: "SPOKE-871 slice of SPOKE-869"
prompts: 4
commits: [17d71c8, 21ed83c, c9cb937]
---

# SPOKE-871 slice of SPOKE-869

## Asked for
An unattended run building SPOKE-871, the second slice of SPOKE-869 (notes reader) in spokes-view: render notes as Markdown in the reader and the side panel, taken through to tested, reviewed, merged, live and recorded.

## What shipped
- Markdown rendering for notes in the reader and detail panel (headings, lists, task lists, tables, links, code), using `react-markdown` + `remark-gfm`, with new `Markdown.tsx` and `remarkNotes.ts`. Raw HTML shows as text (17d71c8).
- Panel tables keep whole words and scroll; list items lost the extra paragraph gap (21ed83c).
- Review fixes: links within a note (`#` anchors, footnotes) render as plain text, and a lone CR breaks the line (c9cb937).
- PR #15 merged and deployed to http://kdev3:10060 as `sha-c9cb937`. The full check (345 web tests plus Rust tests) and CI passed, and rendering was verified in a headless browser locally and live.
- SPOKE-871 marked done.

## Decisions
- Single line breaks are kept, so `Decision:` and `Evidence:` lines don't run together.
- Images render as links instead of loading.
- `#` links and footnote numbers are plain text, because with `target="_blank"` they opened a second copy of the app.
- A single tilde is not strikethrough, since in notes it usually means a home directory.
- Browser checks injected test notes into the page, leaving the real Spokes tree unchanged.

## Open threads
- A second stacks commit (`20ba862`, correcting the version comment on the image line) had a failed `arcane-sync` run (48830731149). The log was never read because of GitHub's rate limit. The real deploy synced and the app was healthy afterwards.
- SPOKE-869 is still open, although both slices are done.

## Notes
- `gh run list` and `gh run view` kept returning 403 rate-limit errors even when `gh api rate_limit` showed quota available. A GraphQL query for `checkSuites` still worked for build status.
- The review subagent overwrote the browser-check script in the shared scratch folder, which had to be rewritten as `verify871.mjs`.
- Evidence is in `.git/run-epic/SPOKE-869/evidence/SPOKE-871/`.
