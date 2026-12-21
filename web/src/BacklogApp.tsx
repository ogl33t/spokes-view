import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  backlogUrl,
  buildOutline,
  isFiltering,
  NO_FILTER,
  visibleRows,
  type RowFilter,
} from "./backlog";
import { DetailPanel } from "./DetailPanel";
import { NODE_TYPES, spokeId, REFINEMENT_LABEL, REFINEMENTS, TYPE_LABEL, clock } from "./format";
import { BacklogRow } from "./BacklogRow";
import { FindBox } from "./FindBox";
import type { MenuVia } from "./Graph";
import { HeaderCrumbs } from "./HeaderCrumbs";
import { kanbanUrl } from "./kanban";
import { trackedUrl } from "./tracked";
import { nextOnlyKeep } from "./nextOnly";
import { revealNode } from "./reveal";
import { linkActions, NodeActions } from "./NodeActions";
import { NotesReader } from "./NotesReader";
import { Shell } from "./Shell";
import type { SidebarArea } from "./Sidebar";
import { ROOT_ID } from "./treeStore";
import type { SearchHit, Shown, ViewNode } from "./types";
import { togglesForHit } from "./searchQuery";
import { filterFrom, NODE_PARAM, replaceQuery, treeUrl, withFilter } from "./urlState";
import { useAreas } from "./useAreas";
import { useSubtree } from "./useSubtree";

interface Props {
  server: string | null;
  rootId: number;
}

/** Every node beneath `rootId` as an indented list, with collapsible branches and a filter. */
export function BacklogApp({ server, rootId }: Props): ReactElement {
  const {
    shown,
    toggleDone,
    toggleDropped,
    nextOnly,
    toggleNextOnly,
    data,
    error,
    refreshError,
    refreshing,
    checkedAt,
    refresh,
    detail,
    openDetail,
    closeDetail,
  } = useSubtree(server, rootId);
  const areas = useAreas(server);
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(new Set());
  const [filter, setFilter] = useState<RowFilter>(() => filterFrom(window.location.search));
  useEffect(() => {
    replaceQuery((p) => withFilter(p, filter));
  }, [filter]);
  /** A row's actions, from a long-press or right-click, and where they open. */
  const [menu, setMenu] = useState<{ id: number; x: number; y: number; via: MenuVia } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  const outline = useMemo(() => (data ? buildOutline(data) : []), [data]);
  const keep = useMemo(
    () => (data && nextOnly ? nextOnlyKeep(data.nodes, rootId) : null),
    [data, nextOnly, rootId],
  );
  const rows = useMemo(
    () => visibleRows(outline, collapsed, filter).filter((r) => !keep || keep.has(r.node.id)),
    [outline, collapsed, filter, keep],
  );
  const total = keep ? outline.filter((r) => keep.has(r.node.id)).length : outline.length;
  const nodesById = useMemo(() => new Map(data?.nodes.map((n) => [n.id, n])), [data]);
  const childrenOf = useMemo(() => {
    const m = new Map<number, ViewNode[]>();
    for (const n of data?.nodes ?? []) {
      if (n.parent === null || n.id === rootId) continue;
      const list = m.get(n.parent);
      if (list) list.push(n);
      else m.set(n.parent, [n]);
    }
    return m;
  }, [data, rootId]);
  const rootNode = nodesById.get(rootId);
  const menuNode = menu ? nodesById.get(menu.id) : undefined;
  const today = data?.today ?? "";
  const filtering = isFiltering(filter);

  const toggle = useCallback((id: number) => {
    setCollapsed((c) => {
      const next = new Set(c);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const collapseAll = useCallback(
    () => setCollapsed(new Set(outline.filter((r) => r.hasRows).map((r) => r.node.id))),
    [outline],
  );

  useEffect(() => {
    const title = rootNode ? `${rootNode.title} · Backlog` : "Backlog";
    document.title = `${title} · Spokes View`;
  }, [rootNode]);

  const treeLink = server ? treeUrl(server, shown, nextOnly) : "/";
  // A node not in this list opens on the tree, which loads the branches down to it.
  const showOnTree = useCallback(
    (id: number, show: Shown) => {
      const href = server
        ? `${treeUrl(server, show, nextOnly)}&${NODE_PARAM}=${String(id)}`
        : treeLink;
      window.location.assign(href);
    },
    [server, nextOnly, treeLink],
  );
  const jump = useCallback(
    (id: number) => {
      const row = outline.find((r) => r.node.id === id);
      if (!row) {
        showOnTree(id, shown);
        return;
      }
      // Unfold the branches down to the row so it is drawn, then scroll to it and glow.
      setCollapsed((c) => new Set([...c].filter((x) => !row.ancestors.includes(x))));
      revealNode(id);
      openDetail(id);
    },
    [outline, shown, openDetail, showOnTree],
  );
  // A search hit outside the list goes to the tree with the Show switches it needs.
  const pickHit = useCallback(
    (hit: SearchHit) => {
      if (outline.some((r) => r.node.id === hit.id)) jump(hit.id);
      else showOnTree(hit.id, togglesForHit(hit, shown) ?? shown);
    },
    [outline, shown, jump, showOnTree],
  );

  const sidebarAreas: SidebarArea[] = areas.map((a) => ({
    ...a,
    href: server ? backlogUrl(server, a.id, shown, filter, nextOnly) : undefined,
    active: a.id === rootId,
  }));

  /** The colour slot of the area the selected node sits under. */
  const areaSlot = useMemo(() => {
    if (!detail || !data) return null;
    const slotOf = new Map(areas.map((a) => [a.id, a.slot]));
    let cur: ViewNode | undefined = nodesById.get(detail.id);
    while (cur) {
      if (cur.parent === ROOT_ID || cur.id === ROOT_ID) return slotOf.get(cur.id) ?? null;
      const up: ViewNode | undefined = cur.parent === null ? undefined : nodesById.get(cur.parent);
      if (!up) break;
      cur = up;
    }
    const top = data.path.find((c) => slotOf.has(c.id));
    return top ? (slotOf.get(top.id) ?? null) : null;
  }, [detail, data, areas, nodesById]);

  let body: ReactElement;
  if (!server) {
    body = <Message title="No server named">Open the backlog from the graph view.</Message>;
  } else if (error) {
    body = (
      <Message title={`Cannot show ${spokeId(rootId)} on ${server}`} error>
        {error.message}
      </Message>
    );
  } else if (!data) {
    body = <Message title="Loading…" />;
  } else if (outline.length === 0) {
    body = (
      <Message title="Nothing beneath this node">
        {!(shown.done && shown.dropped) && rootNode && rootNode.closed_child_count > 0
          ? 'Its children are all done or dropped; turn on "Show done" or "Show dropped" to see them.'
          : "It has no children yet."}
      </Message>
    );
  } else if (rows.length === 0) {
    body = (
      <Message title="No matches">
        Nothing here matches the current filters.
        <button type="button" className="btn" onClick={() => setFilter(NO_FILTER)}>
          Clear filter
        </button>
      </Message>
    );
  } else {
    body = (
      <ol className="backlog" aria-label="Backlog">
        {rows.map((r) => (
          <li key={r.node.id}>
            <BacklogRow
              row={r}
              today={today}
              open={filtering || !collapsed.has(r.node.id)}
              canToggle={r.hasRows && !filtering}
              selected={detail?.id === r.node.id}
              kids={childrenOf.get(r.node.id) ?? []}
              onToggle={toggle}
              onOpen={openDetail}
              onMenu={(x, y, via) => setMenu({ id: r.node.id, x, y, via })}
            />
          </li>
        ))}
      </ol>
    );
  }

  const main = (
    <>
      <NotesReader server={server} />
      <div className="bl-crumbs">
        <HeaderCrumbs
          server={server}
          path={data?.path ?? []}
          current={rootNode?.title ?? spokeId(rootId)}
          to={{ view: "backlog", shown, nextOnly, filter }}
        />
        {data && (
          <span className="bl-count mono">
            {filtering
              ? `${String(rows.length)} of ${String(total)} items`
              : `${String(total)} items`}
          </span>
        )}
      </div>
      <div className="toolbar">
        <label className="filter filter-text">
          <span className="sr-only">Filter</span>
          <input
            type="search"
            placeholder="Filter by title or SPOKE-N"
            value={filter.text}
            onChange={(e) => setFilter((f) => ({ ...f, text: e.target.value }))}
          />
        </label>
        <div className="toolbar-rest">
          <label className="filter">
            <span className="sr-only">Type</span>
            <select
              value={filter.type}
              onChange={(e) =>
                setFilter((f) => ({ ...f, type: e.target.value as RowFilter["type"] }))
              }
            >
              <option value="any">Any type</option>
              {NODE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
              <option value="none">No type</option>
            </select>
          </label>
          <label className="filter">
            <span className="sr-only">Refinement</span>
            <select
              value={filter.refinement}
              onChange={(e) =>
                setFilter((f) => ({
                  ...f,
                  refinement: e.target.value as RowFilter["refinement"],
                }))
              }
            >
              <option value="any">Any refinement</option>
              {REFINEMENTS.map((r) => (
                <option key={r} value={r}>
                  {REFINEMENT_LABEL[r]}
                </option>
              ))}
              <option value="none">No refinement</option>
            </select>
          </label>
          <span className="toolbar-gap" />
          <button
            type="button"
            className="btn"
            onClick={() => setCollapsed(new Set())}
            disabled={collapsed.size === 0 || filtering}
          >
            Expand all
          </button>
          <button type="button" className="btn" onClick={collapseAll} disabled={filtering || !data}>
            Collapse all
          </button>
        </div>
      </div>
      {(refreshError ?? data?.truncated) && (
        <div className={`notice ${refreshError ? "warn" : ""}`} role="status">
          {refreshError ??
            "Large branch: the list shows only the nodes Spokes would return in one slice."}
        </div>
      )}
      <div className="bl-scroll">{body}</div>
      {menu && menuNode && server && (
        <NodeActions
          via={menu.via}
          x={menu.x}
          y={menu.y}
          id={menuNode.id}
          title={menuNode.title}
          onClose={closeMenu}
          items={linkActions(server, menuNode)}
        />
      )}
    </>
  );

  const selected = detail ? nodesById.get(detail.id) : undefined;
  const panel =
    detail && server ? (
      <DetailPanel
        detail={detail}
        fromTree={selected}
        children={childrenOf.get(detail.id) ?? []}
        areaSlot={areaSlot}
        timeZone={data?.time_zone ?? "UTC"}
        today={today}
        server={server}
        treeHref={treeLink}
        expanded={!collapsed.has(detail.id)}
        onToggle={toggle}
        onClose={closeDetail}
        onSelect={openDetail}
        onActions={(n, x, y) => setMenu({ id: n.id, x, y, via: "pointer" })}
      />
    ) : null;

  return (
    <Shell
      sidebar={{
        view: "backlog",
        links: {
          tree: treeLink,
          backlog: server ? backlogUrl(server, rootId, shown, filter, nextOnly) : "/",
          kanban: server ? kanbanUrl(server, rootId, undefined, shown, nextOnly) : null,
          tracked: server ? trackedUrl(server, shown, nextOnly) : "/",
        },
        find: (
          <FindBox
            server={server}
            show={shown}
            nodes={() => data?.nodes ?? []}
            onJump={jump}
            onPick={pickHit}
          />
        ),
        areas: sidebarAreas,
        shown,
        onToggleDone: toggleDone,
        onToggleDropped: toggleDropped,
        nextOnly,
        onToggleNext: toggleNextOnly,
        server: server ? <span className="chip">{server}</span> : null,
        serverName: server,
        refresh: {
          onClick: () => void refresh(),
          busy: refreshing,
          disabled: refreshing || !data,
          caption: checkedAt ? `Updated ${clock(checkedAt)}` : "",
        },
      }}
      main={main}
      panel={panel}
      phoneTitle={rootNode?.title ?? "Backlog"}
    />
  );
}

function Message({
  title,
  children,
  error,
}: {
  title: string;
  children?: ReactNode;
  error?: boolean;
}): ReactElement {
  return (
    <div className={`message ${error ? "error" : ""}`} role={error ? "alert" : "status"}>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  );
}
