---
type: Database reference
title: Personal and system tables
description: Column-level reference for the per-person tables (notifications, favorites, user_state, push_subscriptions, recent_deletes) and the server's bookkeeping tables (reminders, outbox, retired_members, server_keys, schema_migrations), with their writers, readers and cleanup.
tags: [database, sqlite, schema, notifications, push, email, migrations]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:29:42.408Z
sources:
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
  - id: openwiki-source-58298d3fd8d5b69cd6ec1892
    resource: repo://server/db.js
  - id: openwiki-source-4e8bbe724044e4f4062cbfda
    resource: repo://server/index.js
  - id: openwiki-source-2789953b782cf0772719c8fa
    resource: repo://server/jobs.js
  - id: openwiki-source-a057f4d39ba25df2dfd5a7ef
    resource: repo://server/lib/clock.js
  - id: openwiki-source-354d58e4e87d9730ecc6beff
    resource: repo://server/lib/mailer.js
  - id: openwiki-source-2a5295d74f3f6a5fc4d6ab71
    resource: repo://server/lib/push.js
  - id: openwiki-source-291b4b95ab98922fe58e8964
    resource: repo://server/migrations/001_init.sql
  - id: openwiki-source-6e4932cabd33b45e78b4f7bc
    resource: repo://server/migrations/003_reminders.sql
  - id: openwiki-source-f6c97d04995393c199d8e57e
    resource: repo://server/migrations/004_push.sql
  - id: openwiki-source-6b9914fd4a99b5f4c85a33c0
    resource: repo://server/migrations/006_sessions_devices.sql
  - id: openwiki-source-8efa7f1f7bf1fc393f4fc20d
    resource: repo://server/migrations/010_recent_deletes.sql
  - id: openwiki-source-d4e9f2e09fa35215320226c9
    resource: repo://server/migrations/011_reminders_assignee.sql
  - id: openwiki-source-c285ee9337da35cc25a98e2b
    resource: repo://server/migrations/016_retired_members.sql
  - id: openwiki-source-e7b6d9ab0bb8823f2c5c7ef4
    resource: repo://server/migrations/017_hot_path_indexes.sql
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
  - id: openwiki-source-3e78d85b6b4bc30ab3939943
    resource: repo://server/routes/workspace.js
  - id: openwiki-source-ab433a66c815b63b5342d4e2
    resource: repo://server/sync/bootstrap.js
  - id: openwiki-source-1308204e2f4ddda0ab9785b0
    resource: repo://server/sync/engine.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:29:42.408Z" }
---

# Personal and system tables

This page gives the final schema after all migrations, and says which code writes and reads each table. For the wider picture see the [database overview](overview.md), [migrations](migrations.md) and [data lifecycle](data-lifecycle.md).

These points apply to every table here:

- Timestamps are integer milliseconds. The one date stored differently is `user_state.last_digest`, a local calendar date as text; `reminders.due` copies a task's due value, also text.
- No column declares a collation, so text compares with SQLite's default `BINARY`.
- "None" under Default means the column has no `DEFAULT` clause. A `PRIMARY KEY` that is not also declared `NOT NULL` is marked "no" under NOT NULL, as the schema has it.
- Uniqueness comes only from primary keys. There are no other `UNIQUE` constraints or unique indexes, and no index has a `WHERE` clause or uses an expression.
- The only foreign key is `push_subscriptions.session_id`. The rest are covered in [References without a foreign key](#references-without-a-foreign-key).

| Table | Holds | Rows go away when |
| --- | --- | --- |
| [`notifications`](#notifications) | Inbox records | Read and over 180 days old, or the person leaves |
| [`favorites`](#favorites) | Starred projects and tasks | Unstarred, the project or task is deleted, or the person leaves |
| [`user_state`](#user_state) | Preferences and view state | The person leaves |
| [`push_subscriptions`](#push_subscriptions) | Browsers with push on | Unsubscribed, the session ends, the push service says it is gone, or the person leaves |
| [`recent_deletes`](#recent_deletes) | Deleted records kept for Undo | Restored, 10 minutes pass, or the person leaves |
| [`reminders`](#reminders) | Due-date alerts already sent | The task is gone or done |
| [`outbox`](#outbox) | Email queue | 30 days after sending, or 30 days after creation if given up on |
| [`retired_members`](#retired_members) | Ids of removed members, bots included | Never |
| [`server_keys`](#server_keys) | Server-generated keys | Never |
| [`schema_migrations`](#schema_migrations) | Applied migrations | Never |

## Personal tables

### notifications

One inbox record per recipient. Created in [001_init.sql](../../server/migrations/001_init.sql#L133-L140).

| Column | Type | NOT NULL | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `id` | TEXT | no | none | PRIMARY KEY |
| `user_id` | TEXT | yes | none | The recipient; no foreign key |
| `data` | TEXT | yes | none | `CHECK (json_valid(data))`; the record the inbox renders |
| `created_at` | INTEGER | yes | none | |
| `updated_at` | INTEGER | yes | none | |

Indexes:

- `notifications_user` on `(user_id, created_at DESC)`
- `notifications_created` on `(created_at)`, added by [017_hot_path_indexes.sql](../../server/migrations/017_hot_path_indexes.sql#L8)

`data` holds `id`, `type`, `by`, `task`, `project`, `text`, `snippet`, `at` and `read`, plus `access: true` on access requests. [020_access_request_notifs.sql](../../server/migrations/020_access_request_notifs.sql) added that flag to access requests sent earlier. See [JSON documents](json-documents.md).

**Written by** [`notify`](../../server/notify.js#L82-L132), through `repo.put('notifs', …)`. It skips the person acting, inactive members, bots, reasons turned off in the recipient's preferences, and projects the recipient can't see (except for access requests). Clients cannot create or delete notifications; the [sync rule](../../server/sync/rules.js#L608-L620) lets them change only `read`.

**Read by**:

- [bootstrap](../../server/sync/bootstrap.js#L64-L66), newest 500, and the `/api/v1` notification routes. Both apply [`NOTIF_VISIBLE`](../../server/notify.js#L67-L76), which hides records about projects the reader can no longer see but keeps access requests.
- The daily digest and the [data export](../../server/routes/data.js#L103), which select by `user_id` without that filter. The digest instead replaces the line for a task its reader can no longer see with generic text.

### favorites

Starred projects and tasks. A row means "starred"; there is no flag column. Created in [001_init.sql](../../server/migrations/001_init.sql#L142-L147).

| Column | Type | NOT NULL | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `user_id` | TEXT | yes | none | PRIMARY KEY, part 1; no foreign key |
| `kind` | TEXT | yes | none | PRIMARY KEY, part 2; `CHECK (kind IN ('projects', 'tasks'))` |
| `entity_id` | TEXT | yes | none | PRIMARY KEY, part 3; project or task id, no foreign key |

Index: `favorites_entity` on `(kind, entity_id)`, from [017_hot_path_indexes.sql](../../server/migrations/017_hot_path_indexes.sql#L7). It serves cleanup by project or task, which the primary key can't because it starts with `user_id`.

**Written by** `repo.setFavorite`, called by the [sync engine](../../server/sync/engine.js#L230-L242) when an operation carries `fav`. A star is stored only if the person can see the project involved.

**Read by** [`repo.favorites`](../../server/repo.js#L113-L122). Bootstrap, sync results and live updates use it to add each reader's own `fav` flag to projects and tasks, so `fav` is never part of the shared record.

### user_state

Preferences and view state only the owner sees, plus digest bookkeeping. Created in [001_init.sql](../../server/migrations/001_init.sql#L149-L159).

| Column | Type | NOT NULL | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `user_id` | TEXT | no | none | PRIMARY KEY; no foreign key |
| `prefs` | TEXT | yes | `'{}'` | JSON object of display preferences |
| `views` | TEXT | yes | `'{}'` | JSON object of view settings |
| `proj_order` | TEXT | yes | `'[]'` | JSON array of project ids; `projOrder` in code. Can hold ids of deleted projects (see below) |
| `recent` | TEXT | yes | `'[]'` | JSON array; `recentSearches` in code |
| `notif_prefs` | TEXT | yes | `'{}'` | JSON object; `notifPrefs` in code |
| `collapsed` | INTEGER | yes | `0` | Written as 0 or 1; no CHECK |
| `updated_at` | INTEGER | yes | none | |
| `last_digest` | TEXT | no | none | Local date of the last digest run; added by [003_reminders.sql](../../server/migrations/003_reminders.sql#L10-L11) |
| `last_digest_at` | INTEGER | no | none | When that run happened; added by [011_reminders_assignee.sql](../../server/migrations/011_reminders_assignee.sql#L17-L18) |

There are no secondary indexes. The JSON columns have no `json_valid` check, unlike `notifications.data`.

**Written by**:

- [`repo.saveUserState`](../../server/repo.js#L94-L111), which merges a patch over the current values and upserts every column except the two digest ones. The sync engine uses it for `projOrder`, `recentSearches` and `notifPrefs`; [`saveState`](../../server/routes/data.js#L27-L49) uses it for `prefs`, `views` and `collapsed`.
- [`runDigests`](../../server/jobs.js#L50-L86), the only writer of `last_digest` and `last_digest_at`. It sets them even when there is nothing unread to send. It first calls `saveUserState(id, {})` to make sure the row exists, which also changes `updated_at`, so a newer `updated_at` doesn't mean the person changed a setting.

**Read by**:

- [`repo.userState`](../../server/repo.js#L83-L93), which returns empty values when there is no row. It leaves out `last_digest` and `last_digest_at`; `runDigests` reads those with its own query.
- `notifPrefs`, which lays the stored `notif_prefs` over the defaults in [notify.js](../../server/notify.js#L9-L25), so a missing key means its default. The app normally stores every key once one toggle changes.
- [`clockOf`](../../server/lib/clock.js#L27-L32), which takes a person's time zone from `prefs.tz` (else the workspace's, else UTC) and their time format from `prefs.timeFmt` (12-hour unless it is `24`).
- Migration [014](../../server/migrations/014_workspace_time_zone.js), which read `prefs` once to choose the workspace time zone.

Deleting a project doesn't remove its id from everyone's `proj_order`. [Bootstrap](../../server/sync/bootstrap.js#L43-L50) and the API's [`sidebarOrder`](../../server/api/v1-more.js#L81-L85) skip ids that match no project the reader gets, and put projects not yet in the list first.

### push_subscriptions

One row per browser with push turned on. Created in [004_push.sql](../../server/migrations/004_push.sql#L1-L10); [006_sessions_devices.sql](../../server/migrations/006_sessions_devices.sql#L1-L5) deleted the existing rows and tied new ones to sessions.

| Column | Type | NOT NULL | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `endpoint` | TEXT | no | none | PRIMARY KEY; push service URL |
| `user_id` | TEXT | yes | none | No foreign key |
| `p256dh` | TEXT | yes | none | Subscription key from the browser |
| `auth` | TEXT | yes | none | Subscription secret from the browser |
| `user_agent` | TEXT | yes | `''` | Cut to 400 characters by the writer |
| `created_at` | INTEGER | yes | none | Kept when a browser subscribes again |
| `session_id` | TEXT | no | none | `REFERENCES sessions(id) ON DELETE CASCADE` |

Indexes:

- `push_subscriptions_user` on `(user_id)`
- `push_subscriptions_session` on `(session_id)`

**Written by** [`subscribe`](../../server/lib/push.js#L35-L51), an upsert on `endpoint`: the same browser signing in as someone else moves the row to that person and session. The route accepts only endpoints on known push services.

**Read by** the pusher's [`notify`](../../server/lib/push.js#L53-L72), which the sync engine calls after commit. It checks the endpoint again before sending, and deletes the row when the push service answers 404 or 410.

### recent_deletes

A deleted record's full JSON, kept so Undo restores it with its author, time and reactions. Created in [010_recent_deletes.sql](../../server/migrations/010_recent_deletes.sql).

| Column | Type | NOT NULL | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `coll` | TEXT | yes | none | PRIMARY KEY, part 1; collection name |
| `id` | TEXT | yes | none | PRIMARY KEY, part 2; the deleted record's id |
| `user_id` | TEXT | yes | none | Who deleted it, not who wrote it; no foreign key |
| `data` | TEXT | yes | none | The record as JSON; no `json_valid` check |
| `deleted_at` | INTEGER | yes | none | |

Index: `recent_deletes_at` on `(deleted_at)`.

**Written by** [`keepDeleted`](../../server/sync/engine.js#L88-L102), with `INSERT OR REPLACE`. It keeps only collections whose rule has a `restore` function: [tasks](../../server/sync/rules.js#L389-L402) and [comments](../../server/sync/rules.js#L493-L501). Deleting a task keeps its comments too. Deleting a [project](../../server/sync/rules.js#L434-L449) keeps copies of its tasks' comments but not of the tasks, so those copies can't be restored: a comment's `restore` needs its task to exist. They simply expire.

**Read by** the engine's [restore path](../../server/sync/engine.js#L188-L203). Only the person who deleted the record can restore it, within 10 minutes (`RESTORE_MS`), and restoring removes the row. After that the Undo is refused with status 410. The API's `/tasks/{id}/undelete` also looks here for the task's comments.

## System tables

### reminders

A record of due-date alerts already sent, so each fires once per task, kind, due value and assignee. It does not schedule anything. Created in [003_reminders.sql](../../server/migrations/003_reminders.sql#L1-L8) and rebuilt with `assignee` by [011_reminders_assignee.sql](../../server/migrations/011_reminders_assignee.sql#L1-L15).

| Column | Type | NOT NULL | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `task_id` | TEXT | yes | none | PRIMARY KEY, part 1; no foreign key |
| `kind` | TEXT | yes | none | PRIMARY KEY, part 2; `CHECK (kind IN ('due_soon', 'overdue'))` |
| `due` | TEXT | yes | none | PRIMARY KEY, part 3; the task's due value at the time |
| `assignee` | TEXT | yes | none | PRIMARY KEY, part 4; no foreign key. Rows from before 011 have `''` if the task had no assignee or was gone |
| `sent_at` | INTEGER | yes | none | |

There are no secondary indexes.

**Written and read by** [`runReminders`](../../server/jobs.js#L15-L44), every five minutes. It inserts the row before calling `notify`, in the same transaction, so an alert the recipient's preferences suppress still counts as sent. Changing the due value or the assignee allows a new alert.

### outbox

The outgoing email queue. Created in [001_init.sql](../../server/migrations/001_init.sql#L161-L174).

| Column | Type | NOT NULL | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | no | none | `PRIMARY KEY AUTOINCREMENT`; also the sending order |
| `to_addr` | TEXT | yes | none | An address, not a member id |
| `subject` | TEXT | yes | none | |
| `body_text` | TEXT | yes | none | Emptied once finished (see below) |
| `body_html` | TEXT | yes | none | Emptied once finished |
| `link` | TEXT | no | none | Set to NULL once finished |
| `created_at` | INTEGER | yes | none | |
| `sent_at` | INTEGER | no | none | NULL until sent |
| `attempts` | INTEGER | yes | `0` | |
| `error` | TEXT | no | none | Last failure; cleared on success |

There are no secondary indexes.

**Written by** the mailer's [`queue`](../../server/lib/mailer.js#L19-L36), used for notification, digest, invite and account emails. It drops anything addressed to a bot (`@bot.invalid`). Called inside a transaction, it means a rolled-back change sends no mail.

**Read by** [`drain`](../../server/lib/mailer.js#L58-L81), which takes up to 50 unsent rows with fewer than 5 attempts (`MAX_ATTEMPTS`). It runs after sync commits, after the jobs and every minute. The [auth](../../server/routes/auth.js) and [workspace](../../server/routes/workspace.js) routes also call it directly after queueing mail, such as verification emails and resent invites. A row's state follows from two columns:

| State | `sent_at` | `attempts` |
| --- | --- | --- |
| Waiting | NULL | under 5 |
| Sent | set | at least 1 |
| Given up | NULL | 5 |

Permanent errors (4xx other than 429) set `attempts` straight to 5. Links and bodies can carry live sign-in, reset and invite tokens, so they are wiped when a row is sent or given up on, if Resend is configured or the server runs in production. Without a mail service, rows are logged and still marked sent.

### retired_members

Ids of removed members: people who left, removed bots, and invited people removed before they joined. Comments, activity and files keep their author's id, so nobody new may take it. Created and backfilled by [016_retired_members.sql](../../server/migrations/016_retired_members.sql).

| Column | Type | NOT NULL | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `id` | TEXT | no | none | PRIMARY KEY; a former `members.id` |
| `retired_at` | INTEGER | yes | none | For backfilled rows, when the migration ran, to the second |

There are no secondary indexes.

**Written by** [`removeMemberCascade`](../../server/sync/rules.js#L293-L321). **Read by** the [member create rule](../../server/sync/rules.js#L531-L535), which refuses a retired id with status 409.

### server_keys

Keys the server generates for itself. Created in [004_push.sql](../../server/migrations/004_push.sql#L12-L16).

| Column | Type | NOT NULL | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `name` | TEXT | no | none | PRIMARY KEY; the only name used is `vapid` |
| `value` | TEXT | yes | none | For `vapid`, JSON with `publicKey` and `privateKey` |

There are no secondary indexes.

**Written and read by** [`createPusher`](../../server/lib/push.js#L26-L33) at startup. If `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are both set, the table is not touched. Otherwise the stored pair is used, or generated and saved the first time. The private key is stored unencrypted, so treat the database and its backups as secret.

### schema_migrations

Which migration files have been applied. No migration file creates it: [`migrate`](../../server/db.js#L28-L60) does, with `CREATE TABLE IF NOT EXISTS`, before looking for migrations.

| Column | Type | NOT NULL | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `name` | TEXT | no | none | PRIMARY KEY; file name with extension |
| `applied_at` | INTEGER | yes | none | |

There are no secondary indexes.

**Written and read by** `migrate`, each time the database opens. The row is inserted in the same transaction as the migration, so a failed one leaves no record and is tried again next time. Files are matched by name only: renaming an applied file makes it run again, and editing one has no effect where it has already run.

## References without a foreign key

| Reference | Kept consistent by |
| --- | --- |
| `user_id` in `notifications`, `favorites`, `user_state`, `push_subscriptions`, `recent_deletes` | [`removeMemberCascade`](../../server/sync/rules.js#L311-L319) deletes the person's rows from all five |
| `favorites.entity_id` | Deleting a [task](../../server/sync/rules.js#L236) or [project](../../server/sync/rules.js#L448) deletes its stars |
| Project ids in `user_state.proj_order` | Nothing on delete; bootstrap and the API skip unknown ids when reading |
| `reminders.task_id` | [`housekeep`](../../server/jobs.js#L91-L101) deletes rows whose task is gone or done |
| `reminders.assignee` | Nothing; an old assignee's row stays until the task is gone or done |
| `task`, `project` and `by` in `notifications.data` | Nothing; readers cope with missing records, for example by saying the task has since been deleted |
| `recent_deletes.id` | Meant to point at a record that no longer exists; expires after 10 minutes |
| `retired_members.id` | Meant to have no matching member |

`removeMemberCascade` runs when an admin removes someone (including an invited person who hasn't joined), when people delete their own account, and when a [bot is removed](../../server/routes/bots.js#L148-L155). It also deletes `recent_deletes` rows the person wrote but someone else deleted. It does not touch `outbox`, which stores addresses rather than ids.

## Cleanup

[`housekeep`](../../server/jobs.js#L87-L101) runs at startup and [every minute](../../server/index.js#L37-L50). In these tables it deletes:

- read notifications older than 180 days (unread ones are kept)
- `outbox` rows sent more than 30 days ago, or given up on and created more than 30 days ago
- `recent_deletes` rows older than 10 minutes
- `reminders` rows whose task is gone or done
- push subscriptions of expired sessions, through the foreign key

For the jobs themselves see [Notifications and jobs](../workflows/notifications-and-jobs.md), and for how operations reach these tables see the [sync engine](../architecture/sync-engine.md).
