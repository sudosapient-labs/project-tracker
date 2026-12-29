# Sudo Sapient

A calm, structured project management workspace: home dashboard, inbox, my tasks, projects with
board / list / table / calendar / timeline / files views, members, teams, activity and settings.
One self-hosted workspace per deployment, with real accounts, two-factor sign-in, invites, live
updates, file storage, email and push notifications, and an installable app (PWA).

![Sudo Sapient home dashboard](docs/preview.png)

## Stack

- **Client:** plain JavaScript ES modules and CSS, no UI framework, bundled by [Vite](https://vite.dev).
  Icons are a build-time subset of [Lucide](https://lucide.dev).
- **Server:** [Hono](https://hono.dev) on Node.js 24, with Node's built-in SQLite (`node:sqlite`) and
  [zod](https://zod.dev) validation. Email through [Resend](https://resend.com), Web Push through
  `web-push`.
- **Tests:** [Vitest](https://vitest.dev) API tests against an in-memory database, and
  [Playwright](https://playwright.dev) user journeys against a built app.

## Getting started

Requires Node.js 24 (`.nvmrc`) and pnpm (`corepack enable`).

```bash
pnpm install
pnpm dev            # API on :8787 + Vite on http://localhost:5173 (proxies /api), both reloading
pnpm db:seed        # optional: load the demo workspace; sign in as hello@sudosapient.dev / sapient-demo-123
```

Open http://localhost:5173 and sign up: locally the first account needs no setup link, becomes the
workspace **Owner** and goes through setup. Without `RESEND_API_KEY`, emails (verification, reset,
invites) are printed with their links to the API console, and the verify and reset screens offer the
link directly. The local database is `data/sudo-sapient.db`; delete `data/` to start over.

| Script           | What it does                                                                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`       | `dev:server` (API, `NODE_ENV=development`, restarts on change) + `dev:web` (Vite)                                                             |
| `pnpm build`     | client production build in `dist/`                                                                                                            |
| `pnpm start`     | production server (`NODE_ENV=production`): API + `dist/` on :8787                                                                             |
| `pnpm preview`   | `build`, then `start`                                                                                                                         |
| `pnpm db:seed`   | load the demo workspace into an empty development database                                                                                    |
| `pnpm db:backup` | copy the database and new uploads to `BACKUP_DIR` (see [operations](docs/operations.md#backups))                                              |
| `pnpm test`      | API tests (Vitest, in-memory database); `pnpm test:watch` to re-run on change                                                                 |
| `pnpm test:e2e`  | build, start a throwaway server on :8790, run the Playwright journeys, then the phone checks in `e2e/phone/` (`test:e2e:run` skips the build) |
| `pnpm lint`      | ESLint                                                                                                                                        |
| `pnpm typecheck` | `tsc` on the files that opt in with `// @ts-check`                                                                                            |
| `pnpm format`    | Prettier (`pnpm format:check` only checks, as CI does)                                                                                        |

The e2e journeys need a browser once: `pnpm exec playwright install chromium`.

### Scripts, terminal and AI assistants

Create a personal API key in **Settings → API**, then use the REST API (`/api/docs`), the
[`sudo-cli`](packages/cli/README.md) command, or connect Claude, Cursor or another MCP client to
`/api/mcp` ([setup](packages/mcp/README.md)). Keys act as you, and changes show live in the app as
"you via CLI" or "via Claude". See [Public API, MCP and CLI](docs/api.md).

### Slack

[Sudo Tracker](packages/slack-bot/README.md) is a Slack agent, run as its own service: mention it in a thread
to file tasks, update them or ask about work. It acts as a bot member, within what the person asking can see
([roadmap](packages/slack-bot/ROADMAP.md)).

## Documentation

- [Architecture](docs/architecture.md): how data flows, layers, conventions and the permission model
- [Configuration](docs/configuration.md): every environment variable and its default
- [Deployment](docs/deployment.md): Railway, and any other Docker host
- [Security](docs/security.md): authentication, sessions, API keys, CSRF, rate limits, content security
- [Public API, MCP and CLI](docs/api.md): personal keys, `/api/v1`, the MCP server and `sudo-cli`
  ([evaluation](docs/api-mcp-cli-eval.md))
- [Operations](docs/operations.md): backups and restore, logging, scheduled jobs, known limits
- [CI and releases](docs/ci-and-releases.md): the checks, versioning, the `main` → `prod` rename
- [Android app](apps/android/README.md): the Trusted Web Activity, building and signing the APK, installing it
- [iOS app](apps/ios/README.md): the WKWebView shell, building for the simulator, Universal Links
- [Changelog](CHANGELOG.md)

## Project structure

```
index.html              HTML entry; loads src/main.js
public/                 copied as-is into dist/: service worker (sw.js), web app manifest,
                        logo.svg, icon.svg, favicon.svg, icons/ (PNG app icons)
src/
  main.js               entry: imports styles and modules, then boots the app
  styles/               index.css imports the rest in cascade order; tokens.css holds the design
                        tokens; views/ (list, board, table, calendar, timeline, projects & files)
                        and pages/ (settings, auth & onboarding)
  core/                 depends on nothing else in the app; the server imports parts of it too
    access.js           project permissions, shared by client and server
    rich-text.js        the rich-text allowlist, shared by both sanitisers
    api.js              HTTP client for /api, uploads included (adds the CSRF header)
    store.js            state (S) and lookups
    constants.js  file-types.js  icons.js  theme.js  utils.js
  ui/                   shared render helpers (incl. DOMPurify), toasts, the select dropdown
  shell/                render loop and router, layout, skeletons, view engine, sync with the server
  components/           task list renderer
  pages/                one module per route
  views/                project views: board, table, calendar, timeline, files, overview
  overlays/             task drawer, modals, popovers, context menu, command palette
  features/             teams, subtasks, archive (rendering)
  actions/              user actions, event wiring, keyboard shortcuts, drag and drop, session (auth),
                        account, push
server/
  index.js              process entry: HTTP server, housekeeping, scheduled jobs, backups, shutdown
  app.js                Hono app: routes, security headers, body limits, static files in production
  config.js             environment → config (see docs/configuration.md)
  db.js  repo.js        SQLite connection, migrations, transactions; one table per synced collection
  auth.js               sessions, device cookies, CSRF guard
  api/                  public API (/api/v1): route table, schemas + OpenAPI, personal keys, middleware
  notify.js  jobs.js    notifications (+ email, push); reminders, digests, housekeeping
  routes/               /api/auth, /api/files, data (bootstrap, sync, events, export, push), workspace,
                        /api/keys, /api/docs, /api/mcp
  sync/                 bootstrap graph, sync engine, per-collection rules and schemas
  lib/                  backup, crypto, http helpers, mailer (Resend), push, rate-limit, rich-text
  migrations/           applied on start in name order: .sql, or .js exporting `default (db)` for data fixes
  scripts/              backup.js; seed-demo.js + demo-data.js (development only)
packages/
  client/               @sudosapient/client: fetch client for /api/v1, shared CLI/MCP config
  mcp/                  @sudosapient/mcp: MCP server (stdio `sudo-mcp`; hosted at /api/mcp)
  cli/                  @sudosapient/cli: the `sudo-cli` command
  slack-bot/            @sudosapient/slack-bot: Sudo Tracker, the Slack agent (LangChain; its own service)
apps/
  android/              the Android app: a Trusted Web Activity generated by Bubblewrap; build.sh signs the APK
  ios/                  the iOS app: a WKWebView shell generated by XcodeGen; build.sh builds for the simulator
test/server/            API tests (Vitest); packages/*/test hold the MCP and CLI tests
e2e/                    user journeys (Playwright); serve.js starts the throwaway server
docs/                   documentation and the README screenshot
Dockerfile              production image (see docs/deployment.md)
docker-entrypoint.sh    hands root-owned volume mounts to `node`, then drops to it
.github/                CI and release workflows, Dependabot, pull request template
```

## Contributing

Branch off `prod`, open a pull request, and wait for the `ci-ok` check: it runs lint, the format
check, the type check, the API tests, a production build and the e2e journeys in parallel where it
can (`.github/workflows/ci.yml`). Title the PR as a [Conventional Commit](https://www.conventionalcommits.org)
(`feat: add task templates`, `fix: keep the drawer open on save`); CI checks it.

## How we release

1. PRs are squash-merged into `prod`, so each PR title is one commit message.
2. After every push to `prod`, [release-please](https://github.com/googleapis/release-please) opens
   or updates a **release PR** with the next version and `CHANGELOG.md` entries, worked out from those
   titles (`fix:` patch, `feat:` minor).
3. Merge the release PR when you want to cut a version. That tags `vX.Y.Z` on `prod` and creates the
   GitHub release. Don't edit the changelog or `version` by hand.

Merging to `prod` is what Railway deploys; cutting a version doesn't deploy anything by itself. Setup
notes (tokens, repository settings) are in [CI and releases](docs/ci-and-releases.md).
