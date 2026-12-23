---
type: API Reference
title: MCP server
description: How the Sudo Sapient MCP server works over hosted HTTP and stdio, every tool with the /api/v1 request it makes, and what to change when an API schema changes.
tags: [mcp, api, tools, transport, testing]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-03c721bee50d8f5449267f35
    resource: repo://packages/client/index.js
  - id: openwiki-source-4900a272bd8124acdfd51f48
    resource: repo://packages/mcp/bin/sudo-mcp.js
  - id: openwiki-source-a5a71b21d4b75f6b1d8ac488
    resource: repo://packages/mcp/package.json
  - id: openwiki-source-ce5994f92f96c385a368a3ec
    resource: repo://packages/mcp/README.md
  - id: openwiki-source-3d59f3ddec31a1c247406402
    resource: repo://packages/mcp/src/http.js
  - id: openwiki-source-03e67cb6522bd4a1b0059a82
    resource: repo://packages/mcp/src/protocol.js
  - id: openwiki-source-d814aff96d1aa792e9e00a8b
    resource: repo://packages/mcp/src/stdio.js
  - id: openwiki-source-5cce180d9e73766916e07fa0
    resource: repo://packages/mcp/src/tools.js
  - id: openwiki-source-56f32a1f89cbc87e9a738467
    resource: repo://packages/mcp/test/contract.test.js
  - id: openwiki-source-426a14e490211d4888dc1a71
    resource: repo://packages/mcp/test/mcp.test.js
  - id: openwiki-source-8f5f57c73fd2ce8493124282
    resource: repo://packages/mcp/test/values.test.js
  - id: openwiki-source-dcfe835b868188e15d4221a5
    resource: repo://server/api/keys.js
  - id: openwiki-source-e78a4304df06eb3dd0fc5c46
    resource: repo://server/api/middleware.js
  - id: openwiki-source-af0a28d68220442f3202d3c1
    resource: repo://server/app.js
  - id: openwiki-source-d849069a764ee8171c755bd7
    resource: repo://server/config.js
  - id: openwiki-source-864d1121b7a949712e27ee40
    resource: repo://server/routes/mcp.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:18:17.420Z" }
---

# MCP server

The MCP server lets assistants such as Claude and Cursor work with tasks and projects. It holds no business logic of its own: every tool is a thin adapter that sends requests to [`/api/v1`](rest-v1.md) with the caller's personal API key. Permissions, validation and activity attribution are therefore the API's.

The code is in layers:

- [`tools.js`](../../packages/mcp/src/tools.js) defines the tools, argument checks, result shaping and resources.
- [`protocol.js`](../../packages/mcp/src/protocol.js) handles JSON-RPC messages, independent of transport.
- [`http.js`](../../packages/mcp/src/http.js) and [`stdio.js`](../../packages/mcp/src/stdio.js) are the transports.
- [`server/routes/mcp.js`](../../server/routes/mcp.js) hosts it inside the app, and [`sudo-mcp`](../../packages/mcp/bin/sudo-mcp.js) runs it locally.

## Transports

| | Hosted `/api/mcp` | `sudo-mcp` (stdio) | `sudo-mcp --http` |
| --- | --- | --- | --- |
| Runs in | The app server | A process the client spawns | A local HTTP server, `127.0.0.1:3333` by default |
| Key | `Authorization` header on each request | `--key`, `SUDO_API_KEY` or the `sudo-cli login` config | `Authorization` header on each request |
| Reaches `/api/v1` by | `app.request`, in-process | Network `fetch` to the workspace URL | Network `fetch` to the workspace URL |
| Role and scope from | The key and member records, read directly | `GET /me` | `GET /me` |
| Rate-limit retries | 2, waiting at most 20 s in total | Client default: 3, at most 60 s each and 120 s in total | Same as stdio |

### Streamable HTTP

`POST` takes one JSON-RPC message or a batch and answers with JSON. The server never initiates messages, so `GET` returns 405 and `DELETE` returns 204. A request with an `Origin` that isn't allowed gets 403. Request bodies are capped at 1 MB, both in the app and in `sudo-mcp --http`.

The transport is stateless. The `mcp-session-id` returned by `initialize` encodes only the client's label plus random bytes, so any instance can serve any request. Clients that send no session id still work and are labelled `MCP`.

The hosted route runs these checks, in order, before the transport looks at the method, origin or body:

1. The key must exist and not have expired. A missing or bad one gets a 401 with `WWW-Authenticate`. Email verification is not checked here: where the workspace requires it, an unverified person can still initialize and list tools, but `/api/v1` refuses the requests their tool calls make, so those calls return `unverified`.
2. `Sudo-Acting-For` is refused with a 400, because acting for someone works on `/api/v1` only.
3. One unit is taken from a per-person `mcp:<user id>` bucket. So `GET`, `DELETE`, a refused `Origin` and malformed JSON cost one too. A batch pays for its remaining messages once parsed, before any runs.

A tool call also spends the separate `/api/v1` bucket, one unit for each API request it makes, including supporting reads. Both buckets allow `API_RATE_LIMIT` units a minute (120 by default), shared by all of a person's keys. Going over the MCP bucket gives an HTTP 429 with `Retry-After`; going over the API's gives a `rate_limited` tool result, once any retries run out.

### stdio

Messages are newline-delimited JSON on stdin and stdout, and logs go to stderr. Requests are answered in order. A line that isn't JSON is answered with a parse error at once, ahead of requests still running, and doesn't stop later ones.

`sudo-mcp` refuses a plain `http://` workspace URL on another machine unless `--insecure` is given (or was saved at login for that URL). `--read-only` or `SUDO_MCP_READ_ONLY=1` leaves write tools unregistered, so calling one is an `Unknown tool` protocol error. See the [package README](../../packages/mcp/README.md) for client configuration.

## Protocol surface

The server speaks MCP versions `2025-06-18`, `2025-03-26` and `2024-11-05`. `initialize` echoes the requested version if it is one of these, and otherwise answers `2025-06-18`. The supported methods are `initialize`, `ping`, `tools/list`, `tools/call`, `resources/list`, `resources/templates/list` and `resources/read`. Notifications (valid messages without an `id`) are never answered; over HTTP, a request holding only notifications gets an empty 202.

| JSON-RPC code | When |
| --- | --- |
| `-32700` | The body or line is not valid JSON (HTTP 400) |
| `-32600` | Not a valid JSON-RPC 2.0 request; also a refused `Origin` (HTTP 403) and an oversized body in `sudo-mcp --http` (HTTP 413) |
| `-32601` | Unknown method |
| `-32602` | Unknown tool |
| `-32002` | Resource not found, or the API refused to read it |
| `-32603` | Internal error, or an API error while connecting, such as a revoked key in `sudo-mcp` |

Over HTTP, errors in handling an individual message come back with status 200. Bad arguments and API refusals in a tool call are not JSON-RPC errors but `isError` results, described below.

## From tool call to API request

```mermaid
sequenceDiagram
  participant A as Assistant
  participant R as Hosted MCP route
  participant P as MCP protocol core
  participant T as Tool
  participant C as API client
  participant V as API v1
  A->>R: POST /api/mcp with tools/call
  R->>R: Check key and MCP budget
  R->>P: Handle message
  P->>P: Check scope, role and arguments
  P->>T: run(api, args)
  T->>C: get, post, patch, put or del
  C->>V: app.request to /api/v1 in-process
  V-->>C: JSON or error
  C-->>T: Data or ApiError
  T-->>P: Compact result
  P-->>A: Fenced text result
```

*A hosted tool call: the API is reached inside the same process, but through its normal HTTP interface.*

[`server/app.js`](../../server/app.js) passes the route a `request` function that calls `app.request(url, init)`. The route gives it to `createClient` as `fetch`, with an empty base URL, so a tool's `api.get('/tasks')` becomes an in-process request to `/api/v1/tasks`. There is no network hop, but the request still goes through the API's routing and middleware with the caller's key.

The client sends the assistant's label as `x-sudo-client`, which activity shows as, for example, "Ada via Claude". The label comes from `clientInfo` at `initialize`; known products are given their familiar names.

### Checks and results

- **Access.** Read keys are not offered write tools, and only Owners and Admins are offered admin tools. Calling one anyway returns `insufficient_scope` or `forbidden`. This keeps the list honest; the API makes the final decision.
- **Arguments.** `checkArgs` checks each call against the tool's `inputSchema`. Missing, unknown or mistyped arguments return an `invalid_arguments` result before any tool request.
- **Dates.** Dates are read and shown on the person's clock, using `timeZone` from `/me/preferences`. A client serving several people with one key can override it with `useTimeZone(api, tz, { zoneNames })`, exported from `@sudosapient/mcp/tools`. Make a separate API client for each person: the zone is tied to that client and also sent to the API as `Sudo-Time-Zone`. `zoneNames: true` adds the zone to timed starts and dues, as in `2026-11-20 17:00 GMT+4`.
- **Untrusted text.** Successful results and API error messages are JSON inside `<untrusted-user-content>`. Every `<` in it is escaped, so content cannot close the fence.
- **API errors.** API refusals are `isError` results. Unexpected exceptions become a generic `Internal error`.

### Several changes in one call

Some tools make one request per change, in order, and stop at the first failure. This applies to `edit_subtasks`, `share_project`, `update_settings`, `mark_notifications_read`, and to `update_task`, `update_project` and `update_workspace` when they combine a change with an archive or invite link.

There is no rollback. The `incomplete` result lists `done`, `failed` and `notTried`, and marks a failure `mayHaveGoneThrough` after a dropped connection or server error. If only one change was requested, its own error is returned.

## Tools

There are 38 tools: 14 general read tools, 21 write tools and 3 admin tools. Paths below are relative to `/api/v1`.

Many tools also make supporting reads, omitted from the tables unless they are central: `GET /members` for names, `GET /me/preferences` for the time zone, `GET /projects` for project keys, and `GET /teams` to resolve a team name.

In the argument columns, \* marks an argument the schema requires. Arguments in brackets after an `action` value belong to that action; leaving out one it needs returns `invalid_arguments`.

### Read tools

| Tool | Purpose | Arguments | API request |
| --- | --- | --- | --- |
| `search` | Search tasks, projects and people | `q`\* | `GET /search` |
| `get_task` | Task detail with its latest comments and activity | `key`\* | `GET /tasks/{key}`, `GET /tasks/{key}/comments`, `GET /tasks/{key}/activity`; `GET /tasks/{id}` per dependency |
| `list_my_work` | My tasks, soonest due first | `status` (`open` by default, `done`, `all`), `limit`, `cursor` | `GET /tasks?assignee=me&sort=due` |
| `list_tasks` | Tasks by project, status, assignee or text | `project`, `status`, `assignee`, `q`, `includeArchived`, `limit`, `cursor` | `GET /tasks` |
| `list_projects` | Projects with open and done counts | `includeArchived`, `cursor` | `GET /projects` |
| `list_members` | People and bots | `cursor` | `GET /members` |
| `summarise_project` | Project health, members and milestones | `project`\* | `GET /projects/{project}`, `GET /tasks?project=…` |
| `list_teams` | Teams and their members | None | `GET /teams` |
| `list_activity` | Recent activity, optionally in one project | `project`, `limit`, `cursor` | `GET /activity` |
| `list_notifications` | My inbox | `unread`, `limit`, `cursor` | `GET /notifications` |
| `list_files` | Files in a project or on a task | `project`, `task`, `cursor` | `GET /files` |
| `list_events` | Calendar events by date | `project`, `from`, `to`, `cursor` | `GET /events` |
| `list_views` | Saved views | `project`, `cursor` | `GET /views` |
| `get_settings` | Workspace, profile, preferences and favourites | None | `GET /workspace`, `GET /me`, `GET /me/preferences`, `GET /me/favorites` |

Paged tools return the items alone on the last page. Otherwise they return the items with `nextCursor` and `more`. `summarise_project` counts from at most 500 tasks. For a larger project it uses the server's exact open and done counts, fetches the open tasks due soonest separately so overdue and next cover the whole project, and adds a `note`.

### Write tools

| Tool | Purpose | Main arguments | API request |
| --- | --- | --- | --- |
| `create_task` | Create a task | `project`\*, `title`\*, `description`, `status`, `assignee`, `priority`, `due`, `start`, `labels`, `estimate`, `recurrence`, `dependsOn`, `subtasks` (titles) | `POST /tasks` |
| `update_task` | Change, archive or restore a task | `key`\*, `archived`, and the `create_task` fields except `assignee` and `subtasks`; `project` moves it | `PATCH /tasks/{key}`; `POST /tasks/{key}/archive` or `/restore` |
| `complete_task` | Mark a task done | `key`\* | `POST /tasks/{key}/complete` |
| `assign` | Assign or unassign a task | `key`\*, `to`\* (`""` unassigns) | `PATCH /tasks/{key}` with `assignee` |
| `edit_subtasks` | Add, change, remove or promote subtasks | `key`\*, `add` (titles), `update` (`id`\* plus fields), `remove` (ids), `promote` (one id) | `POST /tasks/{key}/subtasks`; `PATCH` or `DELETE /tasks/{key}/subtasks/{id}`; `POST /tasks/{key}/subtasks/{id}/promote` |
| `comment` | Comment on a task | `key`\*, `text`\* | `POST /tasks/{key}/comments` |
| `manage_comment` | Edit, delete, react or unreact | `id`\*, `action`\*: `edit` (`text`), `delete`, `react` (`emoji`), `unreact` (`emoji`) | `PATCH` or `DELETE /comments/{id}`; `PUT` or `DELETE /comments/{id}/reactions/{emoji}` |
| `delete` | Delete a task or project | `kind`\*: `task`, `project`; `ref`\* | `DELETE /tasks/{ref}` or `DELETE /projects/{ref}` |
| `undelete` | Undo deleting a task or comment | `kind`\*: `task`, `comment`; `id`\* | `POST /tasks/{id}/undelete` or `POST /comments/{id}/undelete` |
| `duplicate` | Copy a task, project or file | `kind`\*: `task`, `project`, `file`; `ref`\* (key, or file id) | `POST /tasks/{ref}/duplicate`, `/projects/{ref}/duplicate` or `/files/{ref}/duplicate` |
| `create_project` | Create a project, optionally from a template | `name`\*, `key`, `description`, `icon`, `color`, `status`, `lead`, `team`, `start`, `due`, `private`, `members`, `milestones`, `template` | `POST /projects` |
| `update_project` | Change, archive or restore a project | `project`\*, `archived`, `slackChannel`, and the `create_project` fields except `key`, `members` and `template` | `PATCH /projects/{project}`; `POST /projects/{key}/archive` or `/restore` |
| `share_project` | Add people, set permissions or remove people | `project`\*, `add` (`who`\*, `permission`), `remove` (people) | `PUT` or `DELETE /projects/{project}/members/{who}` |
| `request_access` | Ask a project's lead for access | `project`\* | `POST /projects/{project}/request-access` |
| `manage_team` | Create, change or delete a team | `action`\*: `create` (`name`), `update` (`team`), `delete` (`team`); also `description`, `icon`, `color`, `members` | `POST /teams`; `PATCH` or `DELETE /teams/{id}` |
| `manage_member` | Invite, resend, change or remove a person | `action`\*: `invite` (`email`), `resend` (`who`), `update` (`who`), `remove` (`who`); also `name`, `role`, `team`, `title` | `POST /members`; `POST /members/{who}/resend-invite`; `PATCH` or `DELETE /members/{who}` |
| `update_settings` | Change my profile, preferences, favourites or project order | `profile`, `preferences`, `notifications`, `star`, `unstar`, `projectOrder` | `PATCH /me`; `PATCH /me/preferences`; `PUT` or `DELETE /tasks/{ref}/favorite` or `/projects/{ref}/favorite`; `PUT /me/project-order` |
| `mark_notifications_read` | Mark notifications read or unread | `ids` or `all`; `unread` (needs `ids`) | `POST /notifications/read-all`, or `PATCH /notifications/{id}` per id |
| `manage_file` | Upload, rename, attach, detach or delete a file | `action`\*: `upload` (`name`, `project` or `task`, `text` or `base64`, optional `type`), `rename` (`id`, `name`), `attach` (`id`, `task`), `detach` (`id`), `delete` (`id`) | `POST /files` with raw bytes; `PATCH` or `DELETE /files/{id}` |
| `manage_event` | Create, change or delete an event | `action`\*: `create` (`title`, `date`), `update` (`id`), `delete` (`id`); also `time`, `project` | `POST /events`; `PATCH` or `DELETE /events/{id}` |
| `manage_view` | Create, change or delete a saved view | `action`\*: `create` (`project`, `name`), `update` (`id`), `delete` (`id`); also `type`, `filters` | `POST /views`; `PATCH` or `DELETE /views/{id}` |

Uploads through `manage_file` are limited to 700 KB. Deleting a project is permanent, while a task or comment can be restored for 10 minutes.

### Admin tools

| Tool | Purpose | Main arguments | API request |
| --- | --- | --- | --- |
| `list_bots` | List bots, their projects and keys; also offered with an admin's read key | None | `GET /bots` |
| `update_workspace` | Change the workspace or make a new join link | `name`, `color`, `brand`, `timeZone`, `inviteLink` | `PATCH /workspace`; `POST /workspace/invite-link` |
| `manage_bot` | Create, change or remove a bot, or revoke a key | `action`\*: `create` (`name`), `update` (`bot`), `remove` (`bot`), `revoke_key` (`bot`, `keyId`); also `role`, `projects` | `POST /bots`; `PATCH` or `DELETE /bots/{id}`; `DELETE /bots/{id}/keys/{keyId}` |

### Resources

`sudo://my-work` returns the same data as `list_my_work`, and `sudo://project/{key}` the same as `summarise_project`. Both are fenced text.

## What the contract test pins

[`contract.test.js`](../../packages/mcp/test/contract.test.js) runs each operation through `/api/v1` on one workspace and through hosted MCP on an identical twin. After every step it compares all stored records, including activity and notifications. Generated ids are normalised and timestamps ignored.

It covers projects, tasks, timed due dates, subtasks, comments, teams and members. It also checks refusals: API errors must have the same code and message both ways, except where MCP rejects an argument itself with `invalid_arguments`.

It does not compare the schemas themselves, so a new API field that no case uses will not fail it. Files, events, views, settings, workspace changes and bots are not in its cases; [`mcp.test.js`](../../packages/mcp/test/mcp.test.js) exercises those through MCP alone.

A separate test, [`values.test.js`](../../packages/mcp/test/values.test.js), compares choice lists with the generated OpenAPI document. For selected task, project, view, member and bot tools, each enum found at the same path in both schemas must match. It skips fields that only one side has.

## When an API schema changes

Tool schemas are written by hand in `tools.js`, not generated from the API's [`schemas.js`](../../server/api/schemas.js). The [repository rules](../../AGENTS.md) require them to match what the API accepts and to change with it. Because a missing field may not fail any test, check the tool even when the suite passes. For a change to a request or response:

1. **Update the tool.** Change its `inputSchema` and `run` mapping. An undeclared argument is rejected before it reaches the API. If a response field changes, update the function that shapes the result.
2. **Update shared values.** Statuses, priorities, labels, permissions and similar options come from `@sudosapient/client/values`, and template ids from `@sudosapient/client/templates`.
3. **Extend the contract test.** Add the field to both halves of the matching case, and assert the stored value where useful.
4. **Check the tool list.** A new tool needs all four annotations and an entry in the expected annotations in `mcp.test.js`. Read-tool descriptions must keep the untrusted-output warning.
5. **Check the context budget.** Tests limit descriptions to 100 characters and `tools/list` to 17,700 characters for a write key, 19,100 for an admin and 5,000 for a read key. [`budget.js`](../../packages/mcp/scripts/budget.js) prints the size of each tool.

## Related pages

- [REST API v1](rest-v1.md)
- [Client and CLI](../integrations/client-and-cli.md)
- [Slack bot](../integrations/slack-bot.md), which runs these tools with a time zone per person
- [Authentication](../security/authentication.md)
