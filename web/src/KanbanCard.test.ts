import { createElement, type MouseEvent, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Card } from "./kanban";
import { CardPath, KanbanCard } from "./KanbanCard";
import type { ViewNode } from "./types";

const node: ViewNode = {
  id: 30,
  parent: 20,
  kind: "task",
  ordered: false,
  title: "Fix the hinge",
  status: "open",
  priority: null,
  effective_priority: null,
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
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-02T10:00:00Z",
  touched_at: "2026-11-03T10:00:00Z",
  child_count: 0,
  descendant_count: 0,
  closed_child_count: 0,
  children_loaded: true,
};

const path = [
  { id: 10, title: "Home" },
  { id: 20, title: "Back door" },
];

function render(card: Card, selected = false): string {
  return renderToStaticMarkup(
    createElement(KanbanCard, {
      card,
      today: "2026-11-04",
      kids: [],
      selected,
      onOpen: () => undefined,
      onMenu: () => undefined,
    }),
  );
}

/** The deepest nesting of <button> elements in `html`: 1 means none sits inside another. */
function buttonDepth(html: string): number {
  let depth = 0;
  let deepest = 0;
  for (const tag of html.match(/<\/?button\b/g) ?? []) {
    depth += tag === "<button" ? 1 : -1;
    deepest = Math.max(deepest, depth);
  }
  return deepest;
}

/** The click handlers of CardPath's crumb buttons, outermost ancestor first. */
function crumbClicks(onOpen: (id: number) => void): ((e: MouseEvent) => void)[] {
  const found: ((e: MouseEvent) => void)[] = [];
  const walk = (el: ReactNode): void => {
    if (Array.isArray(el)) {
      el.forEach(walk);
      return;
    }
    if (typeof el !== "object" || el === null || !("props" in el)) return;
    const { type, props } = el as ReactElement<{
      children?: ReactNode;
      onClick?: (e: MouseEvent) => void;
    }>;
    if (type === "button" && props.onClick) found.push(props.onClick);
    walk(props.children);
  };
  walk(CardPath({ path, onOpen }));
  return found;
}

describe("KanbanCard", () => {
  it("gives each ancestor its own button beside the card's button, never inside it", () => {
    const html = render({ node, path });

    expect(html.match(/<button\b/g)).toHaveLength(3);
    expect(buttonDepth(html)).toBe(1);
    expect(html).toMatch(/<button[^>]*class="card-crumb"[^>]*>Home<\/button>/);
    expect(html).toMatch(/<button[^>]*class="card-crumb"[^>]*>Back door<\/button>/);
  });

  it("keeps the card itself reachable as a button holding its title", () => {
    const html = render({ node, path: [] });

    expect(html).toMatch(/<button[^>]*class="card-open"[^>]*><span class="card-title">Fix the/);
    expect(html).not.toContain("card-path");
  });

  it("marks the card's button as current while its details are open", () => {
    expect(render({ node, path }, true)).toMatch(/class="card-open" aria-current="true"/);
    expect(render({ node, path })).not.toContain("aria-current");
  });

  it("opens the clicked ancestor and stops the click from also opening the card", () => {
    const onOpen = vi.fn();
    const stopPropagation = vi.fn();
    const clicks = crumbClicks(onOpen);

    clicks[1]?.({ stopPropagation } as unknown as MouseEvent);

    expect(onOpen.mock.calls).toEqual([[20]]);
    expect(stopPropagation).toHaveBeenCalledOnce();
  });
});
