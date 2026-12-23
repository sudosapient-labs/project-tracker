---
type: Workflow
title: Task lifecycle
description: How a task changes status, repeats, reopens, moves between projects, is archived, and is deleted or restored, and which parts the server decides for every surface.
tags: [tasks, lifecycle, recurrence, archive, undo]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:26:59.156Z
sources:
  - id: openwiki-source-5b99a8174061db358f9c56ab
    resource: repo://packages/cli/src/commands.js
  - id: openwiki-source-0f84bb49ab4dce90a4e4fe03
    resource: repo://packages/client/dates.js
  - id: openwiki-source-424c11a0927114c7d1aefa13
    resource: repo://packages/client/values.js
  - id: openwiki-source-5cce180d9e73766916e07fa0
    resource: repo://packages/mcp/src/tools.js
  - id: openwiki-source-6d1de7c8546bf55672c6241f
    resource: repo://packages/slack-bot/src/agent.js
  - id: openwiki-source-c7802183018db9a1a6efecd1
    resource: repo://packages/slack-bot/src/config.js
  - id: openwiki-source-47e682974de90389124a7f67
    resource: repo://packages/slack-bot/src/slack/format.js
  - id: openwiki-source-05294038967d8fbbe6dda10b
    resource: repo://packages/slack-bot/src/slack/handlers.js
  - id: openwiki-source-e79f14abbd37895b7a0a6ded
    resource: repo://packages/slack-bot/src/tools.js
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-d9e36ce9c43cc4e3b4d499fa
    resource: repo://server/migrations/013_repeat_links.js
  - id: openwiki-source-a54da6927a3dc4b1d56cd350
    resource: repo://server/routes/data.js
  - id: openwiki-source-1308204e2f4ddda0ab9785b0
    resource: repo://server/sync/engine.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
  - id: openwiki-source-351d60caa046c9f2c8b24d4e
    resource: repo://server/sync/task-status.js
  - id: openwiki-source-8ef10d9516eae9ece8da45e2
    resource: repo://src/actions/actions.js
  - id: openwiki-source-efa002a32f429b7e8b869940
    resource: repo://src/actions/archive.js
  - id: openwiki-source-483f6c3bf8664c7f2d787371
    resource: repo://src/actions/subtasks.js
  - id: openwiki-source-c5578b576ac0d8db875eb1c9
    resource: repo://src/core/constants.js
  - id: openwiki-source-dc9b66beac1a36de3211fea8
    resource: repo://src/features/archive.js
  - id: openwiki-source-cfd95a83fa84f5460abd954a
    resource: repo://src/shell/sync.js
  - id: openwiki-source-d65e3ff2315cc71eb99e6a25
    resource: repo://test/server/cascades.test.js
  - id: openwiki-source-54a265b19e7d4eb8ff19fdeb
    resource: repo://test/server/task-status.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T18:58:27.469Z" }
---

# Task lifecycle

The server owns the consequences of a status change. The app writes through sync, and the REST API turns its writes into the same sync operations, so both reach the `tasks` rules in [rules.js](../../server/sync/rules.js) and the status logic in [task-status.js](../../server/sync/task-status.js). The CLI, MCP server and Slack bot use the REST API. See [Sync engine](../architecture/sync-engine.md) and [REST API v1](../api/rest-v1.md).

## Statuses

The values, defined in [values.js](../../packages/client/values.js), are `backlog`, `todo`, `progress`, `review` and `done`. No order is enforced. Only crossing into or out of `done` has lifecycle effects. New tasks default to `todo` but may be created in any status.

```mermaid
stateDiagram-v2
    [*] --> todo: created by default
    backlog --> done: complete
    todo --> done: complete
    progress --> done: complete
    review --> done: complete
    done --> backlog: reopen
    done --> todo: reopen
    done --> progress: reopen
    done --> review: reopen
    note right of done: Any status can change to any other
```

The changes that have lifecycle effects. Moves among the other four statuses are also allowed but not drawn. Archiving is a separate flag, so it is not shown.

| Surface | Change status | Archive and restore |
| --- | --- | --- |
| App | Status picker, done checkbox, board or list drag, bulk selection, marking a whole column done | Task menu, archiving the done column, Archive page |
| REST | `PATCH /tasks/{ref}`, `POST /tasks/{ref}/complete` | `POST /tasks/{ref}/archive`, `POST /tasks/{ref}/restore` |
| CLI | `tasks edit -s`, `tasks done` | `tasks archive`, `tasks restore` |
| MCP and Slack bot | `update_task`, `complete_task` | `update_task` with `archived` |
| Slack task card | **Complete** button, **Status** menu | None |

The Slack card's controls call REST directly as the person who clicked, without the agent or a confirmation; that person needs edit access to the project. Cards for done or archived tasks have no controls. By default, the Slack agent's own `update_task`, `complete_task` and `delete` calls wait for **Confirm**, while `undelete` runs straight away. `SLACK_BOT_CONFIRM` changes this; see [Slack bot](../integrations/slack-bot.md).

## Lifecycle fields

`completedAt`, `prevStatus`, `nextId` and `repeatOf` are server-owned; values sent by clients are ignored.

| Event | Effect |
| --- | --- |
| Created as `done` | Sets `completedAt` from the server's clock; schedules nothing |
| Changed to `done` | Sets `completedAt` and `prevStatus`; may schedule a repeat |
| Changed from `done` | Clears `completedAt` and `prevStatus`; may remove the repeat |

The app shows its own completion time until the server answers. Its done checkbox reopens a task to `prevStatus`, or `todo` if there is none, and so does Undo on the completion toast. REST callers reopen by sending the status they want in `PATCH /tasks/{ref}`.

A status change also notifies the assignee, unless the same write changes the assignee. See [Notifications and jobs](notifications-and-jobs.md).

## Repeating tasks

### Completing

Completing a task that has both `recur` and `due` creates one next occurrence in the same transaction, unless the one it made before still exists. Two people completing it at once still make only one. The new task:

- starts as `todo`, with `due` and `start` both set to the shifted due date;
- copies the title, priority, labels, description, estimate, dependencies and repeat;
- has its subtasks unticked and no attachments;
- drops assignees who can no longer open the project.

The shift is 1 day for `Daily`, 7 for `Weekly`, 14 for `Every 2 weeks` and 30 for `Monthly`, so monthly tasks do not keep their day of the month. It counts from the old due date, not the completion date. A timed due keeps its wall-clock time in the finisher's time zone; see [Dates and clocks](../concepts/dates-and-clocks.md).

The original's `nextId` and the occurrence's `repeatOf` link the two. `repeatOf` also stores a fingerprint of the occurrence as it was made.

### Reopening

Reopening the original deletes the occurrence only if all of these hold:

- its fingerprint still matches, ignoring `updated`, `order`, `fav` and the lifecycle fields;
- it has no comments;
- the person reopening can edit its project.

Otherwise it stays linked, and completing the original again does not add another. If the linked task is gone, the link is cleared and the next completion schedules a new one.

[Migration 013](../../server/migrations/013_repeat_links.js) added two-way links to older tasks. Older occurrences that appeared to have been edited got a null fingerprint, so reopening always keeps them.

## Moving to another project

A move needs edit access to both projects. The server then:

- gives the task a key in the destination project;
- refuses the move if the task's or a subtask's assignee cannot open the destination;
- moves the task's comments, files and activity with it.

Status and existing dependencies are not changed by the move. Open apps of people who can see only the old project drop the task.

## Archiving

Archiving sets `archived` and `archivedAt`; restoring clears them. Status is unchanged. In REST, archiving an archived task or restoring an active one changes nothing. REST task lists and search leave archived tasks out, though lists accept `includeArchived=true`.

The app's Archive page lists archived tasks from projects the person can see, except projects that are themselves archived.

## Deleting and Undo

Deleting needs edit access to the project. It also:

- deletes the task's comments and everyone's favourite of it;
- removes it from other tasks' `deps`;
- detaches its files, which stay in the project.

The server keeps the deleted task and comments for 10 minutes, restorable only by the person who deleted them. A restore uses the server's copy, so comment authors, times and reactions survive, and nobody is notified again. Assignees who lost access are dropped, and a key taken in the meantime is replaced. A restore that is no longer available is refused with `410`. See [Data lifecycle](../database/data-lifecycle.md).

| Surface | Delete | Undo |
| --- | --- | --- |
| App | Task menu or bulk selection | Undo in the toast |
| App Archive page | Delete permanently | None offered |
| REST | `DELETE /tasks/{ref}` | `POST /tasks/{id}/undelete` |
| CLI | `tasks rm` | `tasks undelete <id>` |
| MCP and Slack bot | `delete` | `undelete` |

The app's Undo compares snapshots from before and after the action. It reverts only what the action changed, leaving later edits by others in place, and so also puts back dependencies on the deleted task. REST undelete restores only the task and its comments.

The Archive page's dialog says attachments are deleted too, but the server follows the same rule as any other delete and keeps the files in the project.

## Subtasks

Subtasks have a `done` flag rather than a status, and completing the parent does not tick them. **Convert to task** creates a separate task and removes the subtask. The new task is `done` if the subtask was, otherwise `todo`.
