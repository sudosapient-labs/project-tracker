---
type: Architecture Overview
title: Architecture overview
description: How the single Node process, Hono app, SQLite file, uploads directory and built client fit together, with the workspace packages, middleware order, body caps, timers, shutdown and test injection.
tags: [architecture, server, hono, sqlite, monorepo]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:29:42.408Z
sources:
  - id: openwiki-source-117684dcb27da584db2e0329
    resource: repo://apps/android/README.md
  - id: openwiki-source-115b2dad781e2a2c5b5a980d
    resource: repo://docs/architecture.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-92450a7065eb85e0f30b5461
    resource: repo://packages/cli/package.json
  - id: openwiki-source-9d6f72149e64b0a5e6cc1842
    resource: repo://packages/client/package.json
  - id: openwiki-source-a5a71b21d4b75f6b1d8ac488
    resource: repo://packages/mcp/package.json
  - id: openwiki-source-de016790dc10c8a3cbc1625d
    resource: repo://packages/slack-bot/Dockerfile
  - id: openwiki-source-838775db970f8e98c97bcd00
    resource: repo://packages/slack-bot/package.json
  - id: openwiki-source-6d1de7c8546bf55672c6241f
    resource: repo://packages/slack-bot/src/agent.js
  - id: openwiki-source-c7802183018db9a1a6efecd1
    resource: repo://packages/slack-bot/src/config.js
  - id: openwiki-source-2168cfbacccc20c6d17620df
    resource: repo://packages/slack-bot/src/store.js
  - id: openwiki-source-8f329472991a34cf876d33cc
    resource: repo://packages/slack-bot/src/tracker.js
  - id: openwiki-source-40275cb92c3610938f16ade3
    resource: repo://pnpm-workspace.yaml
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-af0a28d68220442f3202d3c1
    resource: repo://server/app.js
  - id: openwiki-source-8454591f0a4c706623f57e29
    resource: repo://server/auth.js
  - id: openwiki-source-d849069a764ee8171c755bd7
    resource: repo://server/config.js
  - id: openwiki-source-58298d3fd8d5b69cd6ec1892
    resource: repo://server/db.js
  - id: openwiki-source-4e8bbe724044e4f4062cbfda
    resource: repo://server/index.js
  - id: openwiki-source-2789953b782cf0772719c8fa
    resource: repo://server/jobs.js
  - id: openwiki-source-986ba1c12b458ebf5a51a0a4
    resource: repo://server/lib/backup.js
  - id: openwiki-source-29fff11408c1b70714197064
    resource: repo://server/lib/clerk.js
  - id: openwiki-source-8d25561050a432fd3c073fc9
    resource: repo://server/lib/rate-limit.js
  - id: openwiki-source-29e787fb754567276459ad4f
    resource: repo://server/migrations/012_canonical_dates.js
  - id: openwiki-source-14084a9fb94e3ca195b9e41a
    resource: repo://server/notify.js
  - id: openwiki-source-a66538eb68217c22f2ac227a
    resource: repo://server/repo.js
  - id: openwiki-source-a54da6927a3dc4b1d56cd350
    resource: repo://server/routes/data.js
  - id: openwiki-source-9e8595cfb7339a2578ed1856
    resource: repo://server/routes/files.js
  - id: openwiki-source-864d1121b7a949712e27ee40
    resource: repo://server/routes/mcp.js
  - id: openwiki-source-f7e7bf3d21ab8ac564151fa0
    resource: repo://server/scripts/backup.js
  - id: openwiki-source-9e47b655b25d39a7a752b685
    resource: repo://server/scripts/seed-demo.js
  - id: openwiki-source-1308204e2f4ddda0ab9785b0
    resource: repo://server/sync/engine.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
  - id: openwiki-source-1c5be33477ae246f5f4f990e
    resource: repo://test/server/helpers.js
  - id: openwiki-source-581dc5746c844c4ee0b781c7
    resource: repo://vite.config.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:26:59.156Z" }
---

# Architecture overview

Sudo Sapient's tracker is one Node process: a [Hono app](../../server/app.js) over one SQLite connection and an uploads directory. In production the same process serves the built web client. Rate limits, live-update connections and upload reservations are held in that process's memory, so the design assumes a single instance.

## Components

```mermaid
flowchart TD
  Browser["Web client"] --> App["Hono app"]
  Android["Android app (web app in Chrome)"] --> App
  CLI["sudo-cli"] --> App
  StdioMcp["sudo-mcp over stdio"] --> App
  Slack["Slack bot process"] --> App
  Slack --> BotStore[("Bot SQLite files")]
  App --> Engine["Sync engine"]
  App --> DB[("Tracker SQLite file")]
  Engine --> DB
  App --> Uploads["Uploads directory"]
  App --> Dist["Built client in dist"]
```

*Runtime components: every client reaches the tracker over HTTP, and the Slack bot keeps separate databases.*

| Part | Role |
| --- | --- |
| [`server/`](../../server/index.js) | The API process |
| [`src/`](../../src/core/access.js) | The web client; the server also imports parts of `src/core` |
| [`packages/client`](../../packages/client/package.json) | Fetch client for `/api/v1`, plus shared dates, values, access rules and templates. The server imports it too |
| [`packages/mcp`](../../packages/mcp/package.json) | MCP server: the `sudo-mcp` stdio binary, and the code hosted at `/api/mcp` |
| [`packages/cli`](../../packages/cli/package.json) | The `sudo-cli` terminal client |
| [`packages/slack-bot`](../../packages/slack-bot/package.json) | Private package for the Slack agent, using the client and MCP packages |
| [`apps/android`](../../apps/android/README.md) | A Trusted Web Activity that opens the deployed site; not a pnpm workspace package |

[`pnpm-workspace.yaml`](../../pnpm-workspace.yaml) includes only `packages/*`.

**The server itself is built on `packages/client`, not only its hosted MCP endpoint.** It imports the source by relative path: [`config.js`](../../server/config.js) and [`notify.js`](../../server/notify.js) take the app name from `values.js`, and [`jobs.js`](../../server/jobs.js) and [`sync/rules.js`](../../server/sync/rules.js) also use the date functions in `dates.js`. The public API and some migrations import these modules too, so changing them can change server behaviour. Only the hosted MCP route uses the fetch client.

**The Slack bot is a separate process.** It has its [own image](../../packages/slack-bot/Dockerfile) and reaches the tracker only through the HTTP API. Its state is in `slack-bot.db` and its conversation checkpoints in `slack-bot-checkpoints.db`, neither of which is the tracker's database.

## Request flow

Middleware runs in this order:

1. **Context.** Sets the client IP and puts `db`, `repo`, `config`, `engine` and the other dependencies on the context. The IP is the socket address unless `TRUST_PROXY` gives a number of proxy hops.
2. **Request log** (production only). Records method, path, status and duration, and masks tokens in reset, invite and join paths.
3. **Security headers.** `GET /api/files/*` keeps the file route's own content security policy; everything else gets the app's.
4. **Under `/api`:** `Cache-Control: no-store`, then the body cap, then the CSRF guard, then the route. Authentication happens in the routes.

Unknown API paths return a JSON 404, and uncaught route errors a generic JSON 500. `GET /api/health` runs a query and returns 503 if the database fails.

### Body caps

| Request | Cap |
| --- | --- |
| `/api/auth/*` | 64 KB |
| `/api/sync` | 10 MB, and at most 500 operations |
| Other API requests | 1 MB |
| `POST /api/files` and `POST /api/v1/files` | Exempt here; streamed to disk under `MAX_UPLOAD_MB` (default 250), the storage quota and free-disk checks |

### CSRF

Requests other than `GET` and `HEAD` must send `X-Requested-With: sudo-sapient`. Three groups are exempt because they do not use the session cookie:

- `/api/v1/*` and `/api/mcp`, which take bearer keys
- `/api/auth/clerk/webhook`, which is verified by signature

### Writes

Changes to projects, tasks, comments and the other synced records go to `POST /api/sync` from the app, and public API writes to them become the same kind of operation. Both run through `engine.apply` in one transaction. Uploads, bots, invite links, access requests, display preferences and view settings have their own routes and don't. A rejected sync operation rolls back alone; the public API uses atomic mode, where one rejection rolls back the whole request. After commit, the engine publishes changes to connected clients over Server-Sent Events. See [Sync engine](sync-engine.md) and [App routes](../api/app-routes.md).

Hosted MCP tools call `/api/v1` in-process through `app.request`, so they pass through the same middleware and permission checks.

### Static files

Static serving is on in production, or as set by `SERVE_STATIC`, and only if `index.html` exists in `STATIC_DIR` (default `dist`) at startup.

- `/assets/*` is cached for a year as immutable.
- `/sw.js` and `/manifest.webmanifest` are `no-cache`.
- Other unmatched `GET` requests receive `index.html`.
- `/.well-known/assetlinks.json` is built from the Android settings. Other `/.well-known` paths return 404, never the client HTML.

In development, [Vite](../../vite.config.js) serves the client on port 5173 and proxies `/api` and `/.well-known` to the API, on port 8787 by default. See [Web client](web-client.md).

## Server layers

| Layer | Responsibility |
| --- | --- |
| [`index.js`](../../server/index.js) | Process startup, timers and shutdown |
| [`config.js`](../../server/config.js) | Environment to config. Any `NODE_ENV` other than `development` or `test` gets production behaviour |
| [`app.js`](../../server/app.js) | Builds services, middleware and routes |
| [`auth.js`](../../server/auth.js) | Cookie sessions (only token hashes are stored) and the CSRF guard. App routes use `requireAuth` to demand a session, completed two-factor or, by default, a verified email too. `currentAuth` re-reads the credential and member inside a write's transaction, so access revoked mid-request is refused |
| `routes/`, `api/` | App endpoints and the public API |
| `sync/` | Bootstrap, write rules and live fan-out |
| [`notify.js`](../../server/notify.js) | Creates inbox notifications, with email and push, subject to the recipient's preferences and project access |
| [`jobs.js`](../../server/jobs.js) | What the `index.js` timers run: `housekeep`, `runReminders` and `runDigests` |
| [`repo.js`](../../server/repo.js) | Maps client collections to tables whose `data` column holds the client-facing JSON |
| [`db.js`](../../server/db.js) | Opens SQLite, applies migrations and provides nested-safe transactions |
| `migrations/` | Numbered `.sql` files, plus `.js` files for data changes SQL can't express, applied in name order |
| `scripts/` | Commands run by hand: [`backup.js`](../../server/scripts/backup.js) (`pnpm db:backup`), and [`seed-demo.js`](../../server/scripts/seed-demo.js) (`pnpm db:seed`), which fills a database that has no workspace with demo data. The script refuses production settings, but `pnpm db:seed` always sets `NODE_ENV=development` |
| `lib/` | Helpers such as mail, push, crypto and rate limits. [`lib/http.js`](../../server/lib/http.js) has `parseBody` and `Reject`, which refuses one sync operation |

On-disk databases use WAL mode. Pending migrations run when the database opens, each in its own transaction, and a failure stops startup. See [Database overview](../database/overview.md).

## Startup, timers and shutdown

Startup loads the config, opens and migrates the database, builds the app, then listens. Housekeeping, which deletes expired sessions and other outdated records, also runs once immediately.

| Work | Interval |
| --- | --- |
| Housekeeping and mail queue drain | 60 seconds |
| Reminders and digests | 5 minutes |
| Backup check, only with `BACKUP_DIR` | At startup, then hourly; writes when the newest backup is at least 24 hours old |
| Expired rate-limit entries | 60 seconds |
| Ping and session check on each live-update stream | 25 seconds |

On `SIGINT` or `SIGTERM` the process stops its main timers, ends the live-update streams, lets open requests finish, closes the database and exits 0. If that takes more than 3 seconds it exits 1. An uncaught exception also exits 1; an unhandled rejection is only logged. See [Deployment and backups](../operations/deployment-and-backups.md).

## Dependency injection for tests

`createApp` takes `db`, `config`, `log`, `pushSend` and `clerk`. The [test harness](../../test/server/helpers.js) passes an in-memory database, a temporary uploads directory, a quiet logger and a no-op push sender, then calls `app.request` without opening a port. Rate limiting is off by default there. See [Testing](../testing/testing.md).

## Where the docs differ

[`docs/architecture.md`](../../docs/architecture.md) lists five `src/core` modules imported by the server; the code imports others too, including `clerk.js`, `push-prefs.js` and `activity.js`.
