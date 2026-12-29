---
type: Database Schema Reference
title: Slack bot store
description: Every table, column and index in the Slack bot's own SQLite file, slack-bot.db, with writers, readers and row lifetimes, plus the separate agent checkpoint file whose schema a library owns.
tags: [database, sqlite, slack-bot, schema, checkpoints]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:51:55.480Z
sources:
  - id: openwiki-source-5cce180d9e73766916e07fa0
    resource: repo://packages/mcp/src/tools.js
  - id: openwiki-source-838775db970f8e98c97bcd00
    resource: repo://packages/slack-bot/package.json
  - id: openwiki-source-6d1de7c8546bf55672c6241f
    resource: repo://packages/slack-bot/src/agent.js
  - id: openwiki-source-55caaefb3cd630e392456484
    resource: repo://packages/slack-bot/src/alerts.js
  - id: openwiki-source-a95631dc45fcd832c1a2149b
    resource: repo://packages/slack-bot/src/app.js
  - id: openwiki-source-1e259399df303ba68b809358
    resource: repo://packages/slack-bot/src/chat.js
  - id: openwiki-source-c7802183018db9a1a6efecd1
    resource: repo://packages/slack-bot/src/config.js
  - id: openwiki-source-07dec1033038831829c292f0
    resource: repo://packages/slack-bot/src/links.js
  - id: openwiki-source-d5ec8a4a3ad4361ca4ff761f
    resource: repo://packages/slack-bot/src/people.js
  - id: openwiki-source-05294038967d8fbbe6dda10b
    resource: repo://packages/slack-bot/src/slack/handlers.js
  - id: openwiki-source-2168cfbacccc20c6d17620df
    resource: repo://packages/slack-bot/src/store.js
  - id: openwiki-source-e79f14abbd37895b7a0a6ded
    resource: repo://packages/slack-bot/src/tools.js
  - id: openwiki-source-068a5b42307b91eb99e7834e
    resource: repo://packages/slack-bot/test/edge.test.js
  - id: openwiki-source-4c55dfe8af4129f5dadbbbce
    resource: repo://packages/slack-bot/test/mcp-and-restart.test.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
  - id: openwiki-source-ba636b8c727b03c75687f01a
    resource: repo://test/server/api.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:51:55.480Z" }
---

# Slack bot store

The Slack bot keeps its state in two SQLite files, both separate from the [tracker's database](overview.md):

| File | Holds | Schema owner |
| --- | --- | --- |
| `slack-bot.db` | Mappings, links, alert positions, confirmation cards, runs in progress | [store.js](../../packages/slack-bot/src/store.js) |
| `slack-bot-checkpoints.db` | The agent's saved conversations | `@langchain/langgraph-checkpoint-sqlite` |

Both live in `SLACK_BOT_DATA_DIR`, or `data` under the working directory when it is unset ([config.js](../../packages/slack-bot/src/config.js#L44-L95)). See [Slack bot](../integrations/slack-bot.md) for behavior and [Deployment and backups](../operations/deployment-and-backups.md) for operating the files.

## Opening and upgrading

`openStore(file)` creates the parent directory, opens the file with `node:sqlite`, and sets `journal_mode = WAL` and `busy_timeout = 5000`. It then runs `CREATE TABLE IF NOT EXISTS` for every table and adds any missing column listed in `ADDED`. There is no version number or migration log: each open compares `PRAGMA table_info` with `ADDED` ([store.js](../../packages/slack-bot/src/store.js#L102-L123)).

| Table | Columns in `ADDED` | Also in `CREATE TABLE` |
| --- | --- | --- |
| `confirmations` | `taken_at`, `taken_by`, `approve`, `resumed_at` | Yes |
| `alerts` | `off` | No, so it is always added by `ALTER TABLE` |
| `channels` | `kept` | No, so it is always added by `ALTER TABLE` |

To add a column to an existing table, add it to `ADDED`; editing only `SCHEMA` leaves existing files unchanged.

The terminal chat uses the same schema in `:memory:`, with an in-memory checkpointer, so it leaves neither file behind ([chat.js](../../packages/slack-bot/src/chat.js#L28-L33)).

## Conventions

- Columns named `*_at`, plus `alerts.since` and `seen.at`, are integer milliseconds since the epoch.
- Slack message timestamps (`ts`, `thread_ts`, `message_ts`, `cursor`) are Slack's own strings, stored as `TEXT`.
- Booleans are `INTEGER` 0 or 1. JSON is stored as `TEXT`.
- "PK" marks a primary key. SQLite does not imply `NOT NULL` for a `TEXT PRIMARY KEY`, so those columns show "no" where the schema does not declare it.
- "None" under Default means no declared default.
- Only two indexes are declared: `threads_by_thread` and `confirmations_by_thread`. Other keyed lookups filter on primary key columns, except the search of `people` by `member_id`, which has no index.

## Tables

### `people`

Maps a Slack user to a tracker member.

| Column | Type | NOT NULL | Default | Meaning |
| --- | --- | --- | --- | --- |
| `slack_user` | TEXT | no | None | PK. Slack user id |
| `member_id` | TEXT | no | None | Tracker member id |
| `email` | TEXT | no | None | Email used for the match |
| `manual` | INTEGER | yes | `0` | 1 when an admin made the link |
| `linked_by` | TEXT | no | None | Member id of that admin |
| `checked_at` | INTEGER | yes | None | When the match was saved |

- **Writers:** `resolve` saves an email match and deletes a saved match that fails its check, `link` saves a manual one, and `unlink` deletes the row.
- **Readers:** `resolve`, and `link` when checking that the member is not already taken.
- **Email matches:** trusted for one hour. After that the saved row is not checked; the person is looked up again, and a match overwrites it. If the lookup fails or finds nobody, the old row stays, and can still make `/sudo link` answer that the member is already matched to another Slack account.
- **Manual links:** do not expire by age, but are dropped when no longer valid ([people.js](../../packages/slack-bot/src/people.js#L70-L131)).

### `channels`

Legacy channel-to-project links. The tracker now holds these links on the project's `slackChannel`; this table is the fallback ([links.js](../../packages/slack-bot/src/links.js#L1-L19)).

| Column | Type | NOT NULL | Default | Meaning |
| --- | --- | --- | --- | --- |
| `channel` | TEXT | no | None | PK. Slack channel id |
| `project` | TEXT | yes | None | Tracker project key |
| `set_by` | TEXT | no | None | Who set it |
| `set_at` | INTEGER | yes | None | When it was set |
| `kept` | INTEGER | yes | `0` | Added column. 1 when the tracker could not take the link |

- **Writers:** at startup `moveOldLinks` offers each link to the tracker once. It deletes the row on success, or if the channel is already linked there, and sets `kept = 1` on failure. `linkChannel` also deletes the row. The only non-test code that inserts one is the terminal chat, in memory.
- **Readers:** `channelProject`, after finding no link in the tracker, and `moveOldLinks`.

### `alerts`

One row per channel that has project alerts, including channels where they are off.

| Column | Type | NOT NULL | Default | Meaning |
| --- | --- | --- | --- | --- |
| `channel` | TEXT | no | None | PK. Slack channel id |
| `project` | TEXT | yes | None | Tracker project key |
| `since` | INTEGER | yes | None | Time of the newest activity entry posted, or when alerts were set |
| `seen` | TEXT | yes | `'[]'` | JSON array of entry ids handled at exactly `since` |
| `set_by` | TEXT | no | None | Member id, or `link` or `moved` for automatic rows |
| `set_at` | INTEGER | yes | None | When it was set |
| `off` | INTEGER | yes | `0` | Added column. 1 keeps the row but posts nothing |

- **Writers:** `/sudo project`, `/sudo alerts`, `moveOldLinks`, and the alert loop, which adds or overwrites rows for tracker links, advances `since` and `seen`, and deletes rows that no longer match a link.
- **Readers:** the alert loop, `/sudo alerts`, and `moveOldLinks`.
- **Position:** `since` and `seen` advance only after a channel's messages are posted. A failure partway is retried, so messages already sent can be repeated. `seen` separates entries that share a millisecond ([alerts.js](../../packages/slack-bot/src/alerts.js#L74-L116)).

Setting alerts again resets `since` to now and `seen` to `[]`, so earlier activity is not posted.

When a channel's link changes in the tracker, the next check updates its row:

| Change | Effect on the row |
| --- | --- |
| Linked to another project that is not archived | Overwritten: new `project`, `since` = now, `set_by` = `link`, `off` = 0 |
| Unlinked | Deleted, unless a `channels` row still names the stored project |
| Linked to another project that is archived | Deleted |
| The bot can no longer open the project | Deleted, because `/projects` returns only projects the bot can open. If a `channels` row still names the project, the row stays and is skipped |
| The linked project is archived, link unchanged | Kept, and alerts continue |

If a deleted row's project becomes visible again while still linked and not archived, a new row starts from now with `off = 0`, so alerts that had been turned off come back on.

### `threads`

Links tracker tasks to Slack threads.

| Column | Type | NOT NULL | Default | Meaning |
| --- | --- | --- | --- | --- |
| `task` | TEXT | yes | None | PK part 1. Tracker task key |
| `channel` | TEXT | yes | None | PK part 2. Slack channel id |
| `thread_ts` | TEXT | yes | None | PK part 3. Slack thread timestamp |
| `permalink` | TEXT | no | None | Slack link: to the thread from the agent tools, or to the chosen message, which may be a reply, from the message shortcut |
| `created_at` | INTEGER | yes | None | When it was linked |

- **Index:** `threads_by_thread` on `(channel, thread_ts)`.
- **Writers:** the `create_task` and `link_thread` [agent tools](../../packages/slack-bot/src/tools.js#L343-L401), only inside a thread, and the "Create task" modal, only when opened from the message shortcut. A task made with `/sudo new` gets no row. Repeats are ignored.
- **Readers:** `tasksIn` gives the agent the tasks already linked to a thread. `threadsOf`, the lookup by task, has no caller.
- **Lifetime:** no code deletes rows.

### `confirmations`

Changes waiting for Confirm or Cancel, one row per card.

| Column | Type | NOT NULL | Default | Meaning |
| --- | --- | --- | --- | --- |
| `id` | TEXT | no | None | PK. 12 random bytes, base64url. The button's value |
| `thread_id` | TEXT | yes | None | Agent thread id, `<base>#<round>` |
| `interrupts` | TEXT | yes | None | JSON array of the interrupt ids shown |
| `requester` | TEXT | yes | None | Slack user who asked |
| `channel` | TEXT | yes | None | Where the card is |
| `thread_ts` | TEXT | no | None | Slack thread, if any |
| `message_ts` | TEXT | no | None | The card's message |
| `data` | TEXT | yes | None | JSON object: `pending`, `titles`, `slack`, `card`, `tz` |
| `created_at` | INTEGER | yes | None | When the card was made |
| `taken_at` | INTEGER | no | None | When a button was accepted |
| `taken_by` | TEXT | no | None | Slack user who pressed it |
| `approve` | INTEGER | no | None | 1 Confirm, 0 Cancel, NULL not taken |
| `resumed_at` | INTEGER | no | None | When the agent was about to act |

- **Index:** `confirmations_by_thread` on `(thread_id)`.
- **Writers and readers:** `render`, `decide`, `supersede` and `recover` in [handlers.js](../../packages/slack-bot/src/slack/handlers.js#L136-L365).

```mermaid
stateDiagram-v2
  [*] --> Waiting: card posted
  Waiting --> Taken: requester presses a button
  Waiting --> [*]: newer message in the same conversation
  Taken --> Waiting: card update fails
  Taken --> Resuming: agent about to act
  Taken --> Waiting: restart after Confirm
  Taken --> [*]: expired or restart after Cancel
  Resuming --> [*]: outcome handled or restart
```

*Lifecycle of a `confirmations` row; the final state is deletion.*

Taking a card is a single `UPDATE … WHERE taken_at IS NULL RETURNING *`, so two clicks cannot both act. After a restart, a Confirm with no `resumed_at` gets its buttons back. One with `resumed_at` is reported as uncertain and is not run again.

On Confirm, the arguments saved in `data.pending` replace the paused ones when they differ. Their dates were pinned when the card was made, so "tomorrow" still means the day after the request, except in a subtask due changed through `edit_subtasks`, which is read only when Confirm runs ([agent.js](../../packages/slack-bot/src/agent.js#L151-L164)).

The 24-hour expiry is checked only when a button is pressed. A card nobody presses keeps its row until a newer message in the same conversation supersedes it. Unthreaded direct messages start a new conversation each day, so an old card's row can stay indefinitely.

### `guidance`

Instructions admins give the agent.

| Column | Type | NOT NULL | Default | Meaning |
| --- | --- | --- | --- | --- |
| `scope` | TEXT | no | None | PK. `workspace` or a Slack channel id |
| `text` | TEXT | yes | None | The instructions, cut to 4,000 characters by the command |
| `set_by` | TEXT | no | None | Tracker member id |
| `set_at` | INTEGER | yes | None | When it was set |

- **Writers:** `/sudo guidance`, for Owners and Admins. Clearing it deletes the row.
- **Readers:** `/sudo guidance` and the [agent's system prompt](../../packages/slack-bot/src/agent.js#L82-L88).

### `seen`

Slack messages already handled, so a redelivery is ignored.

| Column | Type | NOT NULL | Default | Meaning |
| --- | --- | --- | --- | --- |
| `id` | TEXT | no | None | PK. `<channel>:<event ts>` |
| `at` | INTEGER | yes | None | When it was first seen |

- **Writer and reader:** `firstTime`, called for mentions and direct messages.
- **Lifetime:** each call first deletes rows older than 24 hours.

### `conversations`

The current agent round for each conversation.

| Column | Type | NOT NULL | Default | Meaning |
| --- | --- | --- | --- | --- |
| `base` | TEXT | no | None | PK. The conversation's identity |
| `round` | INTEGER | yes | `0` | Increased to start afresh |
| `cursor` | TEXT | no | None | `ts` of the bot's last reply placeholder; later thread reads start from it |

`base` is `<channel>:<thread>:<user>` in a thread, or `<channel>:dm:<day>` for unthreaded direct messages, with the day on the person's clock.

- **Writers:** `setCursor` after an agent run, and `nextRound` when the saved conversation cannot take a new message. `nextRound` also clears `cursor`, so the whole Slack thread is read again.
- **Reader:** `conversation`, which returns round 0 when there is no row.
- **Lifetime:** no code deletes rows.

### `runs`

Replies still showing "Working on it…".

| Column | Type | NOT NULL | Default | Meaning |
| --- | --- | --- | --- | --- |
| `channel` | TEXT | yes | None | PK part 1. Slack channel id |
| `ts` | TEXT | yes | None | PK part 2. The placeholder message |
| `thread_ts` | TEXT | no | None | Slack thread, if any |
| `started_at` | INTEGER | yes | None | When the run started |

- **Writers:** `converse` inserts the row and deletes it when the run ends, whether it succeeds or fails.
- **Reader:** `recover`, which runs at startup [before new events are taken](../../packages/slack-bot/src/app.js#L85-L97). It tells the person the bot restarted, then deletes the row.

## References to the tracker

There are no foreign keys: `SCHEMA` declares none, and tracker rows are in another database. The bot checks references when it uses them:

| Stored reference | What keeps it usable |
| --- | --- |
| `people.member_id`, `people.linked_by` | For a manual link, or an email match under an hour old, `resolve` checks the member is active and not a bot. For a manual link it also checks that the linking admin is still an active admin and the member is not one. A failed check deletes the row |
| `channels.project` | The tracker's own link is used first |
| `alerts.project` | Each check compares it with the channel's current link, then [overwrites, deletes or skips the row](#alerts) |
| `threads.task` | Nothing. It stores the task's key, not its id, and a task [gets a new key when it moves to another project](../../server/sync/rules.js#L353-L355), so a row can go stale after a move or a deletion |
| `set_by` in `channels`, `alerts` and `guidance` | Not checked |

Within the file, `confirmations.thread_id` matches a `conversations` base and round only by how the string is built. The same string is the thread id in the checkpoint file.

## The checkpoint file

`createSudoAgent` opens `slack-bot-checkpoints.db` with `SqliteSaver.fromConnString`, unless it is given another checkpointer ([agent.js](../../packages/slack-bot/src/agent.js#L75-L81)). The library, pinned at `1.1.1` in [package.json](../../packages/slack-bot/package.json#L24), creates and owns the tables. It uses `better-sqlite3`, not `node:sqlite`, and creates the tables and sets WAL on first use.

`checkpoints` holds saved graph states. Its primary key is `(thread_id, checkpoint_ns, checkpoint_id)`.

| Column | Type | NOT NULL | Default |
| --- | --- | --- | --- |
| `thread_id` | TEXT | yes | None |
| `checkpoint_ns` | TEXT | yes | `''` |
| `checkpoint_id` | TEXT | yes | None |
| `parent_checkpoint_id` | TEXT | no | None |
| `type` | TEXT | no | None |
| `checkpoint` | BLOB | no | None |
| `metadata` | BLOB | no | None |

`writes` holds writes made by tasks within a checkpoint. Its primary key is `(thread_id, checkpoint_ns, checkpoint_id, task_id, idx)`.

| Column | Type | NOT NULL | Default |
| --- | --- | --- | --- |
| `thread_id` | TEXT | yes | None |
| `checkpoint_ns` | TEXT | yes | `''` |
| `checkpoint_id` | TEXT | yes | None |
| `task_id` | TEXT | yes | None |
| `task_path` | TEXT | yes | `''` |
| `idx` | INTEGER | yes | None |
| `channel` | TEXT | yes | None |
| `type` | TEXT | no | None |
| `value` | BLOB | no | None |

Here `channel` is a LangGraph state channel, not a Slack channel. There are no other indexes and no foreign keys. Rows are deleted only by the library's `deleteThread`, which the bot never calls, so old conversations stay in the file.

The two files work together. `slack-bot.db` records which card was pressed, while the checkpoint holds the paused change. Before acting, `resume` requires the card's interrupt ids to match exactly those still waiting; otherwise the card is out of date and nothing is changed. Restoring only one file can therefore leave cards that cannot be confirmed.

A [restart test](../../packages/slack-bot/test/mcp-and-restart.test.js#L60-L97) confirms a pending change using a new agent on the same checkpoint file.
