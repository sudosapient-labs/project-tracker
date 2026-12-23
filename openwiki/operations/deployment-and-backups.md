---
type: Operations guide
title: Deployment and backups
description: How the Docker image starts, stores data, reports health, logs and shuts down, how to deploy the Slack bot, what Railway settings exist only in docs, and how to back up and restore the database and uploads.
tags: [operations, deployment, docker, railway, backups, restore]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-715dace563ef484b6e8bd1e2
    resource: repo://.dockerignore
  - id: openwiki-source-8451388bda3e1da2037247f2
    resource: repo://docker-entrypoint.sh
  - id: openwiki-source-bb1ebe868e35e9e500714501
    resource: repo://Dockerfile
  - id: openwiki-source-711af934117be9e78eb01aef
    resource: repo://docs/ci-and-releases.md
  - id: openwiki-source-140a7f24af942881ef83af15
    resource: repo://docs/deployment.md
  - id: openwiki-source-d1a506dbe5374546142e2cfd
    resource: repo://docs/operations.md
  - id: openwiki-source-9fb132fe043b3cbe9d46611b
    resource: repo://packages/slack-bot/bin/sudo-tracker.js
  - id: openwiki-source-bcbb3035bcd9ef617f73f43d
    resource: repo://packages/slack-bot/docker-entrypoint.sh
  - id: openwiki-source-de016790dc10c8a3cbc1625d
    resource: repo://packages/slack-bot/Dockerfile
  - id: openwiki-source-f841ea59e13e497cef414a45
    resource: repo://packages/slack-bot/README.md
  - id: openwiki-source-55caaefb3cd630e392456484
    resource: repo://packages/slack-bot/src/alerts.js
  - id: openwiki-source-a95631dc45fcd832c1a2149b
    resource: repo://packages/slack-bot/src/app.js
  - id: openwiki-source-c7802183018db9a1a6efecd1
    resource: repo://packages/slack-bot/src/config.js
  - id: openwiki-source-af0a28d68220442f3202d3c1
    resource: repo://server/app.js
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
  - id: openwiki-source-354d58e4e87d9730ecc6beff
    resource: repo://server/lib/mailer.js
  - id: openwiki-source-8d25561050a432fd3c073fc9
    resource: repo://server/lib/rate-limit.js
  - id: openwiki-source-f7e7bf3d21ab8ac564151fa0
    resource: repo://server/scripts/backup.js
  - id: openwiki-source-1308204e2f4ddda0ab9785b0
    resource: repo://server/sync/engine.js
  - id: openwiki-source-a0afb2a8a6eb1364505b36d1
    resource: repo://test/server/ops.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:18:17.420Z" }
---

# Deployment and backups

Sudo Sapient deploys as one Node process that serves the API and the built client. Its durable state is a SQLite file and an uploads directory, so it needs a persistent disk and exactly one running instance.

## Docker image

The [Dockerfile](../../Dockerfile) has two stages, both on `node:24-slim` pinned by digest. The first installs from the frozen lockfile, builds the client and prunes development dependencies. The second copies only what the server needs: `node_modules`, `dist`, `server`, `src/core`, `packages/client` and `packages/mcp/src`. The server itself imports `packages/client`, for example in [server/config.js](../../server/config.js) and [server/jobs.js](../../server/jobs.js), so it cannot start without it. Only `packages/mcp/src` is there just for the hosted `/api/mcp` endpoint.

| Setting | Image default |
| --- | --- |
| `PORT` | `8787` |
| `DATABASE_PATH` | `/data/sudo-sapient.db` |
| `UPLOAD_DIR` | `/data/uploads` |
| `NODE_ENV` | `production` |

[.dockerignore](../../.dockerignore) keeps the root `.env` files, local data, backups, docs, this wiki, the root `test/` and `e2e/` directories and the Android app out of the build context. Package tests (`packages/*/test`) still go into it, and `packages/client/test` ends up in the image because that package is copied whole.

### Settings to add for a public deployment

The image does not set these. [Configuration](configuration.md) covers the rest.

| Variable | Set it to | If unset |
| --- | --- | --- |
| `APP_URL` | The app's public URL | Every emailed link, and the logged owner setup link, points to `http://localhost:5173` |
| `TRUST_PROXY` | The number of reverse proxies in front of the app (`true` means 1) | Behind a proxy, all clients share one rate-limit budget, and the server logs one `[security]` warning |

### Volumes

- Mount persistent storage at `/data`. Without it, the database and uploads are lost with the container. The image declares no `VOLUME`, because Railway rejects it.
- Mount separate storage at `/backups` and set `BACKUP_DIR=/backups`. The image creates that directory, but does not set the variable.

### Entrypoint

[docker-entrypoint.sh](../../docker-entrypoint.sh) starts as root only to fix ownership of mounted directories, then runs the command as `node`. Started as any other user, it runs the command unchanged and skips every check below.

As root, it resolves symlinks and checks all paths before changing any:

- The database's directory and `UPLOAD_DIR` must be under `/data` or `BACKUP_DIR`.
- `BACKUP_DIR` must not be `/` or inside a system directory such as `/etc`, `/usr` or `/app`.
- A failed check stops the container with an `[entrypoint]` message.

It then creates the directories and gives every entry not owned by `node` to `node`. A restart therefore repairs root-owned files left by a restore or by a backup run as root.

## Startup and migrations

```mermaid
flowchart TD
  A["Container starts"] --> B{"Running as root?"}
  B -->|"yes"| C{"Data paths allowed?"}
  C -->|"no"| X["Exit with an error"]
  C -->|"yes"| D["Fix ownership and switch to node"]
  B -->|"no"| E["Load configuration"]
  D --> E
  E -->|"invalid"| X
  E -->|"valid"| F["Open SQLite and apply pending migrations"]
  F -->|"failure"| X
  F -->|"success"| G["Start HTTP server and background jobs"]
```

*Container startup, from ownership checks to serving requests.*

Migrations finish before the server listens, so the first start creates the schema and a failed migration prevents startup. Each migration has its own transaction: a failure rolls back that migration, but earlier ones from the same start remain applied.

There are no down migrations. Deploying an older image does not undo schema changes, so take a backup before a release that adds migrations. See [Migrations](../database/migrations.md).

## Why one process owns the database

- Rate limits and live-update connections live in process memory. A second instance would have separate limits, and its clients would miss live updates from the first.
- Reminders, digests, housekeeping and daily backups run on timers inside the server, so each instance would run its own.
- SQLite allows one writer at a time. The server uses one connection, with WAL mode and a 5-second busy timeout.

This is an operating rule, not a lock: nothing in the startup code stops a second instance. The backup script is a safe exception, because it opens the database read-only. The [Slack bot](../database/slack-bot-store.md) has its own image and data volume, which these backups do not cover.

## Health check

`GET /api/health` runs `SELECT 1`. It answers `200` with `{"ok":true}`, or `503` if the query fails. It does not check email, disk space or backup age.

The image's `HEALTHCHECK` calls it every 30 seconds with a 5-second timeout, a 20-second start period and 3 retries.

## Logs

Logs go to stdout and stderr, with area prefixes such as `[api]`, `[setup]`, `[mail]`, `[backup]`, `[jobs]` and `[process]`. In production, `[http]` request lines record method, path, status and duration. They omit bodies, cookies and query strings, and mask tokens in reset, invite and join paths.

Treat production logs as sensitive at all times, not only during setup:

- **Owner setup:** on a production start with no workspace and no `SETUP_TOKEN`, a `[setup]` line prints a one-run owner setup link.
- **Email without `RESEND_API_KEY`:** each message is logged instead of sent, as a `[mail]` line with the recipient and subject. `LOG_EMAIL_LINKS=true` adds the link, which can be a usable sign-in, reset or invite link.
- **Failed sends:** with Resend configured, each failed attempt logs the recipient's address and the error.
- **Unhandled request errors:** the `[http]` error line contains the path without masking.

## Shutdown

On `SIGTERM` or `SIGINT`, [server/index.js](../../server/index.js) stops its timers, closes live-update streams, stops accepting connections and lets open requests finish. It then closes the database and exits with code 0. If that takes more than 3 seconds, it exits with code 1. An uncaught exception is logged and exits with code 1 at once, relying on the host to restart the process.

## Slack bot

The Slack bot is a separate service with its own image and its own volume at `/data`. Build it from the repository root, because it uses the workspace's client and MCP packages:

```bash
docker build -f packages/slack-bot/Dockerfile .
```

Run one replica. Its [README](../../packages/slack-bot/README.md) lists the required variables, and startup fails if one is missing or if `SUDO_API_KEY` cannot act for people. [Slack bot](../integrations/slack-bot.md) describes what it does.

- **Entrypoint:** as root, [its own script](../../packages/slack-bot/docker-entrypoint.sh) creates `/data`, gives entries not owned by `node` to `node`, then runs the bot as `node`. As any other user, it runs the command unchanged. It has no path checks and only touches `/data`, so keep `SLACK_BOT_DATA_DIR` at the image default, `/data`.
- **Health:** in Socket Mode, the default, `GET /health` on `PORT` (3000 in the image) starts answering `200` once the bot has started its Slack connection. The answer is fixed: it does not recheck Slack, the tracker or the database. The image's `HEALTHCHECK` calls it every 30 seconds with a 5-second timeout, a 30-second start period and 3 retries. With `SLACK_SOCKET_MODE=false`, this endpoint is not started.
- **Shutdown:** on `SIGTERM` or `SIGINT`, [the bot](../../packages/slack-bot/src/app.js) closes the health endpoint, waits for any alert check in progress, stops receiving Slack events, then gives running requests up to 10 seconds to finish. It then closes its MCP connections and database and exits with code 0. Give the host a stop timeout longer than 10 seconds. People whose requests were cut off are told on the next start.

## Railway

The repository has no Railway config file. The Railway behaviour below comes only from [docs/deployment.md](../../docs/deployment.md) and [docs/ci-and-releases.md](../../docs/ci-and-releases.md), and cannot be confirmed from code:

- Railway deploys the `prod` branch to the `production` environment using the root `Dockerfile`.
- Every push to `dev` deploys to a separate `staging` environment with its own volume, database and secrets. Staging sends no email: it logs the links instead (`LOG_EMAIL_LINKS=true`), and does not require email verification.
- The service's health check is `/api/health` with a 120-second timeout, and it restarts on failure with 5 retries.
- A service has one volume, mounted at `/data`, and must keep one replica.
- Deploys have a short downtime, because the volume is not mounted on two deployments at once.

The docs say these settings live on the service because a root `railway.json` would also apply to the Slack bot.

With one volume, the docs recommend `BACKUP_DIR=/data/backups`, plus Railway volume backups and a regular off-host copy.

## Backups

A backup has two parts, both written by [server/lib/backup.js](../../server/lib/backup.js):

- **Database:** `VACUUM INTO` writes a consistent, compacted copy while the app runs, named `sudo-sapient-<UTC timestamp>.db`. Only the newest `BACKUP_KEEP` copies stay (default 14, minimum 1).
- **Uploads:** new files are mirrored into `uploads/` in the backup directory. Files are never removed from the mirror, so older database copies keep their files, and the mirror only grows.

| | Daily, in the server | On demand |
| --- | --- | --- |
| Trigger | `BACKUP_DIR` is set | `pnpm db:backup`, or `node server/scripts/backup.js` in the container |
| Timing | At startup and hourly, if the newest copy is at least a day old | Immediately |
| Destination | `BACKUP_DIR` | `BACKUP_DIR`, else `backups` beside the database |

Without `BACKUP_DIR`, the server makes no automatic backups.

If the database copy succeeds but the upload copy fails, the new database file still counts as the latest backup. The server does not retry the uploads until the next daily run, so watch for `[backup] failed` and run the script by hand.

### What a backup leaves out

- Environment variables, including `SECRET_KEY`. Store it separately: without it, encrypted two-factor secrets cannot be used after a restore.
- Unfinished uploads (`.part` files).
- Logs and in-memory state, such as rate limits.
- The Slack bot's separate databases.

A backup on the data volume protects against mistakes, not against losing the volume.

## Restore

The procedure in [docs/operations.md](../../docs/operations.md) is manual:

1. Stop the app.
2. Replace the file at `DATABASE_PATH` with the chosen backup, and delete any `-wal` and `-shm` files beside it.
3. Copy the backup's `uploads` directory back into `UPLOAD_DIR`. Extra files are harmless.
4. Start the app with the original `SECRET_KEY`. Migrations newer than the backup run at startup.

Changes made after the backup are lost. Afterwards, check `/api/health`, sign in and open an uploaded file, since the health check does not verify uploads.

The comment in [server/scripts/backup.js](../../server/scripts/backup.js) points to the README for restore steps, but they are in `docs/operations.md`.

## Related pages

- [Configuration](configuration.md)
- [CI and releases](ci-and-releases.md)
- [Data lifecycle](../database/data-lifecycle.md)
- [Architecture overview](../architecture/overview.md)
