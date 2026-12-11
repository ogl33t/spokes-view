import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
} from "react";
import { createPortal } from "react-dom";
import { ApiError, fetchNode } from "./api";
import { focusables, trapTarget } from "./BottomSheet";
import { spokeId } from "./format";
import { Markdown } from "./Markdown";
import { closeNotesReader, takeOpener, useNotesReaderId } from "./readerHistory";
import type { NodeResponse } from "./types";

/** The reader shows a node whatever the page's Show switches hide. */
const SHOW_ALL = { done: true, dropped: true };

interface Loaded {
  data: NodeResponse | null;
  error: string | null;
}

interface ReaderContentProps {
  id: number;
  titleId: string;
  loaded: Loaded;
  onClose: () => void;
}

/** The reader's header and body: the node's title, its Source (if any) and its Notes. */
export function ReaderContent({ id, titleId, loaded, onClose }: ReaderContentProps): ReactElement {
  const node = loaded.data?.node;
  const source = node?.source?.trim() ? node.source : null;
  return (
    <>
      <div className="reader-head">
        <div className="reader-heading">
          <span className="mono reader-id">{spokeId(id)}</span>
          <h2 id={titleId} className="reader-title">
            {node?.title ?? spokeId(id)}
          </h2>
        </div>
        <button type="button" className="close" onClick={onClose} aria-label="Close notes">
          ×
        </button>
      </div>
      <div className="reader-body">
        {!node ? (
          <p className="muted">{loaded.error ?? "Loading…"}</p>
        ) : (
          <>
            {source && (
              <section aria-label="Source">
                <h3>Source</h3>
                <pre className="reader-text reader-source">{source}</pre>
              </section>
            )}
            <section aria-label="Notes">
              <h3>Notes</h3>
              {node.notes ? (
                <div className="reader-notes markdown">
                  <Markdown text={node.notes} />
                </div>
              ) : (
                <p className="muted">No notes.</p>
              )}
            </section>
          </>
        )}
      </div>
    </>
  );
}

/** The reader over the page while the URL names a node (`notes=<id>`). */
export function NotesReader({ server }: { server: string | null }): ReactElement | null {
  const id = useNotesReaderId();
  if (id === null || !server) return null;
  return <ReaderDialog key={`${server}:${String(id)}`} server={server} id={id} />;
}

function errorText(e: unknown): string {
  if (e instanceof ApiError && e.code === "not_found") return "This node is no longer in the tree.";
  return e instanceof Error ? e.message : String(e);
}

/**
 * A large modal over the page. Escape, the close button and the backdrop close it; Tab stays
 * inside; keys pressed in it stay in it, so the page's shortcuts do not fire; closing returns
 * focus to the control that opened it.
 */
function ReaderDialog({ server, id }: { server: string; id: number }): ReactElement {
  const dialog = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [loaded, setLoaded] = useState<Loaded>({ data: null, error: null });

  useEffect(() => {
    const abort = new AbortController();
    fetchNode(server, id, SHOW_ALL, null, abort.signal).then(
      (r) => setLoaded({ data: r.data, error: null }),
      (e: unknown) => {
        if (!abort.signal.aborted) setLoaded({ data: null, error: errorText(e) });
      },
    );
    return () => abort.abort();
  }, [server, id]);

  // Opening moves focus into the reader (so its keys are its own); closing returns it.
  useEffect(() => {
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const opener = takeOpener() ?? active;
    dialog.current?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    // The page's own shortcuts (Escape closing the panel, "/" for find) stop here.
    e.stopPropagation();
    const root = dialog.current;
    if (!root) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeNotesReader();
      return;
    }
    if (e.key !== "Tab") return;
    const at = document.activeElement;
    const target = trapTarget(focusables(root), at, e.shiftKey, root.contains(at));
    if (target) {
      e.preventDefault();
      target.focus();
    }
  };

  // Only a click that starts and ends on the backdrop closes it, not a text selection
  // dragged out of the reader (its click lands on the backdrop too).
  const downOnBackdrop = useRef(false);
  const onBackdropDown = (e: PointerEvent<HTMLDivElement>) => {
    downOnBackdrop.current = e.target === e.currentTarget;
  };
  const onBackdrop = (e: MouseEvent<HTMLDivElement>) => {
    if (downOnBackdrop.current && e.target === e.currentTarget) closeNotesReader();
    downOnBackdrop.current = false;
  };

  return createPortal(
    <div className="reader-backdrop" onPointerDown={onBackdropDown} onClick={onBackdrop}>
      <div
        ref={dialog}
        className="reader"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKey}
      >
        <ReaderContent id={id} titleId={titleId} loaded={loaded} onClose={closeNotesReader} />
      </div>
    </div>,
    document.body,
  );
}
