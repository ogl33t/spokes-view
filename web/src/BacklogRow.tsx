import type { CSSProperties, ReactElement } from "react";
import { depthTicks, type Row } from "./backlog";
import { branchProgress } from "./DetailPanel";
import { dueText, isEpic, markers, spokeId, STATUS_LABEL } from "./format";
import type { MenuVia } from "./Graph";
import { useNodeMenu } from "./NodeActions";
import { TypeRefinementChips } from "./TypeRefinementChips";
import type { ViewNode } from "./types";

const RING_RADIUS = 6;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/**
 * One backlog row. On a desktop it is one line indented by depth; on a phone
 * (backlog.css, max-width 760px) it is two lines: the status and whole title,
 * then SPOKE-N, chips and markers, with the depth drawn as ticks in a fixed gutter.
 */
export function BacklogRow({
  row,
  today,
  open,
  canToggle,
  selected,
  kids,
  onToggle,
  onOpen,
  onMenu,
}: {
  row: Row;
  today: string;
  open: boolean;
  canToggle: boolean;
  selected: boolean;
  kids: ViewNode[];
  onToggle: (id: number) => void;
  onOpen: (id: number) => void;
  /** A long-press or right-click on the row, at a point in viewport pixels. */
  onMenu: (x: number, y: number, via: MenuVia) => void;
}): ReactElement {
  const menu = useNodeMenu(onMenu);
  const n = row.node;
  const ms = markers(n, today);
  const prio = n.effective_priority;
  const due = dueText(n, today);
  const progress = branchProgress(n, kids);
  return (
    <div
      className={`row ${n.deferred ? "deferred" : ""} ${selected ? "selected" : ""} ${isEpic(n) ? "epic" : ""} ${canToggle ? "has-kids" : ""}`}
      data-row-id={n.id}
      data-node-id={n.id}
      data-status={n.status}
      data-depth={row.depth}
      style={{ "--depth": row.depth } as CSSProperties}
    >
      <DepthGutter depth={row.depth} />
      {canToggle ? (
        <button
          type="button"
          className="twisty"
          aria-expanded={open}
          aria-label={open ? `Collapse ${n.title}` : `Expand ${n.title}`}
          onClick={() => onToggle(n.id)}
        >
          {open ? "▾" : "▸"}
        </button>
      ) : (
        <span className="twisty" aria-hidden="true" />
      )}
      <button type="button" className="row-main" onClick={() => onOpen(n.id)} {...menu}>
        <span className="row-head">
          {progress ? (
            <ProgressRing done={progress.done} total={progress.total} />
          ) : (
            <span
              className={`status-dot s-${n.status}`}
              title={STATUS_LABEL[n.status]}
              aria-label={STATUS_LABEL[n.status]}
            />
          )}
          <span className="row-title">{n.title}</span>
        </span>
        <span className="row-meta">
          <span className="mono row-id">{spokeId(n.id)}</span>
          {n.kind === "area" && <span className="chip">area</span>}
          <TypeRefinementChips node={n} />
          {prio !== null && (
            <span className={`chip prio-chip p${prio}`} title={`Priority ${prio}`}>
              P{prio}
            </span>
          )}
          {due && <span className="muted row-due">{due}</span>}
          {n.progress && (
            <span className="muted row-steps" title="Steps done">
              {n.progress.done}/{n.progress.total}
            </span>
          )}
          {ms.map((m) => (
            <span key={m.key} className={`marker ${m.cls}`} title={m.title}>
              {m.glyph}
            </span>
          ))}
        </span>
      </button>
    </div>
  );
}

/** The phone gutter: one tick per level, the row's own last; hidden on a desktop. */
function DepthGutter({ depth }: { depth: number }): ReactElement {
  const { ticks, label } = depthTicks(depth);
  return (
    <span className="row-gutter" aria-hidden="true">
      <span className="row-ticks">
        {Array.from({ length: ticks }, (_, i) => (
          <span key={i} className={i === ticks - 1 ? "tick own" : "tick"} />
        ))}
      </span>
      {label !== null && <span className="row-depth">{label}</span>}
    </span>
  );
}

function ProgressRing({ done, total }: { done: number; total: number }): ReactElement {
  const frac = total > 0 ? Math.min(done / total, 1) : 0;
  return (
    <svg
      className="bl-ring"
      width="16"
      height="16"
      viewBox="-8 -8 16 16"
      role="img"
      aria-label={`${String(done)} of ${String(total)} done`}
    >
      <circle className="bl-ring-track" r={RING_RADIUS} />
      <circle
        className="bl-ring-arc"
        r={RING_RADIUS}
        transform="rotate(-90)"
        strokeDasharray={`${String(frac * RING_LENGTH)} ${String(RING_LENGTH)}`}
      />
    </svg>
  );
}
