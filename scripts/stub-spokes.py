#!/usr/bin/env python3
"""A stand-in Spokes read API for scripts/verify: a fixed tree, served on 127.0.0.1:<port>.

    python3 -I scripts/stub-spokes.py <port>

The tree has a chain of rows from depth 0 to depth 7 under SPOKE-100, so the phone
backlog check can look at a long title five levels down and at the depth label.
It answers /health, /api/tree, /api/nodes/<id>, /api/history and /api/search; the
rest is a Spokes-shaped 404.
"""

import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

META = {"rev": 1, "version": "0.41.5", "time_zone": "UTC", "today": "2026-12-21"}

# (id, parent, title, extra fields)
NODES = [
    (1, None, "To do", {"kind": "area"}),
    (100, 1, "Verify project", {"type": "epic"}),
    (101, 100, "Study features", {"type": "epic", "refinement": "ready", "priority": 1}),
    (102, 101, "Drill session", {"type": "epic", "refinement": "ready", "ordered": True}),
    (103, 102, "Grade a spoken answer", {"type": "feature", "refinement": "planned"}),
    (104, 103, "Grading fallbacks", {"type": "feature", "status": "in_progress"}),
    (
        105,
        104,
        "Judge on the phone when the grading server is unavailable, then sync the verdicts later",
        {"type": "feature", "refinement": "ready", "priority": 2, "due": "2026-12-30"},
    ),
    (106, 105, "Queue verdicts offline", {"type": "chore"}),
    (107, 106, "Store the queue on the device", {"type": "chore"}),
    (108, 107, "Seven levels down: a title deep enough to need the depth label", {"type": "bug"}),
    (110, 100, "A short leaf", {"type": "idea", "refinement": "idea"}),
]


def view_node(nid, parent, title, extra):
    kids = [n for n in NODES if n[1] == nid]
    desc = 0
    stack = [nid]
    while stack:
        cur = stack.pop()
        for n in NODES:
            if n[1] == cur:
                desc += 1
                stack.append(n[0])
    node = {
        "id": nid,
        "parent": parent,
        "kind": "task",
        "ordered": False,
        "title": title,
        "type": None,
        "refinement": None,
        "tracked": False,
        "status": "open",
        "priority": None,
        "effective_priority": None,
        "focus": None,
        "due": None,
        "defer_until": None,
        "deferred": False,
        "claimed_by": None,
        "claim_expires": None,
        "stalled": False,
        "waiting_on": None,
        "answered": False,
        "repeat": None,
        "has_notes": False,
        "has_source": False,
        "unplanned": False,
        "is_step": False,
        "is_next": False,
        "progress": None,
        "created_at": "2026-12-17T00:00:00Z",
        "updated_at": "2026-12-17T00:00:00Z",
        "touched_at": "2026-12-17T00:00:00Z",
        "child_count": len(kids),
        "descendant_count": desc,
        "closed_child_count": 0,
        "dropped_child_count": 0,
        "children_loaded": True,
    }
    node.update(extra)
    if node["priority"] is not None:
        node["effective_priority"] = node["priority"]
    return node


BY_ID = {n[0]: view_node(*n) for n in NODES}


def path_to(nid):
    out = []
    cur = BY_ID[nid]["parent"]
    while cur is not None:
        out.insert(0, {"id": cur, "title": BY_ID[cur]["title"]})
        cur = BY_ID[cur]["parent"]
    return out


def subtree(root, depth):
    out = [BY_ID[root]]
    frontier = [root]
    for _ in range(depth):
        frontier = [n["id"] for n in BY_ID.values() if n["parent"] in frontier]
        out += [BY_ID[i] for i in frontier]
    return out


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, status, body, content_type="application/json"):
        data = body.encode() if isinstance(body, str) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def missing(self, what):
        self.send(404, {"error": f"{what} not found"})

    def do_GET(self):
        url = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        if url.path == "/health":
            return self.send(200, "ok", "text/plain")
        if url.path == "/api/tree":
            root = int(q.get("root", "1"))
            if root not in BY_ID:
                return self.missing(f"SPOKE-{root}")
            depth = min(int(q.get("depth", "1")), 10)
            return self.send(
                200,
                {
                    **META,
                    "root": root,
                    "depth": depth,
                    "include_closed": False,
                    "include_dropped": False,
                    "node_limit": 2000,
                    "path": path_to(root),
                    "truncated": False,
                    "nodes": subtree(root, depth),
                },
            )
        if url.path.startswith("/api/nodes/"):
            nid = int(url.path.rsplit("/", 1)[1])
            if nid not in BY_ID:
                return self.missing(f"SPOKE-{nid}")
            node = {**BY_ID[nid], "notes": None, "source": None}
            return self.send(200, {**META, "path": path_to(nid), "node": node, "events": []})
        if url.path == "/api/history":
            return self.send(200, {**META, "events": []})
        if url.path == "/api/search":
            return self.send(200, {**META, "hits": [], "total": 0})
        return self.missing(url.path)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Handler).serve_forever()
