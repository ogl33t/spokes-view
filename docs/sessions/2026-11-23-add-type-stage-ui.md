---
date: 2026-11-23
start: 2026-11-23T17:25:18.156Z
end: 2026-11-23T20:43:43.900Z
session: 050273d4-a0a2-4aa5-a42c-48d0fed5ff47
title: "add-type-stage-ui"
prompts: 11
commits: [8144572, 74639ee]
---

# add-type-stage-ui

## Asked for
Implement the approved SPOKE-203 plan to show Spokes 0.4.0 `type` and `stage` in spokes-view. Brandon then asked for the new release to be pinned, and for both values to be filled in on existing spokes.

## What shipped
- Plan committed as `docs/plans/type-and-stage.md` (8144572), later marked Done.
- Version 0.5.0, merged through PR #4 (74639ee):
  - Type and stage badges on Backlog rows, Kanban cards and node details.
  - Type and Stage filters in Backlog.
  - Kanban "Group by" status or stage, with a "No stage" column and `&group=stage` in the URL.
- Front-end and Rust checks passed (59 front-end tests). Badges, the Type filter and the stage board were also checked in headless Chromium against live kdev3 data.
- Deployed `sha-74639ee` to `kdev3/spokes` through `ogl33t/stacks` PR #7, and confirmed `http://kdev3:10060` was serving the new code.
- Backfilled live Spokes data (no commit): all 189 tasks now have a stage and 178 have a type. 187 were updated with no failures and re-verified; areas were left alone.

## Decisions
- Front end only, because the proxy passes bodies through unchanged. Missing or unknown values count as unset, for older or newer servers.
- Editing type/stage (SPOKE-207) was cut because spokes-view has no write path; it moved under Phase 2 (SPOKE-111).
- Radial graph labels stayed unchanged.
- The Backlog empty message became "Nothing here matches the current filters.", since a filter may have no text.
- Triage rated PR #4 light risk; its three flagged spots were judged to be planned behaviour.
- Backfilled stage came from status, `Stage:` lines in notes and partial progress; open tasks without a line got `backlog`. Types were judgement calls, mostly from titles. The 11 "Batch N" nodes got none.

## Open threads
- Brandon may want to correct backfilled types, especially executive-coach items.
- New nodes will still start blank until bk-flow sets the fields (SPOKE-201).
- The Cloudflare Access client secret from `~/.claude.json` was printed into the session's tool output; rotating it was suggested.
- The `v0.5.0` git tag was not pushed (blocked by the permission check), so there is no `:0.5.0` image tag.
- Dark-mode chip colours and the 9-column board at phone width were untested.

## Notes
- The `main` release run already publishes `sha-<7>`, so pinning needs no git tag.
- `/api/tree` caps `depth` at 10.
- `http://kdev3:10050/mcp` accepts direct MCP calls on the LAN, which made the bulk update possible.
- The backfill list is `backfill.json` in the session scratchpad under `/private/tmp`, so it may not persist.
