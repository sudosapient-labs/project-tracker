# Audit: MCP and API parity

Lane 2 of the December 2026 audit: can everything people do in the browser also be done through the
REST API (`/api/v1`), the MCP server (`packages/mcp`, hosted at `/api/mcp`) and the CLI
(`packages/cli`), with the same inputs, errors, pagination and permissions? Audited on `prod` at
`f393696`.

## Summary

The groundwork is good. Every REST write builds the same sync operations the app sends and runs them
through `engine.apply` (`server/api/v1.js:337`), so validation, permissions, notifications and live
updates are the app's own, not a second copy. Errors have one shape (`{ error, code, field }`,
`server/api/middleware.js:31`). Lists page with `{ data, nextCursor }`. The MCP tools and the CLI
both call `/api/v1` through `packages/client`, so they inherit the API's authz.

**"MCP can't create a project" didn't reproduce.** `create_project` is in the repo
(`packages/mcp/src/tools.js:716`), in the published `@sudosapient/mcp@0.2.1`, and its route
`createProject` is in production's `/api/v1/openapi.json`. It's tested end to end through the
hosted `/api/mcp` (`packages/mcp/test/mcp.test.js:647`). The likely causes are in setup, not code:

1. A **Read only** key. Write tools are then left out of `tools/list` (`tools.js:1181`), so the
   assistant never sees `create_project`.
2. A client that can't send `Authorization: Bearer`. claude.ai custom connectors take OAuth, not
   headers, so the hosted server can't be added there at all (P1-5).

Sabari: which client and key were you using?

The real gaps are smaller and more specific:

- MCP list tools stop at a cap without saying so.
- Labels the API accepts don't show in the app.
- Duplicate makes a different copy in the app than through the API.
- A few fields have no API, MCP or CLI path.
- Enum lists are copied into the MCP and CLI packages.

## Inventory: browser action → REST → MCP → CLI

✅ covered · ➖ left out on purpose (see [docs/api.md](../api.md#not-reachable-with-an-api-key)) ·
❌ gap (finding id). App evidence is the handler in `src/actions/`. `a.js` means
`src/actions/actions.js`.

| Area          | Browser action (handler)                                                                                                  | REST `/api/v1`                                                    | MCP tool                                                  | CLI                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------- |
| Tasks         | Create with the full form (`submitTask` a.js:708)                                                                         | ✅ `POST /tasks`                                                  | ✅ `create_task`                                          | ✅ `tasks new` (only some fields; the rest with `tasks edit`) |
|               | Quick-add from the composer or a column (a.js:823, :1377)                                                                 | ✅ `POST /tasks`                                                  | ✅ `create_task`                                          | ✅ `new`                                                      |
|               | Edit fields: title, description, status, priority, assignee, dates, labels, estimate, repeat, dependencies (a.js:290-463) | ✅ `PATCH /tasks/{ref}` (a start after the due isn't moved: P2-5) | ✅ `update_task`, `assign`                                | ✅ `tasks edit`, `assign`                                     |
|               | Labels (`popToggleLabel` a.js:428; fixed list of 8)                                                                       | ❌ any string accepted (P1-2)                                     | ❌ any string (P1-2)                                      | ❌ any string (P1-2)                                          |
|               | Move to another project (popover, or dragging between groups)                                                             | ✅ `PATCH project`                                                | ✅ `update_task project`                                  | ✅ `tasks edit -p`                                            |
|               | Manual order by dragging (drag-drop.js:140-214)                                                                           | ✅ `PATCH order`                                                  | ➖ not offered to models                                  | ✅ `tasks edit --order`                                       |
|               | Dates by dragging on the calendar or timeline (drag-drop.js:161, :262)                                                    | ✅ `PATCH due/start`                                              | ✅ `update_task`                                          | ✅ `tasks edit`                                               |
|               | Complete or reopen (`toggleDone` a.js:515)                                                                                | ✅ `…/complete`, `PATCH status`                                   | ✅ `complete_task`, `update_task`                         | ✅ `done`, `tasks edit -s`                                    |
|               | Duplicate (`dupTask` a.js:563)                                                                                            | ✅ `…/duplicate`                                                  | ✅ `duplicate`                                            | ✅ `tasks dup`                                                |
|               | Archive, restore (a.js:573, archive.js:9)                                                                                 | ✅                                                                | ✅ `update_task archived`                                 | ✅                                                            |
|               | Delete with Undo, delete for good (a.js:593, archive.js:20)                                                               | ✅ `DELETE`, `…/undelete`                                         | ✅ `delete`, `undelete`                                   | ✅ `tasks rm`, `undelete`                                     |
|               | Star (a.js:523)                                                                                                           | ✅                                                                | ✅ `update_settings star`                                 | ✅ `tasks fav`                                                |
|               | Bulk status, priority, assignee, delete; column "mark all done", "archive done" (a.js:1179-1412)                          | ➖ one request per task                                           | ➖ one call per task                                      | ➖ `tasks done A B C`                                         |
| Subtasks      | Add, tick, rename, assignee, due, remove, promote (subtasks.js)                                                           | ✅ `…/subtasks…`                                                  | ✅ `edit_subtasks`                                        | ✅ `subtask …`                                                |
|               | Note on a subtask (`IN.subNote` subtasks.js:47)                                                                           | ✅ `note` (#110)                                                  | ✅ `edit_subtasks`, `get_task` (#110)                     | ✅ `subtask edit --note` (#110)                               |
| Attachments   | Upload to a project or task; drag and drop (a.js:956, drag-drop.js:121)                                                   | ✅ `POST /files`                                                  | ✅ `manage_file upload` (≤ 700 KB)                        | ✅ `files upload`                                             |
|               | Remove from a task (`rmAttach` a.js:937)                                                                                  | ✅ `PATCH /files/{id} task:null`                                  | ✅ `manage_file detach`                                   | ✅ `files detach`                                             |
|               | Rename, copy, delete (a.js:1916-1944)                                                                                     | ✅                                                                | ✅ `manage_file`, `duplicate`                             | ✅                                                            |
| Comments      | Post, with `@mentions` (`postComment` a.js:1038)                                                                          | ✅                                                                | ✅ `comment`                                              | ✅ `comment`                                                  |
|               | Delete with Undo (a.js:1061)                                                                                              | ✅                                                                | ✅ `manage_comment`, `undelete`                           | ✅                                                            |
|               | React (a.js:1069)                                                                                                         | ✅                                                                | ✅ `manage_comment react`                                 | ✅ `react`                                                    |
| Projects      | Create (name, description, icon, colour, team, lead, due) (`submitProject` a.js:1542)                                     | ✅ `POST /projects`                                               | ✅ `icon`, `color`, `milestones` (#116)                   | ✅ `projects new`                                             |
|               | Create from a template (7 templates, modals.js:127)                                                                       | ❌ P2-3                                                           | ❌ P2-3                                                   | ❌ P2-3                                                       |
|               | Edit fields, status (a.js:1552, :310)                                                                                     | ✅ `PATCH /projects/{ref}`                                        | ✅ `icon`, `color` (#116)                                 | ✅ `projects edit`                                            |
|               | Privacy, add or remove people, permission levels (share dialog a.js:1670-1745)                                            | ✅ `PATCH private`, `PUT`/`DELETE …/members/{m}`                  | ✅ `update_project`, `share_project`                      | ✅ `--private`, `share`, `unshare`                            |
|               | Share with a new email, which invites a Guest (`shareInvite` a.js:1680)                                                   | ✅ two calls: `POST /members` then `PUT …/members`                | ✅ two calls: `manage_member invite` then `share_project` | ✅ `people invite` then `share`                               |
|               | Duplicate (`dupProject` a.js:1578)                                                                                        | ✅ keeps privacy                                                  | ✅                                                        | ✅ (the app's copy differs: P1-3)                             |
|               | Archive, restore, delete (a.js:1588-1618)                                                                                 | ✅                                                                | ✅ `update_project archived`, `delete`                    | ✅                                                            |
|               | Request access (a.js:1648)                                                                                                | ✅                                                                | ✅ `request_access`                                       | ✅                                                            |
|               | Star, sidebar order (a.js:497, :532)                                                                                      | ✅                                                                | ✅ `update_settings`                                      | ✅                                                            |
| Teams         | Create, edit (name, description, icon, colour, members), delete (teams.js)                                                | ✅ `/teams…`                                                      | ✅ `icon`, `color` (#116)                                 | ✅ `teams …`                                                  |
| People        | Invite by email, resend (a.js:1762, :1852)                                                                                | ✅                                                                | ✅ `manage_member`                                        | ✅                                                            |
|               | Change role, remove (a.js:462, :1867)                                                                                     | ✅ admin only                                                     | ✅ `manage_member`                                        | ✅                                                            |
|               | Own name, title, avatar colour (a.js:2261)                                                                                | ✅ `PATCH /me`                                                    | ✅ `update_settings profile`                              | ✅ `me edit`                                                  |
|               | Reusable join link (a.js:1820)                                                                                            | ✅                                                                | ✅ `update_workspace inviteLink`                          | ✅                                                            |
|               | Reset someone's two-factor (a.js:1830)                                                                                    | ➖ needs the Owner's session and password                         | ➖                                                        | ➖                                                            |
| Bots          | Create, edit, remove, revoke a key (bots.js)                                                                              | ✅ admin only                                                     | ✅ `manage_bot`                                           | ✅                                                            |
|               | Make a bot key                                                                                                            | ➖ never from a key                                               | ➖                                                        | ➖                                                            |
| Saved views   | Save, rename, delete (a.js:1320-1357)                                                                                     | ✅                                                                | ✅ `manage_view`                                          | ✅                                                            |
| Notifications | Read, unread, read all (a.js:1966-1990)                                                                                   | ✅                                                                | ✅ `mark_notifications_read`                              | ✅ `inbox`                                                    |
|               | Email, push and in-app preferences (a.js:2204)                                                                            | ✅ `PATCH /me/preferences`                                        | ✅ `update_settings notifications`                        | ✅ `notify-prefs`                                             |
| Preferences   | Theme, time zone, formats, … (a.js:2200-2220)                                                                             | ✅                                                                | ✅ `update_settings preferences`                          | ✅ `prefs`                                                    |
|               | Settings → Permissions toggles (settings.js:333)                                                                          | ➖ (O-1)                                                          | ➖                                                        | ➖                                                            |
| Workspace     | Name, colour, time zone (a.js:2227-2240)                                                                                  | ✅ admin only                                                     | ✅ `update_workspace`                                     | ✅                                                            |
| Reading       | Lists, search, details, activity, inbox                                                                                   | ✅ paged                                                          | ❌ stops at a cap without saying so (P1-1)                | ✅                                                            |
| Account       | Password, two-factor, sessions, email, delete account, API keys, export, push                                             | ➖ session only, on purpose                                       | ➖                                                        | ➖ (`whoami`, `logout --revoke`)                              |

**The API can do things the app can't.** No browser path exists for these (lane 1's call):

- Edit milestones. The app only shows them.
- Create, edit or delete calendar events.
- Edit a comment.
- Change a project's start date.

**Labels and statuses can't be managed anywhere.** Statuses, project statuses and labels are fixed
lists in `src/core/constants.js`, and the app can't create or rename them either. So "manage
labels and states" isn't a parity gap. If Sabari wants workspace-defined labels (as Linear has),
that's a new feature across every surface.

## Findings

### P1-1 MCP list tools stop at a cap without saying so

- **What happens:** `list_tasks` returns at most `limit` tasks (default 50, max 200;
  `tools.js:365-376`). `list_my_work` returns one page of `limit` (default 30) and drops its
  `nextCursor` (`tools.js:270-271`). `list_activity`, `list_notifications` and `list_files` return
  at most 100. `list_events` and `list_views` return at most 200. `list_projects` and
  `list_members` stop at 500 (`tools.js:383`, `:402`).
- **Why it's wrong:** none of them says more exist, and none takes a cursor. `api.all`
  (`packages/client/index.js:139`) cuts at `max` without a trace. An assistant asked "what's open in
  WEB?" answers from the first 50 as if that were everything.
- **Same problem in summaries:** `summarise_project` (`tools.js:285`) counts each status, overdue
  and unassigned from at most 500 tasks. Bigger projects get counts that are too low. The server
  counts only open and done tasks on the project (`server/api/v1.js:117`), so that doesn't cover
  them.
- **How the API does it:** every list returns `nextCursor`. `list_my_work` warns only in its
  fallback for servers too old to sort by due, past 500 tasks (`tools.js:278`).
- **Fix:** list tools, `list_my_work` included, take `cursor` and return
  `{ <items>, nextCursor }` whenever there's more. `summarise_project` reads every task for its
  counts, or marks them partial when it can't. **PR B.**

### P1-2 The API, MCP and CLI accept labels the app can't show

- **What happens:** the app offers 8 labels (`LABELS`, `src/core/constants.js:85`) and draws only
  those (`lbl`, `src/ui/helpers.js:66` returns `''` for anything else). `TaskCreate` and
  `TaskUpdate` take any string up to 40 characters (`server/api/schemas.js:301`). The MCP and CLI
  pass labels straight through (`tools.js:533`, `:563`).
- **Why it's wrong:** a model told "label it urgent" saves `urgent`, and nobody sees it in the
  browser. The task's filters can't match it either.
- **Fix:** the API takes only the catalogue's ids (case-insensitive, stored lower case), and the
  refusal lists them. MCP and CLI help list the same ids from the one definition (P1-4). Values
  already saved stay as they are: nothing is deleted, and a `PATCH` that sends them back is told
  which ones aren't labels.
- **Decision for Sabari:** fixed catalogue (this fix) or workspace-defined labels (a feature).
  **PR D.**

### P1-3 Duplicate makes a different copy in the app than through the API

The app and the API each have their own code for copying a project, and the copies differ in a way
that matters for privacy. Because the deployment is live and this repository is public, the details
are kept out of this file: they went to the owner and to thread 3 privately. Fixed by **PR C**, which
makes both use one rule in `src/core/duplicate.js`.

### P1-4 Enum values are copied into the MCP and CLI

- **What happens:** `packages/mcp/src/tools.js:33-38` hard-codes statuses, priorities, repeats,
  project statuses, permission levels and reactions. The CLI does the same (`packages/cli/src/commands.js:11-17`), and so does the Slack bot (`packages/slack-bot/src/tools.js:27-28`).
  The source of truth is `src/core/constants.js` and `src/core/access.js`.
- **Why it's wrong:** AGENTS.md says these live once, in `packages/client` when the CLI or MCP needs
  them. A new status would be refused by MCP argument checks until someone remembers this file.
- **Fix:** move the value lists to `packages/client/values.js`, import them in `src/core`, the
  server, the MCP, the CLI and the Slack bot, and delete the copies. **PR A.**

### P1-5 The hosted MCP can't be added to claude.ai, and machine keys aren't tied to Clerk (thread 3)

- **What happens:** `/api/mcp` takes only `Authorization: Bearer ssk_…` (`server/routes/mcp.js:19`).
  claude.ai custom connectors sign in with OAuth and can't send a header.
- **Clerk rule:** standard rule 1 says all auth is Clerk. Thread 3 owns auth.
- **Fix:** once sign-in is Clerk, serve MCP OAuth (protected-resource metadata, and Clerk as the
  authorization server). The MCP route then accepts either a Clerk OAuth token or an `ssk_` key
  issued by a Clerk-signed-in user.
- **What this lane does:** the MCP side lands after thread 3's Clerk work. Not fixed here.

### P2-1 MCP projects and teams lack icon, colour and milestones

- **What happens:** `create_project` has no `icon`, `color` or `milestones`. `update_project` has
  no `icon` or `color`. `manage_team` has no `icon` or `color`.
- **What the others offer:** the API takes all of them (`schemas.js:510`, `:528`), and so does the
  CLI (`projects new --icon --color --milestone`).
- **Fix:** add them to the tool schemas. **PR E.**

### P2-2 Subtask notes are app-only

- **What happens:** the app saves `subtasks[i].note` (`subtasks.js:47`), and the sync schema
  accepts it (`server/sync/schemas.js:30`).
- **The gap:** the API's `SubtaskCreate` and `SubtaskUpdate` have no `note`, and its Task view
  leaves it out (`v1.js:81`). So the MCP and CLI can neither read nor write it.
- **Fix:** add `note` to the API schemas and view, `edit_subtasks` and `get_task`, and
  `subtask edit --note`. **PR F.**

### P2-3 Project templates are app-only

- **What happens:** "New project" offers 7 templates with starter tasks (`TEMPLATES`,
  `src/overlays/modals.js:127`). They live in a UI module, so the server can't use them.
- **Fix:** move `TEMPLATES` to `src/core/`. Add `template` to `POST /projects`, which makes the
  same starter tasks in the same transaction. Add `template` to `create_project` and
  `projects new --template`. **PR G.**

### P2-4 No contract test runs one operation through both the API and MCP

- **What's covered today:** `test/server/api-parity.test.js` checks the API against the app's
  records. `packages/mcp/test/mcp.test.js` drives the hosted MCP.
- **The gap:** nothing runs the same operation both ways and compares what was stored. That is how
  P2-1 and P2-2 slipped through.
- **Fix:** add a contract suite. For each pair (create, update, share, archive and delete a
  project; create and update a task; subtasks; comments; teams; members), run it through
  `/api/v1` and through `/api/mcp` on twin workspaces. Assert the same stored records and
  activity, ignoring ids and times. Add a refusal case (a Guest, a read key) with the same error
  code from both. **PR H.**

### P2-5 The app moves a start after the due date; the API doesn't

- **What happens:** the app moves a start that's later than the due date to the due date, on create
  (`a.js:723-727`) and when the due changes (`a.js:363`). The API stores both values as sent
  (`server/api/v1.js:384`, `:438-439`).
- **Why it's wrong:** the same input stores different dates depending on where it came from.
- **Fix:** one rule, enforced where every writer goes through: the sync rules move the start. The
  app's own code then does nothing new, and the API, MCP and CLI follow. **PR J.**

### P3 (noted; changed only where cheap)

- **P3-1 CLI help names the wrong clock.** The top-level help says dates are read "on this
  computer's clock (or TZ)" (`packages/cli/src/cli.js:42`). In fact they're read on the person's zone
  from `/me/preferences` (`packages/cli/src/clock.js:10`). **PR I.**
- **P3-2 MCP list results leave out details the API has.** `list_tasks` takes no `sort` or
  `updatedSince`. `list_members` leaves out `team` and `timeZone`, which AGENTS.md says clients
  should use. Add them alongside PR B if small; otherwise later.
- **P3-3 Error codes differ by one name.** The MCP's own argument errors are `invalid_arguments`;
  the API says `invalid_request`. Both reach the model as `code: message`. Not changed: renaming
  would break prompts in the Slack bot and elsewhere.
- **P3-4 Tool names mix two styles.** `delete`, `duplicate` and `undelete` take a `kind`; others
  are `manage_*`. Not renamed, for the same reason. The tables here and in
  [docs/api.md](../api.md#what-the-api-covers) map them.
- **P3-5 Inviting an Admin as a non-admin.** The app's sync path silently makes them a Member
  (`server/sync/rules.js:491`); the API refuses with `403` (`v1-more.js:761`). The API's answer is
  clearer. The app hides the option, so nobody hits this. Left as is.
- **P3-6 Admin checks are made twice.** The API's `needAdmin` pre-checks repeat rules the sync
  engine enforces anyway (`rules.js:511-536`). They only give a cleaner `403 forbidden`. The engine
  stays the authority; nothing to change.
- **P3-8 A new project's key is made twice, differently.** The app keeps up to 3 initials
  (`makeKey`, `a.js:1490`). The API keeps up to 8 (`makeKey`, `server/api/v1-more.js:100`). So
  "Mobile App Delivery Team" is `MAD` in the app and `MADT` through the API, MCP or CLI. Fold
  them into one in `src/core/`, with the app's rule (the one people see).
- **P3-7 Bulk actions are one request per task.** This is documented. A batch endpoint can come
  later if a client needs it.

## For other threads

- **O-1 (thread 3, authz):** a Settings control has no effect anywhere. Details were sent
  privately, as for P1-3.
- **O-2 (thread 3):** P1-3. Lane 2 fixes it in PR C; please check other copy paths.
- **O-3 (thread 3, auth):** P1-5, MCP OAuth through Clerk.
- **O-4 (thread 3, data integrity): a duplicated task keeps its subtasks' ids.** Both the app
  (`a.js:568`) and the API (`v1-more.js:437`) copy them, so the same subtask id exists on two
  tasks. `PATCH …/subtasks/{id}` finds by task first, so nothing breaks yet; new ids would be
  safer.
- **O-5 (thread 3 or 1): onboarding replaces the workspace record.** `ws = { name, c }`
  (`a.js:2385`) drops `tz` and `brand` set before it.
- **O-6 (lane 1, UI):** the API-only capabilities above (milestones, events, comment edits,
  project start date) have no browser UI.
- **O-7 (lane 1): new projects get the placeholder description "No description yet."** It's
  saved as real text (`a.js:1521`), unlike projects created through the API.

## PR plan (all against `prod`)

| PR       | Fixes                                                        | Type     |
| -------- | ------------------------------------------------------------ | -------- |
| this one | the audit (docs only)                                        | docs     |
| A        | P1-4 one definition for enum values in `packages/client`     | refactor |
| B        | P1-1 (+ P3-2) MCP list tools page and say when there's more  | fix      |
| C        | P1-3 the app's Duplicate keeps a private project private     | fix      |
| D        | P1-2 labels from the catalogue only (API, MCP, CLI)          | fix      |
| E        | P2-1 MCP icon, colour, milestones                            | feat     |
| F        | P2-2 subtask notes in the API, MCP and CLI                   | feat     |
| G        | P2-3 project templates in the API, MCP and CLI               | feat     |
| H        | P2-4 API ⇄ MCP contract tests                                | test     |
| I        | P3-1 CLI help wording                                        | docs     |
| J        | P2-5 a start after the due date is moved the same everywhere | fix      |

The PR numbers and outcomes are filled in below. D, E and G were done by the parity-gaps swarm thread.

## Progress

As of 2026-12-10. Each fix has a test through the surface people use, and each was failed on purpose
(the fix removed or the old rule put back) to show the test catches the problem.

| PR  | #    | Status | Verified by                                                                                                                                                                                        |
| --- | ---- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A   | #79  | merged | `packages/mcp/test/values.test.js`: every MCP enum against the OpenAPI request bodies (fails with an extra status on the MCP side)                                                                 |
| B   | #107 | merged | MCP tests: 120 and 520 tasks page with a cursor; a summary past 500 tasks says what it left out                                                                                                    |
| C   | #88  | merged | e2e `07-access`: a copy of a private project stays private (failed with the old app code); API parity test; Opus self-review, no P0s                                                               |
| D   | #118 | open   | the swarm thread's PR                                                                                                                                                                              |
| E   | #116 | merged | the swarm thread's PR                                                                                                                                                                              |
| F   | #110 | merged | API, MCP and CLI tests set, read and clear a note; all three fail without the API change                                                                                                           |
| G   | #119 | open   | the swarm thread's PR                                                                                                                                                                              |
| H   | #111 | merged | `packages/mcp/test/contract.test.js`: the same steps through `/api/v1` and `/api/mcp` on twin workspaces, everything stored compared after each step (catches MCP dropping `labels` or `estimate`) |
| I   | #108 | merged | CLI `--help` test                                                                                                                                                                                  |
| J   | #109 | merged | `test/server/due-times.test.js` through the API and sync, with a time after midnight in India                                                                                                      |
| —   | #131 | merged | P3-8: API test of the app's key rule (`MADT` from the old API rule fails it)                                                                                                                       |
| —   | #134 | merged | the maintenance thread's PR: fixes the MCP tool-text budget test, red on prod after #110 and #116 merged together                                                                                  |
