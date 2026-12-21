# SPOKE-1246: mobile backlog rows — direction B, fixed gutter with depth ticks

Canvas: https://claude.ai/artifact/4UDdNTupeeYcFYrTFXhu3r (private; three directions A, B, C).
Picked: **B** (Brandon, 2026-12-21). File: `B-gutter.dc.html` — the backlog list at 390px with real Ace It rows.

Why B: every title starts at the same x whatever its depth, so deep rows get the full width;
depth stays visible as ticks in a fixed gutter instead of costing indent.

## The row (phone, `max-width: 760px` only; desktop keeps today's one-line row)

- **Gutter**, 22px fixed, left: one 3px tick per depth level, 2px apart, radius 2px.
  Ancestor ticks are `--rim`; the row's own (last) tick is `--t-epic` for an epic, else the
  status colour (`--open`, `--done`, …). This replaces the 3px status `border-left` and the
  indent guide lines.
- **Line 1**: status dot (or progress ring for a branch) + title, wrapping freely, 15px / 20px
  line height, 500 weight (700 for an epic).
- **Line 2**: `SPOKE-N` in `--font-mono` 11px `--muted`, then type chip, refinement chip,
  priority chip, branch progress `done/total`, due date and markers, wrapping with 6px gap.
  The twisty (▾/▸) sits at the end of this line, right-aligned.
- Row padding 9px 12px 9px 6px; 8px between gutter and content; 5px between the two lines;
  1px `--line` bottom border. Epic rows keep their `--t-epic` 12% tint.
- Colours and fonts are the app's existing tokens in `web/src/styles.css` (Atkinson Hyperlegible
  Next, Martian Mono); the mock shows the dark palette, the light palette applies the same way.
