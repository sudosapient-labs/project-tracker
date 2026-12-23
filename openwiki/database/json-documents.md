---
type: data model reference
title: JSON documents
description: Field-by-field shape of every JSON data column and the user_state JSON columns, with limits, server-owned fields and the code that writes them, unconstrained id references, and every enum's exact values.
tags: [database, json, schema, validation, enums]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:29:42.408Z
sources:
  - id: openwiki-source-0f84bb49ab4dce90a4e4fe03
    resource: repo://packages/client/dates.js
  - id: openwiki-source-424c11a0927114c7d1aefa13
    resource: repo://packages/client/values.js
  - id: openwiki-source-65a8f6cf15117fed90a2b18c
    resource: repo://server/api/bots.js
  - id: openwiki-source-47cdd385e2855f026a42eed2
    resource: repo://server/api/schemas.js
  - id: openwiki-source-2789953b782cf0772719c8fa
    resource: repo://server/jobs.js
  - id: openwiki-source-291b4b95ab98922fe58e8964
    resource: repo://server/migrations/001_init.sql
  - id: openwiki-source-8efa7f1f7bf1fc393f4fc20d
    resource: repo://server/migrations/010_recent_deletes.sql
  - id: openwiki-source-29e787fb754567276459ad4f
    resource: repo://server/migrations/012_canonical_dates.js
  - id: openwiki-source-d9e36ce9c43cc4e3b4d499fa
    resource: repo://server/migrations/013_repeat_links.js
  - id: openwiki-source-d5d6dff18c9d5eca30134b05
    resource: repo://server/migrations/015_event_moments.js
  - id: openwiki-source-2c3e92a9cb844978d27d61b1
    resource: repo://server/migrations/021_unique_reactions.js
  - id: openwiki-source-16e68e00164867684c678647
    resource: repo://server/migrations/022_project_slack_channel.sql
  - id: openwiki-source-14084a9fb94e3ca195b9e41a
    resource: repo://server/notify.js
  - id: openwiki-source-a66538eb68217c22f2ac227a
    resource: repo://server/repo.js
  - id: openwiki-source-74a91ec80c8d34f97e27a2d5
    resource: repo://server/routes/auth.js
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
  - id: openwiki-source-0873e2c388b4ad9d24807ef5
    resource: repo://src/actions/session.js
  - id: openwiki-source-c5578b576ac0d8db875eb1c9
    resource: repo://src/core/constants.js
  - id: openwiki-source-b3d1fb1727ced0417ee2c6c6
    resource: repo://src/core/file-types.js
  - id: openwiki-source-e1eb9e289abfffbe44ae1cbe
    resource: repo://src/core/store.js
  - id: openwiki-source-fe8f55bd9408f08068fa944f
    resource: repo://src/pages/project.js
  - id: openwiki-source-6e7a148490a46cc746a1aff1
    resource: repo://src/pages/settings.js
  - id: openwiki-source-81acc2e241b2514168b16960
    resource: repo://src/pages/tasks.js
  - id: openwiki-source-cfd95a83fa84f5460abd954a
    resource: repo://src/shell/sync.js
  - id: openwiki-source-eabb2a3aa190932d817acffc
    resource: repo://src/shell/view-engine.js
  - id: openwiki-source-5fbfb24bcf37ef7d2e8df802
    resource: repo://src/views/calendar.js
  - id: openwiki-source-291d224ad955dc9cd9f3101c
    resource: repo://src/views/timeline.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:29:42.408Z" }
---

# JSON documents

Synced records live as JSON in a `data` column, in the shape the client renders. [`createRepo`](../../server/repo.js) serialises the whole object on each `put`, and keeps one denormalised scope column beside it (`project_id` or `user_id`). Field types and limits come from the Zod schemas in [server/sync/schemas.js](../../server/sync/schemas.js); permissions, normalisation and server-written values come from [server/sync/rules.js](../../server/sync/rules.js).

For the SQL columns around these documents, see [Workspace tables](workspace-tables.md) and [Personal and system tables](personal-and-system-tables.md). For how writes reach the schemas, see [Sync engine](../architecture/sync-engine.md).

## Which column holds what

| Collection | Table | Scope column |
| --- | --- | --- |
| `members` | `members` | none |
| `teams` | `teams` | none |
| `projects` | `projects` | none |
| `tasks` | `tasks` | `project_id` |
| `comments` | `comments` | `project_id` |
| `activity` | `activity` | `project_id` |
| `files` | `files` | `project_id` |
| `events` | `events` | `project_id` |
| `savedViews` | `saved_views` | `project_id` |
| `notifs` | `notifications` | `user_id` |

## What clients receive beyond the stored document

[`bootstrap`](../../server/sync/bootstrap.js) and the [sync engine](../../server/sync/engine.js) adjust records for the person reading them. The values below differ from the `data` column.

| Record | What the client gets |
| --- | --- |
| Tasks and projects | `fav`, the reader's own flag. It is kept in the `favorites` table, and a `fav` sent in a write goes there, not into the document |
| Projects | `last`, recalculated at bootstrap: minutes since the latest activity or project edit |
| Members | `last`, recalculated at bootstrap: minutes since their latest session was seen, or `null` if they are invited or have no session |
| Projects the reader cannot open | A stub with `id`, `key`, `name`, `icon`, `color`, `lead`, `archived` and `private: true`. Owners and Admins also get `members`, `perms`, `access` and `archivedAt`. Guests get nothing |
| Members, read by a Guest | `email` is `''`, except their own and that of people who lead or are listed in a project the Guest can see |
| `prefs` | `name` and `title`, added at bootstrap from the member record |

## Shared types

| Name used below | Rule |
| --- | --- |
| id | 1 to 64 characters from `A-Z a-z 0-9 _ -` |
| ref | id, `null` or absent |
| team ref | team id, or `''` for none (0 to 64 id characters) |
| timestamp | finite, non-negative number (Unix ms) |
| date | `YYYY-MM-DD` for a real day (all day), or a UTC instant exactly as `Date#toISOString` writes it (timed); `null` or absent allowed |
| colour | `#` and six hex digits |
| file URL | at most 300 characters, matching `/api/files/<id>/<name>` |
| time zone | a zone name the JavaScript engine knows, at most 64 characters, not an offset |

Collection schemas are loose objects: unknown fields pass through, except in `tasks.attachments[]`, whose entries the server rebuilds. Sync refuses a record whose serialised JSON is longer than `MAX_RECORD_BYTES` (256 × 1024), measured as JavaScript string length.

[Migration 012](../../server/migrations/012_canonical_dates.js) converted older task, subtask, project and milestone dates to the two stored shapes and cleared unreadable ones. It left empty strings as they were. See [Dates and clocks](../concepts/dates-and-clocks.md) for reading dates.

## `tasks.data`

| Field | Type and limits | Required | Meaning |
| --- | --- | --- | --- |
| `id` | id | yes | Record id |
| `key` | 1 to 8 capitals, `-`, 1 to 7 digits | yes | Human key; settled by the server |
| `project` | id | yes | Owning project |
| `title` | string, 1 to 500 | yes | Name |
| `status` | task status | yes | Workflow state |
| `assignee` | ref | no | Member |
| `priority` | priority | yes | Urgency |
| `due`, `start` | date | no | Schedule |
| `labels` | up to 20 strings of up to 40 | yes | Labels |
| `subtasks` | up to 200 subtasks | yes | Checklist |
| `attachments` | up to 200 attachments | yes | Attached files |
| `deps` | up to 100 ids | yes | Tasks this one waits on |
| `desc` | string, up to 100,000 | yes | Sanitised HTML description |
| `estimate` | string up to 20, or `null` | no | Estimate |
| `created`, `updated` | timestamp | yes | Record times |
| `order` | finite number | yes | Manual sort position |
| `recur` | recurrence, or `null` | no | Repeat rule |
| `archived` | boolean | no | Archived flag |
| `archivedAt` | timestamp or `null` | no | Archive time |
| `completedAt` | timestamp or `null` | no | **Server-owned.** Finish time |
| `prevStatus` | task status | no | **Server-owned.** Status before done |
| `nextId` | id | no | **Server-owned.** Next occurrence |
| `repeatOf` | `{ id, sum }`; `sum` is a string up to 64 or `null` | no | **Server-owned.** Source task and fingerprint |

### Subtasks and attachments

| Item | Field | Type and limits |
| --- | --- | --- |
| subtask | `id` | id |
| subtask | `title` | string, up to 500 (empty allowed) |
| subtask | `done` | boolean |
| subtask | `assignee` | ref |
| subtask | `due` | date |
| subtask | `note` | optional string, up to 10,000 |
| attachment | `id` | id of the file |
| attachment | `name` | string, up to 255 |
| attachment | `type` | file type |
| attachment | `size` | readable string, up to 20 |
| attachment | `by` | ref to a member |
| attachment | `at` | timestamp |
| attachment | `url` | optional file URL |

`settleAttachments` rebuilds every attachment with only these fields on each task create, update and restore. It looks for a `files` row with the entry's id in the task's own project:

- With a row, every value comes from the file, including `by` and `at`.
- Without one, the entry keeps its `name`, `by` and `at`, and loses its URL. `type` is worked out from the name, and `size` is kept only if it looks like one, such as `1.2 MB`; otherwise it becomes `''`.

[Uploads](../../server/routes/files.js) append to `attachments` without checking the limit of 200. The next sync save of a task over the limit is refused, unless that save shortens the list to 200 or fewer.

### Status lifecycle

[task-status.js](../../server/sync/task-status.js) alone writes the four lifecycle fields.

- Finishing sets `completedAt` and `prevStatus`. A task created as done gets only `completedAt`.
- Reopening removes both.
- Finishing a task with both `recur` and `due` creates one next occurrence, sets `nextId` on the finished task and `repeatOf` on the new one. If a linked occurrence already exists, no second one is made.

What reopening does with the next occurrence depends on its state:

| Next occurrence | Result |
| --- | --- |
| Fingerprint still matches, no comments, and the person can edit its project | It is deleted and `nextId` is removed |
| Exists, but was worked on, commented on, or is in a project the person cannot edit | It is kept and the link stays |
| Gone, or its `repeatOf` does not point back | `nextId` is removed, so finishing again schedules a new one |

The fingerprint is the first 22 characters of a base64url SHA-256 over the task, excluding `updated`, `order`, `fav` and the lifecycle fields. [Migration 013](../../server/migrations/013_repeat_links.js) linked older occurrences; `sum: null` marks one that must always be kept.

### Other values the server settles

- `settleKey` keeps a client's key only if it is free and no higher than the next project number. Otherwise it assigns the next number. A project without `seq` counts from 200, so that is 201 unless its existing keys go higher.
- A key changes only when the task moves project, or when a deleted task is restored and its old key was taken meanwhile.
- `desc` is checked and sanitised when it is written.
- `startByDue` moves a start later than the due back to the due, on create and when `due` changes.

## `projects.data`

| Field | Type and limits | Required | Meaning |
| --- | --- | --- | --- |
| `id` | id | yes | Record id |
| `key` | 1 to 8 capitals | yes | **Server-owned after creation.** Task key prefix; `X` is appended on create while it collides |
| `name` | string, 1 to 120 | yes | Name |
| `icon` | string, up to 40 | yes | Icon name |
| `color` | project colour | yes | Colour name |
| `status` | project status | yes | State |
| `team` | team ref | yes | Team |
| `lead` | ref | no | Member leading it |
| `due`, `start` | date | no | Schedule |
| `members` | up to 1,000 ids | yes | Listed members |
| `desc` | string, up to 5,000 | yes | Description |
| `milestones` | up to 100 of `{ name, date }`; `name` up to 200 | yes | Milestones |
| `private` | boolean | no | Canonical privacy flag |
| `access` | project access | no | Mirror of `private` |
| `perms` | map of member id to string up to 20 | no | Permission levels; the ids are not checked |
| `seq` | non-negative integer | no | **Server-owned.** Task number counter, written by `bumpSeq`; absent until the first task |
| `archived` | boolean | no | Archived flag |
| `archivedAt` | timestamp or `null` | no | Archive time |
| `slackChannel` | `C` or `G`, then 1 to 20 capitals or digits; or `null` | no | Linked Slack channel |
| `last` | not in the schema | no | **Server-owned.** Set to `0` on create; clients get a recalculated value at bootstrap |

On create the server adds the creator to `members` with `Full access`. It drops unknown ids from `members` and invalid levels from `perms`, but a `perms` entry may name anyone. `settlePrivacy` keeps `private` and `access` in agreement. A Slack channel may belong to only one project. See [Permissions](../concepts/permissions.md).

## `members.data`

| Field | Type and limits | Required | Meaning |
| --- | --- | --- | --- |
| `id` | id | yes | Record id |
| `name` | string, 1 to 80 | yes | Display name |
| `email` | email-shaped string, up to 254 | yes | **Server-owned after creation.** Trimmed and lower-cased on invite |
| `role` | role | yes | Workspace role |
| `team` | team ref | yes | Team |
| `title` | string, up to 80 | yes | Job title |
| `c` | colour | yes | Avatar colour |
| `status` | member status | yes | **Server-owned.** `invited` on invite |
| `tz` | string, up to 80 | yes | Profile zone text; not checked as a zone here |
| `last` | not in the schema | no | **Server-owned.** `null` on invite and for bots; clients get a recalculated value at bootstrap |
| `kind` | not in the schema; `bot` for bots | no | **Server-owned.** Written by [`createBot`](../../server/api/bots.js) |

These writers outside the sync rules also change member documents:

- [`admitMember`](../../server/routes/auth.js) sets `status` to `active` and `last` to `0` when someone joins. For an invited person it also replaces the invite's `name` with the name they join with.
- Confirming an email change (`/email/confirm`, in the same file) rewrites `email`.
- [`saveState`](../../server/routes/data.js) sets `tz` to the city of the person's saved time zone, for example `New York`. People can also edit their own `tz` through sync.
- `createBot` writes bots directly as `active`, with an `<id>@bot.invalid` address and empty `team`, `title` and `tz`.
- `updateBot`, in the same file as `createBot`, changes a bot's `name` and `role`. Sync refuses any edit to a bot.

## `teams.data`

All fields are required.

| Field | Type and limits | Meaning |
| --- | --- | --- |
| `id` | id | Record id |
| `name` | string, 1 to 60 | Name |
| `icon` | string, up to 40 | Icon |
| `c` | colour | Colour |
| `desc` | string, up to 500 | Description |

Membership is stored on `members.team`, not here.

## `comments.data`

| Field | Type and limits | Required | Meaning |
| --- | --- | --- | --- |
| `id` | id | yes | Record id |
| `task` | id | yes | Commented task; fixed after creation |
| `by` | id | yes | Author; **set by the server** |
| `at` | timestamp | yes | Time; **set by the server** |
| `text` | string, 1 to 10,000 | yes | Body |
| `re` | map of reaction to up to 1,000 member ids | no | Reactions; emptied on create |
| `project` | not in the schema | no | **Set by the server** from the task |

People may add or remove only their own reactions, once per emoji. [Migration 021](../../server/migrations/021_unique_reactions.js) removed older duplicates.

## `activity.data`

| Field | Type and limits | Required | Meaning |
| --- | --- | --- | --- |
| `id` | id | yes | Record id |
| `by` | id | yes | Actor; **set by the server** |
| `verb` | string, up to 80 | yes | What happened |
| `task`, `project` | ref | no | Subject; client-written entries need a project |
| `at` | timestamp | yes | Time; replaced with server time unless within 5 minutes of it |
| `extra` | string, up to 500 | no | Words after the verb |
| `when` | date | no | Start or due that was set; `null` when cleared |
| `via` | not in the schema | no | **Set by the server** from the API key or client |

Clients cannot update entries. When a task moves to another project, the server rewrites `project` on its activity, comments and files.

## `files.data`

| Field | Type and limits | Required | Meaning |
| --- | --- | --- | --- |
| `id` | id | yes | Record id |
| `project` | id | yes | Owning project |
| `name` | string, 1 to 255 | yes | File name |
| `type` | file type | yes | **Set by the server** from the name |
| `size` | string, up to 20 | yes | **Set by the server** from the stored bytes |
| `by` | ref | no | Uploader; **set by the server** |
| `at` | timestamp | yes | Server's upload time for an upload; the client's value for a copy made through sync |
| `task` | ref | no | Attached task, in the same project |
| `url` | file URL | no | **Set by the server** |

[Uploads](../../server/routes/files.js) write this document and append the same metadata, without `project` and `task`, to the task's `attachments`. Sync can create only a copy of a stored file the person can already see. The storage key, MIME type and byte count are SQL columns.

## `events.data`

| Field | Type and limits | Required | Meaning |
| --- | --- | --- | --- |
| `id` | id | yes | Record id |
| `title` | string, 1 to 200 | yes | Title |
| `when` | date, not nullable | on write | The event's day or starting instant; can be absent on old events |
| `date` | `YYYY-MM-DD` | yes | Day on the saver's clock; derived |
| `time` | `HH:MM` or `''` | yes | Time on the saver's clock; derived |
| `project` | ref | no | Project; none means workspace-wide |

`settleEventWhen` derives `date` and `time` from `when`. If an older client sends only `date` and `time`, it computes `when` from them on that person's clock.

[Migration 015](../../server/migrations/015_event_moments.js) added `when` to older events. It skipped those whose `date` is not a real day, such as 31 February, so they still have no `when`.

## `saved_views.data`

All fields are required.

| Field | Type and limits | Meaning |
| --- | --- | --- |
| `id` | id | Record id |
| `project` | id | Project; fixed after creation |
| `name` | string, 1 to 80 | Name |
| `type` | view type | Layout |
| `filters` | up to 50 of `{ f, op, v }` | `f` is a filter field, `op` an operator, `v` up to 200 strings of up to 64 |

## `notifications.data`

[`notify`](../../server/notify.js) writes the whole record. The sync schema checks only `id` and `read`, and a client can change only `read`.

| Field | Value | Meaning |
| --- | --- | --- |
| `id` | id | Record id |
| `type` | string | Kind shown in the inbox |
| `by` | member id or `null` | Actor; `null` for the server |
| `task` | task id or `null` | Subject task; `null` for access requests |
| `project` | project id or `null` | Set only for access requests |
| `text` | string | Verb phrase |
| `snippet` | string | Detail, `''` if none |
| `at` | timestamp | Creation time |
| `read` | boolean | Starts `false` |
| `access` | `true`, otherwise absent | Marks an access request |

Every notification about a task stores `project: null`; readers find the project through the task, as `NOTIF_VISIBLE` does in the same file.

The recipient is not in the document; it is the `user_id` column. The writers store four `type` values: `assign`, `mention`, `comment` and `update`. Status changes, due and overdue reminders, and access requests all use `update`. The type is not checked against a list.

## `workspace.data`

The single workspace row holds one document. Unlike the collections, its schema is a plain object, so unknown fields are dropped on a sync write.

| Field | Type and limits | Required | Meaning |
| --- | --- | --- | --- |
| `name` | string, up to 80 | yes | Workspace name |
| `c` | colour | yes | Colour |
| `brand` | boolean | no | Show the workspace logo in the sidebar |
| `tz` | time zone or `null` | no | Clock for people without their own zone |

Only Owners and Admins can change it through sync. [`admitMember`](../../server/routes/auth.js) creates it with the first account, and [finishing setup](../../server/routes/workspace.js) fills an empty name and a missing zone. `onboarded` is a SQL column that `createRepo` merges in on read and removes before saving.

## `recent_deletes.data`

This column holds the full deleted record, in the shape of its collection, so Undo can restore it. Only `tasks` and `comments` are kept, because only they have a `restore` rule. `coll` names the collection, and `user_id` is the person who deleted it.

[`keepDeleted`](../../server/sync/engine.js) writes the row. Only that person can restore it, once, within 10 minutes. Expired rows are removed by later deletes and by [housekeeping](../../server/jobs.js). A restored record goes through its `restore` rule and the schema again, so an assignee who lost access is dropped and a key taken meanwhile is replaced.

## `user_state` JSON columns

| Column | Client name | Shape and limits | Write behaviour |
| --- | --- | --- | --- |
| `prefs` | `prefs` | object; one app request may carry up to 32,000 characters | Merged key by key |
| `views` | `views` | object; up to 512,000 characters | Replaced |
| `proj_order` | `projOrder` | up to 5,000 project ids | Replaced |
| `recent` | `recentSearches` | up to 20 strings of up to 200 | Replaced |
| `notif_prefs` | `notifPrefs` | map of keys up to 40 characters to booleans | A patch merges; a put replaces |

`prefs` and `views` are saved by [`saveState`](../../server/routes/data.js); the other three go through sync. `collapsed` is an integer column, not JSON.

### `prefs`

The app route accepts any keys. `saveState` drops `name` and `title`, which belong to the member record, and normalises the spelling of a valid `tz`. The REST API accepts only the keys below.

The defaults are the client's: `DEFAULT_PREFS` in [store.js](../../src/core/store.js), or how the app reads a missing key. The column holds only what was saved.

| Key | Values | Default |
| --- | --- | --- |
| `theme` | `light`, `dark`, `system` | `system` |
| `accent` | `indigo`, `blue`, `violet`, `teal`, `rose`, `graphite` | `indigo` |
| `side`, `density` | `comfortable`, `compact` | `comfortable` |
| `motion` | `system`, `reduce` | `system` |
| `lang` | `English (US)`, `English (UK)`, `Deutsch`, `Español`, `Français`, `日本語` | `English (US)` |
| `spell`, `showDoneBoard`, `confirmDel` | boolean | missing counts as on |
| `tz` | time zone | `null` (not set) |
| `timeFmt` | `12`, `24` (strings) | `12` |
| `dateFmt` | `MMM d`, `d/M`, `M/d`, `yyyy-MM-dd` | `MMM d` |
| `weekStart` | `0`, `1`, `6` (numbers: Sunday, Monday, Saturday) | `1` |
| `home` | string, up to 40 | `home` |
| `openTasks` | string, up to 40 | `drawer` |
| `defaultTab` | string, up to 40 | missing counts as `board` |

### `views`

The server checks only that this is an object. The app keys it by view:

| Key | View |
| --- | --- |
| `tasks` | Workspace tasks |
| `mytasks` | My tasks |
| `cal` | [Workspace calendar](../../src/views/calendar.js) |
| `tl` | [Workspace timeline](../../src/views/timeline.js) |
| `p:<project id>` | A project's tabs |
| `sv:<saved view id>` | A saved view, starting from a copy of its filters |

[`viewOf`](../../src/shell/view-engine.js) starts each entry with these fields:

| Field | Starting value |
| --- | --- |
| `filters` | `[]`; same `{ f, op, v }` items as saved views |
| `sort` | `{ f: 'manual', dir: 1 }` |
| `group` | `'status'` |
| `q` | `''` |
| `hidden` | `['start', 'created', 'deps']` |
| `colW` | `{}` |
| `showDone` | `true` |

The `tasks` entry also gets `mode`, the layout of the [Tasks page](../../src/pages/tasks.js): `list` (the default), `board` or `table`.

### `notif_prefs`

The app sends its whole copy when a toggle changes, and bootstrap fills that copy with the defaults, so it normally saves every key. `PATCH /api/v1/me/preferences` adds only the choices sent. On read, `notifPrefs` lays the stored values over these defaults:

| Default | Keys |
| --- | --- |
| `true` | `email_mention`, `email_assign`, `push_mention`, `push_assign`, `push_comment`, `push_due`, `mention_all`, `mention_team`, `assign_self`, `assign_status`, `assign_over` |
| `false` | `email_comment`, `email_digest`, `mention_ws` |

## References without foreign keys

No id inside these documents, and no `project_id` or `user_id` column beside them, has a foreign key. The rules check many references and clean some of them up instead.

| Target | Fields that hold its id |
| --- | --- |
| Member | `tasks.assignee`, `subtasks[].assignee`, `attachments[].by`, `projects.lead`, `projects.members[]`, keys of `projects.perms`, `comments.by`, `comments.re` lists, `activity.by`, `files.by`, `notifications.by`, `assignee` filters |
| Project | `tasks.project`, `comments.project`, `activity.project`, `files.project`, `events.project`, `saved_views.project`, `notifications.project`, `user_state.proj_order[]`, `p:` keys of `user_state.views`, `project` filters |
| Task | `tasks.deps[]`, `tasks.nextId`, `tasks.repeatOf.id`, `comments.task`, `activity.task`, `files.task`, `notifications.task` |
| Team | `members.team`, `projects.team` |
| File | `attachments[].id`, and the id inside a file URL |
| Saved view | `sv:` keys of `user_state.views` |

"Filters" here means the `v` values in both `saved_views.filters` and the `filters` of `user_state.views` entries.

- Deleting a task deletes its comments, clears `files.task` and removes it from other tasks' `deps`. Activity, notifications, and other tasks' `nextId` and `repeatOf.id` may still name it.
- Deleting a project deletes its tasks, files, events, saved views and activity.
- Removing a member clears their assignments. It clears `lead`, `members` and `perms` only on projects they lead or are listed in, so a `perms` entry on any other project survives. Authorship ids stay, so the member id is retired and cannot be reused by an invite.
- The team delete rule only checks the role, so it does not clear `team` values.
- Ids in filters and in `user_state.views` keys are never cleaned up when their target goes.

## Enums

| Enum | Exact stored values |
| --- | --- |
| Task status | `backlog`, `todo`, `progress`, `review`, `done` |
| Priority | `urgent`, `high`, `medium`, `low`, `none` |
| Recurrence | `Daily`, `Weekly`, `Every 2 weeks`, `Monthly` |
| Project status | `planning`, `active`, `risk`, `hold`, `complete` |
| Project colour | `indigo`, `blue`, `violet`, `teal`, `rose`, `amber`, `green`, `slate` |
| Project access | `private`, `workspace` |
| Permission | `Can view`, `Can comment`, `Can edit`, `Full access` |
| Role | `Owner`, `Admin`, `Member`, `Guest` |
| Bot role | `Member`, `Guest` |
| Member status | `active`, `invited` |
| Reaction | `👍`, `🎉`, `❤️`, `👀`, `🚀`, `✅` |
| View type | `list`, `board`, `table` |
| Filter field | `status`, `assignee`, `priority`, `due`, `project`, `labels`, `created`, `updated` |
| Filter operator | `is`, `not` |
| File type | `fig`, `pdf`, `zip`, `img`, `sheet`, `doc`, `code`, `other` |

Repeats advance by 1, 7, 14 and 30 days respectively, so `Monthly` means 30 days.

Two vocabularies are enforced by the REST API but not by the sync schema:

- Labels: `design`, `frontend`, `backend`, `research`, `content`, `bug`, `qa`, `growth`.
- Project icons: `globe`, `smartphone`, `megaphone`, `rocket`, `component`, `building-2`, `layout-grid`, `palette`, `code`, `briefcase`, `target`, `layers`, `zap`, `heart`, `folder`, `sparkles`.

See [REST v1](../api/rest-v1.md) for its public field names.
