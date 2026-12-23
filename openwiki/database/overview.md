---
type: Database reference
title: Database overview
description: How the server's SQLite database is opened and used, the data JSON column pattern, repo.js, transactions, every table with a link to its reference page, and which references are real foreign keys.
tags: [database, sqlite, schema, foreign-keys, transactions]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-c5a00d28c3209226340b718c
    resource: repo://packages/client/access.js
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-8454591f0a4c706623f57e29
    resource: repo://server/auth.js
  - id: openwiki-source-58298d3fd8d5b69cd6ec1892
    resource: repo://server/db.js
  - id: openwiki-source-2789953b782cf0772719c8fa
    resource: repo://server/jobs.js
  - id: openwiki-source-2a5295d74f3f6a5fc4d6ab71
    resource: repo://server/lib/push.js
  - id: openwiki-source-291b4b95ab98922fe58e8964
    resource: repo://server/migrations/001_init.sql
  - id: openwiki-source-6e4932cabd33b45e78b4f7bc
    resource: repo://server/migrations/003_reminders.sql
  - id: openwiki-source-f6c97d04995393c199d8e57e
    resource: repo://server/migrations/004_push.sql
  - id: openwiki-source-e4cead04ad1b0ab03e3e4377
    resource: repo://server/migrations/005_hardening.sql
  - id: openwiki-source-6b9914fd4a99b5f4c85a33c0
    resource: repo://server/migrations/006_sessions_devices.sql
  - id: openwiki-source-4cd9ec5dc14667d473ec117b
    resource: repo://server/migrations/008_api_keys.sql
  - id: openwiki-source-ee5e309faee7eb50a2f98424
    resource: repo://server/migrations/009_bots.sql
  - id: openwiki-source-8efa7f1f7bf1fc393f4fc20d
    resource: repo://server/migrations/010_recent_deletes.sql
  - id: openwiki-source-d4e9f2e09fa35215320226c9
    resource: repo://server/migrations/011_reminders_assignee.sql
  - id: openwiki-source-c285ee9337da35cc25a98e2b
    resource: repo://server/migrations/016_retired_members.sql
  - id: openwiki-source-16e68e00164867684c678647
    resource: repo://server/migrations/022_project_slack_channel.sql
  - id: openwiki-source-14084a9fb94e3ca195b9e41a
    resource: repo://server/notify.js
  - id: openwiki-source-a66538eb68217c22f2ac227a
    resource: repo://server/repo.js
  - id: openwiki-source-a54da6927a3dc4b1d56cd350
    resource: repo://server/routes/data.js
  - id: openwiki-source-9e8595cfb7339a2578ed1856
    resource: repo://server/routes/files.js
  - id: openwiki-source-ab433a66c815b63b5342d4e2
    resource: repo://server/sync/bootstrap.js
  - id: openwiki-source-1308204e2f4ddda0ab9785b0
    resource: repo://server/sync/engine.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
  - id: openwiki-source-26492af45a1d7c65dc88dc22
    resource: repo://server/sync/schemas.js
  - id: openwiki-source-351d60caa046c9f2c8b24d4e
    resource: repo://server/sync/task-status.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:05:37.637Z" }
---

# Database overview

The server keeps its data in one SQLite file, opened with Node's built-in `node:sqlite` driver in [db.js](../../server/db.js). This page describes the schema after every file in `server/migrations/` has run, starting with [001_init.sql](../../server/migrations/001_init.sql): 26 tables, only six foreign keys, and most of the product's data in JSON columns. A raw listing shows 27 tables, because `outbox` uses `AUTOINCREMENT` and SQLite adds its own `sqlite_sequence` table for that.

There is no ORM and no row-level security. Code writes SQL directly or through [repo.js](../../server/repo.js), and neither checks who is asking. That is the job of [server code](#where-access-is-checked).

## Opening the database

`openDb(file)` creates the parent directory, opens one connection, sets the pragmas, runs pending migrations and returns a small wrapper.

| Pragma | Value | Applies to |
| --- | --- | --- |
| `foreign_keys` | `ON` | Every database; off while a migration runs |
| `busy_timeout` | `5000` ms | Every database |
| `journal_mode` | `WAL` | File databases, not `:memory:` |
| `synchronous` | `NORMAL` | File databases, not `:memory:` |

Each migration runs in its own transaction and must leave no broken foreign key before it commits. See [Migrations](migrations.md).

The wrapper offers `get`, `all`, `run`, `exec`, `tx` and `close`, plus `raw` for the underlying `DatabaseSync`. It caches prepared statements by their SQL text, so pass values as parameters.

## The `data` column pattern

Synced records are stored as JSON documents. A row has an `id`, the client-facing object in `data`, `created_at` and `updated_at`. Some tables also have a scope column for lookups and visibility checks.

| Scope column | Tables | Where the value comes from |
| --- | --- | --- |
| None | `members`, `teams`, `projects` | Not applicable |
| `project_id` | `tasks` (`NOT NULL`), `comments`, `activity`, `files`, `events`, `saved_views` | The document's `project` |
| `user_id` | `notifications` (`NOT NULL`) | The recipient's id, passed separately; the document has no recipient field |

Only `activity` and `events` have rows that belong to no project: workspace-wide entries. `project_id` is also nullable on `comments`, `files` and `saved_views`, but the sync rules always set it.

`workspace` also has a `data` column, but holds a single row. It has an extra `onboarded` column and no `updated_at`. All of these tables check `json_valid(data)`. SQLite checks nothing else about the document's shape; see [JSON documents](json-documents.md) for the fields.

Expression indexes reach into the JSON. Three are unique rules: a member's lowercased email, a project's key and a task's key. A fourth unique index allows each Slack channel on at most one project.

Other columns hold JSON with no `json_valid` check, including several `TEXT` columns of `user_state`, the deleted record in `recent_deletes.data`, the list in `users.recovery_codes` and the generated Web Push key pair in `server_keys.value`.

### Timestamps

Timestamp columns are integer milliseconds since the epoch. The exceptions are `user_state.last_digest` (a local date as text), `reminders.due` (the task's due value as text) and `users.totp_last_step` (a step number). Dates inside documents have [their own shapes](../concepts/dates-and-clocks.md).

## repo.js

`createRepo(db)` maps the client's collection names to tables through `COLLS`. Most names match; `savedViews` is `saved_views` and `notifs` is `notifications`.

- `get`, `all`, `put` and `del` work on whole documents. `all` takes a raw SQL `WHERE` clause.
- `put(coll, obj, scopeValue)` inserts or replaces by `id`. It keeps `created_at` and replaces the whole `data` value.
- `workspace`, `userState` and `favorites`, with their save methods, cover those three tables.

**`put` does not read the scope from the document.** Pass the project or user id every time. Leaving it out fails on `tasks` and `notifications`, and silently sets `project_id` to null on the other scoped tables.

`put` also doesn't touch the `files` columns `storage_key`, `mime` and `bytes`. Those are written by separate SQL.

## Transactions

`db.tx(fn)` runs `fn` inside `BEGIN IMMEDIATE`, commits when it returns and rolls back when it throws. A nested `tx` call joins the outer transaction, so it cannot be rolled back alone. `fn` must be synchronous: `tx` does not wait for a promise.

[The sync engine](../architecture/sync-engine.md) runs each batch in one `tx` and gives each operation its own savepoint, so one refused operation is undone without losing the rest. Batches from the public API are atomic instead: the first refusal rolls back the whole batch. Inside the transaction the engine re-reads the caller's session or key and member record, so access removed while a request was in flight no longer counts.

## Table inventory

| Table | Holds | Reference |
| --- | --- | --- |
| `users` | Accounts of people and bots | [Identity](identity-and-access-tables.md) |
| `sessions` | Signed-in browsers | [Identity](identity-and-access-tables.md) |
| `auth_tokens` | Verify, reset, invite, join and email-change tokens | [Identity](identity-and-access-tables.md) |
| `devices` | Browsers that have signed in before | [Identity](identity-and-access-tables.md) |
| `api_keys` | API keys of people and bots | [Identity](identity-and-access-tables.md) |
| `api_idempotency` | Saved API responses for replay | [Identity](identity-and-access-tables.md) |
| `workspace` | The one workspace; `id` must be 1 | [Workspace](workspace-tables.md) |
| `members` | People and bots in the workspace, and invitees | [Workspace](workspace-tables.md) |
| `teams` | Teams | [Workspace](workspace-tables.md) |
| `projects` | Projects and their access settings | [Workspace](workspace-tables.md) |
| `tasks` | Tasks, with subtasks and dependencies in the document | [Workspace](workspace-tables.md) |
| `comments` | Task comments and reactions | [Workspace](workspace-tables.md) |
| `activity` | History entries | [Workspace](workspace-tables.md) |
| `files` | File records; bytes are stored outside the database | [Workspace](workspace-tables.md) |
| `events` | Calendar events | [Workspace](workspace-tables.md) |
| `saved_views` | Saved project views | [Workspace](workspace-tables.md) |
| `notifications` | Each person's inbox | [Personal and system](personal-and-system-tables.md) |
| `favorites` | Starred projects and tasks | [Personal and system](personal-and-system-tables.md) |
| `user_state` | Preferences, view settings and digest times | [Personal and system](personal-and-system-tables.md) |
| `push_subscriptions` | Browsers with Web Push on | [Personal and system](personal-and-system-tables.md) |
| `reminders` | Due reminders already sent | [Personal and system](personal-and-system-tables.md) |
| `outbox` | Outgoing email | [Personal and system](personal-and-system-tables.md) |
| `recent_deletes` | Copies kept briefly for Undo | [Personal and system](personal-and-system-tables.md) |
| `retired_members` | Ids of people who left, never to be reused | [Personal and system](personal-and-system-tables.md) |
| `server_keys` | Keys the server generates for itself | [Personal and system](personal-and-system-tables.md) |
| `schema_migrations` | Migrations already applied | [Personal and system](personal-and-system-tables.md) |

The Slack bot has its own tables in a [separate store](slack-bot-store.md).

## Relationships

```mermaid
erDiagram
  users ||--o{ sessions : "FK user_id, cascade"
  users ||--o{ devices : "FK user_id, cascade"
  users ||--o{ api_keys : "FK user_id, cascade"
  users |o--o{ api_keys : "FK created_by, set null"
  sessions |o--o{ push_subscriptions : "FK session_id, cascade"
  api_keys ||--o{ api_idempotency : "FK key_id, cascade"

  members ||..o| users : "same id"
  users |o..o{ auth_tokens : "user_id"
  members ||..o{ push_subscriptions : "user_id"
  members ||..o{ notifications : "user_id"
  members ||..o{ favorites : "user_id"
  members ||..o| user_state : "user_id"
  members ||..o{ recent_deletes : "user_id"
  teams |o..o{ members : "JSON team"
  teams |o..o{ projects : "JSON team"
  members }o..o{ projects : "JSON members, perms, lead"
  members |o..o{ tasks : "JSON assignee"
  members }o..o{ tasks : "JSON subtask assignees"
  members |o..o{ comments : "JSON by"
  members }o..o{ comments : "JSON reactions"
  members |o..o{ activity : "JSON by"
  members |o..o{ files : "JSON by"
  members |o..o{ notifications : "JSON by"
  members |o..o{ reminders : "assignee"
  projects ||..o{ tasks : "project_id"
  projects ||..o{ comments : "project_id"
  projects |o..o{ activity : "project_id"
  projects ||..o{ files : "project_id"
  projects |o..o{ events : "project_id"
  projects ||..o{ saved_views : "project_id"
  projects |o..o{ favorites : "entity_id"
  projects |o..o{ notifications : "JSON project"
  tasks |o..o{ favorites : "entity_id"
  tasks }o..o{ tasks : "JSON deps"
  tasks |o..o| tasks : "JSON nextId"
  tasks |o..o{ tasks : "JSON repeatOf"
  tasks ||..o{ comments : "JSON task"
  tasks |o..o{ activity : "JSON task"
  tasks |o..o{ files : "JSON task"
  tasks }o..o{ files : "JSON attachments"
  tasks |o..o{ notifications : "JSON task"
  tasks |o..o{ reminders : "task_id"
```

*Solid lines marked FK are enforced by SQLite. Dashed lines are the main references held only by convention. "JSON" means the reference is inside `data`.*

### Enforced foreign keys

These six are the complete list:

| Column | References | On delete |
| --- | --- | --- |
| `sessions.user_id` | `users(id)` | Cascade |
| `devices.user_id` | `users(id)` | Cascade |
| `api_keys.user_id` | `users(id)` | Cascade |
| `api_keys.created_by` | `users(id)` | Set null |
| `push_subscriptions.session_id` | `sessions(id)` | Cascade |
| `api_idempotency.key_id` | `api_keys(id)` | Cascade |

### References without a foreign key

No workspace table has a foreign key. SQLite accepts a task whose project doesn't exist, and deleting a project with plain SQL leaves everything in it behind. Mostly it is the rules in [rules.js](../../server/sync/rules.js) that keep these references consistent:

| Reference | What keeps it consistent |
| --- | --- |
| `project_id` on scoped tables | When it is set, rules require the project to exist on create. Deleting a project deletes its tasks, comments, files, events, saved views and activity. |
| Task assignees, including subtasks | A newly set assignee must be a member who can see the project. Removing a member clears them. |
| Project `lead`, `members`, `perms` | A new lead must exist, and unknown ids are dropped when `members` is changed. In `perms` only the level is checked, never the id. Removing a member takes them out of all three, but only on projects where they are the lead or in `members`. |
| Comment `task` | The task must exist. Deleting it deletes its comments. |
| File `task` | The task must be in the same project. Deleting it sets the link to null. |
| Task `deps` | Deleting a task removes it from other tasks' lists. The sync rules don't check that a new entry exists. |
| `favorites` | The engine stores one only if the person can see the item. Deleting the item or person removes the rows. |
| `users.id` and `members.id` | Removing a member deletes both rows. A session whose user has no member row is refused. |
| `user_id` on `notifications`, `user_state`, `push_subscriptions`, `recent_deletes` | Removing a member deletes the rows. |
| `auth_tokens.user_id` | Removing a member marks their unused tokens as used. |
| `reminders.task_id` | Housekeeping in [jobs.js](../../server/jobs.js) deletes rows for tasks that are gone or done. |

Some references are allowed to dangle:

- **People:** `by` on comments, activity, files and notifications outlives the member, and so do their reactions. A `perms` entry also stays on a project that no longer lists them. `retired_members` stops a new member from taking that id.
- **Deleted tasks:** activity and notifications keep the task's id, and other tasks can keep it in `nextId` or `repeatOf`.
- **Deleted projects:** notifications keep the project's id.
- **Deleted files:** the sync rules leave the file's entry in its task's `attachments`. The task's next save keeps the entry but drops its link. The public API removes the entry itself.
- **Teams:** the sync rules do not clear `team` on members or projects when a team is deleted. The public API does, except on projects the caller can't edit.

When a task moves project, its comments, files and activity move with it. See [Data lifecycle](data-lifecycle.md) for the full cascades.

## Where access is checked

| Code | What it decides |
| --- | --- |
| [access.js](../../packages/client/access.js) | A person's level in a project: `projectLevel`, `canSeeProject`, `canManageProject` |
| [rules.js](../../server/sync/rules.js) | Who may create, change or delete each kind of synced record |
| [engine.js](../../server/sync/engine.js) | Which changes each connected person receives |
| [bootstrap.js](../../server/sync/bootstrap.js) | Which rows a person loads at the start |
| [v1.js](../../server/api/v1.js), [files.js](../../server/routes/files.js) | Which projects the public API shows; who may upload and download files |
| [v1-more.js](../../server/api/v1-more.js) | Which activity, files, events, saved views and notifications the public API returns. Notifications are always the caller's own. |
| [data.js](../../server/routes/data.js) | What a person's data export contains. Only an Owner's includes the workspace, with work limited to projects they can open. |

A new query against a project-scoped table needs its own check. See [Permissions](../concepts/permissions.md).
