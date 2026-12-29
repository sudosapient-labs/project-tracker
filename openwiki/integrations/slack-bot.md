---
type: Integration
title: Slack bot
description: How the Slack bot turns mentions, DMs, commands and buttons into tracker work as the person asking, including identity, channel links, confirmations, alerts, restart recovery, prompt and configuration.
tags: [slack, integration, agent, confirmations, alerts, configuration]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:51:55.480Z
sources:
  - id: openwiki-source-03c721bee50d8f5449267f35
    resource: repo://packages/client/index.js
  - id: openwiki-source-5cce180d9e73766916e07fa0
    resource: repo://packages/mcp/src/tools.js
  - id: openwiki-source-9fb132fe043b3cbe9d46611b
    resource: repo://packages/slack-bot/bin/sudo-tracker.js
  - id: openwiki-source-f841ea59e13e497cef414a45
    resource: repo://packages/slack-bot/README.md
  - id: openwiki-source-d991609455097f583b4c192d
    resource: repo://packages/slack-bot/scripts/seed-staging.js
  - id: openwiki-source-692a2b70e9ebf2c37c67b94b
    resource: repo://packages/slack-bot/slack-manifest.json
  - id: openwiki-source-51851d9f208023be64b43a12
    resource: repo://packages/slack-bot/slack-manifest.staging.json
  - id: openwiki-source-6d1de7c8546bf55672c6241f
    resource: repo://packages/slack-bot/src/agent.js
  - id: openwiki-source-55caaefb3cd630e392456484
    resource: repo://packages/slack-bot/src/alerts.js
  - id: openwiki-source-a95631dc45fcd832c1a2149b
    resource: repo://packages/slack-bot/src/app.js
  - id: openwiki-source-1e259399df303ba68b809358
    resource: repo://packages/slack-bot/src/chat.js
  - id: openwiki-source-bc485d36d93e2fe5bafe7b75
    resource: repo://packages/slack-bot/src/clock.js
  - id: openwiki-source-c7802183018db9a1a6efecd1
    resource: repo://packages/slack-bot/src/config.js
  - id: openwiki-source-07dec1033038831829c292f0
    resource: repo://packages/slack-bot/src/links.js
  - id: openwiki-source-7225c1a6cd549cfbb30d2393
    resource: repo://packages/slack-bot/src/mcp.js
  - id: openwiki-source-d5ec8a4a3ad4361ca4ff761f
    resource: repo://packages/slack-bot/src/people.js
  - id: openwiki-source-d48761f9ab8109be2cbc0ae1
    resource: repo://packages/slack-bot/src/prompt.js
  - id: openwiki-source-964f7fec25a4738c9d29922c
    resource: repo://packages/slack-bot/src/slack/cards.js
  - id: openwiki-source-84224d35a586f5d735aab370
    resource: repo://packages/slack-bot/src/slack/context.js
  - id: openwiki-source-47e682974de90389124a7f67
    resource: repo://packages/slack-bot/src/slack/format.js
  - id: openwiki-source-05294038967d8fbbe6dda10b
    resource: repo://packages/slack-bot/src/slack/handlers.js
  - id: openwiki-source-2168cfbacccc20c6d17620df
    resource: repo://packages/slack-bot/src/store.js
  - id: openwiki-source-e79f14abbd37895b7a0a6ded
    resource: repo://packages/slack-bot/src/tools.js
  - id: openwiki-source-8f329472991a34cf876d33cc
    resource: repo://packages/slack-bot/src/tracker.js
  - id: openwiki-source-b0f10f8cf1502e9cf0d62d89
    resource: repo://packages/slack-bot/test/delete-guards.test.js
  - id: openwiki-source-b3d16734797031ed685ef9d8
    resource: repo://packages/slack-bot/test/parity.test.js
  - id: openwiki-source-dcfe835b868188e15d4221a5
    resource: repo://server/api/keys.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-6933b67645066495895b25fe
    resource: repo://server/routes/bots.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:51:55.480Z" }
---

# Slack bot

The Slack bot (`packages/slack-bot`) is a separate service from the tracker. It listens to Slack, runs a LangChain agent, and reaches the tracker only through [the REST API](../api/rest-v1.md), reusing the tool code of [the MCP server](../api/mcp-server.md). Three rules shape it:

- **It acts for a person.** Each request runs in the tracker with the asker's access, not the bot's.
- **A channel is an audience.** Private project work is shown only where everyone reading may be expected to see it.
- **The agent's changes to existing work wait.** By default the asker must press **Confirm** first.

## Request flow

[`app.js`](../../packages/slack-bot/src/app.js) wires Bolt listeners to [`handlers.js`](../../packages/slack-bot/src/slack/handlers.js). Commands, shortcuts and buttons are acknowledged before the slow work. The create-task modal is the exception: the task is created before the acknowledgement so that an error can appear in the form.

```mermaid
sequenceDiagram
    actor P as Person
    participant S as Slack
    participant H as Bot handlers
    participant A as Agent
    participant T as Tracker API
    P->>S: Mention the bot in a thread
    S->>H: app_mention event
    H->>H: Drop redelivery and match person to member
    H->>S: Post Working on it
    H->>S: Read thread and channel
    H->>A: Run with request and person context
    A->>T: Read or create, acting for the person
    T-->>A: Result under that person's access
    A->>T: Check whether the edit would be allowed
    A-->>H: Paused with pending changes
    H->>H: Save confirmation
    H->>S: Show Confirm and Cancel
    Note over H,A: Graph state is checkpointed while waiting
    P->>S: Press Confirm
    S->>H: pending_confirm action
    H->>H: Check asker, take card, check expiry
    H->>A: Resume the same pending changes
    A->>T: Make the change, acting for the person
    T-->>A: Updated task
    A-->>H: Reply and touched tasks
    H->>S: Replace card with outcome and task cards
```

*A mention that leads to a held edit, from the first event to the resumed run.*

Conversations are kept apart by person:

| Where | Conversation |
| --- | --- |
| Channel thread | One per person per thread. A top-level mention starts a thread. |
| DM thread | One per thread |
| Flat DM | One per day, on the person's clock |

Runs in one conversation are serialized. A follow-up adds only Slack messages newer than the last run. If the conversation is still waiting for Confirm, or a run broke off with an unanswered tool call, the bot cancels the old card and starts a fresh round that rereads the thread. A run is limited to 3 minutes and 25 tool calls, and each attempt at a tracker request to 20 seconds. Waits between retries of a rate-limited request are not part of the 20 seconds.

### Other ways in

- **Task card buttons** (Complete, Assign to me, Status) call the REST API directly as whoever clicks and need edit access. They do not go through the agent or a confirmation, whatever the confirmation policy.
- **`/sudo`** offers `new`, `my`, `search`, `project`, `alerts`, `link`, `unlink` and `guidance`. On its own, or as `/sudo help`, it returns help text. Any other text opens the create-task modal with that text as the title.
- **Create task** in the message menu opens the same modal, prefilled from the message.
- **Link previews** appear only if the person who pasted the link can open the item and it may be shown in that channel. Only URLs whose hash starts with `#task/` or `#project/` are recognised, up to five per message. A task opened inside a project view, such as `#project/web/list?task=WEB-12`, therefore previews the project.

## People and access

### Acting for a person

The bot has one API key, but each request gets its own tracker client that sends the asker's member id as `Sudo-Acting-For`. The tracker then applies that member's role, projects and share level, and activity is attributed to them via Slack. See [Permissions](../concepts/permissions.md). At startup the bot refuses a key that cannot act for people.

The bot's own access is used for its own jobs: matching people, finding channel links and reading activity for alerts.

> Some older wording, including the app description in [`slack-manifest.json`](../../packages/slack-bot/slack-manifest.json), says the bot acts as its own bot member. The request path in the code acts for the asker.

### Matching Slack accounts

[`people.js`](../../packages/slack-bot/src/people.js) matches a Slack account to an active, non-bot member by Slack email. Only people in the bot's own Slack workspace, or its Enterprise Grid organisation, are matched this way. Slack Connect users from elsewhere could put any address on their profile, so they need a manual link.

An Owner or Admin makes one with `/sudo link @person email`. A manual link:

- cannot target an Owner or Admin, the admin making it, or a member already matched to another Slack account;
- stops working if its maker is no longer an active Owner or Admin, or if the linked member becomes one.

Unmatched people get a private explanation and the agent does not run. Mentions of other people are resolved the same way, so the model receives a member id instead of guessing from a display name.

### Private projects

A private project's work is shown only in a DM, or in a private channel linked to that project. This is checked in addition to the asker's access and covers tool results, task cards, previews and alerts. If the bot cannot look up a channel in Slack, it treats that channel as public.

When results are withheld, the agent is told to suggest a DM without revealing details. `/sudo my` and `/sudo search` answer only the caller, so they can include everything that person can open.

### How long lookups are kept

A change in Slack or the tracker may not reach the bot at once:

| Lookup | Kept for |
| --- | --- |
| Slack email match | 1 hour, then the Slack email is read again. Manual links are not rechecked against Slack. |
| The bot's own list of members and projects, used for matching, channel links and alerts | 1 minute |
| Slack profile time zone | 5 minutes |
| Slack channel name and privacy, and people's Slack names | The life of the process |

If a channel switches between public and private after the bot has looked it up, the bot keeps the old answer until it restarts. A failed channel lookup is not kept.

## Channel links

A channel link sets the default project for requests and the source of alerts.

| | Tracker link | Old local link |
| --- | --- | --- |
| Stored in | The project's `slackChannel` | The bot's `channels` table |
| Set from | App, API, MCP, CLI or `/sudo project KEY` | `/sudo project`, before the tracker kept links |
| Precedence | Used first | Used only if no tracker link exists |

At startup, [`moveOldLinks()`](../../packages/slack-bot/src/links.js) offers each old link to the tracker once. If the tracker already links that channel, the old row is dropped. If the move fails, for example because the project already has another channel or the bot cannot open it, the old link is marked as kept and continues to work locally.

Linking needs a non-Guest who can edit the project. `/sudo project` links a private project only to a private channel. A link made in the app, API, MCP server or CLI isn't checked for that, but the bot doesn't post a private project's work in a public channel. Someone replacing or removing a link must also be able to edit the currently linked project. If moving a link fails partway, the bot tries to restore the channel's previous link.

## Tools

[`tools.js`](../../packages/slack-bot/src/tools.js) exposes every MCP server tool. Eleven have Slack versions: `search`, `get_task`, `list_tasks`, `list_projects`, `summarise_project`, `list_members`, `create_task`, `update_task`, `complete_task`, `assign` and `comment`. The rest run the MCP server's code after the bot's channel and access checks. Two more are the bot's own:

- `link_thread` connects the current Slack thread to a task and comments with its permalink.
- `show_card` adds a table, chart or summary under the reply.

Creating a task adds a "Requested by" footer and links the thread. It also uses an idempotency key based on the tool call, so replaying that call does not create a second task. Comments are signed with the asker's name and "via Slack". Workspace and bot administration tools are offered to the model only for Owners and Admins.

Reads that span projects, such as `list_activity`, are refused in a channel if the asker can open private projects that may not be shown there. Naming a project avoids this for tools that accept one. `list_my_work`, `list_notifications`, `get_settings` and `list_bots` do not, so for that person they work only in a DM.

**Cards** are display-only. The model cannot add buttons or images, text is escaped, and links are limited to the tracker and Slack. A card holds at most one table (100 rows with its header, 20 columns), two charts and 30 Slack blocks. Invalid specs go back to the model to fix, including a time of day without its zone. If Slack refuses the blocks, the card is posted as text.

**Extra MCP servers** are optional knowledge sources. Only tools listed in each server's `tools` array load. They answer with the server's access, not the asker's, so Guests are refused. The bot does not verify that a listed tool is read-only; whoever configures it must.

## Confirmations

`SLACK_BOT_CONFIRM` selects which tool calls wait:

| Policy | Calls that wait |
| --- | --- |
| `edits` (default) | `update_task`, `complete_task`, `assign`, `comment`, `edit_subtasks`, `manage_comment`, `delete`, `update_project`, `share_project`, `manage_team`, `manage_member`, `manage_file`, `manage_event`, `manage_view`, `update_workspace`, `manage_bot` |
| `all` | Those above, plus `create_task`, `create_project`, `duplicate`, `undelete`, `request_access`, `update_settings`, `mark_notifications_read`, `link_thread` |
| `none` | None |

Before pausing, the bot checks whether the change would be allowed. A known refusal is returned at once, without a card. If the check itself fails because the tracker did not answer, the bot still asks.

Each held call pauses separately, so creates in the same turn can proceed. The card then follows these rules:

- Only the asker can confirm or cancel, and only one click takes effect.
- It expires after 24 hours. Its age is checked only when a button is pressed, so an old card looks unchanged until then.
- It acts only if its changes are exactly those still waiting. Otherwise it reports that it is out of date.
- A newer message in the same conversation cancels it.
- Dates are fixed when the card is made. "Tomorrow" keeps its original meaning even if Confirm is pressed later. The exception is a subtask due changed through `edit_subtasks`, which is read only when Confirm runs, so "tomorrow" there means the day after Confirm.

For bulk deletes, the prompt also tells the agent to list the items and wait for a yes in words before calling `delete`. That is an instruction to the model; the Confirm card is the enforced step under `edits` and `all`.

## Alerts

[`alerts.js`](../../packages/slack-bot/src/alerts.js) checks linked projects' activity every 30 seconds and posts one message per changed task. `/sudo alerts off` pauses them without unlinking. When they start depends on how the link was made:

| Link | Alerts |
| --- | --- |
| `/sudo project KEY` | On from that moment |
| App, API, MCP or CLI | On from the first check that sees the link; earlier activity is not posted |
| Moved from the bot's old table | Off, unless the channel already had an alerts row, which is kept as it was |

- **Access:** the bot reads with its own key. A private project must be shared with the bot member, and its alerts go only to its linked private channel.
- **Volume:** one check reads at most five pages of 100 entries. Beyond that, the oldest are dropped and the message says so.
- **Failure:** progress is saved after all messages post. A failure partway is retried, so messages already sent can appear again.

## Restart recovery

Conversations are checkpointed in SQLite, and the bot separately records unfinished replies and confirmations. See [Slack bot store](../database/slack-bot-store.md). Shutdown waits up to 10 seconds for active runs. On the next start, before taking new events, the bot reports what was cut off and does not rerun it:

| State at shutdown | After restart |
| --- | --- |
| Card not pressed | Still works from the saved graph |
| Reply still being worked on | Says the bot restarted, that work may be partly done, and to ask again |
| Confirm pressed, resume not started | Buttons return; nothing was changed |
| Confirm pressed, resume started | Says the outcome is unknown and to check first |
| Cancel pressed | Shown as cancelled |

The unknown outcome is deliberate: repeating a write that may have succeeded would be less safe.

## Prompt and context

[`prompt.js`](../../packages/slack-bot/src/prompt.js) builds a stable base prompt from the bot's rules and every Markdown file in `src/skills`. For example, [`update-work.md`](../../packages/slack-bot/src/skills/update-work.md) covers finding the exact task and making only the requested change. Adding a file there adds a skill.

Workspace guidance and then channel guidance are appended. Owners and Admins set these with `/sudo guidance`.

Request details go in the user message instead: the asker, their local time, the channel and linked project, tasks linked to the thread, and the transcript. The transcript comes from one `conversations.replies` call with a limit of 200 and no paging, so messages beyond that page are not read. Of the new messages in it, the last 60 are kept, each cut to 2,000 characters, and fenced as untrusted data.

Dates use the asker's clock: the zone the tracker gives for them, then their Slack profile's, then `SLACK_BOT_TIMEZONE`. Channel readers may be elsewhere, so times are shown in two ways:

- Task cards, previews, confirmations and alerts about new tasks use Slack date tokens for timed dues, so each viewer sees their own clock. An all-day due is a plain date. An alert that a start or due changed is plain text instead, worded by the API in `SLACK_BOT_TIMEZONE`, without naming the zone.
- Tool results name the zone, and the model must keep it in the cards it writes, because its text cannot hold a date token.

See [Dates and clocks](../concepts/dates-and-clocks.md).

## Configuration and running

[`config.js`](../../packages/slack-bot/src/config.js) reads the environment. This table covers the settings that change behavior; see [Configuration](../operations/configuration.md) for the wider reference.

| Variable | Default | Purpose |
| --- | --- | --- |
| `SUDO_URL`, `SUDO_API_KEY` | Required | Tracker address and a key that can act for people |
| `SLACK_BOT_TOKEN` | Required | Slack bot token |
| `SLACK_SOCKET_MODE` | `true` | `true` needs `SLACK_APP_TOKEN`; `false` needs `SLACK_SIGNING_SECRET` |
| `HOST`, `PORT` | See below | HTTP listener or health check |
| `LLM_PROXY_BASE_URL`, `LLM_PROXY_API_KEY` | None | Model proxy; `SLACK_BOT_LLM_BASE_URL` and `SLACK_BOT_LLM_API_KEY` override them. With neither set, the Anthropic client uses its own `ANTHROPIC_BASE_URL` and `ANTHROPIC_API_KEY`. |
| `SLACK_BOT_MODEL` | `anthropic:claude-opus-5-5` | Model as `provider:model` |
| `SLACK_BOT_EFFORT`, `SLACK_BOT_MAX_TOKENS` | `medium`, `16000` | Anthropic effort and output limit per call |
| `SLACK_BOT_CONFIRM` | `edits` | Confirmation policy |
| `SLACK_BOT_TIMEZONE` | `UTC` | Time zone of the bot's own requests, which alerts about changed dates are worded in, and the last resort for a person's |
| `SLACK_BOT_MCP_SERVERS` | None | JSON for extra MCP servers |
| `SLACK_BOT_UNFURL_HOSTS` | Tracker host | Additional hosts accepted for previews |
| `SLACK_BOT_DATA_DIR` | `./data` | Directory for both SQLite databases |
| `SLACK_BOT_NAME` | `Sudo Tracker` | Name the bot uses |

Socket Mode connects out to Slack and needs no public URL. Setting `PORT` then serves only a health check, on `0.0.0.0` by default. In HTTP mode, Slack requests are served on `127.0.0.1:3000` by default and need a public HTTPS address in front.

Run **one replica** with a persistent data directory. Conversations and confirmations are local, and two processes on one Slack app token would split its events.

### Slack app setup

Create the Slack app from a manifest. The [README](../../packages/slack-bot/README.md) has the full setup and deployment steps.

| | Production | Staging |
| --- | --- | --- |
| Manifest | [`slack-manifest.json`](../../packages/slack-bot/slack-manifest.json) | [`slack-manifest.staging.json`](../../packages/slack-bot/slack-manifest.staging.json) |
| Command | `/sudo` | `/sudo-staging` |
| `unfurl_domains` | `sudo-tracker-production.up.railway.app` | `sudo-tracker-staging.up.railway.app` |

- **Events:** both subscribe to mentions, DMs and shared links.
- **Bot scopes:** `app_mentions:read`, `channels:history`, `channels:read`, `chat:write`, `commands`, `groups:history`, `groups:read`, `im:history`, `im:read`, `im:write`, `links:read`, `links:write`, `users:read` and `users:read.email`.
- **Previews on another domain:** list it in `unfurl_domains`, so Slack sends the link, and make sure the bot accepts it (`SUDO_URL` or `SLACK_BOT_UNFURL_HOSTS`).
- **Socket Mode:** create an app-level token with `connections:write` for `SLACK_APP_TOKEN`.
- **HTTP mode:** the manifests turn Socket Mode on, so turn it off in the Slack app. Point events, interactivity and the slash command at `/slack/events` on the public address.

### Trying it without Slack

`sudo-tracker chat --as <email>` runs the same agent, access checks and confirmation policy in a terminal. It needs `SUDO_URL`, `SUDO_API_KEY` and model access, but no Slack tokens. From the repository root:

```bash
pnpm --filter @sudosapient/slack-bot chat --as bea@example.com --project WEB
```

| Option | Effect |
| --- | --- |
| `--as <email>` | Required. The active tracker member to act for |
| `--project <KEY>` | Treats the conversation as linked to that project |
| `--yes`, `--no` | Confirms or cancels held changes without asking; otherwise it asks `Confirm? [y/N]` |
| Text after the options | Runs one request and exits |

The terminal counts as a DM, and its conversation is lost when it exits.

[`seed-staging.js`](../../packages/slack-bot/scripts/seed-staging.js) prepares a staging tracker for tests: an Owner, a Member and a Guest, the projects WEB, SEC (private) and OPS, and a bot member. It can be run again, but each run revokes the bot's earlier keys and writes a new one to the file you name. It refuses a URL containing "production".

The script does not ask for a key that acts for people, so the bot will not start with it and the tracker refuses requests made for a person. Have an Owner create a key with **Acts for people** on in **Settings → API → Bots**.

## Changing it safely

- When adding a write tool, decide whether it belongs in a confirmation policy. Policies are explicit lists, so an unlisted tool runs without waiting. [`parity.test.js`](../../packages/slack-bot/test/parity.test.js) fails if a new MCP write tool is missing from `all`, but does not check `edits`, the default.
- Keep access checks ahead of the pause. [`delete-guards.test.js`](../../packages/slack-bot/test/delete-guards.test.js) covers early refusals, delete warnings and hidden private results.
- [`bot.test.js`](../../packages/slack-bot/test/bot.test.js) covers identity, conversation separation, confirmation and channel privacy with a real in-memory tracker, a fake Slack client and a scripted model.
