import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, listServers } from "./api";
import { recheckWhenRestored, RELOAD_GAP_MS, reloadIntoSignIn, shouldReload } from "./signIn";

afterEach(() => vi.unstubAllGlobals());

/** A browser stand-in: session storage and a reload that is only counted. */
function stubBrowser(): { reloads: () => number } {
  const stored = new Map<string, string>();
  let reloads = 0;
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => void stored.set(k, v),
  });
  vi.stubGlobal("window", {
    location: {
      reload: () => {
        reloads += 1;
      },
    },
  });
  return { reloads: () => reloads };
}

function stubFetch(status: number, body: unknown): void {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
}

describe("sign-in reload", () => {
  it("reloads the page when the API answers 401", async () => {
    const browser = stubBrowser();
    stubFetch(401, { error: "sign in to see this tree", code: "unauthorized" });
    const failure = await listServers().catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).code).toBe("unauthorized");
    expect((failure as ApiError).status).toBe(401);
    expect(browser.reloads()).toBe(1);
  });

  it("leaves the page alone for any other answer", async () => {
    const browser = stubBrowser();
    stubFetch(200, { servers: [] });
    expect(await listServers()).toEqual([]);
    stubFetch(502, { error: "no connection", code: "unreachable" });
    await expect(listServers()).rejects.toMatchObject({ code: "unreachable" });
    stubFetch(404, { error: "no such endpoint", code: "not_found" });
    await expect(listServers()).rejects.toMatchObject({ code: "not_found" });
    expect(browser.reloads()).toBe(0);
  });

  it("does not reload again when a reload a moment ago changed nothing", () => {
    const browser = stubBrowser();
    expect(reloadIntoSignIn(1_000_000)).toBe(true);
    expect(reloadIntoSignIn(1_000_000 + 500)).toBe(false);
    expect(reloadIntoSignIn(1_000_000 + RELOAD_GAP_MS)).toBe(false);
    expect(browser.reloads()).toBe(1);
    // Much later the session has simply ended again.
    expect(reloadIntoSignIn(1_000_000 + RELOAD_GAP_MS + 1)).toBe(true);
    expect(browser.reloads()).toBe(2);
  });

  it("still reloads when storage is unavailable", () => {
    let reloads = 0;
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    vi.stubGlobal("window", {
      location: {
        reload: () => {
          reloads += 1;
        },
      },
    });
    expect(reloadIntoSignIn(5)).toBe(true);
    expect(reloads).toBe(1);
  });

  it("treats the first refusal, and one long after a reload, as worth a reload", () => {
    expect(shouldReload(null, 0)).toBe(true);
    expect(shouldReload(0, RELOAD_GAP_MS + 1)).toBe(true);
    expect(shouldReload(0, RELOAD_GAP_MS)).toBe(false);
    expect(shouldReload(100, 200)).toBe(false);
  });
});

describe("a page restored from the back/forward cache", () => {
  const show = (target: EventTarget, persisted: boolean) =>
    target.dispatchEvent(Object.assign(new Event("pageshow"), { persisted }));

  it("reloads into sign-in when the session has ended meanwhile", async () => {
    const browser = stubBrowser();
    stubFetch(401, { error: "sign in", code: "unauthorized" });
    const target = new EventTarget();
    recheckWhenRestored(target, listServers);
    show(target, true);
    await vi.waitFor(() => expect(browser.reloads()).toBe(1));
  });

  it("asks nothing on an ordinary load", () => {
    const check = vi.fn(() => Promise.resolve());
    const target = new EventTarget();
    recheckWhenRestored(target, check);
    show(target, false);
    expect(check).not.toHaveBeenCalled();
  });
});
