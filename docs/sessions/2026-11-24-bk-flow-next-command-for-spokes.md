---
date: 2026-11-24
start: 2026-11-24T21:54:08.783Z
end: 2026-11-24T22:10:57.198Z
session: 1e59e730-36b1-4b1a-8dea-f97af05b8d57
title: "/bk-flow:next command for Spokes"
prompts: 6
commits: []
---

# /bk-flow:next command for Spokes

## Asked for
Brandon ran `/next`, then `/gsd SPOKE-110` (spokes-view Phase 1: search, filter, jump to node, deep links). Partway through, they moved the feature to the Spokes backend, asked for a node there, and questioned limiting the new filters to HTTP and whether search should page.

## What shipped
No code or commits. This was a scoping session, recorded in Spokes:
- Created SPOKE-257, "Search over the HTTP API (GET /api/search)", under SPOKE-5, with the endpoint design in its notes.
- Noted on SPOKE-110 that it now covers only spokes-view and is blocked until SPOKE-257 is released and running on kdev3.

## Decisions
- Search runs in Spokes, not the browser (Brandon's call). This replaced a first proposal to filter the `/tree` response client-side, which needed no Spokes change but had no aliases or typo tolerance.
- Spokes work got its own node, so SPOKE-110 keeps the view work.
- MCP `search` and `GET /api/search` both get status, priority, due and claimed filters, from one shared search core: the same question gets the same answer, and agents can use the filters. This reversed an HTTP-only proposal, and the cost is a slightly longer tool schema.
- Both page with `offset` and `limit`: MCP defaults to 10 (max 50), HTTP to 50 (max 200). Responses carry `total` and `offset`; HTTP also carries `rev`.
- Plain offsets, no cursors, which aren't worth it at this scale.
- Keyword searches still stop at the 500 best index matches (`MAX_CANDIDATES` in `store/search.rs`), flagged with `truncated`. Filter-only searches have no such cap.

## Open threads
- Next: `/gsd SPOKE-257` from `~/dev/spokes`. It is still at Idea stage.
- SPOKE-110 has not passed Gate 1. The proposed view design is unapproved: a graph search box, `/?server=<name>&node=<id>` deep links, and Status, Priority, Due and Claimed filters on the Backlog page, not the graph or Kanban.
- Spokes must be released (proposed 0.5.0) and its stacks pin bumped by hand before the view can use search on kdev3; the SPOKE-202 bump job isn't built.
- To confirm during the build: the Spokes `origin` now points at `ogl33t/spokes`.

## Notes
- Spokes' HTTP API has only `/tree` and `/nodes/{id}`, and `ViewNode` has no aliases.
- The live tree on kdev3 had 256 nodes including closed (144 without). A single `/tree` request truncates at 2000.
