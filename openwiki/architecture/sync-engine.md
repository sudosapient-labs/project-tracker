---
type: Architecture
title: Sync engine
description: How the app loads its data with GET /api/bootstrap, saves field-level operations with POST /api/sync, and receives other people's changes over Server-Sent Events. Covers merging, conflicts, rejects, retries, Undo, visibility and server rules.
tags: [sync, realtime, sse, conflicts, undo, permissions]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-c5a00d28c3209226340b718c
    resource: repo://packages/client/access.js
  - id: openwiki-source-dcfe835b868188e15d4221a5
    resource: repo://server/api/keys.js
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-d849069a764ee8171c755bd7
    resource: repo://server/config.js
  - id: openwiki-source-d5a2eb74c32ea5e7b86e1b02
    resource: repo://server/lib/http.js
  - id: openwiki-source-354d58e4e87d9730ecc6beff
    resource: repo://server/lib/mailer.js
  - id: openwiki-source-74a91ec80c8d34f97e27a2d5
    resource: repo://server/routes/auth.js
  - id: openwiki-source-a54da6927a3dc4b1d56cd350
    resource: repo://server/routes/data.js
  - id: openwiki-source-9e8595cfb7339a2578ed1856
    resource: repo://server/routes/files.js
  - id: openwiki-source-ab433a66c815b63b5342d4e2
    resource: repo://server/sync/bootstrap.js
  - id: openwiki-source-f531b90fdb97d1d664ac4133
    resource: repo://server/sync/budget.js
  - id: openwiki-source-1308204e2f4ddda0ab9785b0
    resource: repo://server/sync/engine.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
  - id: openwiki-source-26492af45a1d7c65dc88dc22
    resource: repo://server/sync/schemas.js
  - id: openwiki-source-351d60caa046c9f2c8b24d4e
    resource: repo://server/sync/task-status.js
  - id: openwiki-source-0873e2c388b4ad9d24807ef5
    resource: repo://src/actions/session.js
  - id: openwiki-source-f450ae9dda8d112107c3b583
    resource: repo://src/core/merge.js
  - id: openwiki-source-cfd95a83fa84f5460abd954a
    resource: repo://src/shell/sync.js
  - id: openwiki-source-db980ce0123dc734b769b82c
    resource: repo://test/server/edit-conflicts.test.js
  - id: openwiki-source-e253c75b9f8f2ff7a026227d
    resource: repo://test/server/security.test.js
  - id: openwiki-source-682de18067d41d29f05b980f
    resource: repo://test/server/sync-guards.test.js
  - id: openwiki-source-f064a4d881b918464ea5edf0
    resource: repo://test/server/sync.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:18:17.420Z" }
---

# Sync engine

The browser holds one object graph, edits it directly, and sends the differences to the server as small operations. The server checks each operation against per-collection rules, stores it, and pushes the resulting records to everyone else who may see them.

| Part | Source | Role |
| --- | --- | --- |
| HTTP routes | [data.js](../../server/routes/data.js) | Bootstrap, sync, per-person state, event stream |
| Initial load | [bootstrap.js](../../server/sync/bootstrap.js) | The full graph one person may see |
| Engine | [engine.js](../../server/sync/engine.js) | Transactions, savepoints, merging, fan-out |
| Rules | [rules.js](../../server/sync/rules.js), [task-status.js](../../server/sync/task-status.js) | Permissions, server-owned fields, side effects |
| Shapes | [schemas.js](../../server/sync/schemas.js) | Validation of stored records |
| Merge | [merge.js](../../src/core/merge.js) | Three-way merge shared by server and app |
| Client | [sync.js](../../src/shell/sync.js) | Diffing, queue, retries, live updates, Undo |

## Loading: GET /api/bootstrap

Bootstrap returns `data` (the graph), `prefs`, `views`, `collapsed` and `workspace.onboarded`. Tasks, comments and saved views come only from projects the person can open. Activity, files and events also include entries with no project. Activity is capped at the newest 1,000 entries and notifications at 500. Each project and task carries the reader's own `fav` flag.

`data` also holds what the Settings pages need: the person's `sessions`, `apiKeys` (metadata about their keys), `tfa` (whether two-factor sign-in is on) and `notifPrefs` with defaults filled in. `bots` is filled only for Owners and Admins and is an empty list for everyone else.

The client records what it loaded as a `shadow`. Changes the server has not confirmed are replayed on top of fresh data, so a reload does not lose them.

## Saving: POST /api/sync

The body is `{ ops: [...] }`, with at most 500 operations. The route allows 600 requests a minute per person, across all their tabs and devices. If the `x-sudo-user` header names someone other than the signed-in user, the whole request gets a 409 with code `other_user`, so a stale tab cannot save its queue as another person.

The `X-Client-Id` header names the sending tab. The live stream skips that tab only if the header equals the `client` value it opened `/api/events` with. `POST /api/files` uses the header the same way. Public API writes through the engine pass no client id, so no tab is skipped: every open tab that may see the change receives it.

### Operations

| Field | Meaning |
| --- | --- |
| `c`, `id` | Collection and record id |
| `k` | `put`, `patch` or `del` |
| `v` | The record, or the changed fields for a patch |
| `base` | The values an edit started from, for merged fields and a task's `desc` |
| `new` | This put creates the record. If a visible one already exists, nothing changes |
| `restore` | This put undoes the person's own recent delete |

The documents `ws`, `projOrder`, `recentSearches` and `notifPrefs` use the same route but have no id and cannot be deleted. `ws` is admin-only. The others belong to the person writing.

`fav` on projects and tasks is a per-person field (`personal: ['fav']` in the rules). It is stored in `favorites`, not in the record. A patch of only `fav` needs just view access and is sent live only to that person's other tabs.

Each result is `{ ok: true, v }` or `{ ok: false, error, status, code?, retry?, v }`, where `v` is the server's current record as this person may see it. The response can also carry `changes`: records the batch altered beyond those it named, such as the next occurrence of a repeating task. They are returned here because the live stream skips the tab that sent the batch. In development and test, when no mail service is configured, it can also carry `links`: the invite links the batch created.

### Life of a batch

```mermaid
sequenceDiagram
    participant A as Sending tab
    participant R as Sync route
    participant E as Engine
    participant DB as Database
    participant B as Other tabs
    A->>R: POST /api/sync with ops
    R->>E: apply batch
    E->>DB: begin transaction
    E->>DB: recheck who is writing
    loop each op
        E->>DB: open savepoint
        alt accepted
            E->>DB: write record and release savepoint
        else rejected
            E->>DB: roll back to savepoint
        end
    end
    E->>DB: commit
    E->>E: send queued mail
    E->>E: hand notifications to Web Push
    E-->>B: SSE changes event, filtered per reader
    E->>E: close removed people, send resync, delete unused blobs
    E-->>R: results and side effects
    R-->>A: results, changes
```

One batch in the app's default mode, from request to live fan-out.

The engine re-reads the writer's account inside the transaction, because they may have been removed, demoted or signed out since the request was authenticated. After the commit, each follow-up step runs on its own: a failure is logged and neither stops the later steps nor reports the saved batch as unsaved.

### Per-op rollback and atomic mode

By default a rejected operation is rolled back alone and the rest of the batch continues. An unexpected error is also contained to its operation and reported with status 500.

A rule rejection has status 403 unless the rule sets another one.

With `atomic`, used by the [public API](../api/rest-v1.md), the first rejected operation rolls back the entire batch and is returned as `failed`. Nothing is published, and the API turns the failure into an error response with that operation's status. The description budget (see [Rejects, retries and resends](#rejects-retries-and-resends)) therefore defers nothing here: going over it fails the whole request with 413, and sending the same oversized request again does not help. Duplicating a large project through the API can hit this. The app can still copy it, because it splits the work over several requests.

There is one deliberate link between operations in a batch. If it tries to delete a project the person may not delete, deletes of that project's contents are refused too. Otherwise the project would survive but be emptied.

## Merging concurrent edits

A patch changes only the fields it names. For fields that hold a whole list or map, the client also sends `base`, and the server applies only that client's additions, removals and changes to the current value:

| Collection | Merged fields |
| --- | --- |
| `projects` | `members`, `perms`, `milestones` |
| `tasks` | `subtasks`, `labels`, `deps` |
| `comments` | `re` (reactions) |

Entries are matched by id, by name for milestones, or by value. Something another person removed stays removed, and something they added is kept. Without `base`, the sent value replaces the field.

### Description conflicts

A task description is not merged. If `base.desc` is sent and the stored text is neither that starting point nor the text being written, the operation is refused with status 409 and code `desc_conflict`. The comparison also accepts the sanitised form of either text, so a resend or a cleaned-up starting point does not cause a false conflict.

The client sends a description separately from the task's other fields, so a refused description does not take a title change with it. It hands the refused text to a conflict handler so the person can choose. A write without `base.desc` still replaces the description.

## Rejects, retries and resends

| Situation | What the client does |
| --- | --- |
| Operation refused | Adopts the server's `v` and reports the error |
| Result has `retry` | Puts the operation back at the head of the queue |
| Offline, 5xx or 429 | Requeues the batch and retries with backoff, from 1 second up to 30 seconds |
| 413 for a batch of several operations | Requeues it and sends smaller batches |
| 401 | Keeps the queue and stops sending |
| 409 `other_user` | Signs the tab out and discards its unsaved edits, telling the person how many were not sent |
| Any other refusal of the whole request, such as 400, 403, or 413 for a single operation | Drops the batch, shows the error in a toast and reloads from the server, so those edits are lost |

**Deferred operations.** One request may process 1,000,000 characters of descriptions and spend 500 ms checking and sanitising them. An operation past that budget is refused with `retry`, and every later operation in the batch is deferred with it, so order is preserved. A description that exceeds the time budget as the first one processed in its request is refused for good.

**Resends.** If an answer never arrives, the server may already have saved the batch. Creates therefore carry `new`, which makes a second send return the existing record unchanged instead of overwriting later edits. The client does not fold later edits into an operation it has already sent.

**Closing the page.** On `pagehide` the client sends what fits in one keepalive request. Unconfirmed operations are also kept in IndexedDB under the person's id, and are sent the next time that person opens the app in that browser. Another person's kept edits are dropped, never sent.

## Undo and recent_deletes

Undo in the client compares snapshots from before and after an action. It rewinds only the fields that action changed, and leaves a field alone if it has changed again since.

Undoing a delete needs the server. Deleted tasks and comments, including comments removed along with their task, are copied to `recent_deletes` and can be restored for 10 minutes. Tasks removed by deleting their whole project are not copied. A put with `restore` brings back the server's copy and ignores the value sent. Only the person who deleted the record can do this. After the window the put is refused with status 410.

Restoring keeps a comment's author, time and reactions, and notifies nobody again. Access is checked again. A restored task loses assignees who can no longer open the project, and gets a new key if its old one was taken. See [Data lifecycle](../database/data-lifecycle.md).

## Live updates over SSE

The client opens `GET /api/events?client=<id>`. The stream sends:

| Event | Meaning |
| --- | --- |
| `hello` | Connected. After a dropped stream, the client reloads to catch up |
| `changes` | Records to adopt. A null `v` removes one |
| `resync` | Load a fresh bootstrap |
| `ping` | Keepalive, every 25 seconds. No environment variable changes it; tests pass `ssePingMs` |

Signing out, revoking a session, changing or resetting a password, and removing a person close the affected streams at once. A password change leaves the session that made it open. As a backstop, the server also checks the session at each ping and ends the stream if it is gone or has expired.

Several changes to one record in a batch are collapsed to its last state, and the sending tab is skipped.

When a remote change arrives, the client keeps any field that still has an unconfirmed local edit. If a remote change crossed one of its own operations, it re-reads the record with an empty patch, which changes nothing.

## Visibility filtering

The same filters apply to results and live changes, and bootstrap uses the same project and member rules:

- **Projects** a person cannot open arrive as a stub marked `private`. Owners and Admins also get the settings needed to restore access, but being an admin does not by itself reveal a private project's work. Guests get nothing.
- **Work in hidden projects** is withheld. If a record moves out of a project the reader can see into one they cannot, they receive a removal.
- **Deletes** of work inside a project (tasks, comments, activity, files, events, saved views) go only to people who could see the project. Deleting a project, member or team is sent to every connection except the sending tab, as an id with a null `v`.
- **Notifications** go only to their recipient.
- **Member emails** are blanked for Guests unless they share a project with that member.

An empty patch on a hidden task answers exactly like one on a missing task. Other operations do tell the two apart:

| Operation | Hidden task | Missing task |
| --- | --- | --- |
| Empty patch, or only `fav` | 404 | 404 |
| Patch that changes a field | 403 | 404 |
| Delete | 403 | `ok` |

`resync` goes to people who gain or lose sight of a project when its settings change. It also goes to a member whose role changes to or from Guest, or between an admin role (Owner, Admin) and any other, because what they may receive changes. See [Permissions](../concepts/permissions.md).

## Server rules and side effects

[RULES](../../server/sync/rules.js) defines create, update and remove hooks for each collection. After the hooks run, the record is validated against its schema. A record may not exceed 256 KB (`MAX_RECORD_BYTES`), measured as the length of its JSON. Unknown fields are allowed within that limit.

| Collection | Notable behaviour |
| --- | --- |
| `tasks` | The server settles keys, attachments and lifecycle fields. Moving a task takes its comments, files and activity along |
| `projects` | Deleting one removes its tasks, comments, files, events, saved views and activity |
| `comments` | Author and time are set by the server. People may change only their own reactions |
| `activity` | The server sets `by` and `via`, and resets `at` to the current time if it is 5 minutes or more off. Read-only once written, except that an undo can remove the person's own entry |
| `members` | Creating one queues an invite email. If a Member invites someone as Admin, the invite is saved as Member, where the REST API answers 403. Removing one unassigns their work and ends their sessions |
| `notifs` | Created by the server. Only `read` can change |
| `files` | Sync can only copy a file the person can already see. New bytes use the upload route |
| `events` | Project events need edit rights there. Workspace-wide events are for admins |

Finishing a repeating task that has a due date creates one next occurrence in the same transaction. Reopening it removes that occurrence only if nobody has worked or commented on it. See [Task lifecycle](../workflows/task-lifecycle.md) and [Notifications and jobs](../workflows/notifications-and-jobs.md).

## Changing this safely

- A new list or map field that several people edit should be added to `MERGED`, which both client and server read.
- A field clients must not set belongs in the rule's `serverOwned` list.
- Rules should write side effects to the database, so they roll back with their operation. Invite mail does this: it is queued in the `outbox` table and sent only after the commit. Files on disk are likewise deleted only after the commit, once no `files` row uses them.
- The key tests are [sync.test.js](../../test/server/sync.test.js), [sync-guards.test.js](../../test/server/sync-guards.test.js) and [edit-conflicts.test.js](../../test/server/edit-conflicts.test.js).

Related: [Web client](web-client.md) and [JSON documents](../database/json-documents.md).
