---
date: 2026-12-09
start: 2026-12-09T14:58:28.758Z
end: 2026-12-09T15:39:24.937Z
session: 7f23b412-a2ba-439a-947e-d2da148036f9
title: "Spokes and spokes view sync"
prompts: 4
commits: [0157d39, d81dd22]
---

# Spokes and spokes view sync

## Asked for
Brandon wanted to check the upstream (brandonnorsworthy) repos for spokes and spokes-view and bring the ogl33t forks up to date. Afterwards they asked what Trivy is and what else was new upstream.

## What shipped
- spokes-view: merged upstream `main` (#28 Workbench squash, #31 README, docs and logo, #32 Trivy ignores), keeping the fork-only `docs/plans/` (0157d39, ogl33t/spokes-view#10).
- spokes: merged upstream #37 (README, agent manual, reference docs, logo, MIT license) and #38 (Trivy ignores) as v0.35.1, moving the fork's deploy notes into `docs/reference.md` (ogl33t/spokes#3).
- Accepted glibc CVE-2026-136270 in `.trivyignore` until 2026-12-26: spokes-view v0.17.3 (d81dd22, #11) and spokes v0.35.2 (dbe9c59, ogl33t/spokes#4).
- Deployed both to kdev3 through the stacks `kdev3/spokes` compose (`sha-dbe9c59`, `sha-d81dd22`). Spokes reported 0.35.2; spokes-view served the new bundle.
- Notes appended to SPOKE-455 and SPOKE-388, and the spokes-view repo-quirks memory updated.

## Decisions
- Took upstream's side on spokes-view conflicts, because the fork's code already matched #28.
- Kept the spokes fork's version ahead of upstream's 0.34.1, since the fork carries its own code (schema-4 bridge).
- Brandon approved ignoring the CVE: Debian had a fix (deb13u6) but the distroless base image did not yet. The `.trivyignore` entry says only the deployer's compose file sets the container's environment.
- No separate review of the merges was run: the code was already merged upstream, and the fork's own edits were conflict resolutions, version bumps, deploy notes and the ignore entry.

## Open threads
- The glibc and OpenSSL exceptions expire 2026-12-26.
- spokes-view's PR `ci` fails at dependency review (403) because the fork's dependency graph is off; #10 had that failing check too, and #11 was merged with it. Enabling the graph would clear it.
- Upstream will likely hit the same glibc CVE; the ignore entry may be worth adding there.
- Offered to delete the landed branches `workbench`, `upstream/type-stage-icons` and `upstream/views-and-focus` (local and origin); no answer yet.
- Upstream has only unmerged Dependabot PRs; spokes-view's TypeScript 6→7 bump (#2) is the one likely to need code changes.
- Stacks pins are still set by hand until both repos' CI gets the bump step.

## Notes
- Release builds run in the `release` workflow, separate from `ci`; watch the right run.
- Trivy writes findings to the `trivy-report` artifact, not the job log. Download it with `gh run download -n trivy-report`.
- A `sed` edit using `#` as delimiter clashed with the compose file's `#` comments; redone in Python.
