---
type: Access control concept
title: Permissions
description: Workspace roles and project levels, the order in which a level is decided, and every place the server enforces it. Also covers admin recovery, API key scopes, and bots acting for people.
tags: [permissions, access-control, roles, projects, bots, api-keys, security]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-c5a00d28c3209226340b718c
    resource: repo://packages/client/access.js
  - id: openwiki-source-424c11a0927114c7d1aefa13
    resource: repo://packages/client/values.js
  - id: openwiki-source-65a8f6cf15117fed90a2b18c
    resource: repo://server/api/bots.js
  - id: openwiki-source-dcfe835b868188e15d4221a5
    resource: repo://server/api/keys.js
  - id: openwiki-source-e78a4304df06eb3dd0fc5c46
    resource: repo://server/api/middleware.js
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-8454591f0a4c706623f57e29
    resource: repo://server/auth.js
  - id: openwiki-source-58298d3fd8d5b69cd6ec1892
    resource: repo://server/db.js
  - id: openwiki-source-2789953b782cf0772719c8fa
    resource: repo://server/jobs.js
  - id: openwiki-source-291b4b95ab98922fe58e8964
    resource: repo://server/migrations/001_init.sql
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
  - id: openwiki-source-9e8595cfb7339a2578ed1856
    resource: repo://server/routes/files.js
  - id: openwiki-source-864d1121b7a949712e27ee40
    resource: repo://server/routes/mcp.js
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
  - id: openwiki-source-c642887901d34da572a3a830
    resource: repo://src/core/access.js
  - id: openwiki-source-e1eb9e289abfffbe44ae1cbe
    resource: repo://src/core/store.js
  - id: openwiki-source-cfd95a83fa84f5460abd954a
    resource: repo://src/shell/sync.js
  - id: openwiki-source-e0981abee74edb22229669d1
    resource: repo://test/server/acting-for.test.js
  - id: openwiki-source-c11c7ece83bb8fdff666c1bb
    resource: repo://test/server/bots.test.js
  - id: openwiki-source-76d150ed43bc9e433d320e81
    resource: repo://test/server/permissions.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T18:58:27.469Z" }
---

# Permissions

Access depends on two things: a person's **workspace role** and their **level in each project**. One shared module, [packages/client/access.js](../../packages/client/access.js), defines both checks. The server uses it to enforce access, the web app to hide what the server would refuse, and the Slack bot to check the person asking. [src/core/access.js](../../src/core/access.js) only re-exports it.

There is **no row-level security**. Data lives in SQLite, opened as one connection per process, and the database does not know who is asking. Every path that reads or writes project data must therefore apply the check in application code. See [Enforcement points](#enforcement-points).

## Workspace roles

`ROLES` in [values.js](../../packages/client/values.js#L80-L83) is `Owner`, `Admin`, `Member`, `Guest`.

| Role | What the role adds |
| --- | --- |
| `Owner` | Everything an Admin can do. Only an Owner can change who is an Owner, finish first-run setup, reset another person's two-factor, or make a bot key that acts for people. |
| `Admin` | Workspace settings, workspace-wide events, roles, removing people, the join link, bots, and the settings of every project. Can delete anyone's comment, but only in projects where they have at least `COMMENT`. |
| `Member` | Creates projects and teams, invites people, changes which team another person is on, and edits projects open to the workspace. |
| `Guest` | Reaches only projects they lead or are listed on. Cannot create projects, invite people, create or change teams, change another person's team, or link a project to a Slack channel. |

`isAdminRole` is true for `Owner` and `Admin`. Nobody can change their own role, the workspace must keep at least one Owner, and an Owner cannot be removed while they hold that role.

## Project levels

The stored permission strings are `PERMS`; code compares their numeric levels.

| Level | Constant | `PERMS` value | Allows |
| --- | --- | --- | --- |
| 0 | none | none | No access |
| 1 | `VIEW` | `Can view` | Read the project's work |
| 2 | `COMMENT` | `Can comment` | Also comment and react |
| 3 | `EDIT` | `Can edit` | Also change tasks, files, project events, saved views, and ordinary project fields such as the name. Linking a Slack channel also requires not being a Guest |
| 4 | `FULL` | `Full access` | Also change members, privacy, permissions, lead and archive state, and delete the project |

### How a level is decided

`projectLevel(p, m)` returns at the first rule that matches:

1. No project or no person: `0`.
2. The person is the project's lead: `FULL`.
3. The person is listed in `members`: their `perms` entry. Without a valid entry, a Guest gets `COMMENT` and anyone else gets `EDIT`.
4. The project is not private and the person is not a Guest: `EDIT`.
5. Otherwise: `0`.

```mermaid
flowchart TD
  A["Project and person exist?"] -->|no| N["0: no access"]
  A -->|yes| B["Person is the lead?"]
  B -->|yes| F["FULL"]
  B -->|no| C["Listed in members?"]
  C -->|yes| D["Valid perms entry?"]
  D -->|yes| P["The listed level"]
  D -->|no| G["Guest: COMMENT, others: EDIT"]
  C -->|no| H["Private project or Guest?"]
  H -->|yes| N
  H -->|no| E["EDIT"]
```

*The decision order in `projectLevel`.*

Two consequences are easy to miss:

- **Listing someone can lower their access.** A Member listed as `Can view` on an open project can only view it, although unlisted Members can edit it.
- **Owner and Admin do not raise the level.** They can manage any project's settings, but the project's work follows the same five rules.

`private` is the canonical privacy field. `access` (`private` or `workspace`) mirrors it for the share dialog, and the server keeps the two in step.

## Admin recovery

`canManageProject` is true for `FULL` access or for any Owner or Admin. This stops a private project from becoming unmanageable when its members leave.

For a private project they are not on, an Owner or Admin receives a stub plus `members`, `perms`, `access` and `archivedAt`. They can change its settings or delete it, but they cannot read its tasks, comments or files, or rename it. To open the work, they add themselves to the project. That is an ordinary settings change, and it triggers a resync for anyone whose visibility changed.

Other people who cannot open the project see less:

- Members get a stub: `id`, `key`, `name`, `icon`, `color`, `lead`, `archived`, and `private: true`.
- Guests get nothing.

A person can request access. The request goes to the lead, or to an Owner if there is no lead. The reply does not reveal whether a project they cannot open exists, or who leads it.

## Enforcement points

| Path | Where | What is checked |
| --- | --- | --- |
| Sync writes | [rules.js](../../server/sync/rules.js), [engine.js](../../server/sync/engine.js) | Role and level for each operation |
| Bootstrap | [bootstrap.js](../../server/sync/bootstrap.js) | Work is selected only from visible projects |
| SSE | `publish` in [engine.js](../../server/sync/engine.js) | Each change is filtered for each connection |
| Files | [files.js](../../server/routes/files.js) | `EDIT` to upload, visibility to download |
| REST | [v1.js](../../server/api/v1.js), [middleware.js](../../server/api/middleware.js) | Key, scope, visible projects, then the sync rules |
| Notifications | [notify.js](../../server/notify.js) | Visibility when created and again when read |

**Sync writes.** `engine.apply` re-reads the credential and member inside the write transaction, so a demotion or sign-out applies to requests already in flight. Each operation then passes its collection's rule. In a normal batch a refused operation rolls back alone, and the returned record is filtered so it cannot leak hidden content. Moving a task needs `EDIT` in both projects, and work can only be assigned to someone who can open the project. See [Sync engine](../architecture/sync-engine.md).

**Bootstrap.** Tasks, comments and saved views come only from visible projects. Activity, files and events also include records with no project. Guests see another person's email only if they share a project.

**SSE.** `publish` looks up each recipient's current member record and the current projects. When a task moves somewhere a viewer cannot see, that viewer receives a removal. When visibility changes, the server sends `resync`.

**Files.** Uploads check `EDIT` before streaming and again in the transaction that records the file. Downloads return 404 when the project is not visible. Copying a file through sync requires being able to see the source. See [Files and uploads](../workflows/files-and-uploads.md).

**REST.** Lookups search only the projects the caller can see, so hidden records answer 404. Project settings routes also let Owners and Admins find any project, for recovery. Record writes go through `engine.apply` in atomic mode: one refusal rolls back the whole request. The few actions outside sync, such as uploads and bot management, make their own checks. See [REST API v1](../api/rest-v1.md).

**Notifications.** `notify` creates nothing about a project the recipient cannot see. Bootstrap and REST filter again with `NOTIF_VISIBLE`, so someone removed from a private project stops seeing its old notifications. Access requests are exempt from both checks because an Owner may receive one for a project they cannot open. The email digest replaces lines about tasks the person can no longer see.

The Owner's workspace export follows the same boundary: all project settings, but only the work in projects the Owner can open.

### UI hiding is not enforcement

The client helpers `canSee`, `canComment`, `canEdit` and `canManage` in [store.js](../../src/core/store.js#L146-L156) decide which controls appear, and `data-ro` lets styles hide editing controls. They make the interface match the rules but protect nothing. A new feature needs a server check even when its button is hidden.

## API keys and scopes

A key acts as the member it belongs to, with that member's current role and project access. Its scope can only narrow this:

- `read` allows only `GET` and `HEAD`, plus revoking the key itself.
- `write` allows changes, but only those the member could make.

An Owner's or Admin's key therefore carries their admin powers. See [Authentication](../security/authentication.md).

## Bots

A bot is a member with `kind: 'bot'`, its own API keys, and the role `Member` or `Guest`, never `Owner` or `Admin`. The same project rules apply to it as to a person:

- A `Member` bot, the default, reaches every project open to the workspace. It reaches a private project only when listed on it.
- A `Guest` bot reaches only its listed projects.

Bots cannot sign in and receive no notifications or email. Only Owners and Admins manage them:

- The app's `/api/bots` routes need a signed-in session and refuse API keys. Creating a bot key is possible only here, and also needs identity confirmation.
- `/api/v1/bots` lets an Owner's or Admin's key create, change and remove bots and revoke their keys, but not create keys.
- Sync refuses edits to a bot's member record, though an admin can remove a bot there.

A bot key is revoked when the admin who made it is removed, stops being an Owner or Admin, or changes or resets their password. With Clerk sign-in, it is also revoked when that admin's Clerk account is deleted. The bot itself stays.

### Acting for people

A shared bot, such as the Slack bot, can send `Sudo-Acting-For: <member id>`. The request then runs with **that person's** role and project access, not the bot's. A private project the bot can open stays hidden if the person cannot open it.

All of these must hold:

- The key belongs to a bot and was made with `actsForPeople`, which only an Owner can do.
- The Owner who made it is still an active Owner. Demotion to Admin ends acting for people, even though the key still works as the bot.
- The named member is an active person, not a bot or an invitee.
- The named member has verified their email, if the server requires verification.

The server checks all of this when the request arrives. Inside each write transaction it checks everything again except email verification. The key keeps its own scope and rate limit, so a read-only key stays read-only for everyone. It cannot revoke itself while acting for someone. The header works on `/api/v1` only; MCP refuses it.

## Changing permissions safely

- Change level logic only in `packages/client/access.js`, so the server, app and Slack bot stay in agreement.
- A new project-scoped collection needs all of these:
  - **Storage:** a migration in `server/migrations/` that creates its table, and an entry in `COLLS` in [repo.js](../../server/repo.js#L8-L19) with `scope: 'project_id'`.
  - **Writes:** a rule with a `scope` in `rules.js`, and a record shape in `SCHEMAS` in [schemas.js](../../server/sync/schemas.js#L34). The engine refuses a collection missing from `RULES` or `COLLS`, and validates every changed record against `SCHEMAS`.
  - **Visibility:** an entry in `PROJECT_SCOPED` in `engine.js`, and filters in bootstrap and REST reads. Without the `PROJECT_SCOPED` entry, live updates are not filtered by project.
  - **Client:** an entry in `COLLS` in [src/shell/sync.js](../../src/shell/sync.js#L18), so the app sends its changes and accepts live updates to it.
- Extend [permissions.test.js](../../test/server/permissions.test.js), [bots.test.js](../../test/server/bots.test.js) or [acting-for.test.js](../../test/server/acting-for.test.js) for server rules. [07-access.spec.js](../../e2e/07-access.spec.js) covers the locked page, view-only controls and owner recovery in the browser.

Related: [App routes](../api/app-routes.md) and [JSON documents](../database/json-documents.md).
