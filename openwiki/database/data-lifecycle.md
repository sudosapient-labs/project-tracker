---
type: Data lifecycle reference
title: Data lifecycle
description: What creates, updates and deletes each kind of row, which cascades SQLite enforces and which the code does, how long housekeeping keeps rows, how a member is removed, and what backups contain.
tags: [database, lifecycle, retention, cascades, backups]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:26:59.156Z
sources:
  - id: openwiki-source-65a8f6cf15117fed90a2b18c
    resource: repo://server/api/bots.js
  - id: openwiki-source-e78a4304df06eb3dd0fc5c46
    resource: repo://server/api/middleware.js
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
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
  - id: openwiki-source-e7c141bbbff96d0002fc9c49
    resource: repo://server/lib/crypto.js
  - id: openwiki-source-354d58e4e87d9730ecc6beff
    resource: repo://server/lib/mailer.js
  - id: openwiki-source-2a5295d74f3f6a5fc4d6ab71
    resource: repo://server/lib/push.js
  - id: openwiki-source-291b4b95ab98922fe58e8964
    resource: repo://server/migrations/001_init.sql
  - id: openwiki-source-6b9914fd4a99b5f4c85a33c0
    resource: repo://server/migrations/006_sessions_devices.sql
  - id: openwiki-source-4cd9ec5dc14667d473ec117b
    resource: repo://server/migrations/008_api_keys.sql
  - id: openwiki-source-ee5e309faee7eb50a2f98424
    resource: repo://server/migrations/009_bots.sql
  - id: openwiki-source-c285ee9337da35cc25a98e2b
    resource: repo://server/migrations/016_retired_members.sql
  - id: openwiki-source-14084a9fb94e3ca195b9e41a
    resource: repo://server/notify.js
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
  - id: openwiki-source-f7e7bf3d21ab8ac564151fa0
    resource: repo://server/scripts/backup.js
  - id: openwiki-source-1308204e2f4ddda0ab9785b0
    resource: repo://server/sync/engine.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
  - id: openwiki-source-351d60caa046c9f2c8b24d4e
    resource: repo://server/sync/task-status.js
  - id: openwiki-source-049d947ccf28a2a3fb3a50fe
    resource: repo://src/actions/teams.js
  - id: openwiki-source-d65e3ff2315cc71eb99e6a25
    resource: repo://test/server/cascades.test.js
  - id: openwiki-source-b8d2a995d2fd82200e2cb929
    resource: repo://test/server/member-ids.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:26:59.156Z" }
---

# Data lifecycle

Only the account tables (sessions, devices, API keys and what hangs off them) are tied together by foreign keys. Links between projects, tasks, comments, files and members are held by convention, so application code cleans them up. A manual `DELETE` on `projects`, `tasks` or `members` skips that cleanup.

For the columns, see [Workspace tables](workspace-tables.md) and [Personal and system tables](personal-and-system-tables.md). For the schema as a whole, see the [Database overview](overview.md).

## Who writes each kind of row

Most workspace rows are written through [the sync engine](../architecture/sync-engine.md), which checks each operation against [rules.js](../../server/sync/rules.js) and saves it with `repo.put`, an insert-or-update by `id`.

### Workspace rows

| Rows | Created by | Updated by | Deleted by |
| --- | --- | --- | --- |
| `workspace` | The first account to join | Admins through sync; the Owner finishing setup | No path in the server code |
| `members` | First account, invite, join link or open sign-up; bot creation | Profile and role edits; accepting an invite; confirming a new email; bot edits; saving a time zone, which sets `tz` to its city | [Removing a member](#removing-a-member) |
| `teams` | Seeded with the workspace; anyone but Guests | Anyone but Guests | Anyone but Guests; see [Deleting a team](#deleting-a-team) |
| `projects` | Anyone but Guests | Sync, bot project changes, task-key counter, member removal | An admin or someone with full access |
| `tasks` | Sync; the server, for the next occurrence of a repeating task | Sync; uploads that attach a file; cascades | Sync; a project delete; reopening a repeating task whose next occurrence is untouched |
| `comments` | Sync | The author edits text; anyone who can comment changes their own reactions; their task moving to another project | The author or an admin; task and project deletes |
| `activity` | Sync, uploads, repeating tasks; an Owner's data export, with no project | Only when its task moves project | Its own author, for undo; project deletes. Entries with no project are never deleted |
| `files` | An upload, or a sync copy that shares stored bytes | Rename or relink; task moves and deletes | Sync; project deletes |
| `events`, `saved_views` | Sync | Sync | Sync; project deletes |

### Account, personal and system rows

| Rows | Created by | Updated by | Deleted by |
| --- | --- | --- | --- |
| `users` | Password sign-up, first Clerk sign-in, bot creation | Password, email, email verification, two-factor and Clerk-link changes; at startup, encrypting plaintext two-factor secrets when `SECRET_KEY` is set | Removing the member |
| `sessions` | Sign-up and sign-in | Last-seen time, two-factor state | See [When sessions end](#when-sessions-end) |
| `devices` | A completed password sign-in; a password change, for the current browser | Each later password sign-in from that browser | Password change or reset, expiry, removal |
| `auth_tokens` | Verify, reset, invite, join and email-change links | Marked with `used_at` when used or retired | Housekeeping |
| `api_keys` | A person, or an admin for a bot | Last-used time | Revocation; password change or reset; removing its person or bot; a deleted Clerk account; a [Clerk takeover](#clerk-events) of an unverified account. Bot keys also go when their maker is removed or stops being an Owner or Admin |
| `api_idempotency` | Public API writes that send `Idempotency-Key` | Not updated. A repeat gets the stored reply, or 422 if the request differs; while the first is still running, an in-process lock answers 409 | Housekeeping; deleting its API key |
| `notifications` | The server only | The recipient's `read` flag | Housekeeping, once read; removing the recipient |
| `favorites` | Starring a project or task | Not updated | Unstarring; deleting the item; removing the person |
| `user_state` | The first save of preferences, notification preferences, view settings, sidebar state, project order or recent searches. A digest run creates a missing row, but usually finds one because `email_digest` is off until someone saves it on | The same saves; digest times | Removing the person |
| `push_subscriptions` | Turning on push in a browser | Subscribing again | Unsubscribing; its session ending; the push service answering 404 or 410 |
| `reminders` | The reminder job | Not updated | Housekeeping |
| `outbox` | Queued email | Delivery result; links and bodies are wiped when done if mail is configured or in production | Housekeeping |
| `recent_deletes` | Deleting a task or comment | Replaced if deleted again | Restore; expiry; removing the deleter or author |
| `retired_members` | Migration 016; removing a member | Not updated | No path in the server code |
| `server_keys` | The first start without configured VAPID keys, which generates a Web Push key pair | Not updated | No path in the server code |
| `schema_migrations` | Each migration, as it is applied | Not updated | No path in the server code |

The reminder and digest jobs are covered in [Notifications and jobs](../workflows/notifications-and-jobs.md).

### When sessions end

| Event | Sessions deleted |
| --- | --- |
| Signing out | The current one |
| Revoking sessions in Settings | The chosen one, or all but the current one |
| Changing the password | All but the current one |
| Resetting the password | All of that person's |
| Confirming an email change | All of that person's, except the confirming browser's if it is signed in as them |
| Five wrong two-factor codes in one sign-in | The one waiting for the code |
| The Owner resetting someone's two-factor | All of that person's |
| A session ended or a user deleted in Clerk | The matching one, or all of that person's |
| A Clerk sign-in taking over an unverified account | All that account had |
| The server starting with Clerk on | Every session not opened through Clerk |
| Removing the member | All of that person's |
| Expiry | Expired ones, when next used or at the next [housekeeping](#housekeeping-retention) run |

### Clerk events

[clerk.js](../../server/lib/clerk.js) verifies webhooks; [auth.js](../../server/routes/auth.js) applies them. A session that is ended, removed or revoked in Clerk deletes the matching app session. A deleted Clerk user loses their sessions, their own API keys and any keys they made for bots. Their pending email changes are marked used, and they are unlinked from Clerk. **Their `users` and `members` rows stay**, so this is not a member removal.

A person's first Clerk sign-in can take over an existing account with the same email. If that email was never verified, the account first loses its password, two-factor setup, sessions and own API keys, and its unused reset, verify and email-change links are marked used.

## Cascades enforced by SQLite

[openDb](../../server/db.js) turns `foreign_keys` on. After all migrations, these are the only foreign keys:

| Deleted row | Effect |
| --- | --- |
| `users` | Deletes its `sessions`, `devices` and `api_keys` (by `user_id`) |
| `users` | Sets `api_keys.created_by` to null on keys that person made |
| `sessions` | Deletes its `push_subscriptions` (by `session_id`) |
| `api_keys` | Deletes its `api_idempotency` rows |

Deleting a user therefore reaches push subscriptions and idempotency rows in two steps. There are no triggers.

Foreign keys are off while a migration runs, so a migration that deletes parent rows must delete the children itself. The runner checks for broken references before it commits.

## Cascades done in code

A sync delete runs the collection's `remove` rule, keeps a copy for Undo where the collection supports it, then deletes the record. Each operation has its own savepoint, so a refused delete leaves nothing half done.

### Deleting a task

- Its comments are deleted, each with a copy kept for Undo.
- Its files stay in the project with `task` set to null.
- Its favourites are deleted.
- It is removed from other tasks' `deps`, in any project.

Activity and notifications that mention the task stay. Its reminders go at the next housekeeping run.

### Deleting a project

The task cascade runs once for all the project's tasks. Then its tasks, files, events, saved views, activity and project favourites are deleted. Projects have no `restore` rule, so the server keeps no Undo copy of the project. Tasks deleted by this cascade get no copy either. Their comments do, but those can't be restored because the task is gone. Notifications are not deleted.

If the person may not delete the project, the engine also refuses deletes of its contents sent in the same batch.

### Deleting a file

The stored bytes are removed after the commit, and only if no other `files` row uses the same `storage_key`. The server rule does not edit the task's `attachments`; an entry left there loses its URL the next time the task is saved.

Nothing sweeps the upload directory. If the server crashes after storing an upload but before recording it, or after a delete commits but before the bytes are removed, the bytes stay on disk with no `files` row. See [Files and uploads](../workflows/files-and-uploads.md).

### Deleting a team

The server rule only refuses Guests; it doesn't clear `team` on members or projects. The [app](../../src/actions/teams.js) and the [REST API](../../server/api/v1-more.js) clear it themselves as part of the same delete. REST skips projects the caller can't edit, so those keep the deleted team's id.

### Undo

Tasks and comments can be restored for 10 minutes (`RESTORE_MS`), only by the person who deleted them. After that the restore is refused. A restore uses the server's own copy and notifies nobody.

| | Task | Comment |
| --- | --- | --- |
| Needs | Edit access to its project | Comment access to its project, and its task must exist |
| Changes | Assignees, including on subtasks, are dropped if they have left or can no longer open the project; a new key if the old one was taken | None to its author, time or reactions |

Restoring a task doesn't reverse its cascade: comments, files' links to it, favourites and other tasks' `deps` don't come back with it. `POST /api/v1/tasks/{id}/undelete` also restores every comment on that task the caller deleted in the last 10 minutes, including ones deleted on their own before it.

## Removing a member

Three kinds of request lead to `removeMemberCascade` in [rules.js](../../server/sync/rules.js):

- An admin deletes the member through sync or `DELETE /api/v1/members/{ref}`. Admins can't remove themselves or an Owner. A sync delete of a bot's member record works the same way.
- A person deletes their own account, after confirming their identity. Owners must hand over ownership first.
- An admin deletes a bot with `DELETE /api/bots/:id` or `DELETE /api/v1/bots/{id}`.

The last two go through `removeAccount` in [engine.js](../../server/sync/engine.js). In every case the cascade and the delete of the `members` row share one transaction.

```mermaid
flowchart TD
  A["Admin removes member"] --> C["removeMemberCascade"]
  B["Own account or bot deleted"] --> R["removeAccount"]
  R --> C
  C --> D["Clear assignments and project roles"]
  D --> E["Delete personal rows"]
  E --> F["Delete bot keys they made"]
  F --> G["Delete users row, SQLite cascades"]
  G --> H["Record id in retired_members"]
  H --> I["Mark open tokens used"]
  I --> J["Caller deletes members row"]
  J --> K["After commit, close live streams"]
```

*The order of work when a person or bot is removed.*

1. **Tasks:** they are cleared as assignee from tasks and subtasks.
2. **Projects:** where they are the lead or in `members`, they are taken out of `members` and `perms`, and `lead` becomes null if it was them. A `perms` entry on any other project survives. One can exist because writes check the level in `perms`, not whose id it is.
3. **Personal rows:** their `sessions`, `favorites`, `user_state`, `notifications`, `push_subscriptions` and `recent_deletes` are deleted. Undo copies of comments they wrote go too, even if someone else deleted the comment.
4. **Bot keys they made:** `revokeBotKeysMadeBy` deletes keys they created for other accounts. The bots themselves stay.
5. **Account:** the `users` row is deleted. SQLite then deletes their devices and own API keys, with those keys' idempotency rows.
6. **Retired id:** their id goes into `retired_members`.
7. **Tokens:** unused `auth_tokens` for their email or id are marked used, including join links they made.
8. **Member row:** the caller deletes it. After the commit, their live-update streams are closed.

### What stays, and why ids are retired

Their comments, activity and files stay and still carry their id. So do their reactions on other people's comments (`re`), the `by` of entries in task `attachments`, and notifications they caused for other people. If a newcomer could take that id, they would inherit the history and could edit the comments. An invite that reuses a retired id is refused with 409; the same person can be invited again under a new id.

[Migration 016](../../server/migrations/016_retired_members.sql) also retired ids that existing comments, activity, files or notifications named but that no longer had a member.

### Bots

A bot has a `users` row and a `members` row like a person, so removing one runs the same cascade and its keys go with its `users` row. Demoting an Owner or Admin to Member or Guest also deletes the bot keys they made and retires their join links, without removing the person. Moving from Owner to Admin keeps both.

## Housekeeping retention

`housekeep` in [jobs.js](../../server/jobs.js) runs at startup and every minute.

| Rows | Deleted when |
| --- | --- |
| `sessions`, `devices` | Past `expires_at` |
| `notifications` | Read, and created more than 180 days ago |
| `auth_tokens` | More than 7 days past `expires_at`, used or not |
| `outbox` | Sent more than 30 days ago, or given up on (5 attempts) and created more than 30 days ago |
| `api_idempotency` | Older than 1 day |
| `recent_deletes` | Older than 10 minutes |
| `reminders` | The task is gone or done |

Unread notifications are never removed by age. `housekeep` doesn't touch activity or expired API keys either.

## Backups

[backup.js](../../server/lib/backup.js) makes two separate copies.

| | Database backup | Uploads copy |
| --- | --- | --- |
| Contains | The whole SQLite database: every table, including accounts, hashed credentials, queued mail and file records | The uploaded bytes from the upload directory |
| Leaves out | The uploaded bytes | File names, projects and permissions, which are in the database; unfinished `.part` uploads |
| Location | `sudo-sapient-<UTC timestamp>.db` in the backup directory | `uploads/` in the backup directory |
| Method | `VACUUM INTO`, a consistent copy taken while the app runs | Copies files that are missing or differ in size |
| Retention | Newest 14 by default (`BACKUP_KEEP`) | Nothing is removed |

**Treat database backups as secret.** They hold generated Web Push private keys (`server_keys`), and two-factor secrets that are unencrypted if `SECRET_KEY` isn't set.

A full restore needs both copies. Because the uploads copy never deletes, older database backups still have their files, and bytes already copied stay there after the file is deleted in the app. Rows deleted in the app likewise remain in older database backups until those rotate out.

The server backs up only when `BACKUP_DIR` is set: it checks at startup and hourly, and writes when the newest backup is at least a day old. `pnpm db:backup` runs one on demand and, without `BACKUP_DIR`, writes to `backups` beside the database. That default shares the database's disk, so it doesn't protect against losing the disk. For restore steps, see [Deployment and backups](../operations/deployment-and-backups.md).
