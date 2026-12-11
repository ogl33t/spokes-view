import { Fragment, type ReactElement } from "react";
import { branchProgress } from "./DetailPanel";
import { isEpic, markers, spokeId, typeOf } from "./format";
import type { MenuVia } from "./Graph";
import type { Card } from "./kanban";
import { useNodeMenu } from "./NodeActions";
import { TypeChip } from "./TypeRefinementChips";
import type { Crumb, ViewNode } from "./types";

/** A card's path below the board's root: each ancestor opens its own details, not the card's. */
export function CardPath({
  path,
  onOpen,
}: {
  path: readonly Crumb[];
  onOpen: (id: number) => void;
}): ReactElement {
  return (
    <span className="card-path">
      {path.map((c, i) => (
        <Fragment key={c.id}>
          {i > 0 && (
            <span className="card-path-sep" aria-hidden="true">
              {" / "}
            </span>
          )}
          <button
            type="button"
            className="card-crumb"
            title={c.title}
            onClick={(e) => {
              e.stopPropagation();
              onOpen(c.id);
            }}
          >
            {c.title}
          </button>
        </Fragment>
      ))}
    </span>
  );
}

/**
 * One node on the board. A click anywhere on it opens its details, except on an ancestor in
 * its path. The keyboard reaches it through the button around its title and meta line, which
 * sits beside the path's buttons because a button cannot hold another.
 */
export function KanbanCard({
  card,
  today,
  kids,
  selected,
  onOpen,
  onMenu,
}: {
  card: Card;
  today: string;
  kids: ViewNode[];
  selected: boolean;
  onOpen: (id: number) => void;
  /** A long-press or right-click on the card, at a point in viewport pixels. */
  onMenu: (x: number, y: number, via: MenuVia) => void;
}): ReactElement {
  const menu = useNodeMenu(onMenu);
  const n = card.node;
  const ms = markers(n, today);
  const prio = n.effective_priority;
  const type = typeOf(n);
  const progress = branchProgress(n, kids);
  return (
    <div
      className={`card ${n.deferred ? "deferred" : ""} ${isEpic(n) ? "epic" : ""}`}
      data-status={n.status}
      data-node-id={n.id}
      onClick={() => onOpen(n.id)}
      {...menu}
    >
      {card.path.length > 0 && <CardPath path={card.path} onOpen={onOpen} />}
      {/* No onClick: its click (and Enter or Space) bubbles to the card's. */}
      <button type="button" className="card-open" aria-current={selected ? "true" : undefined}>
        <span className="card-title">{n.title}</span>
        <span className="card-meta">
          <span className="mono">{spokeId(n.id)}</span>
          {n.kind === "area" && <span className="chip">area</span>}
          {type !== null && <TypeChip type={type} />}
          {prio !== null && (
            <span className={`chip prio-chip p${prio}`} title={`Priority ${prio}`}>
              P{prio}
            </span>
          )}
          {ms.map((m) => (
            <span key={m.key} className={`marker ${m.cls}`} title={m.title}>
              {m.glyph}
            </span>
          ))}
          {progress && progress.total > 0 && (
            <span className="card-progress mono" title="Children done">
              <span className="card-bar" aria-hidden="true">
                <span style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </span>
              {progress.done}/{progress.total}
            </span>
          )}
        </span>
      </button>
    </div>
  );
}
