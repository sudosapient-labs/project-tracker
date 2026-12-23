---
type: Database reference
title: Migrations
description: How SQLite migrations run at startup, what each of the 23 migrations changes, and how to add one safely, including table rebuilds and fixes to saved values.
tags: [database, migrations, sqlite, schema, operations]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-140a7f24af942881ef83af15
    resource: repo://docs/deployment.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-58298d3fd8d5b69cd6ec1892
    resource: repo://server/db.js
  - id: openwiki-source-4e8bbe724044e4f4062cbfda
    resource: repo://server/index.js
  - id: openwiki-source-291b4b95ab98922fe58e8964
    resource: repo://server/migrations/001_init.sql
  - id: openwiki-source-cd9c542b2bedfef4b20782ec
    resource: repo://server/migrations/002_join_links.sql
  - id: openwiki-source-6e4932cabd33b45e78b4f7bc
    resource: repo://server/migrations/003_reminders.sql
  - id: openwiki-source-f6c97d04995393c199d8e57e
    resource: repo://server/migrations/004_push.sql
  - id: openwiki-source-e4cead04ad1b0ab03e3e4377
    resource: repo://server/migrations/005_hardening.sql
  - id: openwiki-source-6b9914fd4a99b5f4c85a33c0
    resource: repo://server/migrations/006_sessions_devices.sql
  - id: openwiki-source-64e94a8cd210979b09a3c75a
    resource: repo://server/migrations/007_clean_user_content.js
  - id: openwiki-source-4cd9ec5dc14667d473ec117b
    resource: repo://server/migrations/008_api_keys.sql
  - id: openwiki-source-ee5e309faee7eb50a2f98424
    resource: repo://server/migrations/009_bots.sql
  - id: openwiki-source-8efa7f1f7bf1fc393f4fc20d
    resource: repo://server/migrations/010_recent_deletes.sql
  - id: openwiki-source-d4e9f2e09fa35215320226c9
    resource: repo://server/migrations/011_reminders_assignee.sql
  - id: openwiki-source-29e787fb754567276459ad4f
    resource: repo://server/migrations/012_canonical_dates.js
  - id: openwiki-source-d9e36ce9c43cc4e3b4d499fa
    resource: repo://server/migrations/013_repeat_links.js
  - id: openwiki-source-2132f6a45c7096a1eb0308d1
    resource: repo://server/migrations/014_workspace_time_zone.js
  - id: openwiki-source-d5d6dff18c9d5eca30134b05
    resource: repo://server/migrations/015_event_moments.js
  - id: openwiki-source-c285ee9337da35cc25a98e2b
    resource: repo://server/migrations/016_retired_members.sql
  - id: openwiki-source-e7b6d9ab0bb8823f2c5c7ef4
    resource: repo://server/migrations/017_hot_path_indexes.sql
  - id: openwiki-source-7c1e04b844418eb4f6b02580
    resource: repo://server/migrations/018_clerk_identity.sql
  - id: openwiki-source-cdbb5472e730f5d0deea27e4
    resource: repo://server/migrations/019_bot_keys_follow_admin.sql
  - id: openwiki-source-0cb08e7a55b93228cc1b7ad7
    resource: repo://server/migrations/020_access_request_notifs.sql
  - id: openwiki-source-2c3e92a9cb844978d27d61b1
    resource: repo://server/migrations/021_unique_reactions.js
  - id: openwiki-source-16e68e00164867684c678647
    resource: repo://server/migrations/022_project_slack_channel.sql
  - id: openwiki-source-cd16d273431abbdbb1682d89
    resource: repo://server/migrations/023_bot_keys_act_for_people.sql
  - id: openwiki-source-f7e7bf3d21ab8ac564151fa0
    resource: repo://server/scripts/backup.js
  - id: openwiki-source-9e47b655b25d39a7a752b685
    resource: repo://server/scripts/seed-demo.js
  - id: openwiki-source-18fed0b58b4d13c1c9b6a797
    resource: repo://test/server/audit-low.test.js
  - id: openwiki-source-3e169ec4dea247b6701b4210
    resource: repo://test/server/due-times.test.js
  - id: openwiki-source-b8d2a995d2fd82200e2cb929
    resource: repo://test/server/member-ids.test.js
  - id: openwiki-source-8286939234c96d25a4fdc441
    resource: repo://test/server/reader-clock.test.js
  - id: openwiki-source-25313221e4e326cf1c527ace
    resource: repo://test/server/review.test.js
  - id: openwiki-source-682de18067d41d29f05b980f
    resource: repo://test/server/sync-guards.test.js
  - id: openwiki-source-54a265b19e7d4eb8ff19fdeb
    resource: repo://test/server/task-status.test.js
  - id: openwiki-source-21bfa01ef434eb616c08be8a
    resource: repo://test/server/time-zones.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:05:37.637Z" }
---

# Migrations

Migrations are files in `server/migrations/`. `migrate` in [`server/db.js`](../../server/db.js) applies the pending ones whenever `openDb`, in the same file, opens a database. That includes [server start](../../server/index.js) and the [demo seed script](../../server/scripts/seed-demo.js). [`package.json`](../../package.json) has no separate migrate command. The [backup script](../../server/scripts/backup.js) opens the file directly, read-only, so it doesn't migrate.

For the resulting schema, see [Database overview](overview.md).

## How a run works

```mermaid
flowchart TD
  A["openDb opens the file"] --> B["Create schema_migrations if missing"]
  B --> C["List .sql and .js files, sorted by name"]
  C --> D{"Another file not yet applied?"}
  D -- "no" --> Z["Return the wrapped database"]
  D -- "yes" --> E["Foreign keys OFF, then BEGIN"]
  E --> F["Run the file"]
  F --> G{"Ran cleanly and foreign_key_check is empty?"}
  G -- "yes" --> H["Record the name, COMMIT, foreign keys ON"]
  H --> D
  G -- "no" --> R["ROLLBACK, foreign keys ON, throw"]
```

*One migration run, from opening the database to success or failure.*

- **Order:** files run in plain string order of their names, so keep the three-digit prefix.
- **Once each:** `schema_migrations` stores the full file name and `applied_at` in milliseconds. It stores no checksum. Editing an applied file has no effect on databases that ran it, and renaming one makes it run again.
- **One transaction per file:** the change and its `schema_migrations` row commit together.
- **Foreign keys are off:** SQLite can only change this pragma outside a transaction, so the runner sets it before `BEGIN`. Otherwise, dropping a table during a rebuild would cascade-delete the rows that point at it.
- **Reference check:** `PRAGMA foreign_key_check` runs before the commit, over the whole database. Any broken reference fails the migration.
- **Failure:** the current file rolls back, foreign keys come back on, and the runner throws `Migration <name> failed: …`. The server doesn't start. Files that already committed in the same run stay applied, and the next start resumes at the failed file.

There are **no down migrations**. To undo a committed migration, write a new one or restore a backup. Take a backup before deploying migrations; see [Deployment and backups](../operations/deployment-and-backups.md).

### `.sql` or `.js`

| | `.sql` | `.js` |
| --- | --- | --- |
| Use for | Schema changes, and data changes SQL can express | Data changes SQL can't express |
| How it runs | The whole file goes to `db.exec` | Loaded with `require`; its default export is called with the database |
| Gets | Nothing | The raw `DatabaseSync`, inside the open transaction |

A `.js` migration must be synchronous. The runner doesn't await its result.

## Every migration in order

"Schema" changes tables, columns or indexes. "Data" changes saved rows.

| Migration | Kind | What it changes |
| --- | --- | --- |
| [`001_init.sql`](../../server/migrations/001_init.sql) | Schema | Creates `users`, `sessions`, `auth_tokens`, `workspace`, `members`, `teams`, `projects`, `tasks`, `comments`, `activity`, `files`, `events`, `saved_views`, `notifications`, `favorites`, `user_state` and `outbox`, with their first indexes |
| [`002_join_links.sql`](../../server/migrations/002_join_links.sql) | Schema | Rebuilds `auth_tokens` so `kind` allows `join`, for reusable invite links |
| [`003_reminders.sql`](../../server/migrations/003_reminders.sql) | Schema | Creates `reminders`; adds `user_state.last_digest` |
| [`004_push.sql`](../../server/migrations/004_push.sql) | Schema | Creates `push_subscriptions` and `server_keys` |
| [`005_hardening.sql`](../../server/migrations/005_hardening.sql) | Both | Rebuilds `auth_tokens` so `kind` allows `email`; adds `users.totp_last_step` and `sessions.failed_2fa`; makes each project's `private` and `access` agree, treating either one marked private as private |
| [`006_sessions_devices.sql`](../../server/migrations/006_sessions_devices.sql) | Both | Deletes all push subscriptions, then adds `push_subscriptions.session_id` with a cascade from `sessions`; adds `users.tfa_failed`, `tfa_failed_since` and `tfa_locked_until`; creates `devices` |
| [`007_clean_user_content.js`](../../server/migrations/007_clean_user_content.js) | Data | Sanitises task descriptions; sets unknown `recur` values to `null`, and missing or badly shaped event times to an empty string; drops comment reactions that are outside the picker or whose value isn't a list, and writes `re: {}` where `re` is missing or not an object |
| [`008_api_keys.sql`](../../server/migrations/008_api_keys.sql) | Schema | Creates `api_keys` and `api_idempotency` |
| [`009_bots.sql`](../../server/migrations/009_bots.sql) | Schema | Adds `users.kind` (`person` or `bot`) and `api_keys.created_by`, which becomes `NULL` when its user is deleted |
| [`010_recent_deletes.sql`](../../server/migrations/010_recent_deletes.sql) | Schema | Creates `recent_deletes`, used by Undo |
| [`011_reminders_assignee.sql`](../../server/migrations/011_reminders_assignee.sql) | Both | Rebuilds `reminders` with `assignee` in the primary key, filling old rows from the task's current assignee or `''`; adds `user_state.last_digest_at` |
| [`012_canonical_dates.js`](../../server/migrations/012_canonical_dates.js) | Data | Makes task and project `start` and `due`, subtask `due` and milestone `date` canonical. Zoneless date-times are read as UTC; unreadable values become `null`, but an empty string stays an empty string |
| [`013_repeat_links.js`](../../server/migrations/013_repeat_links.js) | Data | Links repeating tasks both ways with `nextId` and `repeatOf`; drops invalid links and client-written `repeatOf`; removes `completedAt` and `prevStatus` from tasks that aren't done, and an unknown `prevStatus` from tasks that are |
| [`014_workspace_time_zone.js`](../../server/migrations/014_workspace_time_zone.js) | Data | Sets a missing or invalid workspace `tz` to the valid zone most current members saved. A tie goes to the zone with the earliest `updated_at`, then the lowest `user_id`. If no current member saved a valid zone, `tz` is left as it was |
| [`015_event_moments.js`](../../server/migrations/015_event_moments.js) | Data | Adds `when` to events, reading `date` and `time` on the workspace's clock, else UTC. An event without a valid time becomes all-day. Keeps both old fields; skips events with an invalid day or an already valid `when` |
| [`016_retired_members.sql`](../../server/migrations/016_retired_members.sql) | Both | Creates `retired_members` and fills it with author ids in comments, activity, files and notifications that no longer have a member |
| [`017_hot_path_indexes.sql`](../../server/migrations/017_hot_path_indexes.sql) | Schema | Adds `activity_task`, `activity_project`, `files_task`, `files_storage`, `favorites_entity` and `notifications_created` |
| [`018_clerk_identity.sql`](../../server/migrations/018_clerk_identity.sql) | Schema | Adds `users.clerk_user_id` with a partial unique index, and `sessions.clerk_session_id` with a partial index |
| [`019_bot_keys_follow_admin.sql`](../../server/migrations/019_bot_keys_follow_admin.sql) | Data | Deletes bot keys whose maker is gone or is no longer an Owner or Admin. Deletes those keys' `api_idempotency` rows (saved replies) explicitly first, because foreign keys are off and won't cascade |
| [`020_access_request_notifs.sql`](../../server/migrations/020_access_request_notifs.sql) | Data | Marks existing access-request notifications with `access: true`. Finds them by pattern: type `update`, no task, and text starting with "requested access to " |
| [`021_unique_reactions.js`](../../server/migrations/021_unique_reactions.js) | Data | Removes repeated people from each emoji's reaction list |
| [`022_project_slack_channel.sql`](../../server/migrations/022_project_slack_channel.sql) | Both | Removes every non-null `slackChannel` from projects, then adds the partial unique index `projects_slack_channel`. Explicit JSON `null` values stay, and the index ignores them |
| [`023_bot_keys_act_for_people.sql`](../../server/migrations/023_bot_keys_act_for_people.sql) | Schema | Adds `api_keys.acts_for_people`, default `0`, so no existing key may act for others. A bot's key still acts as the bot, and a person's own key as that person |

Order matters between some of these. For example, 015 reads the workspace zone that 014 sets.

## Add a migration

1. **Name it.** Use the next number and a short description, such as `024_short_name.sql`. Don't edit or rename a migration that may have run anywhere.
2. **Pick the type.** Use `.sql` unless SQL can't express the change. A `.js` file starts like this:

   ```js
   export default function migrate(db) {
     // Synchronous work on the raw DatabaseSync.
   }
   ```

3. **Leave transactions and the foreign-key pragma to the runner.** Don't add `BEGIN`, `COMMIT` or `PRAGMA foreign_keys`.
4. **Handle values already saved**, as described below.
5. **Test it on old data**, then run `pnpm lint`, `pnpm typecheck` and `pnpm test`.
6. **Update every surface that uses the field.** [`AGENTS.md`](../../AGENTS.md) lists them.

### Rebuild a table

For an added column, `ALTER TABLE … ADD COLUMN` is usually enough. To change a `CHECK` or a primary key, rebuild the table as [002](../../server/migrations/002_join_links.sql) and [011](../../server/migrations/011_reminders_assignee.sql) do:

1. Create `<table>_new` from the table's **current** definition, including columns added by later migrations.
2. Copy the rows. Name the columns, as 011 does, so the copy doesn't depend on column order.
3. Drop the old table.
4. Rename `<table>_new` to the original name.
5. Recreate **every** index on the table. Dropping the table removes them.

### Fix values already saved

Most synced fields live in a JSON `data` column, so a new field shape often needs no schema change but does need a data migration. See [JSON documents](json-documents.md).

- **Tolerate bad data.** Old rows may predate today's checks. Test types before using a value, and choose what happens to one you can't read.
- **Write only rows that need it.** Compare before updating, as 012, 013 and 021 do, or skip values that are already valid, as 014 and 015 do.
- **Clean before constraining.** Remove conflicting values before adding a unique index, as [022](../../server/migrations/022_project_slack_channel.sql) does.
- **Delete dependent rows yourself.** `ON DELETE` actions don't fire while foreign keys are off. [019](../../server/migrations/019_bot_keys_follow_admin.sql) deletes `api_idempotency` rows before their keys. If you forget, the reference check fails the migration.
- **Remember that imports are live code.** Several `.js` migrations import shared helpers, such as `packages/client/dates.js`. Changing a helper changes what the migration does on a database that hasn't run it yet.

### Test it

- **Runner behaviour:** [`audit-low.test.js`](../../test/server/audit-low.test.js#L260-L295) checks that a rebuild keeps dependent rows, that a broken reference rolls back, and that foreign keys come back on.
- **Call a `.js` migration directly:** import its default export, create only the tables and columns it reads in an in-memory `DatabaseSync`, insert old rows and call it. This is the simplest way to check many odd values, but it skips the runner's transaction and reference check. See the tests for 012 in [`due-times.test.js`](../../test/server/due-times.test.js#L170-L207), 013 in [`task-status.test.js`](../../test/server/task-status.test.js#L191-L220), 014 in [`time-zones.test.js`](../../test/server/time-zones.test.js#L286-L341) and 015 in [`reader-clock.test.js`](../../test/server/reader-clock.test.js#L288-L321).
- **Rerun on a current database:** save an old-style value, delete the migration's row from `schema_migrations`, and call `migrate`. [`sync-guards.test.js`](../../test/server/sync-guards.test.js#L116-L120) does this for 021. It suits data-only migrations that are safe to repeat.
- **Start from an older schema:** link the files before yours into a temporary directory, call `migrate(db, dir)`, insert old rows, then call `migrate(db)`. [`member-ids.test.js`](../../test/server/member-ids.test.js#L85-L111) does this for 016. Don't copy the `oldDb` helper in [`review.test.js`](../../test/server/review.test.js#L89-L100) for new work: it runs every file as SQL, so it can't go past the first `.js` migration.

[`ops.test.js`](../../test/server/ops.test.js) covers backups, health and shutdown rather than migration rules. See [Testing](../testing/testing.md) for the wider layout.
