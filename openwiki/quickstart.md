---
type: Quickstart
title: Quickstart
description: What Sudo Tracker is, how to run it locally and in production, where each part of the repository lives, and which wiki page to read before changing something.
tags: [quickstart, setup, repository-map, change-routing]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:29:42.408Z
sources:
  - id: openwiki-source-5f5b95b3d6a215fa02ceb945
    resource: repo://.env.example
  - id: openwiki-source-164e2da859b5277df81c7d94
    resource: repo://.github/workflows/ci.yml
  - id: openwiki-source-7c03237a6b57ffb3e526a51b
    resource: repo://.nvmrc
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-711af934117be9e78eb01aef
    resource: repo://docs/ci-and-releases.md
  - id: openwiki-source-f8d10828394c4129061d5b0e
    resource: repo://index.html
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-b1c6e23d77e19ee8047e6ca6
    resource: repo://packages/cli/src/cli.js
  - id: openwiki-source-424c11a0927114c7d1aefa13
    resource: repo://packages/client/values.js
  - id: openwiki-source-c7802183018db9a1a6efecd1
    resource: repo://packages/slack-bot/src/config.js
  - id: openwiki-source-40275cb92c3610938f16ade3
    resource: repo://pnpm-workspace.yaml
  - id: openwiki-source-e21de4e070e82eb7a1025ce0
    resource: repo://public/manifest.webmanifest
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-c99dcdd9279d08fcd33679b1
    resource: repo://scripts/capture-mocks.js
  - id: openwiki-source-1f9f44b5640ea5024e39c79b
    resource: repo://scripts/monochrome-icon.js
  - id: openwiki-source-40d292173308c5f380cb3214
    resource: repo://server/api/openapi.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-af0a28d68220442f3202d3c1
    resource: repo://server/app.js
  - id: openwiki-source-d849069a764ee8171c755bd7
    resource: repo://server/config.js
  - id: openwiki-source-4e8bbe724044e4f4062cbfda
    resource: repo://server/index.js
  - id: openwiki-source-354d58e4e87d9730ecc6beff
    resource: repo://server/lib/mailer.js
  - id: openwiki-source-74a91ec80c8d34f97e27a2d5
    resource: repo://server/routes/auth.js
  - id: openwiki-source-864d1121b7a949712e27ee40
    resource: repo://server/routes/mcp.js
  - id: openwiki-source-9e47b655b25d39a7a752b685
    resource: repo://server/scripts/seed-demo.js
  - id: openwiki-source-d108f687449b962ddcdaeba8
    resource: repo://src/main.js
  - id: openwiki-source-cfd95a83fa84f5460abd954a
    resource: repo://src/shell/sync.js
  - id: openwiki-source-581dc5746c844c4ee0b781c7
    resource: repo://vite.config.js
  - id: openwiki-source-1f12f4f91f4aafb3dd101d62
    resource: repo://vitest.config.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:26:59.156Z" }
---

# Quickstart

Sudo Tracker is a self-hosted project management app. One deployment holds one workspace, with projects, tasks, comments, files, members and teams. People use it through the web app, an Android app, a REST API, a CLI, an MCP server and a Slack bot.

The server is one Node process: a [Hono app](../server/app.js) over a SQLite file and an uploads directory. In production it also serves the built web client. The client is plain JavaScript modules bundled by Vite. See the [architecture overview](architecture/overview.md).

## Two names

- **Sudo Tracker** is the product. `APP_NAME` in [values.js](../packages/client/values.js) holds the name. The page title in [index.html](../index.html) and the [web manifest](../public/manifest.webmanifest) spell it out separately. The Slack bot has the same name by default.
- **Sudo Sapient** is the company. Several docs, the API docs title and the CLI help still use it for the product.
- `sudo-sapient` is the root npm package name and part of the default database path, `data/sudo-sapient.db`. The workspace packages use the `@sudosapient/` scope.

## Run it locally

You need Node.js 24, the version in [.nvmrc](../.nvmrc), and pnpm. The `packageManager` field in [package.json](../package.json) pins the pnpm version, and `corepack enable` makes that version available. `package.json` also allows newer Node.js versions, but from 25 on they come without Corepack, so install it or pnpm yourself.

```bash
corepack enable
pnpm install
pnpm db:seed   # optional: demo workspace, only into a database with no workspace
pnpm dev
```

Open http://localhost:5173. `pnpm dev` starts two processes: the API on port 8787, and Vite on port 5173, which forwards `/api` to the API.

The API restarts only when files under `server/` change. It also runs code from `src/core/`, `packages/client/` and `packages/mcp/src/`, so restart `pnpm dev` yourself after editing those, or the API keeps running the old code.

- No environment variables are needed.
- `pnpm db:seed` prints the sign-in details when it finishes. The command always sets `NODE_ENV=development`, so the script's refusal to run in production never applies through it: check `DATABASE_PATH` first. It does refuse a database that already has a workspace.
- Without `RESEND_API_KEY`, emails are logged to the API console instead of sent.
- Data goes in `data/`. Delete that directory to start over.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm build` | Builds the client into `dist/` |
| `pnpm start` | Runs the production server; build first |
| `pnpm preview` | Runs `build`, then `start` |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | The checks [AGENTS.md](../AGENTS.md) asks for before a push |
| `pnpm test:e2e` | Builds, then runs the Playwright journeys |
| `pnpm format` | Formats the repository with Prettier |
| `pnpm db:backup` | Runs the backup script |

## Run it in production

- **`NODE_ENV` fails closed.** Only `development` and `test` relax security. Any other value, or none, gives production behaviour.
- **No `.env` file is loaded automatically.** Set variables in the host, or run `node --env-file=.env server/index.js`. [.env.example](../.env.example) is a starting point, but it leaves out the `CLERK_*` variables that [config.js](../server/config.js) reads.
- **Set `APP_URL` to the public address.** It defaults to `http://localhost:5173`, and the setup link, emailed links and API links are built from it. The hosted MCP server and Clerk sign-in also use its origin to decide which sites to accept.
- **Set `TRUST_PROXY` behind a reverse proxy.** Use the number of proxies that append to `X-Forwarded-For`. Without it, rate limits by address count every client as the proxy. Leave it unset when clients connect directly.
- **The first account needs a setup token.** If `SETUP_TOKEN` is unset and there is no workspace, the server generates a token and logs the setup link.
- **Set `RESEND_API_KEY` and `SECRET_KEY`.** Without the first, no email is sent. Without the second, two-factor secrets are stored unencrypted. The server warns about both at startup.
- **Keep the database and uploads on persistent storage.**

See [configuration](operations/configuration.md) and [deployment and backups](operations/deployment-and-backups.md).

## Map of the repository

| Path | What is there |
| --- | --- |
| [src/main.js](../src/main.js) | Client entry: imports styles and modules in dependency order, then boots |
| `src/core/` | Client foundations; the server imports some of them too |
| `src/shell/`, `src/pages/`, `src/views/`, `src/overlays/`, `src/actions/` | Rendering, screens and user actions |
| [server/index.js](../server/index.js) | Process entry: HTTP server, timers, daily backup, shutdown |
| [server/app.js](../server/app.js) | Middleware and route mounting |
| `server/routes/` | Other `/api` routes: sign-in, app data, files, workspace, keys, bots, API docs and hosted MCP |
| `server/sync/` | Sync API used by the web app |
| `server/api/` | REST API at `/api/v1` and its OpenAPI document |
| `server/lib/` | Server helpers: email, push, Clerk, encryption, rate limits, backups, rich text |
| `server/migrations/` | Database migrations |
| `server/scripts/` | The backup command, and the demo seed with its data |
| `packages/client/` | Shared API client, dates and values |
| `packages/cli/`, `packages/mcp/`, `packages/slack-bot/` | The `sudo-cli` command, MCP server and Slack bot |
| `apps/android/` | Android wrapper; not a pnpm workspace package |
| `test/`, `packages/*/test/`, `e2e/` | Vitest tests, package tests and Playwright journeys |
| `public/` | Files copied as they are into `dist/`: service worker, web manifest, logos, icons and font |
| `scripts/` | Design tools run by hand with Playwright's Chromium: [capture-mocks.js](../scripts/capture-mocks.js) photographs key screens of the built app, and [monochrome-icon.js](../scripts/monochrome-icon.js) redraws the one-colour icons from `public/favicon.svg` |
| `.github/` | CI and release workflows, Dependabot settings and the pull request template |
| `docs/` | Hand-written documentation; check it against the code |

## One feature, every surface

This rule comes from [AGENTS.md](../AGENTS.md). A change to what a field can hold is not done until every surface handles it:

- web app: `src/`
- sync API: `server/sync/`
- REST API: `server/api/`
- server jobs: `server/jobs.js` and `server/notify.js`
- stored data: a migration for values already saved
- CLI, MCP server, Slack bot and shared client: `packages/`
- docs: `docs/` and each package's `README.md`

Search the whole repository for the field first. Say in the pull request which surfaces you checked. Keep each rule about a value in one module: `src/core/` when only the app and server need it, `packages/client` when the other clients do too.

## Send a change

Cut a branch from `dev` and open a pull request. CI runs on every pull request and on pushes to `dev` and `prod`. Its `ci-ok` job passes only when no other job failed or was cancelled. The pull request title must be a Conventional Commit.

The docs disagree here: [README.md](../README.md) says to branch off `prod`, while [AGENTS.md](../AGENTS.md) and [docs/ci-and-releases.md](../docs/ci-and-releases.md) say `dev`. See [CI and releases](operations/ci-and-releases.md).

## To change X, read Y

| To change | Read |
| --- | --- |
| How the parts fit together | [Architecture overview](architecture/overview.md) |
| Screens, rendering, client state | [Web client](architecture/web-client.md) |
| Saving, merging, live updates, Undo | [Sync engine](architecture/sync-engine.md) |
| Install, offline, device push, Android | [PWA and Android app](architecture/pwa-and-android.md) |
| Who can see or edit something | [Permissions](concepts/permissions.md) |
| Start dates, due dates, time zones | [Dates and clocks](concepts/dates-and-clocks.md) |
| Sign-in, sessions, tokens, headers | [Authentication and security](security/authentication.md) |
| Task status, repeats, moves, archive | [Task lifecycle](workflows/task-lifecycle.md) |
| Notifications, email, reminders, digests | [Notifications and jobs](workflows/notifications-and-jobs.md) |
| Uploads, quotas, file serving | [Files and uploads](workflows/files-and-uploads.md) |
| Public API routes and scopes | [REST API v1](api/rest-v1.md) |
| Other `/api` routes | [App routes](api/app-routes.md) |
| MCP tools and transports | [MCP server](api/mcp-server.md) |
| Shared client or `sudo-cli` | [Client library and CLI](integrations/client-and-cli.md) |
| Slack behaviour, tools, prompt | [Slack bot](integrations/slack-bot.md) |
| Database structure and access | [Database overview](database/overview.md) |
| Fields inside a `data` column | [JSON documents](database/json-documents.md) |
| Projects, tasks, comments and other shared tables | [Workspace tables](database/workspace-tables.md) |
| Users, sessions, API key tables | [Identity and access tables](database/identity-and-access-tables.md) |
| Per-person and system tables | [Personal and system tables](database/personal-and-system-tables.md) |
| The Slack bot's own database | [Slack bot store](database/slack-bot-store.md) |
| Schema or saved values | [Migrations](database/migrations.md) |
| Deletion, cascades, retention | [Data lifecycle](database/data-lifecycle.md) |
| Environment variables | [Configuration](operations/configuration.md) |
| Docker, Railway, backups, restore | [Deployment and backups](operations/deployment-and-backups.md) |
| Workflows, branches, publishing | [CI and releases](operations/ci-and-releases.md) |
| Tests | [Testing](testing/testing.md) |
