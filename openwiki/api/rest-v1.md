---
type: API reference
title: REST API v1
description: Every /api/v1 route with its scope, plus key authentication, errors, pagination, idempotency, acting for people and OpenAPI generation.
tags: [api, rest, authentication, idempotency, pagination, openapi]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-98b4fef5bee3b5a0d880f16b
    resource: repo://docs/api.md
  - id: openwiki-source-424c11a0927114c7d1aefa13
    resource: repo://packages/client/values.js
  - id: openwiki-source-65a8f6cf15117fed90a2b18c
    resource: repo://server/api/bots.js
  - id: openwiki-source-dcfe835b868188e15d4221a5
    resource: repo://server/api/keys.js
  - id: openwiki-source-e78a4304df06eb3dd0fc5c46
    resource: repo://server/api/middleware.js
  - id: openwiki-source-40d292173308c5f380cb3214
    resource: repo://server/api/openapi.js
  - id: openwiki-source-47cdd385e2855f026a42eed2
    resource: repo://server/api/schemas.js
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-af0a28d68220442f3202d3c1
    resource: repo://server/app.js
  - id: openwiki-source-8454591f0a4c706623f57e29
    resource: repo://server/auth.js
  - id: openwiki-source-d849069a764ee8171c755bd7
    resource: repo://server/config.js
  - id: openwiki-source-2789953b782cf0772719c8fa
    resource: repo://server/jobs.js
  - id: openwiki-source-d2eb80e04568727d3ae0e974
    resource: repo://server/routes/docs.js
  - id: openwiki-source-9e8595cfb7339a2578ed1856
    resource: repo://server/routes/files.js
  - id: openwiki-source-864d1121b7a949712e27ee40
    resource: repo://server/routes/mcp.js
  - id: openwiki-source-f531b90fdb97d1d664ac4133
    resource: repo://server/sync/budget.js
  - id: openwiki-source-1308204e2f4ddda0ab9785b0
    resource: repo://server/sync/engine.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
  - id: openwiki-source-26492af45a1d7c65dc88dc22
    resource: repo://server/sync/schemas.js
  - id: openwiki-source-e0981abee74edb22229669d1
    resource: repo://test/server/acting-for.test.js
  - id: openwiki-source-cce639d18822cf1e223daff7
    resource: repo://test/server/api-parity.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:18:17.420Z" }
---

# REST API v1

`/api/v1` lets scripts, the CLI and the MCP server do what a person can do in the app. Reads apply the app's visibility rules. Synced-record writes are built as the same operations the app sends and go through the [sync engine](../architecture/sync-engine.md), so validation, permissions, notifications and live updates are shared.

Routes are declared once, in [v1.js](../../server/api/v1.js) and [v1-more.js](../../server/api/v1-more.js). That one table drives both HTTP registration and the OpenAPI document. Code is the authority here; see [where docs/api.md differs](#where-docsapimd-differs).

## Life of a write

```mermaid
sequenceDiagram
    participant C as Client
    participant B as bearer middleware
    participant S as scoped middleware
    participant I as idempotent middleware
    participant H as Route handler
    participant E as Sync engine
    participant D as SQLite
    C->>B: POST /api/v1/tasks with bearer key
    B->>D: Look up key hash, user and member
    B->>B: Resolve acting-for person and take rate limit
    B->>S: auth and via label set
    S->>S: Require write scope
    S->>I: Allowed
    I->>D: Look up key id and Idempotency-Key
    alt Stored reply with same fingerprint
        I-->>C: Stored reply with Idempotent-Replayed
    else First use
        I->>H: Run route
        H->>H: Validate input and build record and activity ops
        H->>E: apply ops with atomic true
        E->>D: Open one transaction and recheck key and member
        E->>D: Apply each op in a savepoint
        alt Any op refused
            E-->>H: failed result, nothing saved
            H-->>I: Error response
        else All accepted
            E-->>H: Saved records
            H-->>I: 201 with public view
        end
        I->>D: Store reply if below 500 or committed
        I-->>C: Response
    end
```

*An API write, from key authentication through idempotency to the engine's atomic apply.*

The first refused operation rolls back the whole batch. After commit, the engine sends mail and publishes changes to open apps. A failure there is logged and does not turn a saved write into an error.

## Authentication and scopes

Send `Authorization: Bearer ssk_…`. Session cookies are never read, so no CSRF header is needed. Only the key's SHA-256 is stored. For non-upload writes, the key is checked before and again after the body arrives.

A key acts as its member, with that member's current role and project access. There are two scopes:

- **read**: `GET` and `HEAD`, plus `DELETE /me/key`.
- **write**: every method, still limited by the person's role and [permissions](../concepts/permissions.md).

There is no admin scope. Routes marked **admin** below also require the person to be an Owner or Admin at the time of the request.

`X-Sudo-Client` labels changes in Activity ("via …"). Without it the key's name is used. The label is cleaned and cut to 40 characters.

### Rate limit

Requests are counted per key owner across all their keys, per minute, using `API_RATE_LIMIT` (default 120). Responses carry `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset`; a refusal is `429` with `Retry-After`.

Some actions also have hourly budgets: access requests (3 per person and project), invite links (10 per person), invites and resends together (50 per person), and uploads (configured). Exceeding one is also `429`, with `Retry-After` except when `POST /members` refuses an invite. These refusals come from the route itself, which affects [idempotent retries](#idempotency).

### Body size

Request bodies are capped at 1 MB, except `POST /files`, which streams to disk under the configured upload limit. Larger bodies are `413`.

## Acting for people

A bot key made with `actsForPeople` can send `Sudo-Acting-For: <member id>`. The request then runs as that person, never with the bot's access.

- The key must belong to a bot, and the Owner who made it must still be an active Owner.
- The target must be an active person, not a bot or an invitee. Failures of these checks are `403 cannot_act_for`.
- If the workspace requires verification and the person is unverified, the answer is `403 unverified`.
- Scope, the per-minute rate limit and idempotency records remain the bot key's. Hourly budgets are charged to the person. The person is part of the idempotency fingerprint, so a reply is never replayed to someone else.
- A key acting for someone cannot revoke itself.

`GET /me` then shows the person with `actingFor: true`. The hosted [MCP server](mcp-server.md) refuses this header.

`Sudo-Time-Zone: <IANA zone>` is separate: it changes only the clock used to read and word dates for one request. An invalid zone is ignored.

## Routes

Paths are relative to `/api/v1`. `{ref}` accepts an id or key for tasks and projects. For people it accepts an id, email, full name, unique first name or `me`. The scope column gives the minimum: "read" routes accept write keys too, and "any" marks the one non-`GET` route open to read keys. Project-level rights still apply to every route.

### Me

| Route | Scope | Purpose |
| --- | --- | --- |
| `GET /me` | read | Current person or bot, and key |
| `PATCH /me` | write | Change own name, title, team or colour; bots are refused |
| `DELETE /me/key` | any | Revoke the presented key |
| `GET /me/preferences` | read | Display and notification preferences |
| `PATCH /me/preferences` | write | Change the preferences sent |
| `GET /me/favorites` | read | Starred items and project order |
| `PUT /me/project-order` | write | Put named projects first |

### Tasks and comments

| Route | Scope | Purpose |
| --- | --- | --- |
| `GET /tasks` | read | List and filter |
| `POST /tasks` | write | Create |
| `GET /tasks/{ref}` | read | Read |
| `PATCH /tasks/{ref}` | write | Change the fields sent |
| `DELETE /tasks/{ref}` | write | Delete with comments |
| `POST /tasks/{id}/undelete` | write | Undo a delete, by id |
| `POST /tasks/{ref}/complete` | write | Mark done |
| `POST /tasks/{ref}/archive` | write | Archive |
| `POST /tasks/{ref}/restore` | write | Unarchive |
| `POST /tasks/{ref}/duplicate` | write | Copy |
| `PUT /tasks/{ref}/favorite` | write | Star |
| `DELETE /tasks/{ref}/favorite` | write | Unstar |
| `POST /tasks/{ref}/subtasks` | write | Add a subtask |
| `PATCH /tasks/{ref}/subtasks/{id}` | write | Change a subtask |
| `DELETE /tasks/{ref}/subtasks/{id}` | write | Remove a subtask |
| `POST /tasks/{ref}/subtasks/{id}/promote` | write | Turn a subtask into a task |
| `GET /tasks/{ref}/activity` | read | Task activity |
| `GET /tasks/{ref}/comments` | read | List comments |
| `POST /tasks/{ref}/comments` | write | Comment |
| `PATCH /comments/{id}` | write | Edit own comment |
| `DELETE /comments/{id}` | write | Delete own comment; Owners and Admins any |
| `POST /comments/{id}/undelete` | write | Undo a delete |
| `PUT /comments/{id}/reactions/{emoji}` | write | React |
| `DELETE /comments/{id}/reactions/{emoji}` | write | Remove own reaction |

### Projects

| Route | Scope | Purpose |
| --- | --- | --- |
| `GET /projects` | read | List visible projects |
| `POST /projects` | write | Create, optionally from a template |
| `GET /projects/{ref}` | read | Read |
| `PATCH /projects/{ref}` | write | Change the fields sent |
| `DELETE /projects/{ref}` | write | Delete with its contents |
| `POST /projects/{ref}/archive` | write | Archive |
| `POST /projects/{ref}/restore` | write | Unarchive |
| `POST /projects/{ref}/duplicate` | write | Copy with tasks |
| `PUT /projects/{ref}/members/{member}` | write | Share or change permission |
| `DELETE /projects/{ref}/members/{member}` | write | Unshare |
| `POST /projects/{ref}/request-access` | write | Ask for access |
| `PUT /projects/{ref}/favorite` | write | Star |
| `DELETE /projects/{ref}/favorite` | write | Unstar |

Owners and Admins can manage the settings of private projects they are not on, but `GET /projects/{ref}` still answers `404` for them. Access requests answer the same whether or not the project exists.

### Teams, members and bots

| Route | Scope | Purpose |
| --- | --- | --- |
| `GET /teams` | read | List teams |
| `POST /teams` | write | Create; not Guests |
| `PATCH /teams/{id}` | write | Change; `members` replaces the list |
| `DELETE /teams/{id}` | write | Delete |
| `GET /members` | read | List people and bots |
| `POST /members` | write | Invite; only admins invite Admins |
| `GET /members/{ref}` | read | Read a member |
| `PATCH /members/{ref}` | write | Change team; other people's role, name and title need admin |
| `DELETE /members/{ref}` | write, **admin** | Remove a person |
| `POST /members/{ref}/resend-invite` | write | Send a fresh invite |
| `GET /bots` | read, **admin** | List bots |
| `POST /bots` | write, **admin** | Create a bot, up to 50 |
| `PATCH /bots/{id}` | write, **admin** | Change name, role or projects |
| `DELETE /bots/{id}` | write, **admin** | Remove a bot |
| `DELETE /bots/{id}/keys/{keyId}` | write, **admin** | Revoke a bot key |

No v1 route creates a key.

### Files, events and views

| Route | Scope | Purpose |
| --- | --- | --- |
| `GET /files` | read | List files |
| `POST /files` | write | Upload raw bytes |
| `GET /files/{id}` | read | File details |
| `GET /files/{id}/content` | read | Download |
| `PATCH /files/{id}` | write | Rename, attach or detach |
| `DELETE /files/{id}` | write | Delete |
| `POST /files/{id}/duplicate` | write | Copy |
| `GET /events` | read | List calendar events |
| `POST /events` | write | Create; workspace-wide events need admin |
| `PATCH /events/{id}` | write | Change |
| `DELETE /events/{id}` | write | Delete |
| `GET /views` | read | List saved views |
| `POST /views` | write | Create |
| `PATCH /views/{id}` | write | Change |
| `DELETE /views/{id}` | write | Delete |

### Workspace, notifications and search

| Route | Scope | Purpose |
| --- | --- | --- |
| `GET /workspace` | read | Settings |
| `PATCH /workspace` | write, **admin** | Change settings |
| `POST /workspace/invite-link` | write, **admin** | Replace the reusable join link |
| `GET /activity` | read | Visible activity |
| `GET /notifications` | read | Inbox |
| `PATCH /notifications/{id}` | write | Mark read or unread |
| `POST /notifications/read-all` | write | Mark all read |
| `GET /search` | read | Search tasks, projects and people |

`GET /openapi.json` needs no key. It is registered outside the route table, so it does not list itself.

### Query parameters

Paged lists also take `limit` and `cursor`; see [pagination](#pagination). Unknown query parameters are ignored.

| Route | Parameters |
| --- | --- |
| `GET /tasks` | `project`; `status` (comma-separated `backlog`, `todo`, `progress`, `review`, `done`, or `open` alone for everything not done); `assignee`; `q` (text in the title, or an exact key); `updatedSince`; `includeArchived`; `sort` (`created` or `due`) |
| `GET /projects` | `includeArchived` |
| `GET /tasks/{ref}/comments`, `GET /tasks/{ref}/activity` | `order` (`oldest` or `newest`) |
| `GET /files` | `project`, `task` |
| `POST /files` | `name` (required), plus `project` or `task`; `task` wins if both are sent |
| `GET /files/{id}/content` | `download` (`true` forces an attachment) |
| `GET /events` | `project`; `from` and `to` (`YYYY-MM-DD`, inclusive, on the caller's clock) |
| `GET /views`, `GET /activity` | `project` |
| `GET /notifications` | `unread` (`true` for unread only) |
| `GET /search` | `q` (required), `limit` |

`includeArchived`, `unread` and `download` take `true` or `false`. `updatedSince` takes Unix milliseconds, a date-time with a zone, or a day, which starts at midnight on the caller's clock.

## Write behaviour

- **Success codes.** Creates, copies, invites, uploads, added subtasks and promotion answer `201`; everything else answers `200`.
- **Strict bodies.** On routes that take a JSON body, unknown top-level fields are refused. Routes without one, such as `/complete` and `/archive`, ignore anything sent. An empty body counts as `{}`.
- **Task descriptions.** `description` is plain text, up to 20,000 characters. `descriptionHtml` is HTML, up to 100,000 characters, and is sanitised. If both are sent, `descriptionHtml` is used. A project has only `description`, up to 5,000 characters.
- **Labels.** Only `design`, `frontend`, `backend`, `research`, `content`, `bug`, `qa` and `growth` are accepted, in any case. Anything else is `400`.
- **No-ops.** Patching a task to its current values writes nothing and logs nothing.
- **Lists.** `labels`, `dependsOn` and `milestones` replace the whole list. Subtask, sharing and reaction routes send the value they started from, so concurrent changes to other entries can be merged.
- **Dates.** Task and project dates are `YYYY-MM-DD` or a date-time with a zone. A date-time without a zone is refused.
- **Undo.** Task and comment deletes return `restoreUntil`. The same person can restore within 10 minutes. Undeleting a record that still exists is `409`.

`POST /workspace/invite-link` is the one creating route that answers `200`.

Some writes are not sync operations. Bots, uploads, display preferences, invite links, invite resends, access requests and key revocation call server functions directly. `PATCH /me/preferences` saves notification preferences through the engine and display preferences separately, so a request with both is not one transaction.

## Errors

Errors are `{ error, code, field? }`. Input validation reports only the first problem. The exception is the 1 MB body cap, which is enforced before the v1 routes and answers `413` with `error` only.

| Status | Codes |
| --- | --- |
| `400` | `invalid_request`, `ambiguous` |
| `401` | `unauthenticated`, `invalid_key`, `expired_key` |
| `403` | `forbidden`, `insufficient_scope`, `unverified`, `cannot_act_for` |
| `404` | `not_found` |
| `409` | `conflict`, `idempotency_in_progress` |
| `410` | `gone` |
| `413` | `too_large` |
| `422` | `idempotency_mismatch`; `unprocessable` is the default |
| `429` | `rate_limited` |
| `500` | `server_error` |
| `507` | `storage_full` |

Records in projects the person cannot open answer `404`, the same as missing ones.

People and team references are different. An unknown person in `/members/{ref}`, `{member}`, `assignee`, `lead` or a `members` list is `400 invalid_request`, and so is an unknown `team` value. A name that matches several people is `400 ambiguous`. An unknown id in `/teams/{id}` or `/bots/{id}` is still `404`.

`too_large` is not only about the request body. The engine also refuses a record over 256 KB, and a request whose task descriptions exceed 1,000,000 characters in total or take more than 500 ms to check and sanitise. Duplicating a large project can therefore answer `413` although its request has no body; duplicate it in the app instead.

## Pagination

Paged lists return `{ data, nextCursor }`; `nextCursor` is `null` on the last page. `limit` is 1–100 and defaults to 50. Treat cursors as opaque and keep the same sort or order between pages.

| Lists | Method |
| --- | --- |
| Tasks, files, activity feed, notifications | Keyset on creation time and id, newest first |
| Tasks with `sort=due` | Keyset on due moment, creation time and id; undated last |
| Projects, members, events, views | Position |
| Task comments and task activity | Position, with `total` |

Comments default to oldest first and task activity to newest first; `order` changes either. Newest-first cursors count from the oldest entry, so additions between pages do not cause repeats. With `sort=due`, an all-day due counts as the end of that day on the caller's clock.

`GET /teams` and `GET /bots` return all rows as `{ data }`. `GET /search` has no cursor, and its `limit` applies to each kind, with a default of 10.

## Idempotency

`Idempotency-Key` works on every method except `GET` and `HEAD`, but not on uploads (`400`). It must be 1–255 printable ASCII characters without spaces.

- Records are per API key. The fingerprint covers method, path, acted-for person and body, but not the query string.
- A matching retry gets the stored status and body with `Idempotent-Replayed: true`.
- A different request with the same key is `422 idempotency_mismatch`.
- A concurrent duplicate is `409 idempotency_in_progress`. This check is held in process memory.
- Replies below `500` are stored, including `4xx` errors from the route. A `5xx` is stored only if the write had committed, so a retry cannot repeat it.

Authentication, scope and per-minute rate-limit refusals happen earlier and are not stored. Hourly-budget `429`s for access requests, invites, resends and invite links are stored. Retrying with the same `Idempotency-Key` replays the refusal, without `Retry-After`, even after the budget resets, so use a new key. The [housekeeping job](../../server/jobs.js) deletes records older than 24 hours; the lookup itself does not check age.

## OpenAPI and the docs page

[openapi.js](../../server/api/openapi.js) generates an OpenAPI 3.1 document from the route table and the zod schemas in [schemas.js](../../server/api/schemas.js), the same schemas that validate requests. The document is cached per `appUrl`. Admin routes are marked "Owners and Admins only."

The generated document has two gaps to know about:

- Each operation lists only `400`, `401`, `403`, `404` and `429` as errors, although other statuses above occur.
- It offers `Idempotency-Key` on every non-GET route, including `POST /files`, which refuses it.

[`/api/docs`](../../server/routes/docs.js) renders that document with a small console. A pasted key is kept in the tab's session storage. The console's method menu offers only `GET`, `POST` and `PATCH`.

## Changing the API

To add a route, declare it with `route(...)`, including its id, tag, schemas and success response. Set `admin: true` when it is for Owners and Admins. Send synced writes through `write()` to keep them atomic. Response schemas document output but are not enforced at runtime; [api.test.js](../../test/server/api.test.js) checks a sample of real responses against them.

[api-parity.test.js](../../test/server/api-parity.test.js) covers parity with the app, and [acting-for.test.js](../../test/server/acting-for.test.js) covers delegated access. For callers, see [client and CLI](../integrations/client-and-cli.md). For storage, see [identity and access tables](../database/identity-and-access-tables.md) and [JSON documents](../database/json-documents.md).

## Where docs/api.md differs

- [docs/api.md](../../docs/api.md) says an unverified acted-for person gives `cannot_act_for`; code returns `unverified`.
- It says removing the admin who made a bot key does not revoke the key; code revokes it, and also does so when that admin is demoted to Member or Guest.
- It describes idempotency for POST and PATCH; code also accepts PUT and DELETE.
- Its list of error codes omits `unverified`, `cannot_act_for` and `unprocessable`.
- It says lists return `nextCursor`; teams and bots do not.
- It says every request applies whole or not at all; a combined preferences update is an exception.
