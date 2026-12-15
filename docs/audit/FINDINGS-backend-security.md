# Audit: backend correctness, security, authz, data integrity, performance, auth

Lane 3 of the December 2026 audit. Scope: `server/`, `server/migrations/`, the permission checks on
every route and sync rule, machine auth (API keys, bots, `/api/mcp`), files, push, jobs, and the
Slack bot's identity mapping. Base: `prod` at `f393696`.

Severity: **P0** exploitable now or loses data; **P1** a real authz, integrity or availability gap,
or a standing-rule violation; **P2** defence in depth or performance with a measured cost; **P3**
minor.

Every finding below was checked against the code; "measured" means a probe against the real app on
an in-memory database (the `test/server/helpers.js` harness), "proved" means a probe showed the
failure.

## Summary

| #   | Sev | Finding                                                                | Fix                        |
| --- | --- | ---------------------------------------------------------------------- | -------------------------- |
| 1   | P1  | Sign-in isn't Clerk (standing rule 1)                                  | Clerk series, see below    |
| 2   | P1  | A removed person's member id can be reused to take over their history  | PR "reserve member ids"    |
| 3   | P1  | Project delete / task move / bulk delete are quadratic (77 s measured) | PR "indexes and cascades"  |
| 4   | P1  | One REST write can block the server ~10 s (`findMember` per item)      | PR "member lookup"         |
| 5   | P1  | Slack bot lets "Can view" / "Can comment" people edit                  | PR "bot project levels"    |
| 6   | P1  | Slack bot matches people from other Slack orgs by email alone          | PR "bot home team"         |
| 7   | P2  | `Sudo-Time-Zone` grows memory without bound (~35 KB/request)           | PR "canonical zones"       |
| 8   | P2  | Bot keys outlive the admin who made them                               | PR "bot keys follow admin" |
| 9   | P2  | Notifications stay readable after losing access to their project       | PR "notifications visible" |
| 10  | P2  | Unindexed scans on hot paths (bootstrap, activity, retention job)      | PR "indexes and cascades"  |
| 11  | P2  | List endpoints do whole-table work per page                            | later                      |
| 12  | P3  | Writes to hidden records answer 403, missing ones 404                  | later                      |
| 13  | P3  | Reaction lists accept duplicates of your own id (count inflation)      | later                      |
| 14  | P3  | A collection named like `toString` fails the whole batch with a 500    | later                      |
| 15  | P3  | Any user can mute another tab's live updates with its `x-client-id`    | later                      |
| 16  | P3  | Dangling references after team / file deletes; `recent_deletes` purge  | later                      |
| 17  | P3  | "Due tomorrow" reminders fire a day early across a DST change          | later                      |
| 18  | P3  | `/api/mcp` doesn't check email verification before `initialize`        | later                      |
| 19  | P3  | Invalid API keys aren't rate limited                                   | later                      |
| 20  | P3  | Undelete (`POST /api/v1/.../restore`) reveals that a hidden id exists  | later                      |
| 21  | P3  | Docker entrypoint: deny-list for `BACKUP_DIR`, recursive root `chown`  | later                      |
| 22  | P3  | An admin can hand-link their second Slack account to any non-admin     | later                      |

"later" means not scheduled in this audit's PRs; they stay open here.

## How auth works today

Everything is built in; nothing uses Clerk.

- **People** sign up with email and password (`server/routes/auth.js:214`, scrypt in
  `server/lib/crypto.js`), verify by emailed link, reset by emailed link, optionally add TOTP with
  recovery codes (`auth.js:639-693`). The first account needs the setup token; after that it's
  invite-only (`auth.js:229-237`).
- **Sessions** are random tokens in the `ss_sid` cookie, stored as SHA-256
  (`server/auth.js:15-40`), re-checked inside every write's transaction (`currentAuth`,
  `server/auth.js:93`). Push subscriptions and live-update streams belong to a session.
- **Machines** (CLI, MCP, Slack bot, `/api/v1`) use `ssk_` bearer keys made by a signed-in person
  with their password (`server/routes/keys.js`), or by an admin for a bot member
  (`server/routes/bots.js`).

The built-in system is careful (lockouts, device cookies, re-checks in transactions, single-use
tokens); finding 1 is about the standing rule, not a hole in it.

## Findings

### 1. P1: sign-in isn't Clerk

**Evidence:** `server/routes/auth.js` (all of it), `server/auth.js`, `src/actions/session.js:242-560`,
`src/pages/auth.js`. No Clerk dependency or key anywhere; the sudo-tracker vault has no Clerk keys
for production or staging.

**Plan** (a sequence of PRs, each inert until the Clerk keys are set, so merging can't lock anyone
out of production):

1. **Server: verify Clerk sessions and map them to people.** `@clerk/backend` verifies the Clerk
   session token (networkless with `CLERK_JWT_KEY`, else JWKS via `CLERK_SECRET_KEY`).
   `POST /api/auth/clerk` exchanges a verified token for the app's own session cookie, so sessions,
   push subscriptions, live updates and in-transaction re-checks keep working unchanged. A migration
   adds `users.clerk_user_id` (unique) and `sessions.clerk_session_id`. Mapping: by
   `clerk_user_id`; else an existing person whose email equals the Clerk user's **verified** primary
   email (then linked); else the invite / join-link / open-signup rules that apply today. Bots never
   map.
2. **Server: Clerk webhooks** (`/api/auth/clerk/webhook`, Svix-signed with
   `CLERK_WEBHOOK_SIGNING_SECRET`): `session.ended` / `revoked` / `removed` end the matching app
   session (and its streams and push subscriptions); `user.deleted` signs the person out everywhere
   and revokes their keys; `user.updated` follows a changed primary email.
3. **Client:** with a publishable key configured, the sign-in, sign-up, verify, reset and two-factor
   screens are Clerk's (`@clerk/clerk-js`), Settings → Account / Security / Sessions open Clerk's
   user profile, and sign-out signs out of both. CSP gains the Clerk Frontend API origin.
4. **Clerk mode turns the built-in credentials off:** password, reset, verify, email-change and
   two-factor endpoints answer `410`; actions that asked for the password (API keys, bot keys, the
   Owner's two-factor reset, deleting the account) ask for a recent Clerk verification instead (the
   session token's `fva` claim).
5. **Cutover** (needs Sabari, see "Needs Sabari"), then a final PR deletes the built-in password,
   TOTP and reset code.

Machine keys stay as the machine-auth layer; they're already only issued to a signed-in person (or
by an admin for a bot), which after step 3 means a Clerk-authenticated one.

### 2. P1: a removed person's member id can be reused

**Evidence:** `members.create` keeps the id the client sends (`server/sync/rules.js:483-506`);
sign-up copies the invited record, id included (`server/routes/auth.js:259`); removing someone
(`rules.js:265-289`, `engine.removeAccount`) deletes their user row but keeps their comments,
activity, files and sent notifications under their id; comment edits are allowed when
`before.by === ctx.uid` (`rules.js:437`).

**Proved:** Ada removes Bob (`mbob`). Dan, a Member, invites `eve@…` with `id: 'mbob'`. Eve signs up,
edits Bob's comment "Approved the budget" to "Rejected the budget" (`ok: true`), and Bob's history
now reads as Eve's. Same after someone deletes their own account.

**Fix:** remember every id that has belonged to a person (a `retired_members` table filled on
removal and backfilled from history) and refuse to create a member with a retired or otherwise used
id. Test through a sync batch and the REST API.

### 3. P1: quadratic cascades freeze the server

**Evidence:** `deleteTaskCascade` (`rules.js:216-234`) scans every task's `deps`, every file
(`json_extract(data,'$.task')`) and `favorites` once per deleted task; `projects.remove`
(`rules.js:392-396`) calls it per task; `moveTaskRecords` (`rules.js:237-244`) scans `activity` and
`files` per moved task. `activity` has only `activity_created`; `files`, `favorites` have no index on
these. Everything runs inside `BEGIN IMMEDIATE` on the synchronous `node:sqlite` driver, so every
other request waits.

**Measured:** delete a project of 1,000 tasks: 8.0 s; of 4,000 tasks: 77.7 s; move 200 tasks with
100k activity rows: 82.5 s; delete 200 tasks among 4,000: 5.1 s. Any Member can do this alone.

**Fix:** expression indexes on `json_extract(data,'$.task')` for `activity` and `files`, indexes on
`activity(project_id, created_at)`, `favorites(kind, entity_id)`, `files(storage_key)` and
`notifications(created_at)`; one `deps` pass per cascade instead of per task. Measure before and
after with the same probe.

### 4. P1: one REST write can block the server for ~10 s

**Evidence:** `findMember` (`server/api/v1.js:306-317`) rebuilds and re-parses the whole member list
(`people(x)`) on every call; `POST /projects` `members` (up to 1000, `v1-more.js:149`),
`POST`/`PATCH /teams` `members` (up to 1000, `v1-more.js:664-671`) and `subtasks[].assignee` (up to
200, `v1.js:579-584`) call it once per item, before the sync rules refuse anything.

**Measured** (300 members): `POST /teams` with 1000 refs 10.6-12.6 s; `POST /projects` with 1000
member refs 9.1 s; `PATCH /teams` with 300 refs 2.7 s. Any write key is enough, a Guest's or a
bot's included (the write is refused afterwards), at 120 requests a minute.

**Fix:** build the member directory once per request (maps by id, email, name).

### 5. P1: the Slack bot ignores "Can view" / "Can comment"

**Evidence:** `packages/slack-bot/src/people.js:27-32` gives every listed member EDIT (Guests
COMMENT); the app's rule (`src/core/access.js:15-20`) uses the share-dialog level. `/api/v1` has
returned `permissions` on projects since the parity work (`server/api/v1.js:106`), so the comment
at `people.js:13-17` is stale. Someone listed as "Can view" can create, edit, complete and assign
tasks through the bot, because the bot's own key may edit.

**Fix:** one `projectLevel` in `packages/client` (AGENTS.md: one definition per rule), used by the
app, the server and the bot; bot tests for both levels.

### 6. P1: the Slack bot trusts any Slack user's email

**Evidence:** `people.js:82-113` maps a Slack user to a member by `users.info().profile.email`,
rejecting only bots and deleted users. Nothing checks `team_id`. In a Slack Connect channel a user
from another organisation whose profile email equals a member's address resolves to that member.

**Fix:** only users of the bot's own Slack team (from `auth.test`) are matched by email; others can
only ask for help. Test with a foreign `team_id`.

### 7. P2: `Sudo-Time-Zone` grows memory without bound

**Evidence:** `validZone` (`packages/client/dates.js:86-100`) returns the name as sent, and `Intl`
accepts any letter case; `zoneParts` and `zoneName` cache a formatter per distinct string with no
limit (`dates.js:112-131`, `238-250`). The header is read on every `/api/v1` request
(`server/api/v1.js:49`).

**Measured:** 3,000 requests with differently-cased `Asia/Kolkata` added 106 MB RSS, never freed. A
read-only key is enough.

**Fix:** `validZone` returns the canonical name (`Intl.DateTimeFormat().resolvedOptions().timeZone`),
so caches are keyed by the ~600 real zones.

### 8. P2: bot keys outlive the admin who made them

**Evidence:** `api_keys.created_by … ON DELETE SET NULL` (`server/migrations/009_bots.sql`). A
password change revokes keys you made (`routes/auth.js:486,516`); being removed or losing the Admin
role doesn't. A removed admin keeps acting as the bot, which can be on private projects.

**Fix:** revoke bot keys made by someone when they're removed or stop being an Owner/Admin, in the
same transaction (sync rules and REST share it).

### 9. P2: old notifications stay readable after losing access

**Evidence:** `server/sync/bootstrap.js:208` sends every notification of the person without a
visibility filter. Someone taken off a private project still reads its task titles and comment
snippets in their inbox (also `GET /api/v1/notifications`).

**Fix:** filter by the projects the person can see now, as the live stream already does.

### 10. P2: unindexed scans on hot paths

- `bootstrap.js:164`: `GROUP BY project_id` over all of `activity` on every load and SSE reconnect.
- `GET /api/v1/tasks/{ref}/activity` (`v1.js:676`, every MCP / bot `get_task`): full `activity` scan.
- `jobs.js:94`: retention `DELETE FROM notifications WHERE created_at < ?` every minute scans the table.
- Project activity (`v1-more.js:962`) walks `activity_created` filtering `project_id`; the Slack bot
  polls it every 30 s per channel.

Fixed by the same indexes as finding 3.

### 11. P2: list endpoints do whole-table work per page

`counts(x)` groups every task on each `GET /projects` (`v1.js:318-325`); `sort=due` loads and sorts
all matching tasks per page (`v1.js:536-541`); `GET /events` loads every event per page
(`v1-more.js:1200-1206`); for a Guest, `people(x)` is members × projects. Not measured yet; left
for later.

### 12-22. P3

- **12.** `engine.js:221` hides existence only for no-op patches; a real patch or delete of a hidden
  record answers `403`, a missing one `404` (proved). Contradicts "404, never 403". Ids are random.
- **13.** `rules.js:431-436` compares reaction sets, so `["mbob" × 500]` passes and shows 500
  (proved). De-duplicate on write.
- **14.** `RULES[c]` / `COLLS[c]` (`engine.js:147,324`) accept inherited names; `c: 'toString'`
  rolls back the sender's whole batch with a 500 (proved). Use `Object.hasOwn`.
- **15.** `publish({ exceptClient })` (`engine.js:393`) skips every connection with that client id,
  whoever owns it. Also require the same user.
- **16.** `teams.remove` (`rules.js:550`) leaves `member.team` / `project.team`; `files.remove`
  (`rules.js:595`) leaves task `attachments`; `recent_deletes` is only purged when something else is
  deleted (`engine.js:89`), so deleted comment text can linger.
- **17.** `jobs.js:29` takes "tomorrow" as `dayOf(now + 24h)`; on a 23-hour DST day that's two days
  ahead. Use the next calendar day of `dayOf(now, tz)`.
- **18.** `routes/mcp.js` reads the key without the email-verification check; tool calls still get
  `403` from `/api/v1`.
- **19.** Invalid bearer keys get `401` before any limit is counted (`api/middleware.js:62-67`).
  256-bit keys, so load only.
- **20.** `notDeleted` (`v1-more.js:389-391`) answers `409` for any existing id, even hidden.
- **21.** `docker-entrypoint.sh:63` deny-lists system dirs for `BACKUP_DIR` (allow-list instead);
  `:77-84` recursive `chown -h` as root over a directory `node` can write.
- **22.** `packages/slack-bot/src/people.js:119-127`: an admin can link their own second Slack
  account to any non-admin and read that person's private projects through the bot without an audit
  trail.

## Checked and sound

- Session cookies (`HttpOnly`, `SameSite=Lax`, `Secure` in production), hashed tokens, re-checks in
  the write transaction, CSRF header on cookie routes, bearer-only token API.
- Sign-in lockouts, device cookies, TOTP replay protection, atomic recovery codes, single-use hashed
  emailed links, setup token, invite-only sign-up that names nobody.
- Every `/api/v1` lookup by id is scoped to visible projects (404); read keys can't write; account
  actions (password, 2FA, sessions, email, keys, push, export) are session-only.
- Sync rules: task create/update/move re-check both projects; comments author-only; project settings
  need Full access or admin; `base` merge runs before the rules; member role rules (no self-change,
  Owner-only Owner changes, last Owner kept); notifications read-only to their recipient.
- Files: server-generated storage keys, sanitised `Content-Disposition`, sandboxed CSP, inline only
  for safe types, `canSee` on download, quota reservation.
- Push: endpoint host allow-list over HTTPS, checked on subscribe and send.
- Mail through Resend's JSON API; links never in production responses.
- Jobs use `clockOf`; reminders are once per task, due and assignee.
- Migrations run in a transaction with `foreign_key_check`.
- Slack request signatures (Bolt) and bot confirm buttons.

## For other threads

- **Lane 2 (MCP + API parity):** none found; `/api/mcp` verification (18) stays here.
- **Lane 4 (maintenance / docs):** `docs/architecture.md` says only Admins change people's teams, but
  any non-Guest can (`rules.js:513-515`, `teamOnly`), which looks intended; decide which is right.
  Member names aren't unique, so someone can rename themselves to look like the Owner.
- **Lane 1 (UI):** the reaction count renders `v.length` (`src/overlays/drawer.js:150`); fine once
  13 is fixed server-side.

## Needs Sabari

- **Clerk application** (one per environment, production and staging), and set on the Railway
  services: `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_KEY` (the PEM public key from
  Clerk → API keys, for networkless verification), `CLERK_WEBHOOK_SIGNING_SECRET` (Clerk → Webhooks,
  endpoint `https://<app>/api/auth/clerk/webhook`, events `session.*`, `user.updated`,
  `user.deleted`). In Clerk: email + password sign-in, email verification required, sign-up
  restricted (the app enforces invites too), and a custom domain for the production instance.
- **Cutover decision:** when the keys are set, existing people sign in with Clerk using the same
  email and are linked on first sign-in; their built-in password stops working. Choose a date.
