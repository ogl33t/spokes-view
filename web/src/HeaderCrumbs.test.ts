import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeaderCrumbs, type CrumbView } from "./HeaderCrumbs";

const path = [
  { id: 1, title: "To do" },
  { id: 5, title: "Spokes" },
];

const render = (to: CrumbView) =>
  renderToStaticMarkup(
    createElement(HeaderCrumbs, { server: "home lab", path, current: "spokes-view", to }),
  );

/** The query of each link, in order. */
const links = (html: string) =>
  [...html.matchAll(/href="\/\?([^"]*)"/g)].map((m) =>
    Object.fromEntries(new URLSearchParams((m[1] ?? "").replaceAll("&amp;", "&"))),
  );

describe("HeaderCrumbs", () => {
  it("roots the backlog at each ancestor, keeping shown, next-only and the filter", () => {
    const kept = {
      server: "home lab",
      done: "1",
      dropped: "1",
      next: "1",
      q: "crumb",
      type: "feature",
      ref: "ready",
    };
    const html = render({
      view: "backlog",
      shown: { done: true, dropped: true },
      nextOnly: true,
      filter: { text: "crumb", type: "feature", refinement: "ready" },
    });
    expect(links(html)).toEqual([
      { ...kept, backlog: "1" },
      { ...kept, backlog: "5" },
    ]);
  });

  it("roots the board at each ancestor, keeping the grouping, shown and next-only", () => {
    const html = render({
      view: "kanban",
      shown: { done: true, dropped: false },
      nextOnly: true,
      group: "refinement",
    });
    const kept = { server: "home lab", group: "refinement", done: "1", next: "1" };
    expect(links(html)).toEqual([
      { ...kept, kanban: "1" },
      { ...kept, kanban: "5" },
    ]);
  });

  it("leaves the current root as plain text", () => {
    const html = render({
      view: "kanban",
      shown: { done: false, dropped: false },
      nextOnly: false,
      group: "status",
    });
    expect(html).toContain('<strong title="spokes-view">spokes-view</strong>');
    expect(links(html)).toHaveLength(path.length);
  });
});
