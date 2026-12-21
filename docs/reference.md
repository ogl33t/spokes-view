# Spokes View reference

The full detail behind the [README](../README.md): every feature, how the backend proxies Spokes, the page's API and its errors, configuration, development, CI and the code layout. For agents helping someone set it up, read [AGENTS.md](AGENTS.md).

## Features in detail

- **Pick a server** from a configured list (home, dev, test copies) and see its tree; the choice is remembered and can be linked to.
- **Workbench layout:** every page shares a left sidebar: the find box, the views (Tree, Backlog, Kanban, Tracked), the areas with their colour and item count, the **Show done**, **Show dropped** and **Only what's next** switches, and the server picker with refresh and "Updated h:mm" at the bottom. Selecting a node docks its details on the right.
- **Radial graph:** the root in the centre, areas and tasks radiating outward, drawn so a tree of tens of thousands of nodes stays usable: only the top levels load at first, branches load when opened, collapsed branches show how much is hidden.
- **Everything at a glance:** status colours, areas apart from tasks, priority rings, markers for claims, stalled claims, questions waiting on the user, due and overdue dates, the focus list, deferrals, repeats, notes, type and refinement badges (types show an icon, refinements have their own colours, and the Legend lists both; Spokes 0.4.0+; older servers show none) and the actionable next step of an ordered parent. The root is a small accent dot labelled with its title, each area is a pill in its own area colour (six colours, cycling, in the order the areas sit under the root), a node with children is a ring whose green arc shows how much of it is done, and a task is a dot in its status colour. A task of type `epic` stands out on the tree and as a tinted, bold card or row on the boards.
- **Areas:** clicking an area in the sidebar glides the tree to it and fades the other branches; clicking it again clears that. On Backlog and Kanban the areas link to that area's list or board.
- **Find and jump:** the find box (⌘K, Ctrl+K or `/`) asks Spokes' own search as you type (typos, aliases and words in the notes count; Spokes 0.5.0+), matching the loaded nodes locally while it answers or when the server cannot search. Typing `SPOKE-N` always offers a jump, even to a node that is not loaded yet, whose branch is loaded on the way. A pick on Kanban or Backlog pages the card or row in, scrolls to it and makes it glow.
- **Only what's next:** prunes the view to the actionable next steps and the parents above them. On the tree it loads the whole tree (to depth 10, under the usual node cap) so next steps deep down are found.
- **Details on click:** a panel docked on the right of every page (on a phone, a bottom sheet that drags between half and full height and closes with a swipe down): breadcrumb, title, id and chips, a progress bar ("N of M done"), the **Next step** card, actions (**Focus branch** on the tree, **Show in tree** elsewhere, Backlog, Kanban, expand/collapse, and an Actions menu), every field in readable form (dates in the server's time zone), the children list, notes and recent events. Notes are shown as Markdown (headings, lists, task lists, tables, links, code), here and in the larger reader the Notes heading's **Expand** opens; raw HTML shows as text, images as links, and a line starting `Spec:`, `Decision:`, `Acceptance:` or `Evidence:` has its label in bold.
- **Focus on click:** clicking a node also turns the whole tree so that node's spoke (and its label) lies horizontal, glides it to the centre and zooms in (to at least 1×, at most 2×). Drag, scroll or a zoom button stops it part-way; **Fit to view** turns the tree back north-up. With reduced motion set, it jumps without animating.
- **Kanban view:** right-click a node (or press the menu key, or use the link in its details) and pick **View Kanban** to see every node beneath it on a board, one column per status (`/?server=<name>&kanban=<id>`). A **Status / Refinement** toggle above the board switches the columns to refinement, plus a No refinement column (`&group=refinement`); closed tasks have no refinement, so that grouping leaves them out. Columns collapse to a narrow strip (`&collapsed=`), and each shows 50 cards with a **Show more** button. Cards show where they sit below the board's root and a progress bar when they have children; clicking one (or Enter) opens its details in the docked panel. Each ancestor in a card's path is its own button, which opens that ancestor's details instead.
- **Backlog view:** **View Backlog** in the same menu (or **Backlog** in the sidebar, for the whole tree) lists every node beneath it as an indented outline (`/?server=<name>&backlog=<id>`): collapsible branches, a filter by title or `SPOKE-N` plus Type and Refinement dropdowns, all keeping each match's parents (a refinement filter never matches a closed task), a progress ring on each parent row, and the same docked details panel. Kanban and Backlog are plain links: a click stays in the tab, Cmd/middle-click opens a new one, and each page links to the other. On both, the path above the title is clickable: an ancestor opens the same view rooted there, keeping the Show switches, "Only what's next", and the backlog's filters or the board's grouping.
- **Phone layout** (760px wide or less): a top bar with the page title, a View options sheet (tree, areas, show, server) and a find button; a Tree / Backlog / Kanban / Search / Tracked tab bar at the bottom; details as a draggable bottom sheet; boards one column at a time, with a tab per column and a swipe between them (`&col=`, opening on In progress). A long press on a node, card or row opens an action sheet. On the tree only areas and parents are labelled at first; task labels appear when you zoom in.
- **Actions on a node:** right-click (or long-press on touch) for View Backlog/Kanban, Show in tree, expand and collapse, **Isolate** (show only that branch, `&isolate=<id>`, with an Exit bar; Esc leaves it), **Copy ID** and **Copy link** (with a fallback for plain HTTP).
- **Replay:** play a branch's (or the whole tree's) history from its first event, watching it grow, move, get claimed and finish, with each change glowing where it happened.
- **Tracked:** nodes marked tracked through MCP (Spokes 0.15.0+) are listed with their progress. Ones with work still open come first; finished ones go to the bottom.
- **Live enough:** a refresh button and a cheap automatic refresh (ETag/304) that keeps the view, expanded branches and selection.
- **Always read-only:** the viewer never changes the tree. Every edit goes through Spokes' MCP tools.
- **Google sign-in:** the viewer signs its visitor in with Google and lets in one allowed account, for 30 days at a time. See [Sign-in](#sign-in).
- **Later:** viewing other trees with the same shape (such as a future Preferences MCP).


## How it works

```
browser --(page, /api/servers/{name}/...)--> spokes-view --(GET /api/tree, /api/nodes/{id}, /api/history, /api/search)--> Spokes 0.2.0+ (0.6.0+ for the dropped toggle: an older Spokes refuses `include_dropped`, so deploy Spokes first)
```

- One Rust (axum, tokio) binary. The React front-end (`web/`) is built by Vite and embedded into the binary, so the image is one file.
- Fonts are self-hosted and embedded with the rest of the front-end: Atkinson Hyperlegible Next for text and Martian Mono for ids, counts and times (both OFL, through Fontsource). Nothing is fetched from a third-party origin.
- Browsers cannot call Spokes directly (Spokes refuses any request with an `Origin` header), so the backend calls it server to server. The browser only ever sends a server **name**; the URLs live in the configuration and never reach the browser, and the backend never fetches a URL the browser supplied.
- No database and no state: everything comes from Spokes on demand, and the session is a signed cookie.
- **Google sign-in** guards the page and `/api` (see [Sign-in](#sign-in)). With `SPOKES_VIEW_AUTH=off` there is none: anyone who can reach the port can read every configured tree, so keep that to local development or a private network.

### Sign-in

The backend signs the visitor in with Google itself (the OAuth authorization-code flow with PKCE and a state value) and stores nothing: no database, no session table.

- **Without a session**, a page request is redirected straight to Google (there is no login page of the viewer's own) and comes back to the page it asked for. `/api` answers `401` with `{"error", "code": "unauthorized"}`; the page then reloads itself, which sends it through sign-in and back to the same address.
- **Public without a session**, because they hold no tree data and iOS and Chrome fetch icons without cookies: `/health`, the hashed files under `/assets/`, `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-*.png`, `manifest.webmanifest`, Google's way back, `/auth/google/callback`, signing out (`POST /auth/logout`) and the sign-in's own two pages' files (`/auth/signed-out`, `/auth/page.css`).
- **The callback** (`/auth/google/callback`) checks that the `state` is the one this browser began with, trades Google's code for an ID token at Google's token endpoint (over TLS, with the client secret and the PKCE verifier), and accepts it only when it was issued by Google for this client and this sign-in, has not expired, says `email_verified` and names the allowed email (compared without case). The token's signature is not checked, which OpenID Connect allows for a token taken straight from the token endpoint (Core 3.1.3.7). Anything else is refused. A verified account that is not the allowed one gets a page that names it, says it is not allowed and offers **Use another account** (Google's account chooser again, then the page first asked for). The other refusals are plain text: `400` for a sign-in that did not start in this browser or took longer than 10 minutes, `403` for a cancelled sign-in or a refused code, `502` when Google cannot be reached.
- **The session** is the cookie `__Host-spokes-view-session`: the email and an expiry 30 days ahead, signed with HMAC-SHA256 under `SPOKES_VIEW_SESSION_KEY`. `HttpOnly`, `Secure`, `SameSite=Lax`. A forged or expired cookie, or one for an email that is no longer the allowed one, is refused. Changing the key signs everyone out. The sign-in under way (state, nonce, PKCE verifier, the page to return to) rides in a second signed cookie, `__Host-spokes-view-signin`, for 10 minutes.
- **Sign out:** the foot of the sidebar (on a phone, the filter sheet) shows who is signed in, from `GET /api/me`, with a **Sign out** button. It posts to `/auth/logout`, which removes this browser's cookies and lands on `/auth/signed-out`; a request the browser marks as coming from another site is refused. A page the browser restores from memory (Back after signing out) asks who is signed in again and so goes to sign-in. Because nothing is stored, a copy of a session cookie taken elsewhere stays valid until it expires; changing `SPOKES_VIEW_SESSION_KEY` ends them all.
- **Fail closed:** the five sign-in settings are all set, or none is and `SPOKES_VIEW_AUTH=off` says so. Anything else stops startup, so a deploy that loses its secrets never serves the tree openly.
- The request log leaves the query string off `/auth/` paths, because the callback's carries Google's one-time code.

### The page's API

| Endpoint | What |
| --- | --- |
| `GET /health` | `200 ok` |
| `GET /api/me` | `{"email"}`: who is signed in, `null` with sign-in off |
| `GET /api/servers` | `{"servers": [{"name", "status", "version", "message"}]}`; each server is probed at once (`GET /api/tree?depth=0`, 3 s): `status` is `ok`, `unreachable`, `too_old` or `error` |
| `GET /api/servers/{name}/tree?root=&depth=&include_closed=&include_dropped=` | Spokes' `/api/tree` passed through unchanged (body, `ETag`, gzip when the browser accepts it). `If-None-Match` is forwarded, so an unchanged tree is a `304` |
| `GET /api/servers/{name}/nodes/{id}?include_closed=&include_dropped=` | Spokes' `/api/nodes/{id}`, the same way |
| `GET /api/servers/{name}/history?root=` | Spokes' `/api/history` (0.4.0+, the events behind the replay) for the subtree at `root` (default: the whole tree), the same way. A Spokes older than 0.4.0 gives `history_unsupported` |
| `GET /api/servers/{name}/search?q=&limit=&offset=&match=&include_closed=&include_dropped=&scope=` | Spokes' `/api/search` (0.5.0+, its `search` tool's ranked matches with breadcrumb ids), the same way. `q` is trimmed, 1 to 200 characters with a letter or digit, and sent upstream percent-encoded; `limit` is 1 to 50; `offset` is a whole number 0 to 10000 (Spokes 0.14.0+) and `match` is `best`, `any` or `all`, any case (Spokes 0.13.0+); both are forwarded only when sent, so an older Spokes still works for plain searches. A Spokes older than 0.5.0 gives `search_unsupported` |

Every parameter is checked before anything goes upstream: `root` (the history route takes only `root`) and `id` are `SPOKE-12` or `12`, `depth` is 0 to 10, `include_closed` and `include_dropped` are `true`/`false`/`1`/`0` (`include_dropped` is forwarded only when sent; the page always sends both: `include_closed` is its "Show done" box, `include_dropped` its "Show dropped" box), unknown or repeated parameters are refused, server names match the configured list (case-insensitive). Upstream calls use a 3 s connect and 15 s total timeout and never follow redirects. Errors are `{"error": "...", "code": "..."}`:

| `code` | Status | When |
| --- | --- | --- |
| `bad_request` | 400 | A parameter failed validation |
| `unknown_server` | 404 | No server with that name is configured |
| `not_found` | 404 | The node is not in that tree (or an unknown endpoint) |
| `unauthorized` | 401 | No session, or one that is forged, expired or for another email (only with sign-in on). The page reloads into sign-in |
| `unreachable` | 502 | No connection, or a timeout |
| `too_old` | 502 | `/health` answers but `/api` does not: "this Spokes server is older than 0.2.0 and has no read API" |
| `history_unsupported` | 502 | The history route only: Spokes answered "no such endpoint", so it is older than 0.4.0 |
| `search_unsupported` | 502 | The search route only: Spokes answered "no such endpoint", so it is older than 0.5.0 |
| `upstream_error` | 502 | Anything else (a 403 from the server's `SPOKES_ALLOWED_HOSTS`, a 500, ...) |

### Replay

**Replay** (header) replays the selected node's branch, or the whole tree when nothing is selected. It needs Spokes 0.4.0 or later: the button is disabled with a note when the server list reports an older version, and a `history_unsupported` error says the same.

- The page fetches the subtree's history once (`/api/servers/{name}/history?root=`: every node, done and dropped ones too, and every event, oldest first, with moves and status changes already parsed by Spokes) and rebuilds the tree in the browser (`web/src/replay.ts`, pure). A **step** is the events one tool call wrote (same instant, same agent), so a nested plan appears at once.
- What is replayed: which nodes exist, their parent, status, claim and open question. Titles, notes, priority, dates and sibling order show as they are now (the event log keeps no old values). A node moved out of the branch is not shown in that branch's replay. The last step equals the live tree (with the same "Show done" and "Show dropped" filters).
- Controls: ⏮ ◀ ⏯ ▶❘ ⏭, speed 1× (1.2 s a step), 4×, 16×, a scrubber, and keys Space, ←/→, Home/End, Esc. Auto-refresh pauses during replay.
- Each change glows for about 2.6 s: a halo on the node and its branch lit from the root, coloured by what happened (added, done, claimed, asked, moved, reopened, dropped, edited; key in the bar). A change to a node hidden by a filter lights its nearest drawn ancestor. The newest step keeps a steady ring until the next. The blurred glow runs at 1× and when paused; at 4×/16× a cheaper layered stroke is used unless "Full glow at 4×/16×" is ticked (remembered in `localStorage`).
- The view refits as the tree grows or shrinks, until you pan or zoom.

### Search

The box in the header (press `/` to jump to it) finds nodes with Spokes' own search, so it matches what agents get from the `search` tool: typos, aliases and words in the notes count, and the best matches come first. It needs Spokes 0.5.0 or later; against an older server the box is disabled with that note.

- Results appear as you type (150 ms after the last key; a newer query cancels the one in flight), up to 10, each with a status dot (a square for areas), the title, its id and breadcrumb, and why it matched when the title did not (`alias "nas"`, `in notes`). `+N more` says when to add words. "Show done" and "Show dropped" decide whether done and dropped nodes are searched too; when such matches are hidden the list says so.
- ID search (Spokes 0.11.0+): typing `958` or `SPOKE-958` puts that node first, marked with an `ID` badge, so Enter jumps to it. An older Spokes just searches the words.
- When a hit matched only some of the words typed, the keywords it matched show as small chips under its path (`matched: youtube`). Hits that matched all of them, and ID hits, show none.
- When more matches exist than are listed (Spokes 0.14.0+), a "More results" row ends the list; a click, or Enter with it selected by the arrow keys, fetches the next page (`offset` = results listed so far) and appends it. A new query starts again from the top.
- Picking a done or dropped node that the "Show done" / "Show dropped" boxes hide (an ID hit can be one) ticks the needed boxes first, reloads the tree under them, then jumps to it.
- ↑/↓ move (onto "More results" too), Enter or a click picks, Esc clears and closes the list (the detail panel stays open).
- Picking a node loads the branches down to it that are not loaded yet (one `tree` request per gap, using the result's breadcrumb ids), opens them, selects the node (detail panel), centres the view on it and lights it and its branch once. The search box is disabled during replay.

### The graph

- **Layout** (`web/src/layout.ts`, hand-written, no graph library): rings by depth; a crowded ring is pushed out until its nodes fit; each node's wedge of angle is in proportion to what its visible subtree needs, so nodes on one ring are never closer than a fixed spacing. Linear in the visible node count; it runs only when the visible set changes. Edges are straight spokes from the root and "elbows" (out, along the circle between two rings, out) deeper down, so they never cut across the centre.
- **Big trees:** the first load is the top 3 levels (Spokes caps a slice at 2000 nodes); the page opens levels while it stays under about 150 drawn nodes. Opening a node whose children are not loaded fetches that branch (2 levels). A collapsed node shows `+N` (all nodes hidden beneath it). **Expand all** opens every branch, fetching the ones not loaded yet (10 levels per branch), and stops at 3,000 drawn nodes with a notice; **Collapse all** returns to the root and its children. Right-click a node and pick **Close others** to collapse every branch except the path to it and its own open branch. Children cut by the 2000-node cap show as `(+N not loaded)`. Pan and zoom move only a composited layer while the gesture runs, and the SVG is redrawn once it stops, so a frame costs the same with 20 nodes or 2,500. Labels keep a constant size on screen and show only when their wedge has room for them.
- **Refresh:** every loaded slice is re-requested with its ETag every 30 s (while the tab is visible) and on the Refresh button; unchanged slices cost a 304. Expanded branches, pan/zoom and the selected node are kept. The sidebar shows when the data was last updated.

## Running locally

Needs the Rust toolchain (`~/.cargo/bin`) and Node 26 / npm.

```sh
cd web && npm ci && npm run build && cd ..
SPOKES_VIEW_SERVERS="Dev=http://127.0.0.1:8787" SPOKES_VIEW_AUTH=off cargo run --release
# open http://127.0.0.1:8788
```

`SPOKES_VIEW_AUTH=off` runs it without sign-in; without it (and without the sign-in settings) the app refuses to start.

The release binary embeds `web/dist` at compile time, so build the front-end first. A debug build (`cargo run`) reads `web/dist` from disk instead, so `npm run build` is picked up without recompiling. For front-end work, `npm run dev` in `web/` serves the page with hot reload and proxies `/api` to a backend on `127.0.0.1:8788`.

## Configuration

Environment variables only (see `.env.example`):

| Variable | Default | Meaning |
| --- | --- | --- |
| `SPOKES_VIEW_SERVERS` | (required) | The Spokes servers to offer, `Name=URL` pairs separated by commas, in picker order, e.g. `Home=http://192.168.5.100:10050,Dev=http://127.0.0.1:8787`. Names: up to 40 letters, digits, spaces, `-`, `_`, `.`, unique ignoring case. URLs: `http`/`https`, no user info, query or fragment; a path prefix is allowed. A malformed list stops startup with a message naming the bad entry |
| `SPOKES_VIEW_BIND` | `127.0.0.1:8788` (image: `0.0.0.0:8788`) | Listen address |
| `SPOKES_VIEW_LOG` | `info` | `error`, `warn`, `info` (one line per request, including `status=304`), `debug` or `trace` |
| `SPOKES_VIEW_PUBLIC_URL` | (sign-in) | The https address visitors use, e.g. `https://spokes.example.com`: only the site's address, no path. Google sends the browser back to `<that>/auth/google/callback`, which must be among the OAuth client's authorized redirect URIs |
| `SPOKES_VIEW_GOOGLE_CLIENT_ID`, `SPOKES_VIEW_GOOGLE_CLIENT_SECRET` | (sign-in) | The Google OAuth client (type "Web application") |
| `SPOKES_VIEW_ALLOWED_EMAIL` | (sign-in) | The one Google account that may sign in (compared without case) |
| `SPOKES_VIEW_SESSION_KEY` | (sign-in) | Standard base64 of at least 32 random bytes (`openssl rand -base64 32`); signs the cookies. Changing it signs everyone out |
| `SPOKES_VIEW_AUTH` | unset | `off` runs without sign-in (local development, a private network). It is the only value, and it cannot be combined with the sign-in settings |

Sign-in is all or nothing: set the five sign-in settings together, or none of them with `SPOKES_VIEW_AUTH=off`. A partial set, no set without `SPOKES_VIEW_AUTH=off`, a public URL that is not an https address, or a key that is not base64 of 32 bytes or more stops startup with a message that says which.

The Spokes servers need no change: spokes-view sends no `Origin`. If a server sets `SPOKES_ALLOWED_HOSTS`, the `Host` spokes-view sends (the one in its URL) must be in that list.

## Docker

```sh
docker build -t spokes-view:dev .
docker run -d --name spokes-view -p 8788:8788 \
  -e SPOKES_VIEW_SERVERS="Home=http://192.168.5.100:10050" \
  -e SPOKES_VIEW_AUTH=off spokes-view:dev
```

That runs without sign-in. Behind a public address, leave `SPOKES_VIEW_AUTH` out and pass the five sign-in settings instead (the secrets from the deploy tool's environment, never from a committed file).

The image is distroless (no shell), runs as uid 65532, has no volume (no state) and a `HEALTHCHECK` that runs `spokes-view healthcheck` (probes `/health` on `SPOKES_VIEW_BIND`). Ports and the server list are chosen by whoever deploys it (the compose file in `stacks/`), not by this repo.

## Development

Turn the version hooks on once per clone:

```sh
git config core.hooksPath .githooks
```

They bump the version in `Cargo.toml` and `Cargo.lock` (the only version; `web/package.json` stays `0.0.0`) from the commit message and fold it into the commit: `feat:` bumps the minor version, `feat!:` (any `type!:`, or a `BREAKING CHANGE:` line) the major, any other commit that changes code the patch. Commits that touch only docs, `.github/` or `.githooks/` do not bump. CI fails a pull request that changes code without changing the version.

Checks (all run in CI):

```sh
cd web
npm ci
npm run lint          # ESLint (typescript-eslint strict, react-hooks)
npm run format:check  # Prettier
npm run typecheck     # tsc --noEmit (strict)
npm test              # Vitest: layout, tree merging, formatting
npm run build         # web/dist
cd ..
cargo fmt --all --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
```

`scripts/verify` is the end-to-end check: with no argument it builds the app and runs the real binary with sign-in off (page and API open), with stub sign-in settings (the guard: public paths, the redirect to Google, the API's 401) and with missing or contradictory settings (it must refuse to start); `scripts/verify <url>` runs the guard checks against a deployed viewer without signing in (`VERIFY_PUBLIC_URL` names the address Google must return to, default `https://spokes.ogl33t.com`). It also checks the backlog at phone width: locally the open viewer reads a stub Spokes (`scripts/stub-spokes.py`) and headless Chromium (`scripts/phone-rows.mjs`; `VERIFY_CHROME`, else Playwright's Chromium) checks the rows at 390px and 1280px; against a URL it builds the checkout and checks the live site serves the same stylesheet.

`tests/auth.rs` starts the real service with sign-in on against a stand-in for Google's token endpoint and checks: public paths need no cookie, `/api` without one is 401 JSON, a page goes to Google with PKCE and a signed pending cookie, a full sign-in returns to the page asked for and its session opens the API, and that signing out removes the session cookie (and another site cannot), that another account gets the refusal page and no session, that a state mismatch, a missing, forged or expired pending cookie, an unverified email, a token for another sign-in, a cancelled sign-in, a refused code, an unreachable Google, and forged, expired or foreign session cookies are all refused. Unit tests cover the cookie signing, the settings (partial, none, `SPOKES_VIEW_AUTH`, the key, the public URL) and the ID token claims.

`tests/proxy.rs` starts the real service on a random port against stub Spokes servers (a 0.2.0 with `/api`, a 0.1.0 with only `/health`, and a dead address) and checks: the server list and its states (with no URLs leaked), tree pass-through with canonical parameters, 304 pass-through, that a browser's `Origin` is never forwarded, node detail and not-found, unknown server names (no upstream call), unreachable and too-old servers, and that every bad parameter is refused before any upstream call. The search route is checked the same way: canonical upstream parameters with the query percent-encoded, 304 pass-through, no `Origin` forwarded, unknown scope, `search_unsupported` from an older Spokes, and every bad parameter refused before any upstream call (including `offset` and `match`), and that `offset` and `match` are forwarded only when sent. Unit tests cover config parsing, id/depth/boolean parsing, percent-encoding and gzip negotiation. The front-end tests cover replay (moves, claims, recurrence, the closed filter, the last step equalling the live tree, step grouping and glow kinds), the radial layout (spacing on every ring, wedges, thousands of nodes, cycles), merging slices, finding the branches to load on the way to a search result, and date and time formatting.

## CI and releases

- `.github/workflows/ci.yml` (check name `ci`): `npm ci`, ESLint, Prettier, `tsc`, Vitest, the front-end build, `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test --locked` and a non-pushing `docker build`, on every PR, push to `main` and weekly. On PRs: dependency review and the version-bump check.
- `.github/workflows/codeql.yml`: CodeQL for Rust, JavaScript/TypeScript and the workflows, on PRs, `main` and weekly.
- `.github/workflows/release.yml`: on push to `main` and on `v*` tags, reruns `ci`, then builds and pushes `ghcr.io/brandonnorsworthy/spokes-view` (`latest` and `sha-<short>` from `main`; `X.Y.Z` and `sha-<short>` from a tag) and scans it with Trivy (HIGH/CRITICAL fail the job).
- `.github/dependabot.yml`: weekly cargo, npm (`/web`), GitHub Actions and Docker base image updates. Actions are pinned to commit SHAs.

Release process: push to `main`, wait for green, then tag that commit `vX.Y.Z` with the version it carries (written by the hooks) and push the tag.

## Layout

| Path | What |
| --- | --- |
| `src/main.rs` | Process entry: logging, signals, the `healthcheck` subcommand |
| `src/config.rs` | Environment variables, the server list parser |
| `src/lib.rs` | The axum app: `/health`, `/api`, the page, the sign-in guard; request log; security headers (CSP `'self'` only) |
| `src/auth/mod.rs` | The sign-in guard (public paths, 401 for `/api`, redirect for pages) and the Google callback |
| `src/auth/pages.rs`, `src/auth/page.css` | The signed-out page and the refused-account page |
| `src/auth/settings.rs` | The sign-in settings and the all-or-`off` rule |
| `src/auth/session.rs` | The signed session and pending sign-in cookies, the return-path check |
| `src/auth/google.rs`, `src/auth/pkce.rs` | The authorization URL, the code exchange and ID token claims; random tokens and the PKCE challenge |
| `src/api.rs` | The page's API: validation, server lookup, pass-through, errors |
| `src/upstream.rs` | Calls to Spokes: timeouts, too-old and unreachable detection, the probe |
| `src/assets.rs` | The embedded `web/dist` |
| `tests/proxy.rs` | Integration tests against stub Spokes servers |
| `tests/auth.rs` | Integration tests of sign-in against a stand-in for Google |
| `scripts/verify` | The end-to-end check, local or against a deployed viewer |
| `scripts/stub-spokes.py` | A fixed Spokes read API that `scripts/verify` points the viewer at |
| `scripts/phone-rows.mjs` | `scripts/verify`'s phone backlog check in headless Chromium |
| `web/src/Account.tsx` | Who is signed in and the Sign out button |
| `web/src/signIn.ts` | Reloads the page into sign-in when the API answers 401 |
| `web/src/App.tsx` | State: server picker, slices, expansion, refresh, detail |
| `web/src/Graph.tsx` | The SVG graph: nodes, edges, labels, pan/zoom/fit, click-to-focus, keyboard |
| `web/src/focus.ts` | Click-to-focus maths: target view (turn, centre, zoom), animation path, label flipping under a turn |
| `web/src/layout.ts` | The radial layout (pure function) |
| `web/src/treeStore.ts` | Merging loaded slices into one tree (pure) |
| `web/src/Shell.tsx`, `web/src/Sidebar.tsx` | Page shell: sidebar, docked panel; phone top bar, drawer, sheet and tab bar |
| `web/src/FindBox.tsx`, `web/src/find.ts`, `web/src/searchQuery.ts` | The find/jump combobox, its local ranking and the server-search rules (pure) |
| `web/src/areas.ts`, `web/src/useAreas.ts` | Area colour slots and the sidebar's area list |
| `web/src/nextOnly.ts`, `web/src/prefs.ts` | The "Only what's next" filter (pure) and the saved switches |
| `web/src/DetailPanel.tsx`, `web/src/Legend.tsx` | Detail panel and legend |
| `web/src/sheetSnap.ts`, `web/src/useSheetSnap.ts` | The phone details sheet's half/full snapping and drag |
| `web/src/NodeActions.tsx` | Node actions: the touch action sheet, the copy actions and toast, long press |
| `web/src/KanbanCard.tsx` | One board card and its clickable path |
| `web/src/reveal.ts` | Scrolls a picked card or row into view and makes it glow |
| `web/src/replay.ts`, `web/src/ReplayBar.tsx` | Replay: rebuilding the tree at each step (pure), and the replay bar |
| `web/src/HeaderCrumbs.tsx` | The clickable path in the Backlog and Kanban headers |
| `web/src/TypeRefinementChips.tsx` | Type and refinement chips for Backlog rows, Kanban cards and details |
| `web/src/TypeIcon.tsx` | Inline SVG icon per type (bug, feature, chore, idea, epic) |
| `web/src/palette.test.ts` | Checks the refinement colours meet 4.5:1 and the area colours 3:1 (their ink 4.5:1) in both themes |
| `web/public/favicon.svg`, `web/public/favicon-32.png` | The tab icon: the logo mark redrawn for 16-32px, and its 32px PNG fallback |
| `web/public/manifest.webmanifest`, `web/public/icon*.svg`, `web/public/icon*.png`, `web/public/apple-touch-icon.png` | What makes the app installable: the manifest, and the full mark on a tile for home screens (the maskable one with a wider margin) |
| `web/src/installable.test.ts` | Checks the manifest, the icons' sizes, opacity and safe zone, and the links in `index.html` |
| `web/scripts/render-icons.mjs` | `npm run icons`: renders the committed PNG icons from their SVGs with Playwright's Chromium (`npx playwright install chromium`, or `CHROME=<path>`); rerunning reproduces them |
| `web/src/favicon.test.ts` | Checks the tab icon at 16px: nodes 3px across, spokes 1px wide, strokes 3:1 on light and dark tab strips, the PNG fallback linked |
| `web/src/format.ts`, `web/src/api.ts`, `web/src/types.ts` | Formatting and markers, the API client, API types |
