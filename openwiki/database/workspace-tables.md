---
type: database reference
title: Workspace tables
description: Column-level reference for the workspace, members, teams, projects, tasks, comments, activity, files, events and saved_views tables, with their indexes, writers, readers and the references SQLite does not enforce.
tags: [database, sqlite, schema, indexes, workspace]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:26:59.156Z
sources:
  - id: openwiki-source-65a8f6cf15117fed90a2b18c
    resource: repo://server/api/bots.js
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-58298d3fd8d5b69cd6ec1892
    resource: repo://server/db.js
  - id: openwiki-source-a057f4d39ba25df2dfd5a7ef
    resource: repo://server/lib/clock.js
  - id: openwiki-source-291b4b95ab98922fe58e8964
    resource: repo://server/migrations/001_init.sql
  - id: openwiki-source-ee5e309faee7eb50a2f98424
    resource: repo://server/migrations/009_bots.sql
  - id: openwiki-source-8efa7f1f7bf1fc393f4fc20d
    resource: repo://server/migrations/010_recent_deletes.sql
  - id: openwiki-source-c285ee9337da35cc25a98e2b
    resource: repo://server/migrations/016_retired_members.sql
  - id: openwiki-source-e7b6d9ab0bb8823f2c5c7ef4
    resource: repo://server/migrations/017_hot_path_indexes.sql
  - id: openwiki-source-16e68e00164867684c678647
    resource: repo://server/migrations/022_project_slack_channel.sql
  - id: openwiki-source-14084a9fb94e3ca195b9e41a
    resource: repo://server/notify.js
  - id: openwiki-source-a66538eb68217c22f2ac227a
    resource: repo://server/repo.js
  - id: openwiki-source-74a91ec80c8d34f97e27a2d5
    resource: repo://server/routes/auth.js
  - id: openwiki-source-6933b67645066495895b25fe
    resource: repo://server/routes/bots.js
  - id: openwiki-source-a54da6927a3dc4b1d56cd350
    resource: repo://server/routes/data.js
  - id: openwiki-source-9e8595cfb7339a2578ed1856
    resource: repo://server/routes/files.js
  - id: openwiki-source-3e78d85b6b4bc30ab3939943
    resource: repo://server/routes/workspace.js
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
  - id: openwiki-source-8ef10d9516eae9ece8da45e2
    resource: repo://src/actions/actions.js
  - id: openwiki-source-049d947ccf28a2a3fb3a50fe
    resource: repo://src/actions/teams.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:26:59.156Z" }
---

# Workspace tables

These ten tables hold the shared content of the single workspace. Each row keeps the client-facing object as JSON in `data`; the columns beside it exist for lookups, ordering and visibility checks. The fields inside `data` are described in [JSON documents](json-documents.md), and the rest of the database in the [overview](overview.md).

## Rules common to all ten tables

- **No foreign keys.** None of these tables declares one, so there is no `ON DELETE` behaviour, even though the connection sets `foreign_keys = ON`. See [References without a foreign key](#references-without-a-foreign-key).
- **JSON check.** Every `data` column is `TEXT NOT NULL CHECK (json_valid(data))`, so the database checks only that it parses. The sync engine checks the shape of each record an operation changes against [`schemas.js`](../../server/sync/schemas.js). `repo.put` itself checks nothing, so most code that calls it directly skips the schemas: uploads, bots, `admitMember`, `saveState`, email confirmation, the cascades in `rules.js` and the export's activity entry.
- **Collation.** No column declares one, so SQLite's default (`BINARY`) applies. Case-insensitive member emails come from an expression index.
- **Primary keys.** Entity ids are `TEXT PRIMARY KEY` with no explicit `NOT NULL`. The sync engine accepts only ids matching `^[A-Za-z0-9_-]{1,64}$`.
- **Timestamps.** `created_at` and `updated_at` are integer milliseconds with no SQL default. The code supplies `Date.now()`.

[`001_init.sql`](../../server/migrations/001_init.sql#L42-L129) creates all ten tables. No later migration adds, drops or changes one of their columns: later ones add indexes or rewrite `data` (see [Migrations](#migrations-that-touch-these-tables)).

In the tables below, "NOT NULL" means declared in the SQL. The only unique constraints are the primary keys and the indexes marked unique.

## Shared write and read paths

**Writes.** Most changes from the app and the public API go through [`engine.apply`](../../server/sync/engine.js), which runs the collection's rule in [`rules.js`](../../server/sync/rules.js), validates the result and calls `repo.put` or `repo.del`. See [Sync engine](../architecture/sync-engine.md). Writers that call `repo` directly are named under each table.

[`repo.put`](../../server/repo.js#L36-L62) is an upsert on `id`. An update replaces `data`, `updated_at` and `project_id` (where there is one) and never changes `created_at`. `project_id` is a copy of `data.project`: the engine derives it from the record on every write, and direct callers pass it themselves.

**Reads.** [`bootstrap`](../../server/sync/bootstrap.js#L14-L84) reads every table here to build what one person may see. The public API ([`v1.js`](../../server/api/v1.js), [`v1-more.js`](../../server/api/v1-more.js)) reads them too, and the Owner's data export in [`data.js`](../../server/routes/data.js#L88-L132) includes all ten.

## workspace

| Column | Type | NOT NULL | Default | Constraints |
|---|---|---|---|---|
| `id` | INTEGER | no | none | primary key, `CHECK (id = 1)` |
| `data` | TEXT | yes | none | `CHECK (json_valid(data))` |
| `onboarded` | INTEGER | yes | `0` | none |
| `created_at` | INTEGER | yes | none | none |

The check on `id` limits the table to one row. It has no `updated_at` and no secondary index.

- **Written by** `repo.saveWorkspace`, which moves `onboarded` out of the object into its column. The first account creates the row ([`admitMember`](../../server/routes/auth.js#L153-L171)), an Owner or Admin changes settings through the engine's `ws` document, and the Owner finishes setup with `POST /workspace/onboarded` ([`workspace.js`](../../server/routes/workspace.js#L67-L77)).
- **Read by** `repo.workspace()`, which merges `onboarded` back in as a boolean. Its callers include bootstrap, invite emails, `GET /api/auth/session` (name and `onboarded`), and the API's `/me` and `GET /api/v1/workspace`. `workspaceClock` in [`clock.js`](../../server/lib/clock.js) reads `tz` from it as the time zone for people who haven't set their own.

## members

| Column | Type | NOT NULL | Default | Constraints |
|---|---|---|---|---|
| `id` | TEXT | no | none | primary key |
| `data` | TEXT | yes | none | `CHECK (json_valid(data))` |
| `created_at` | INTEGER | yes | none | none |
| `updated_at` | INTEGER | yes | none | none |

| Index | Unique | Key | WHERE |
|---|---|---|---|
| `members_email` | yes | `lower(json_extract(data, '$.email'))` | none |

A person who can sign in has the same `id` in `users`; an invited member has no `users` row until they join. Bots have a row in both tables, with `kind` set to `bot` in `users` and in `data`.

- **Written by** the sync rules (invites, profile and role changes), sign-up and email confirmation in [`auth.js`](../../server/routes/auth.js), [`bots.js`](../../server/api/bots.js#L63-L85), and `saveState` in [`data.js`](../../server/routes/data.js#L26-L49), which copies the city of a person's time zone onto their record.
- **Deleted by** the sync engine when an Owner or Admin removes someone, and by `removeAccount` in [`engine.js`](../../server/sync/engine.js) when people delete their own account or a bot is removed ([`routes/bots.js`](../../server/routes/bots.js) and the API's `DELETE /bots/{id}`). Every path runs the same cascade, `removeMemberCascade`.
- **Read by** nearly every permission check, plus bootstrap and the API's people lookups. Guests get other people's records with a blank email unless they share a project.

## teams

| Column | Type | NOT NULL | Default | Constraints |
|---|---|---|---|---|
| `id` | TEXT | no | none | primary key |
| `data` | TEXT | yes | none | `CHECK (json_valid(data))` |
| `created_at` | INTEGER | yes | none | none |
| `updated_at` | INTEGER | yes | none | none |

No secondary index.

- **Written by** the sync rules, for anyone but a Guest. `admitMember` inserts the starter teams when it creates the workspace.
- **Read by** bootstrap, the export, the API's team routes, and `mentioned()` in [`notify.js`](../../server/notify.js), which matches team names to work out who an @team mention reaches. Who is on a team is stored on the member (`data.team`), not here.

## projects

| Column | Type | NOT NULL | Default | Constraints |
|---|---|---|---|---|
| `id` | TEXT | no | none | primary key |
| `data` | TEXT | yes | none | `CHECK (json_valid(data))` |
| `created_at` | INTEGER | yes | none | none |
| `updated_at` | INTEGER | yes | none | none |

| Index | Unique | Key | WHERE |
|---|---|---|---|
| `projects_key` | yes | `json_extract(data, '$.key')` | none |
| `projects_slack_channel` | yes | `json_extract(data, '$.slackChannel')` | `json_extract(data, '$.slackChannel') IS NOT NULL` |

The rules avoid hitting either index. A new project whose key is taken gets `X` appended until the key is free. Keys are capped at 8 letters, so when that makes the key longer (as it always does for a taken 8-letter key), the schema refuses the project. Linking a Slack channel that another project uses is refused with a 409.

- **Written by** the sync rules, by task creation and moves (which advance the project's task counter, `data.seq`), by member removal, and by `bots.js` when a bot's projects change.
- **Read by** every project-scoped permission check. Bootstrap uses `updated_at`, or the newest activity if later, to work out how long ago the project was touched.

## tasks

| Column | Type | NOT NULL | Default | Constraints |
|---|---|---|---|---|
| `id` | TEXT | no | none | primary key |
| `project_id` | TEXT | yes | none | none |
| `data` | TEXT | yes | none | `CHECK (json_valid(data))` |
| `created_at` | INTEGER | yes | none | none |
| `updated_at` | INTEGER | yes | none | none |

| Index | Unique | Key | WHERE |
|---|---|---|---|
| `tasks_project` | no | `project_id` | none |
| `tasks_key` | yes | `json_extract(data, '$.key')` | none |

This is the only table here whose `project_id` is `NOT NULL`. Task keys are unique across the whole workspace. [`settleKey`](../../server/sync/rules.js#L180-L219) keeps a client's proposed key only if it is free and does not jump past the project's counter; otherwise the server picks one.

- **Written by** the sync rules, by [`task-status.js`](../../server/sync/task-status.js#L63-L128) (the next occurrence of a repeating task), by uploads that attach a file, and by member removal and task deletion, which clean up references.
- **Read by** bootstrap, the API's lists and search, and the reminder job in [`jobs.js`](../../server/jobs.js#L20-L24).

By default the API pages tasks newest-first by `created_at` then `id`. With `sort=due` it orders the matches in JavaScript by the moment each is due on the reader's clock, tasks without a due last, and uses a different cursor that also carries that moment. `updatedSince` filters on the `updated_at` column.

See [Task lifecycle](../workflows/task-lifecycle.md).

## comments

| Column | Type | NOT NULL | Default | Constraints |
|---|---|---|---|---|
| `id` | TEXT | no | none | primary key |
| `project_id` | TEXT | no | none | none |
| `data` | TEXT | yes | none | `CHECK (json_valid(data))` |
| `created_at` | INTEGER | yes | none | none |
| `updated_at` | INTEGER | yes | none | none |

| Index | Unique | Key | WHERE |
|---|---|---|---|
| `comments_project` | no | `project_id` | none |
| `comments_task` | no | `json_extract(data, '$.task')` | none |

- **Written by** the sync rules. The server sets the author, time and project, taking the project from the task.
- **Read by** bootstrap (by project), the API's task comments (by task) and the export. Reopening a repeating task also checks its next occurrence for comments: [`task-status.js`](../../server/sync/task-status.js#L63-L87) removes that occurrence only if it has none and nobody has worked on it.

## activity

| Column | Type | NOT NULL | Default | Constraints |
|---|---|---|---|---|
| `id` | TEXT | no | none | primary key |
| `project_id` | TEXT | no | none | none |
| `data` | TEXT | yes | none | `CHECK (json_valid(data))` |
| `created_at` | INTEGER | yes | none | none |
| `updated_at` | INTEGER | yes | none | none |

| Index | Unique | Key | WHERE |
|---|---|---|---|
| `activity_created` | no | `created_at DESC` | none |
| `activity_task` | no | `json_extract(data, '$.task')` | none |
| `activity_project` | no | `project_id, created_at DESC` | none |

A null `project_id` marks a workspace-wide entry. Clients can't create those; the server writes one when the Owner exports the workspace.

- **Written by** the sync rules, uploads attached to a task, repeating tasks and the export. Clients can't edit entries, and can delete only their own project entries (for Undo). The server itself rewrites an entry's project when its task moves.
- **Read by** bootstrap, which sends the newest 1000 visible entries, and by the API's activity lists.

## files

| Column | Type | NOT NULL | Default | Constraints |
|---|---|---|---|---|
| `id` | TEXT | no | none | primary key |
| `project_id` | TEXT | no | none | none |
| `data` | TEXT | yes | none | `CHECK (json_valid(data))` |
| `storage_key` | TEXT | no | none | none |
| `mime` | TEXT | no | none | none |
| `bytes` | INTEGER | no | none | none |
| `created_at` | INTEGER | yes | none | none |
| `updated_at` | INTEGER | yes | none | none |

| Index | Unique | Key | WHERE |
|---|---|---|---|
| `files_project` | no | `project_id` | none |
| `files_task` | no | `json_extract(data, '$.task')` | none |
| `files_storage` | no | `storage_key` | none |

`storage_key` is a path relative to the upload directory, `mime` is the uploaded content type and `bytes` is the stored size. All three stay null for a record with no stored file. `storage_key` is not unique because copies of a file share one stored blob.

- **Written by** [`files.js`](../../server/routes/files.js#L122-L147) for uploads and by the sync rules for copies, renames and deletes. Both insert with `repo.put`, then fill the three storage columns with a separate `UPDATE` in the same transaction. Later `repo.put` calls leave those columns alone.
- **Read by** bootstrap, the API, file downloads (which check access through `project_id`), attachment rebuilding on task saves, and the upload quota, which counts each stored blob once.

See [Files and uploads](../workflows/files-and-uploads.md).

## events

| Column | Type | NOT NULL | Default | Constraints |
|---|---|---|---|---|
| `id` | TEXT | no | none | primary key |
| `project_id` | TEXT | no | none | none |
| `data` | TEXT | yes | none | `CHECK (json_valid(data))` |
| `created_at` | INTEGER | yes | none | none |
| `updated_at` | INTEGER | yes | none | none |

No secondary index, so filtering by `project_id` scans the table. A null `project_id` is a workspace-wide event, which only Owners and Admins may write.

- **Written by** the sync rules. The event's own start is in `data`, not in `created_at`.
- **Read by** bootstrap, the API and the export.

## saved_views

| Column | Type | NOT NULL | Default | Constraints |
|---|---|---|---|---|
| `id` | TEXT | no | none | primary key |
| `project_id` | TEXT | no | none | none |
| `data` | TEXT | yes | none | `CHECK (json_valid(data))` |
| `created_at` | INTEGER | yes | none | none |
| `updated_at` | INTEGER | yes | none | none |

No secondary index. The collection is called `savedViews` in code. The column is nullable, but the sync rules require an existing project and never let a view move to another one.

- **Written by** the sync rules, for people who can edit the project.
- **Read by** bootstrap, the API and the export.

## References without a foreign key

```mermaid
erDiagram
  projects ||..o{ tasks : "project_id"
  projects ||..o{ comments : "project_id"
  projects |o..o{ activity : "project_id"
  projects ||..o{ files : "project_id"
  projects |o..o{ events : "project_id"
  projects ||..o{ saved_views : "project_id"
  tasks ||..o{ comments : "task in data"
  tasks |o..o{ activity : "task in data"
  tasks |o..o{ files : "task in data"
  teams |o..o{ members : "team in data"
  teams |o..o{ projects : "team in data"
  members |o..o{ tasks : "assignee in data"
  members |o..o{ projects : "lead in data"
```

*Main references between the workspace tables. SQLite enforces none of them; what the application does instead is in the table below.*

| Reference | On write | When the target goes |
|---|---|---|
| `project_id` / `data.project` | The project must exist and the person needs enough access | Deleting a project deletes its tasks and their comments, files, events, saved views and activity |
| `data.task` on comments | The task must exist | Deleted with the task |
| `data.task` on files | The task must be in the same project | Set to null; the file stays in the project |
| `data.task` on activity | Not checked by the activity rule | Left in place; the API then returns a null `taskKey` |
| `data.deps` on tasks | The API requires tasks in the same project; the sync rule does not check | Deleted ids are removed from other tasks |
| `data.attachments` on tasks | Rebuilt from `files` whenever the task is saved through the sync rules | The sync rule for deleting a file leaves the entry, and the task's next save drops only its URL. The REST API's file delete removes the entry in the same batch, and the web app removes it from the task too |
| `data.nextId`, `data.repeatOf` on tasks | Set only by the server | Not cleaned on delete; a stale `nextId` is ignored, and dropped when the task is reopened |
| Task and subtask assignees | A newly set assignee must be able to open the project | Set to null when the member is removed |
| `data.lead`, `members`, `perms` on projects | `lead` must exist; unknown ids are dropped from `members`; in `perms` only the level is checked, never the id | Removed with the member, but only on projects they lead or are listed in: a `perms` entry on any other project stays |
| `data.team` on members and projects | Only its format is checked by sync; the API looks the team up | The sync rule clears nothing. Both the web app ([`teams.js`](../../src/actions/teams.js)) and the API clear it on members and projects as part of the delete, but projects the person can't edit keep it |
| `data.by` on comments, activity and files | Set by the server | Kept; `retired_members` stops the id being invited again |
| Member ids in `data.re` (reactions) on comments | People can add or remove only their own id | Kept when the member is removed |
| `members.id` and `users.id` | Created with the same id | Member removal deletes the `users` row and the member in one transaction |
| `files.storage_key` and the blob on disk | Upload removes the blob if its transaction fails | After commit, the blob is removed only if no `files` row still uses it |

When a task moves to another project, its comments, files and activity get the new `project` and `project_id` in the same transaction.

Deleted tasks and comments are also copied to `recent_deletes` so the person who deleted them can undo it for 10 minutes. Tasks removed with their project aren't copied, so neither they nor their comments can be restored. [Data lifecycle](data-lifecycle.md) covers retention.

## Migrations that touch these tables

| Migration | Effect |
|---|---|
| [`001_init.sql`](../../server/migrations/001_init.sql) | Creates the tables and their first indexes |
| [`005_hardening.sql`](../../server/migrations/005_hardening.sql#L21-L28) | Projects: aligns `private` and `access` |
| [`007_clean_user_content.js`](../../server/migrations/007_clean_user_content.js) | Cleans task descriptions and repeats, event times and comment reactions |
| [`012_canonical_dates.js`](../../server/migrations/012_canonical_dates.js) | Tasks and projects: normalises dates |
| [`013_repeat_links.js`](../../server/migrations/013_repeat_links.js) | Tasks: links repeats both ways |
| [`014_workspace_time_zone.js`](../../server/migrations/014_workspace_time_zone.js) | Workspace: sets `tz` from members' saved zones |
| [`015_event_moments.js`](../../server/migrations/015_event_moments.js) | Events: adds `when` |
| [`017_hot_path_indexes.sql`](../../server/migrations/017_hot_path_indexes.sql) | Adds `activity_task`, `activity_project`, `files_task`, `files_storage` |
| [`021_unique_reactions.js`](../../server/migrations/021_unique_reactions.js) | Comments: removes duplicate reactions |
| [`022_project_slack_channel.sql`](../../server/migrations/022_project_slack_channel.sql) | Projects: clears existing `slackChannel` values, adds `projects_slack_channel` |

[`009_bots.sql`](../../server/migrations/009_bots.sql) adds `kind` to `users`, not to `members`. [`016_retired_members.sql`](../../server/migrations/016_retired_members.sql) reads author ids from comments, activity, files and `notifications` to fill `retired_members`, but changes none of the tables here.
