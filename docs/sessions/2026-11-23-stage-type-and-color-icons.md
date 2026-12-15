---
date: 2026-11-23
start: 2026-11-23T20:45:39.220Z
end: 2026-11-23T20:56:47.451Z
session: e4bf0db3-9cc2-41da-8074-9bb11b9b5aec
title: "Stage type and color icons"
prompts: 2
commits: []
---

# Stage type and color icons

## Asked for
Through `/gsd`, Brandon asked to "create icons for the types and colors for stages to make things easy to follow in the frontend" of spokes-view.

## What shipped
Nothing shipped; this was understanding and planning only, with no commits.
- Created SPOKE-209 under spokes-view (SPOKE-109), building on SPOKE-203 (type and stage badges).
- Brandon approved the Stage 1 playback ("yes, this looks good").
- Wrote the plan to `~/.claude/plans/nifty-sleeping-glacier-of-e4bf0db3-9cc2-41da-8074-9bb11b9b5aec.md` and submitted it for approval. No approval appears in the session.

## Decisions
These were proposed in the playback Brandon approved:
- **Icons:** hand-made inline SVG using `currentColor`, with no new dependency. Type chips keep their word and tooltip, because icons alone are hard to learn and screen readers need the text.
- **Stage colours:** `--stage-*` variables for dark and light themes, ramping in workflow order from cool grey/blue through teal and violet to amber, orange and green, with contrast of at least 4.5:1.
- **Overlap with status colours:** `in_progress` and `done` deliberately match their status colours. Shape tells them apart (status dot, filled stage pill), while type chips stay outlined.
- **Coverage:** Backlog rows, Kanban cards, details panel and modal, stage-grouped Kanban column headers, and new Type and Stage sections in the Legend.
- **Scope cuts:** no icons or stage colours on the radial graph, no changes to type or status colours, and no setting type or stage from the UI (SPOKE-207).
- **Delivery:** ends at merge to `main` with a bump to 0.6.0, with no release tag or `ogl33t/stacks` pin.

## Open threads
- Plan awaits Brandon's approval before `/build`.
- Brandon still needs to judge the icons and colours by eye from dark and light screenshots.
- Whether the radial tree graph should show them was left to Brandon; the playback excluded it and their reply did not address it separately.
- The proposed orange for `in_review` sits against Brandon's global no-orange preference for UI, which the playback did not raise.

## Notes
- Almost no live nodes had a type or stage set, so visual checks will lean on test fixtures.
- In the light theme, `idea` at `#5c6480` failed contrast on its tinted fill (4.40); `#545b76` passed (4.99).
