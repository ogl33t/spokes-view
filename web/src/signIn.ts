/**
 * What the page does when its session has ended: the API answers 401, and a reload
 * sends the page request through sign-in and back to this same address.
 */

const RELOADED_AT_KEY = "spokes-view:sign-in-reload";

/** Reloads closer together than this are a loop, not a sign-in. */
export const RELOAD_GAP_MS = 10_000;

/** Whether a reload is worth trying: not when the last one was moments ago. */
export function shouldReload(lastReloadAt: number | null, now: number): boolean {
  return lastReloadAt === null || now - lastReloadAt > RELOAD_GAP_MS;
}

function lastReloadAt(): number | null {
  try {
    const raw = sessionStorage.getItem(RELOADED_AT_KEY);
    const at = raw === null ? NaN : Number(raw);
    return Number.isFinite(at) ? at : null;
  } catch {
    return null;
  }
}

/**
 * Reloads the page so the backend can send it to sign in. Returns false, without
 * reloading, when the page already reloaded a moment ago and is still refused.
 */
export function reloadIntoSignIn(now: number = Date.now()): boolean {
  if (!shouldReload(lastReloadAt(), now)) return false;
  try {
    sessionStorage.setItem(RELOADED_AT_KEY, String(now));
  } catch {
    // Without storage the reload still happens; only the loop check is lost.
  }
  window.location.reload();
  return true;
}

/**
 * The browser can bring a page back from memory (Back after Sign out), tree and
 * all, without asking the server. Ask again then: `check` is any guarded request,
 * whose 401 reloads into sign-in.
 */
export function recheckWhenRestored(target: EventTarget, check: () => Promise<unknown>): void {
  target.addEventListener("pageshow", (event) => {
    // The request reports a lost session itself; any other failure changes nothing.
    if ((event as PageTransitionEvent).persisted) void check().catch(() => undefined);
  });
}
