import { useSyncExternalStore } from "react";
import { notesFrom, withNotes } from "./urlState";

/**
 * The notes reader's open state lives in the URL (`notes=<id>`): opening it pushes a history
 * entry, so Back closes it and a reload or a shared link opens it again.
 */

/** Marks the history entry that opening the reader pushed, so closing it can go Back. */
const PUSHED_KEY = "spokesViewNotesReader";
/** Tells the page the reader changed without a popstate (a push or a replace). */
const CHANGE_EVENT = "spokes-view:notes-reader";

/** `href` with the reader open on node `id`. */
export function readerOpenUrl(href: string, id: number): string {
  const url = new URL(href);
  withNotes(url.searchParams, id);
  return url.toString();
}

/** The history state for the entry the reader pushes: the current state, marked. */
export function pushedState(state: unknown): Record<string, unknown> {
  const base = typeof state === "object" && state !== null ? state : {};
  return { ...base, [PUSHED_KEY]: true };
}

/** Whether the current history entry is one the reader pushed. */
export function pushedByReader(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    (state as Record<string, unknown>)[PUSHED_KEY] === true
  );
}

export type CloseStep = { kind: "back" } | { kind: "replace"; url: string };

/**
 * How to close the reader: Back when the reader pushed this entry (opened from the page),
 * else rewrite the URL without it (opened from a shared link, with nothing to go back to).
 */
export function readerCloseStep(href: string, state: unknown): CloseStep {
  if (pushedByReader(state)) return { kind: "back" };
  const url = new URL(href);
  withNotes(url.searchParams, null);
  return { kind: "replace", url: url.toString() };
}

/** The control that last opened the reader, for focus to return to when it closes. */
let opener: HTMLElement | null = null;
/** A Back is under way; a second close before it lands would go back a page too far. */
let closing = false;

/**
 * Opens the reader on node `id`, as a new history entry. `from` is the control that opened
 * it: some browsers do not focus a button on click, so focus cannot be read off the page.
 */
export function openNotesReader(id: number, from?: HTMLElement): void {
  if (notesFrom(window.location.search) === id) return;
  opener = from ?? null;
  window.history.pushState(
    pushedState(window.history.state),
    "",
    readerOpenUrl(window.location.href, id),
  );
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Closes the reader: Back over the entry it pushed, or the URL rewritten without it. */
export function closeNotesReader(): void {
  if (closing) return;
  const step = readerCloseStep(window.location.href, window.history.state);
  if (step.kind === "back") {
    closing = true;
    window.addEventListener(
      "popstate",
      () => {
        closing = false;
      },
      { once: true },
    );
    window.history.back();
    return;
  }
  window.history.replaceState(window.history.state, "", step.url);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** The control that opened the reader, once; null when it was opened from the URL. */
export function takeOpener(): HTMLElement | null {
  const from = opener;
  opener = null;
  return from;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** The node the reader is open on, from the URL; null when it is closed. */
export function useNotesReaderId(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => notesFrom(window.location.search),
    () => null,
  );
}
