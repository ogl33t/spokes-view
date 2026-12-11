See [AGENTS.md](AGENTS.md) for how to work in this repo.

## Factory
- Check: `cd web && npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build && cd .. && cargo fmt --all --check && cargo clippy --locked --all-targets -- -D warnings && cargo test --locked`
- Run: `cd web && npm run build && cd .. && SPOKES_VIEW_SERVERS=Home=http://kdev3:10050 cargo run` (or `npm run dev` in `web/` for the front-end alone; see docs/reference.md)
- Deploy: kdev3/spokes in the stacks repo (service `spokes-view`, image `ghcr.io/ogl33t/spokes-view:sha-<7>`)
- Live: http://kdev3:10060 (LAN)
- Smoke: `curl -fsS http://kdev3:10060/health`, then grep the served `/assets/*.js` for a string new in the release (there is no version endpoint), and open the changed view in a browser
- Database: none (reads Spokes over HTTP)
- Exposed: yes (joins `cloudflared_default`)
- Data: disposable (the viewer is read-only and stores nothing)
