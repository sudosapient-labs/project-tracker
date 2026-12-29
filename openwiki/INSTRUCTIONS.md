# OpenWiki brief: Sudo Tracker (`sudosapient-labs/project-tracker`)

Read by `openwiki --init` and `openwiki --update`. OpenWiki never rewrites this file; edit it to change what
the wiki covers.

## Who it's for

Engineers and coding agents about to change this repository. They need to know where a behaviour lives, what
depends on it, what the database really holds, and what breaks if they get it wrong. Write plainly, in short
sentences, and prefer exact names (tables, columns, functions, routes, variables) over description.

## Names

The product is called Sudo Tracker in the app and "Sudo Sapient" in several docs, the npm package name and
defaults. Quote a name exactly where it matters (`sudo-sapient.db`, `@sudosapient/client`) and don't "fix" it.

## Accuracy rules

- Code is the authority, then tests, then `docs/`. When a doc and the code disagree, document the code and say
  so in one line. Never carry a statement over from `docs/` without checking it.
- Never state a count, limit, default, status code or duration without reading the line that sets it.
- Never invent a table, column, index, constraint, route, tool, command or variable. If something you'd expect
  isn't there (row-level security, an ORM, a foreign key), say that it isn't, once, where a reader would look.
- Don't document line numbers in prose. Link to files; the line ranges belong in Claims.
- Never write a secret, a token or a real person's details. Name environment variables, never values from an
  environment.
- `docs/audit/` and `docs/redesign-mocks/` are dated snapshots, excluded in `.openwikiignore`. Don't describe
  what's in them.

## Pages

Use these paths. Add a page only for something that fits none of them.

| Page | Must cover |
| --- | --- |
| `quickstart.md` | What the product is, how to run it, the map of the repo, a "to change X, read Y" table |
| `architecture/overview.md` | The one Node process, Hono app, SQLite file, uploads directory, built client; every workspace package and app; request flow; module layers; how dependencies are injected for tests |
| `architecture/sync-engine.md` | `GET /api/bootstrap`, `POST /api/sync`, operations, base/merge, rejects and retries, Undo and `recent_deletes`, Server-Sent Events, visibility filtering, server rules and side effects |
| `architecture/web-client.md` | Store, render, actions and event delegation, sync client and its IndexedDB queue, pages/views/overlays, styles, analytics |
| `architecture/pwa-and-android.md` | Service worker, manifest, push on the device, Trusted Web Activity, assetlinks, phone navigation |
| `database/overview.md` | Engine and pragmas, the `data` JSON column pattern, `repo.js`, transactions, the full table inventory, one ER diagram that separates enforced foreign keys from references held only by convention |
| `database/identity-and-access-tables.md` | `users`, `sessions`, `auth_tokens`, `devices`, `api_keys`, `api_idempotency` |
| `database/workspace-tables.md` | `workspace`, `members`, `teams`, `projects`, `tasks`, `comments`, `activity`, `files`, `events`, `saved_views` |
| `database/personal-and-system-tables.md` | `notifications`, `favorites`, `user_state`, `push_subscriptions`, `reminders`, `outbox`, `recent_deletes`, `retired_members`, `server_keys`, `schema_migrations` |
| `database/json-documents.md` | The shape of every `data` column, field by field, from `server/sync/schemas.js` and the code that writes server-owned fields; every enum with its values |
| `database/migrations.md` | How migrations run, every migration in order with what it changes, how to add one |
| `database/data-lifecycle.md` | What creates, updates and deletes each kind of row; cascades done by SQLite and those done by code; housekeeping retention; removing a member; backups |
| `database/slack-bot-store.md` | The Slack bot's own SQLite file and its agent checkpoints: every table, column and index |
| `concepts/dates-and-clocks.md` | The two stored shapes, whose clock, the helpers to use, the convention test |
| `concepts/permissions.md` | Workspace roles, project levels, how a level is decided, where it's enforced, admin recovery, bots |
| `security/authentication.md` | Password and Clerk sign-in, sessions, two-factor, tokens, devices, rate limits, CSRF, headers |
| `api/app-routes.md` | Every route under `/api` that isn't `/api/v1`: method, path, who may call it, what it does |
| `api/rest-v1.md` | Every `/api/v1` route, scopes, errors, pagination, idempotency, acting for people, OpenAPI generation |
| `api/mcp-server.md` | Hosted and stdio transports, every tool, how a tool call becomes an API request |
| `integrations/client-and-cli.md` | `packages/client` modules and `packages/cli` commands |
| `integrations/slack-bot.md` | Request flow, people and channels, tools, confirmations, alerts, prompt, configuration |
| `workflows/task-lifecycle.md` | Status changes, repeats, reopening, moving, archiving, deleting |
| `workflows/notifications-and-jobs.md` | What notifies whom, preferences, email outbox, Web Push, reminders, digests, housekeeping |
| `workflows/files-and-uploads.md` | Uploading, storage keys, quotas, serving, copies, deletion |
| `operations/configuration.md` | Every environment variable read by the server, the web build, the CLI, the MCP server and the Slack bot: default, effect, what fails when it's wrong |
| `operations/deployment-and-backups.md` | Docker image, entrypoint, Railway, health check, logs, backups and restore |
| `operations/ci-and-releases.md` | Workflows, checks, branches, release-please, npm publishing |
| `testing/testing.md` | Vitest and Playwright layout, helpers, how to run one test, what a change needs |

## Database pages

These matter most. The schema a page describes is the one that exists after every file in `server/migrations/`
has run, not the one in `001_init.sql`.

- For every table: each column with its SQLite type, `NOT NULL`, default, `CHECK`, collation, primary key and
  uniqueness; each foreign key with its `ON DELETE`; each index with its exact columns or expression and its
  `WHERE`; which code writes it and which code reads it.
- Say plainly which references have no foreign key and what keeps them consistent instead.
- There is no ORM and no row-level security. Access is checked in server code; name that code.
- Timestamps in columns are integers in milliseconds since the epoch unless the code says otherwise.

## Diagrams

Use Mermaid where a picture carries more than prose: an ER diagram for the database, sequence diagrams for a
sync batch, an API write, Clerk sign-in and a Slack request, a state diagram for a task's status. Keep labels
free of semicolons, angle brackets and unescaped quotes. Draw only relationships the code has.
