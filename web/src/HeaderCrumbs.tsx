import { Fragment, useLayoutEffect, useRef, type ReactElement } from "react";
import { backlogUrl, type RowFilter } from "./backlog";
import { kanbanUrl, type Grouping } from "./kanban";
import type { Crumb, Shown } from "./types";

/** The view a crumb stays on, with the URL state it carries to the new root. */
export type CrumbView = { shown: Shown; nextOnly: boolean } & (
  { view: "backlog"; filter: RowFilter } | { view: "kanban"; group: Grouping }
);

function rootedAt(server: string, id: number, to: CrumbView): string {
  return to.view === "backlog"
    ? backlogUrl(server, id, to.shown, to.filter, to.nextOnly)
    : kanbanUrl(server, id, to.group, to.shown, to.nextOnly);
}

/**
 * The header path of a backlog or board: each ancestor links to the same view rooted
 * there; the current root is plain text.
 */
export function HeaderCrumbs({
  server,
  path,
  current,
  to,
  className,
}: {
  server: string | null;
  /** The root's ancestors, outermost first. */
  path: readonly Crumb[];
  /** The current root's title. */
  current: string;
  to: CrumbView;
  className?: string;
}): ReactElement {
  const nav = useRef<HTMLElement>(null);
  // A path too long to fit starts at its near end: the parent and the current title.
  useLayoutEffect(() => {
    if (nav.current) nav.current.scrollLeft = nav.current.scrollWidth;
  }, [path.length, current]);
  return (
    <nav ref={nav} className={`head-crumbs ${className ?? ""}`} aria-label="Breadcrumb">
      {server !== null &&
        path.map((c) => (
          <Fragment key={c.id}>
            <a className="head-crumb" href={rootedAt(server, c.id, to)} title={c.title}>
              {c.title}
            </a>
            <span className="head-crumb-sep" aria-hidden="true">
              /
            </span>
          </Fragment>
        ))}
      <strong title={current}>{current}</strong>
    </nav>
  );
}
