# Audit findings: maintenance

Lane 4 of the December 2026 audit: dependencies, dead code, types, tests and CI, docs drift, developer
setup, deploy and release wiring. Audited at `f393696` (prod, 2026-12-09).

Severity: **P0** live harm now · **P1** fix this week · **P2** fix soon · **P3** tidy-up.
"Sabari" marks items only a repo admin can do (settings, secrets, decisions).

## Summary

CI is real and green: every PR and every push to `prod`/`dev` runs install, lint, format check,
typecheck, unit/API tests, build and the Playwright journeys, gathered under one `ci-ok` check
(`.github/workflows/ci.yml`). The gaps are around it: nothing enforces `ci-ok` before merging,
Dependabot has never run, the Docker images Railway deploys are never built by CI, typecheck
covers about a fifth of the code, and the server ships web-framework versions with published
advisories (probed: no exploitable path found).

| ID   | Sev | Finding                                                                     | Fix                   |
| ---- | --- | --------------------------------------------------------------------------- | --------------------- |
| M-01 | P2  | `hono` / `@hono/node-server` / `dompurify` have published advisories        | #85                   |
| M-02 | P1  | `prod` has no branch protection; `ci-ok` isn't required                     | Sabari (settings)     |
| M-03 | P1  | Dependabot has never opened a PR; security updates are off                  | Sabari (settings)     |
| M-04 | P2  | Neither Docker image is built in CI; Railway is the first to build them     | #86                   |
| M-05 | P2  | A release of only `slack-bot` fails `pack-npm`, turning the Release run red | Report only (publish) |
| M-06 | P2  | The release PR never runs CI (`RELEASE_PLEASE_TOKEN` missing)               | Sabari (secret)       |
| M-07 | P2  | Typecheck covers 32 files; `packages/` isn't in `tsconfig.json` at all      | #87 (step 1)          |
| M-08 | P2  | Transitive `cross-spawn` (critical, Windows-only) and `ws` (high, DoS)      | #85                   |
| M-09 | P2  | Docs drift (wrong numbers, missing env vars, missing release component)     | #95                   |
| M-10 | P2  | Docs disagree on the branch flow (`dev` → `prod` vs straight to `prod`)     | Sabari (decision)     |
| M-11 | P3  | Dead exports                                                                | #94                   |
| M-12 | P3  | Outdated dependencies, several majors behind                                | Later, one PR each    |
| M-13 | P3  | 40 remote branches, 37 already merged; auto-delete is off                   | Sabari (settings)     |
| M-14 | P3  | Unit tests time out on a loaded machine (15 s budget)                       | Note                  |
| M-15 | P1  | CI flake: a refused description's reason replaced by a wall-clock timeout   | #82                   |

## Findings

### M-01 (P2) Server and web dependencies with published advisories

`pnpm audit` on `f393696`: 1 critical, 4 high, 7 moderate, 1 low (the critical and three of the highs are M-08).

Shipped in the server image:

- `hono` 4.13.14 (needs ≥ 4.13.16): five advisories. The relevant one is "RegExpRouter skips
  wildcard middleware for some route sets and for paths with an encoded line terminator": the app
  applies its CSRF check and `Cache-Control: no-store` as wildcard middleware
  (`server/app.js:122-133`). Probed against the real app (`app.request`, no CSRF header): every
  route with a `:param` still runs the middleware when the value holds `%0A`, `%0D`, `%E2%80%A8` or
  `%E2%80%A9` (403 "Missing request header"). Paths that match no route skip it:
  `POST /api/bots%0A` gets Hono's bare `404 Not Found` instead of the API's JSON 404 with `no-store`. No
  bypass of a handler was found, so this is P2, not P1. The others (`mount()`, `csrf()`,
  `validator('form')`, `css`) cover features the app doesn't use.
- `@hono/node-server` 2.1.5 (needs ≥ 2.1.6): backslash read as a path separator (bypasses path-based
  rules at a proxy; Railway's edge has none), and a process crash on `ECONNRESET` during a WebSocket
  upgrade (the app has no WebSocket routes).

Shipped in the web bundle:

- `dompurify` 3.4.17 (needs ≥ 3.5.0): two `SAFE_FOR_TEMPLATES` bypasses. The app's config
  (`src/ui/helpers.js:10-17`) doesn't set `SAFE_FOR_TEMPLATES`, so it's not exploitable as used, but
  this is the HTML sanitiser for user content and should stay current.

Fix: bump all three within their current major, with a test that an encoded-newline path still gets
the API's middleware.

### M-02 (P1, Sabari) Nothing enforces CI before merging to `prod`

`gh api repos/:owner/:repo/branches/prod/protection` → `Branch not protected`; no rulesets.
`docs/ci-and-releases.md:28-29` says protection "needs a paid plan", but the repository is public,
and branch protection and rulesets are free on public repositories. A red PR can be merged and
anyone with write access can push to `prod`, which Railway deploys.

Settings to turn on (Settings → Rules → Rulesets → New branch ruleset, target `prod`; same for `dev`
if it stays):

- Restrict deletions; block force pushes.
- Require a pull request before merging (0 approvals is fine for a solo maintainer; allowed merge
  method: squash, plus merge commits if `dev` → `prod` merges continue, see M-10).
- Require status checks to pass: **`ci-ok`** only (it already fails when any of `lint`,
  `typecheck`, `test`, `build`, `e2e` or `pr-title` fails, so new jobs never need adding here).
  Tick "Require branches to be up to date before merging".
- Bypass list: the release-please GitHub App/token only if its release PR can't otherwise pass
  (see M-06).

### M-03 (P1, Sabari) Dependabot has never opened a PR

`.github/dependabot.yml` has been on the default branch since 2026-11-05 (npm weekly, GitHub Actions
weekly, Docker weekly), yet `gh pr list --author app/dependabot --state all` returns nothing, though
31 packages are outdated (M-12).

When the audit started, `GET /dependabot/alerts` answered "Dependabot alerts are disabled for this
repository", and secret scanning and push protection were off. That's how M-01 went unnoticed. They
were turned on during the audit (2026-12-10: 13 open alerts, secret scanning and push protection
enabled). Still off: `dependabot_security_updates`.

Still to do (Settings → Code security): turn on Dependabot security updates, and check Insights →
Dependency graph → Dependabot for the version-update job's last run and its errors. Weekly version
updates should have opened PRs for M-12 by now.

### M-04 (P2) The Docker images are only ever built by Railway

`ci.yml` builds the client with Vite but never runs `docker build`. Railway builds the root
`Dockerfile` after a merge to `prod`, so a broken Dockerfile (for example a workspace package added
without its `COPY packages/<name>/package.json` line, `Dockerfile:7-10`) is found by a failed
production deploy, not by the PR. The Slack bot's image (`packages/slack-bot/Dockerfile`) isn't
built anywhere in CI either.

Fix: a `docker` job in `ci.yml` that builds both images (no push) and starts the app image to hit
`/api/health`, feeding `ci-ok`.

### M-05 (P2, report only) A slack-bot-only release fails the Release workflow

`release-please-config.json:38-44` versions `packages/slack-bot`, so a release with only bot changes
sets `paths_released` to `["packages/slack-bot"]`. `check-npm` and `pack-npm` run when
`paths_released` contains `packages/` (`.github/workflows/release-please.yml:43,68`); `pack-npm`
loops only over client, cli and mcp (`:97`), packs nothing, and its upload has
`if-no-files-found: error` (`:125`), so the run fails. `docs/ci-and-releases.md:157-162` notes a
failed release run can hold up Railway's "Wait for CI" deploy.

Fix (not made here: this audit doesn't change publishing): give the `release-please` job an
`npm_released` output (true when `packages/client`, `packages/cli` or `packages/mcp` is in
`paths_released`) and gate the three npm jobs (`:43,68,131`) on it. Document slack-bot as a fourth release component
(`docs/ci-and-releases.md:106-118` lists three).

### M-06 (P2, Sabari) The release PR runs no checks

PR #76's only check is CodeRabbit (skipped); its CI run is `action_required`. The workflow
falls back to `GITHUB_TOKEN` (`release-please.yml:33`), and PRs opened with it don't trigger
workflows. The push CI after merge still runs, so nothing unchecked reaches the code, but once
M-02 requires `ci-ok`, the release PR can't be merged at all.

Fix: add a `RELEASE_PLEASE_TOKEN` secret (fine-grained PAT or GitHub App token with contents and
pull-requests write on this repo only), as the workflow comment already suggests.

### M-07 (P2) Typecheck covers a fifth of the code

`tsconfig.json`: `checkJs: false`, `strict: false`, `include: ["server", "src"]`; only files that
start with `// @ts-check` are checked: 32 of ~150 source files. `packages/` isn't included, so the
published npm packages (`client`, `cli`, `mcp`) and the Slack bot are never typechecked on their
own; `packages/client/dates.js` is checked only because the server imports it.

Unchecked files that matter most: `server/routes/auth.js`, `server/lib/crypto.js`,
`server/api/middleware.js` (auth); `server/sync/engine.js`, `server/routes/data.js`,
`src/shell/sync.js` (sync); `server/api/v1.js`, `server/api/v1-more.js` (REST);
`packages/client/index.js`, `packages/client/config.js`; `packages/mcp/src/tools.js`.
`docs/ci-and-releases.md:68` overstates coverage ("all of server/ outside routes and scripts").

Fix, in steps: add `packages` to `include` and `@ts-check` the shared client (`index.js`,
`config.js`) first, since every client depends on it; then the auth and sync files, one PR each,
coordinated with lane 3, who own those files.

### M-08 (P2) Transitive advisories outside the server image

- `cross-spawn` < 7.1.1 (1 critical, 2 high, all Windows-only command/argument injection) via
  `@modelcontextprotocol/sdk` (root devDependency, tests only) and
  `@langchain/mcp-adapters` → `@modelcontextprotocol/client` (Slack bot). Not reachable on the
  Linux images, but it's a published critical in a dependency the bot runs.
- `ws` < 8.23.0 (high, memory DoS through unbounded pong replies) via `@slack/socket-mode` and
  `langsmith` in the Slack bot. The bot's Socket Mode connection is to Slack only.

Fix: update the parents, or a `pnpm.overrides` floor for `cross-spawn` and `ws` where parents lag.

### M-09 (P2) Docs drift

Verified by reading both the doc and the code:

- `docs/api-mcp-cli-eval.md:29,108-112`: tool-list budget 3,900 chars and "6 read-only tools"; the
  test allows 17,000 / 18,500 / 5,000 (`packages/mcp/test/mcp.test.js:1176-1178`) and there are
  14 read-only, 35 write and 38 admin tools (`packages/mcp/README.md:182-183`).
- `.env.example:1` and `docs/configuration.md:8` say the example is complete; it lacks
  `UPLOAD_QUOTA_MB`, `MIN_FREE_DISK_MB`, `UPLOADS_PER_HOUR` (`server/config.js:77-80`).
- `docs/ci-and-releases.md:68`: type-check coverage overstated (M-07).
- `docs/ci-and-releases.md:106-118`: three release components; there are four (M-05).
- `docs/deployment.md:10-12`: the image's contents omit `packages/client` and `packages/mcp/src`
  (`Dockerfile:24-25`).
- PostHog analytics (#74): not in `docs/security.md` (its CSP list at `:178-180` lacks the
  `connect-src` that `server/app.js:98` sets) or `docs/architecture.md`.
- `README.md` project tree: `server/lib/clock.js`, several `src/core/` files, `test/core/`,
  `packages/slack-bot/test` and `scripts/` missing.
- Undocumented variables: `SLACK_SIGNING_SECRET`, `HOST` (`packages/slack-bot/src/config.js:43-50`,
  missing from the bot README's table), `NO_COLOR` (CLI), the `STAGING_*` variables of
  `packages/slack-bot/scripts/seed-staging.js:14-15`, `ANDROID_KEY_ALIAS` /
  `ANDROID_KEY_PASS_FILE` (`apps/android/build.sh:11-13`).

Checked and matching: every pnpm script in the README, all 82 REST routes in `docs/api.md`, all
38 MCP tools and both resources, every CLI command and flag, every server variable in
`docs/configuration.md`, and every relative link and anchor in the docs.

### M-10 (P2, Sabari decision) Which branch flow is current?

`AGENTS.md:4`, `docs/ci-and-releases.md:5-19` and `packages/slack-bot/README.md:149` say work
branches come from `dev`, land on `dev` (staging), and `dev` is merge-committed into `prod`.
`README.md:134,141` say branch off `prod` and squash into `prod`. Both happen: #75 (2026-12-09)
merged `dev` into `prod`, and `prod` is now 13 commits ahead of `dev` (release commits and merges
never merged back). This audit's PRs go straight to `prod`, which the docs allow only for urgent
fixes. Decide one flow; the docs PR will then make all four places say it, and `ci.yml`'s
`push: [prod, dev]` follows.

### M-11 (P3) Dead code

Exported and used nowhere, not even in their own file (`git grep` across the repo, tests included):

- `src/core/utils.js:81` `zonedMs`, `:90` `toDate` (`$$` at `:11`, first reported dead, has 28 uses)
- `src/shell/render.js:38` `ROUTE_ICONS`
- `packages/slack-bot/src/tools.js:376` `WRITE_TOOLS`
- `server/api/bots.js:15` `isBotAddress` (and `server/lib/mailer.js:21` repeats its regex),
  `server/lib/crypto.js:90` `verifyTotp`: both in lane 3's files, listed for them below.

About 90 more names are exported but used only inside their own file (mostly `src/` UI modules);
harmless, not worth a PR on their own. No unreferenced files, no `@ts-ignore`, no
TODO/FIXME, no stray `console.log` outside intended CLI output.

### M-12 (P3) Outdated dependencies

Within range (a lockfile refresh): `@langchain/*`, `@slack/bolt`, `chat`/`@chat-adapter/slack`,
`@json-render/*`, `langchain`, `sanitize-html`, `posthog-js`, `@types/node`, `@playwright/test`,
`prettier`. Majors behind: `vite` 6 → 8, `vitest` 4 → 5, `eslint`/`@eslint/js` 9 → 10, `globals`
15 → 17, `hono` 4 → 5, `web-push` 3 → 4, `lucide` 0.460 → 1.x, `concurrently` 9 → 10. Each major
is its own PR with its own verification; once Dependabot runs (M-03) it will open them.

### M-13 (P3, Sabari) Stale branches

40 remote branches besides `prod`. All PRs below are merged (squash-merged, so `git branch --merged`
doesn't see them); the branches are safe to delete:

`chore/npm-public-packages` (#18), `chore/slack-bot-first-release-0.1.0` (#32), `ci/dev-staging`
(#23), `ci/npm-publish` (#15), `feat/android-assetlinks` (#47), `feat/android-twa` (#49),
`feat/api-mcp-cli` (#11), `feat/api-parity` (#29), `feat/bot-members` (#14), `feat/phone-layout`
(#50), `feat/posthog` (#74), `feat/slack-bot` (#24), `feat/slack-bot-rich-cards` (#40),
`feat/slack-project-alerts` (#66), `fix/api-client-rate-limit-and-http-boot` (#27),
`fix/api-mcp-cli-review` (#12), `fix/due-time-clients` (#42), `fix/due-time-structure` (#41),
`fix/form-focus-jump` (#21), `fix/form-ui-bugs` (#57), `fix/keep-click-away` (#58),
`fix/keep-form-drafts` (#54), `fix/modal-stays-on-click-away` (#60), `fix/overview-portfolio`
(#64), `fix/phone-tasks` (#71), `fix/push-device-state` (#48), `fix/review-51` (#53),
`fix/revoke-keys-on-password-change` (#17), `fix/slack-bot-audit` (#28), `fix/state-machine-fixes`
(#43), `fix/task-latest-comments` (#35), `fix/time-zones` (#44), `fix/totp-replay-window` (#56),
`fix/ui-issues` (#62), `t3/report-partial-failures` (#36), `t3/sort-all-open-tasks-by-due-date` (#34).

Not merged, keep:

- `dev`: long-lived (M-10); nothing on it is missing from `prod`.
- `release-please--branches--prod`: release-please's PR #76.
- `fix/sync-modal-on-click-away`: open PR #61 from an outside contributor, targeting `dev`.
- `pr-assets`: one commit, "docs: screenshots for the Android app PRs", no PR; likely the image
  host for PR descriptions, so deleting it would break those images.

Turn on Settings → General → "Automatically delete head branches" (currently off).

### M-14 (P3) Unit tests time out on a busy machine

`pnpm test` passes in CI in 96 s. On the shared audit box (4 cores, load ~30) the same suite took
878 s and 14 tests failed, every one a 15 s `testTimeout` (`vitest.config.js:8`), mostly scrypt-heavy
auth tests and spawned MCP/CLI processes. Not a CI problem; worth knowing before reading a local red
run as a regression.

### M-15 (P1) CI flake: a stall turns a refused description's reason into a timeout

PR #80 (docs only) failed `test` at `test/server/audit-fixes.test.js:83`: a 100,001-character
description came back 413 "takes too long to process" instead of 400 "Keep it under 100,000
characters". `richDesc` (`server/sync/rules.js`) times its checks on the wall clock against a 500 ms
budget and threw the timeout before the check's own refusal; a GC pause after the test's previous
2 MB request is enough to cross it. Fixed in #82: a description the checks refused keeps its reason
(the time still counts against the request), with tests that simulate the stall.

## Deploy and release wiring (asked to report)

- **Merging to `prod` deploys.** Railway's `production` environment watches `prod` and deploys each
  push once its GitHub checks finish ("Wait for CI"); its settings live on the Railway service, not
  in the repo (`docs/deployment.md`, Railway section). `dev` deploys to `staging` the same way.
  GitHub shows these as the `sudo-tracker / production` and `sudo-tracker / staging` environments.
  No GitHub Actions job deploys; there's no Vercel/Netlify/Fly config.
- **Release-please** (`release-please.yml`) runs on every push to `prod`, keeps one release PR open
  (#76 now), and on merge tags `vX.Y.Z` (app) plus `client-v…`, `cli-v…`, `mcp-v…`, `slack-bot-v…`.
- **npm publish** happens only when that release PR is merged and includes a package:
  `check-npm` (lint, typecheck, test) and `pack-npm` (packs without installing) must pass, then
  `publish-npm` publishes the tarballs with npm trusted publishing (OIDC, no stored token) through
  the `npm` environment, which only `prod` may deploy to. Well isolated. Issues: M-05, M-06.

## For other threads

Found while auditing; not fixed here.

**Lane 3 (backend, auth):**

- **Auth is not Clerk** (standard rule 1). Sign-up, passwords (scrypt), sessions, TOTP two-factor,
  device trust and API keys are all home-grown: `server/auth.js`, `server/routes/auth.js`,
  `server/lib/crypto.js`, `server/api/middleware.js`, `server/api/keys.js`. The CLI and MCP use API
  keys issued from that system.
- `server/sync/schemas.js:130` accepts any `\d{2}:\d{2}` time (e.g. `99:99`); `server/sync/rules.js:155`
  and `server/api/schemas.js:612` use the strict `([01]\d|2[0-3]):[0-5]\d`.
- `server/lib/mailer.js:21` repeats `isBotAddress` (`server/api/bots.js:15`, otherwise unused);
  `server/lib/crypto.js:90` `verifyTotp` is unused.
- Code choosing its own `'UTC'` default, against AGENTS.md's clock rule: `server/auth.js:192`
  (`relTime`), `packages/slack-bot/src/alerts.js:14`.
- `YYYY-MM-DD` regex copied in `server/api/schemas.js:31,616`, `server/sync/schemas.js:129`,
  `server/sync/rules.js:154` instead of `isAllDay` from `packages/client/dates.js`.

**Lane 2 (MCP and API parity):**

- Status, priority, repeat and permission lists hard-coded in `packages/mcp/src/tools.js:33-37`,
  `packages/slack-bot/src/tools.js:27-28`, `packages/cli/src/commands.js:14-18` instead of one shared
  module; the MCP repeat list adds `'none'`.
- `server/api/schemas.js:381` hard-codes filter fields that `server/sync/schemas.js:28` imports as
  `FILTER_FIELDS`; view types and settings lists are repeated (`server/api/schemas.js:387,420-429,639`,
  `server/sync/schemas.js:133`, `src/core/store.js:13-17`).
- The CLI's `--help` (`packages/cli/src/cli.js:36-37`) says dates use "this computer's clock (or TZ)";
  the code and README use the person's saved zone first (`packages/cli/src/clock.js`).
- "This computer's zone" helper written twice: `packages/cli/src/clock.js:9`,
  `packages/mcp/src/tools.js:47`.

**Lane 1 (UI):**

- The production build warns of a chunk over 500 kB: `dist/assets/module.full.no-external-*.js`
  (868 kB minified) is PostHog's full bundle. It's already its own lazily imported chunk, loaded
  only on the live host (`src/core/analytics.js`), so this is a warning to silence
  (`build.chunkSizeWarningLimit` or a `manualChunks` note), not a load-time cost for most pages.
