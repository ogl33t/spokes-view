import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { depthTicks, type Row } from "./backlog";
import { BacklogRow } from "./BacklogRow";
import type { ViewNode } from "./types";

const base: ViewNode = {
  id: 961,
  parent: 960,
  kind: "task",
  ordered: false,
  title: "Judge on the phone when kdev2 is unavailable",
  status: "open",
  type: "feature",
  refinement: "ready",
  priority: 2,
  effective_priority: 2,
  focus: null,
  due: null,
  defer_until: null,
  deferred: false,
  claimed_by: null,
  claim_expires: null,
  stalled: false,
  waiting_on: null,
  answered: false,
  repeat: null,
  has_notes: false,
  unplanned: false,
  is_step: false,
  is_next: false,
  progress: null,
  created_at: "2026-12-17T00:00:00Z",
  updated_at: "2026-12-17T00:00:00Z",
  touched_at: "2026-12-17T00:00:00Z",
  child_count: 0,
  descendant_count: 0,
  closed_child_count: 0,
  children_loaded: true,
};

function render(depth: number, over: Partial<ViewNode> = {}, canToggle = false): string {
  const row: Row = { node: { ...base, ...over }, depth, ancestors: [], hasRows: canToggle };
  return renderToStaticMarkup(
    createElement(BacklogRow, {
      row,
      today: "2026-12-21",
      open: true,
      canToggle,
      selected: false,
      kids: [],
      onToggle: () => undefined,
      onOpen: () => undefined,
      onMenu: () => undefined,
    }),
  );
}

const count = (html: string, needle: string): number => html.split(needle).length - 1;

describe("depthTicks", () => {
  it("gives a depth-N row N+1 ticks up to five levels", () => {
    expect([0, 1, 2, 3, 4].map((d) => depthTicks(d))).toEqual([
      { ticks: 1, label: null },
      { ticks: 2, label: null },
      { ticks: 3, label: null },
      { ticks: 4, label: null },
      { ticks: 5, label: null },
    ]);
  });

  it("draws four ticks and labels the level count past five levels", () => {
    expect(depthTicks(5)).toEqual({ ticks: 4, label: 6 });
    expect(depthTicks(11)).toEqual({ ticks: 4, label: 12 });
  });
});

describe("BacklogRow", () => {
  it("draws one gutter tick per level, the row's own last", () => {
    const html = render(4);
    expect(count(html, 'class="tick"')).toBe(4);
    expect(count(html, 'class="tick own"')).toBe(1);
    expect(html).toContain('data-depth="4"');
  });

  it("labels the level of a row too deep for its ticks", () => {
    const html = render(7);
    expect(count(html, 'class="tick"') + count(html, 'class="tick own"')).toBe(4);
    expect(html).toContain('<span class="row-depth">8</span>');
  });

  it("puts the status and whole title on line 1 and SPOKE-N with the chips on line 2", () => {
    const html = render(0);
    const head = html.slice(html.indexOf('class="row-head"'), html.indexOf('class="row-meta"'));
    expect(head).toContain("status-dot");
    expect(head).toContain(`<span class="row-title">${base.title}</span>`);
    const meta = html.slice(html.indexOf('class="row-meta"'));
    expect(meta).toContain('<span class="mono row-id">SPOKE-961</span>');
    expect(meta).toContain("P2");
  });

  it("indents through the --depth variable, not an inline padding the phone cannot undo", () => {
    const html = render(3);
    expect(html).toContain("--depth:3");
    expect(html).not.toContain("padding-left");
  });

  it("marks a branch so line 2 leaves room for its twisty", () => {
    expect(render(1, {}, true)).toMatch(/class="row [^"]*has-kids/);
    expect(render(1, {}, true)).toContain('aria-expanded="true"');
    expect(render(1)).not.toContain("has-kids");
  });
});
