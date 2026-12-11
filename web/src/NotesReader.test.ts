import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReaderContent } from "./NotesReader";
import { pushedByReader, pushedState, readerCloseStep, readerOpenUrl } from "./readerHistory";
import type { NodeResponse } from "./types";

const page = "http://view.test/backlog?server=home&root=869&q=notes";

describe("notes reader history", () => {
  it("opens by adding the node to the page's URL", () => {
    const url = new URL(readerOpenUrl(page, 870));
    expect(url.pathname).toBe("/backlog");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      server: "home",
      root: "869",
      q: "notes",
      notes: "870",
    });
  });

  it("marks the entry it pushes, keeping the state that was there", () => {
    const state = pushedState({ other: 1 });
    expect(state).toMatchObject({ other: 1 });
    expect(pushedByReader(state)).toBe(true);
    expect(pushedByReader(pushedState(null))).toBe(true);
    for (const plain of [null, undefined, {}, { other: 1 }, "x"]) {
      expect(pushedByReader(plain)).toBe(false);
    }
  });

  it("closes with Back when it pushed the entry, so Back and close agree", () => {
    expect(readerCloseStep(readerOpenUrl(page, 870), pushedState(null))).toEqual({ kind: "back" });
  });

  it("closes a shared link by rewriting the URL without it", () => {
    expect(readerCloseStep(readerOpenUrl(page, 870), null)).toEqual({ kind: "replace", url: page });
  });
});

function response(notes: string | null, source?: string | null): NodeResponse {
  return {
    rev: 1,
    version: "0.5.0",
    time_zone: "UTC",
    today: "2026-12-11",
    path: [],
    events: [],
    node: { id: 870, title: "Notes reader overlay", notes, source } as NodeResponse["node"],
  };
}

const render = (data: NodeResponse | null, error: string | null = null) =>
  renderToStaticMarkup(
    createElement(ReaderContent, {
      id: 870,
      titleId: "t",
      loaded: { data, error },
      onClose: () => {},
    }),
  );

describe("ReaderContent", () => {
  it("shows the title, the source and the whole of the notes", () => {
    const long = Array.from({ length: 200 }, (_, i) => `line ${String(i)}`).join("\n");
    const html = render(response(long, "my <own> words"));
    expect(html).toContain('<h2 id="t" class="reader-title">Notes reader overlay</h2>');
    expect(html).toContain("SPOKE-870");
    expect(html).toContain('aria-label="Close notes"');
    expect(html).toContain("my &lt;own&gt; words");
    expect(html).toContain("line 0\n");
    expect(html).toContain("line 199</pre>");
    expect(html.indexOf("<h3>Source</h3>")).toBeLessThan(html.indexOf("<h3>Notes</h3>"));
  });

  it("leaves out Source when there is none", () => {
    for (const source of [null, undefined, " \n"]) {
      expect(render(response("n", source))).not.toContain("Source");
    }
  });

  it("says so when the node has no notes", () => {
    expect(render(response(null))).toContain("No notes.");
  });

  it("shows loading, then the error, before the node arrives", () => {
    expect(render(null)).toContain("Loading…");
    expect(render(null, "This node is no longer in the tree.")).toContain(
      "This node is no longer in the tree.",
    );
  });
});
