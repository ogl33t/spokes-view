import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReaderContent } from "./NotesReader";
import {
  closeNotesReader,
  openNotesReader,
  pushedByReader,
  pushedState,
  readerCloseStep,
  readerOpenUrl,
  takeOpener,
} from "./readerHistory";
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

/** A window with just enough history for the reader: Back lands later, as in a browser. */
function fakeWindow(href: string) {
  const entries: { href: string; state: unknown }[] = [{ href, state: null }];
  let at = 0;
  const current = () => entries[at] ?? { href, state: null };
  const listeners = new Map<string, Set<() => void>>();
  const fire = (type: string) => {
    for (const l of [...(listeners.get(type) ?? [])]) l();
  };
  const win = {
    location: {
      get href() {
        return current().href;
      },
      get search() {
        return new URL(current().href).search;
      },
    },
    history: {
      get state() {
        return current().state;
      },
      pushState(state: unknown, _: string, url: string) {
        entries.splice(at + 1, entries.length, { href: url, state });
        at += 1;
      },
      replaceState(state: unknown, _: string, url: string) {
        entries[at] = { href: url, state };
      },
      back: vi.fn(() => {
        setTimeout(() => {
          at = Math.max(0, at - 1);
          fire("popstate");
        }, 0);
      }),
    },
    addEventListener(type: string, l: () => void, opts?: { once?: boolean }) {
      const set = listeners.get(type) ?? new Set();
      const wrapped = opts?.once
        ? () => {
            set.delete(wrapped);
            l();
          }
        : l;
      set.add(wrapped);
      listeners.set(type, set);
    },
    removeEventListener() {},
    dispatchEvent(e: Event) {
      fire(e.type);
      return true;
    },
  };
  vi.stubGlobal("window", win);
  return win;
}

describe("opening and closing the reader", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("goes Back once however fast it is closed twice", async () => {
    const win = fakeWindow(page);
    openNotesReader(870);
    expect(win.location.search).toContain("notes=870");
    closeNotesReader();
    closeNotesReader();
    await new Promise((r) => setTimeout(r, 5));
    expect(win.history.back).toHaveBeenCalledTimes(1);
    expect(win.location.href).toBe(page);
    // Once Back has landed, the reader opens and closes again as normal.
    openNotesReader(870);
    closeNotesReader();
    expect(win.history.back).toHaveBeenCalledTimes(2);
  });

  it("hands focus back to the control that opened it, once", () => {
    fakeWindow(page);
    const button = { tag: "expand" } as unknown as HTMLElement;
    openNotesReader(870, button);
    expect(takeOpener()).toBe(button);
    expect(takeOpener()).toBeNull();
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
    expect(html).toContain("line 0<br/>");
    expect(html).toContain("line 199</p>");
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
