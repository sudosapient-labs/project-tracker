---
type: API reference
title: App routes
description: Every route under /api outside /api/v1, with method, full path, who may call it, what it does, and its notable errors and rate limits.
tags: [api, routes, http, authentication, rate-limits]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:51:55.480Z
sources:
  - id: openwiki-source-424c11a0927114c7d1aefa13
    resource: repo://packages/client/values.js
  - id: openwiki-source-3d59f3ddec31a1c247406402
    resource: repo://packages/mcp/src/http.js
  - id: openwiki-source-65a8f6cf15117fed90a2b18c
    resource: repo://server/api/bots.js
  - id: openwiki-source-dcfe835b868188e15d4221a5
    resource: repo://server/api/keys.js
  - id: openwiki-source-af0a28d68220442f3202d3c1
    resource: repo://server/app.js
  - id: openwiki-source-8454591f0a4c706623f57e29
    resource: repo://server/auth.js
  - id: openwiki-source-d849069a764ee8171c755bd7
    resource: repo://server/config.js
  - id: openwiki-source-29fff11408c1b70714197064
    resource: repo://server/lib/clerk.js
  - id: openwiki-source-8d25561050a432fd3c073fc9
    resource: repo://server/lib/rate-limit.js
  - id: openwiki-source-74a91ec80c8d34f97e27a2d5
    resource: repo://server/routes/auth.js
  - id: openwiki-source-6933b67645066495895b25fe
    resource: repo://server/routes/bots.js
  - id: openwiki-source-a54da6927a3dc4b1d56cd350
    resource: repo://server/routes/data.js
  - id: openwiki-source-d2eb80e04568727d3ae0e974
    resource: repo://server/routes/docs.js
  - id: openwiki-source-9e8595cfb7339a2578ed1856
    resource: repo://server/routes/files.js
  - id: openwiki-source-ca4e3f6076f9407560be2334
    resource: repo://server/routes/keys.js
  - id: openwiki-source-864d1121b7a949712e27ee40
    resource: repo://server/routes/mcp.js
  - id: openwiki-source-3e78d85b6b4bc30ab3939943
    resource: repo://server/routes/workspace.js
  - id: openwiki-source-1308204e2f4ddda0ab9785b0
    resource: repo://server/sync/engine.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:51:55.480Z" }
---

# App routes

These are the endpoints the web app itself uses, plus the health check, the API docs page, the hosted MCP endpoint and the Clerk webhook. All are mounted under `/api` in [server/app.js](../../server/app.js). The public token API is separate: see [REST v1](rest-v1.md).

## Rules shared by every route

### Callers

The tables use these names for who may call a route:

| Caller | Requirement | Failure |
| --- | --- | --- |
| Anyone | No session needed | None |
| Session | Any signed-in session, even one still waiting for its two-factor code | 401 `unauthenticated` |
| Account | Session with two-factor complete | 401 `two_factor` |
| Member | Account with a verified email, unless `REQUIRE_EMAIL_VERIFICATION=false` | 403 `unverified` |

Session, Account and Member are the three levels of `requireAuth` in [server/auth.js](../../server/auth.js). They accept the session cookie only, not API keys. Role checks (Owner, Admin) come on top and are noted per route. See [Authentication](../security/authentication.md) and [Permissions](../concepts/permissions.md).

### Request header

Every method other than `GET` and `HEAD` must send `X-Requested-With: sudo-sapient`, or the answer is 403 `Missing request header.` The exceptions are `/api/v1/*`, `/api/mcp` and `/api/auth/clerk/webhook`, which do not use the session cookie.

### Body limits

| Path | Limit |
| --- | --- |
| `/api/auth/*` | 64 KB |
| `/api/sync` | 10 MB |
| `POST /api/files`, `POST /api/v1/files` | Not capped here; uploads have [their own limits](#files) |
| Everything else | 1 MB |

Going over a cap gives 413. A body that is not JSON, or fails validation, gives 400; validation errors also name the `field`.

### Rate limits

Limits are fixed windows held in process memory, and `DISABLE_RATE_LIMIT=true` turns them off. The two-factor lock on an account is kept in the database instead, so it still applies. Unless a table says "per person", a limit is per client IP (per /64 for IPv6). Going over gives 429 with `Retry-After`.

### Password confirmation

Signed-in actions marked "with password" or "confirms identity" check the current password. A person gets 10 wrong passwords in 15 minutes across all of them, then 429 `locked`.

With Clerk on, the "confirms identity" actions instead need a `Clerk-Token` header showing a first-factor check within the last 10 minutes, otherwise 403 `reverify`.

### Other responses

- API responses carry `Cache-Control: no-store`.
- An unknown `/api` path gives 404 `Not found.`
- An unhandled error gives a generic 500.

## Authentication: `/api/auth`

Source: [server/routes/auth.js](../../server/routes/auth.js).

Routes marked † answer 410 `clerk_mode` when Clerk is on, because Clerk then owns passwords, two-factor, email and sessions.

### Signing up and in

| Route | Caller | Effect | Limit | Notable errors |
| --- | --- | --- | --- | --- |
| `GET /api/auth/session` | Anyone | Returns the current user (or null), the workspace name and onboarding state, and Clerk's publishable key if used | None | None |
| `POST /api/auth/signup` † | Anyone | Creates an account and signs it in (201). The first account creates the workspace and is its Owner | 10 per 10 min | 403 `setup_required`, `invite_only` or `invite_required`; 409 email already has an account |
| `GET /api/auth/invite/:token` | Anyone with the link | Returns `email`, `name` and `workspace` to prefill sign-up. `name` is empty while the person is still `invited`, the normal case | None | 404 expired or used |
| `GET /api/auth/join/:token` | Anyone with the link | Returns the workspace name for a join link | None | 404 expired, or its creator is no longer an Owner or Admin |
| `POST /api/auth/login` † | Anyone | Checks email and password and opens a session; `twoFactor` says whether a code is still needed | 10 per min | 401 wrong credentials; 429 after 10 failures in 15 min for the email |
| `POST /api/auth/2fa/verify` † | Session | Completes sign-in with an authenticator or recovery code | 10 per min | 401 wrong code; the session ends after 5; 429 `two_factor_locked` for 15 min after 10 on the account |
| `POST /api/auth/logout` | Anyone | Ends the current session, if any, and clears its cookie | None | None |
| `POST /api/auth/clerk` | Anyone with a Clerk session token | Opens an app session, linking or creating the account as needed (200, or 201 when someone joins) | 30 per min | 404 `clerk_off`; 401 `unauthenticated` or `two_factor_required`; 403 `unverified`, `setup_required` or `invite_only`; 409 `clerk_conflict`; 429 `two_factor_locked` |
| `POST /api/auth/clerk/webhook` | Clerk, by signature | See [Clerk webhook](#clerk-webhook) | None | 400 invalid signature; 404 when Clerk is off |

A browser that has signed in to the account before has its own count of failed sign-ins, so failures elsewhere do not immediately lock it out.

JSON body fields (`?` marks an optional one, here and below):

| Route | Fields |
| --- | --- |
| `POST /api/auth/signup` | `name` (up to 80 characters), `email`, `password`, and the tokens `invite?`, `join?` and `setup?` from an invite, join or setup link |
| `POST /api/auth/login` | `email`, `password`, `remember?` (default true: the session lasts 30 days; false: 1 day) |
| `POST /api/auth/2fa/verify` | `code` |
| `POST /api/auth/clerk` | `token` (the Clerk session token), `join?`, `setup?`, `code?` (a two-factor code, needed to link a verified account that has the app's own two-factor on) |

A new password, here and in the routes below, needs 10 to 200 characters including a number or symbol.

### Email verification and password recovery

| Route | Caller | Effect | Limit | Notable errors |
| --- | --- | --- | --- | --- |
| `POST /api/auth/verify` † | Anyone with the token | Marks the email verified | 20 per 10 min, shared with `/email/confirm` | 400 expired or used |
| `POST /api/auth/verify/resend` † | Account | Sends a new verification link, valid for 48 hours | 5 per 10 min | None |
| `POST /api/auth/forgot` † | Anyone | Emails a reset link valid for 30 minutes. Answers `ok` whether or not the account exists | 5 per 10 min | None |
| `GET /api/auth/reset/:token` | Anyone with the link | Returns the email the reset link is for | None | 404 expired or used |
| `POST /api/auth/reset` † | Anyone with the token | Sets a new password, ends every session, and deletes the person's API keys and the bot keys they made | 10 per 10 min | 400 expired or used |

In the JSON body, `/verify` takes `token`, `/forgot` takes `email`, and `/reset` takes `token` and the new `password`. `/verify/resend` takes no fields.

In development and test without `RESEND_API_KEY`, routes that send a link can also return it as `devLink`.

### Managing your account

| Route | Caller | Effect | Limit | Notable errors |
| --- | --- | --- | --- | --- |
| `POST /api/auth/password` † | Account, with password | Changes the password, ends other sessions, and deletes the person's API keys and the bot keys they made | 10 per 10 min | 400 wrong password |
| `POST /api/auth/email` † | Account, with password | Emails a confirmation link to the new address (24 hours) and a notice to the current one | 5 per 10 min | 400 same email; 409 already in use |
| `POST /api/auth/email/confirm` † | Anyone with the token | Switches the email and ends the person's other sessions | 20 per 10 min, shared with `/verify` | 400 expired or used; 409 already in use |
| `POST /api/auth/account/delete` | Account; confirms identity | Deletes the caller's own account | 5 per 10 min | 400 `owner`: Owners must hand over first |
| `GET /api/auth/sessions` | Account | Lists the caller's sessions | None | None |
| `DELETE /api/auth/sessions/:id` † | Account | Ends one of the caller's other sessions and returns the list | None | 400 for the current session |
| `POST /api/auth/sessions/revoke-others` † | Account | Ends every session but this one | None | None |
| `POST /api/auth/2fa/setup` † | Account, with password | Returns a new secret, `otpauth` URL and QR code | 10 per 10 min | 400 already on |
| `POST /api/auth/2fa/enable` † | Account | Turns two-factor on with a current code and returns recovery codes | 10 per min | 400 wrong code or already on |
| `POST /api/auth/2fa/disable` † | Account | Turns two-factor off with the password or a code | 10 per 10 min | 400 neither is right; 429 `locked` |

JSON body fields:

| Route | Fields |
| --- | --- |
| `POST /api/auth/password` | `current`, `password` (the new one) |
| `POST /api/auth/email` | `email` (the new one), `password` |
| `POST /api/auth/email/confirm` | `token` |
| `POST /api/auth/account/delete` | `password`, not needed with Clerk on |
| `POST /api/auth/2fa/setup` | `password` |
| `POST /api/auth/2fa/enable` | `code` |
| `POST /api/auth/2fa/disable` | `password?`, `code?`; one of them must be right |

### Clerk webhook

`POST /api/auth/clerk/webhook` is authenticated by its signature, not a session.

- `session.ended`, `session.removed` and `session.revoked` end the app session opened from that Clerk session.
- `user.deleted` ends all the person's sessions, deletes their API keys and the bot keys they made, and unlinks the account from Clerk.
- Other valid events are ignored with a 200, so Clerk does not retry them.

## App data and live updates

Source: [server/routes/data.js](../../server/routes/data.js). For how changes are applied and broadcast, see [Sync engine](../architecture/sync-engine.md).

| Route | Caller | Effect | Limit | Notable errors |
| --- | --- | --- | --- | --- |
| `GET /api/bootstrap` | Member | Returns the app's starting data for the caller | None | None |
| `POST /api/sync` | Member | Applies a batch of up to 500 operations and returns a result for each | 600 per min per person | 409 `other_user` when `X-Sudo-User` is not the signed-in person; 401 if the session ended meanwhile |
| `PUT /api/me/state` | Member | Saves preferences, view settings and sidebar state. `prefs` are merged, ignoring `name` and `title`, which live on the member record; `views` and `collapsed` are replaced. A valid `prefs.tz` also updates the city on the member's profile and broadcasts it if it changed | None | 413 when `prefs` pass 32,000 characters or `views` 512,000 |
| `GET /api/me/export` | Member | Downloads the caller's data as JSON. An Owner also gets workspace data, with work only from projects they can open; that export is logged in Activity | None | None |
| `GET /api/events` | Member | Opens the server-sent event stream: `hello`, then live changes, with a `ping` every 25 seconds by default. It closes when the session ends | None | None |
| `GET /api/push/key` | Member | Returns the Web Push public key | None | None |
| `POST /api/push/subscriptions` | Member | Subscribes this session to Web Push (201) | None | 400 push service not allowed |
| `POST /api/push/unsubscribe` | Session | Removes a push subscription by endpoint | None | None |

JSON body fields:

| Route | Fields |
| --- | --- |
| `POST /api/sync` | `ops`: an array of operations, each with at least the strings `c` and `k` |
| `PUT /api/me/state` | `prefs?` (object), `views?` (object), `collapsed?` (boolean) |
| `POST /api/push/subscriptions` | `endpoint`, and `keys` holding `p256dh` and `auth` |
| `POST /api/push/unsubscribe` | `endpoint` |

So that a tab is not sent its own changes, it opens `GET /api/events?client=<id>` and sends the same id in the `X-Client-Id` header on `POST /api/sync` and `POST /api/files`. The live stream with that id then skips those changes.

The sync response holds `results`, plus `changes` when there are side effects to return. In development and test without `RESEND_API_KEY`, it also holds `links`, the links of any invites the batch sent.

## Workspace and people

Source: [server/routes/workspace.js](../../server/routes/workspace.js). All limits here are per person.

| Route | Caller | Effect | Limit | Notable errors |
| --- | --- | --- | --- | --- |
| `POST /api/workspace/onboarded` | Owner | Marks first-run setup as finished. Also names an unnamed workspace "My Workspace" and, if it has no time zone, copies the Owner's saved one | None | 403 not the Owner |
| `POST /api/workspace/invite-link` | Owner or Admin | Creates a reusable join link and turns off the previous one | 10 per hour | 403 other roles |
| `POST /api/members/:id/resend-invite` | Member, except Guests | Sends a new invite; the old link stops working | 50 per hour, shared with invites sent through sync | 403 Guest; 404 no such person; 400 already joined, or a bot |
| `POST /api/projects/:id/request-access` | Member | Notifies the project's lead, or the Owner if it has none. The answer does not reveal whether the project exists | 3 per hour per project | None |
| `POST /api/members/:id/reset-2fa` | Owner; confirms identity | Turns off another person's two-factor, signs them out everywhere and emails them | 10 per hour | 403 not the Owner; 404 no such person; 400 for yourself, or if it is not on |

Only `reset-2fa` reads a JSON body: `password`, the Owner's own, not needed with Clerk on.

## Files

Source: [server/routes/files.js](../../server/routes/files.js). See [Files and uploads](../workflows/files-and-uploads.md) for the full flow.

| Route | Caller | Effect |
| --- | --- | --- |
| `POST /api/files?project=&task=&name=` | Member who can edit the project | Streams the raw body to disk, records the file and attaches it to the task if one is given (201) |
| `GET /api/files/:id/:name?` | Member who can see the project | Serves the file. PNG, JPEG, GIF, WebP, PDF and plain text open inline; anything else, or any request with `?download`, is an attachment |

Upload errors:

- **400:** no name or body, a body longer than its `Content-Length`, or an interrupted upload.
- **401:** not signed in, or the session ended during the upload.
- **403:** no access to the project, or no edit rights (checked again once the bytes arrive).
- **404:** the task is gone or belongs to another project, or the project was deleted during the upload.
- **413:** over the per-file limit (`MAX_UPLOAD_MB`, default 250).
- **429:** over `UPLOADS_PER_HOUR` per person (default 60).
- **507:** the workspace quota or the disk's free-space reserve is used up.

A download gives 404 both when the file is missing and when the caller cannot see its project.

## API keys: `/api/keys`

Source: [server/routes/keys.js](../../server/routes/keys.js). These manage the caller's own personal keys.

| Route | Caller | Effect | Limit | Notable errors |
| --- | --- | --- | --- | --- |
| `GET /api/keys` | Member | Lists the caller's keys | None | None |
| `POST /api/keys` | Member; confirms identity | Creates a `read` or `write` key that lasts 30, 90 or 365 days, or never expires (201) | 20 per hour per person, shared with bot creation and bot keys | 400 at 25 keys |
| `DELETE /api/keys/:id` | Member | Revokes a key and returns the rest | None | 404 no such key |

`POST /api/keys` takes a JSON body with `name` (up to 60 characters), `scope` (`read` or `write`), `expiresInDays` (30, 90, 365, or `null` for never; it must be sent) and `password` (not needed with Clerk on).

## Bots: `/api/bots`

Source: [server/routes/bots.js](../../server/routes/bots.js). Every route needs a Member session whose role is Owner or Admin, otherwise 403. A request with a bearer key is refused with 403, even alongside a session.

| Route | Effect | Limit | Notable errors |
| --- | --- | --- | --- |
| `GET /api/bots` | Lists bots | None | None |
| `POST /api/bots` | Creates a bot (201). With `key`, also makes its first key in the same transaction and confirms identity | 20 per hour per person, shared with key creation | 400 at 50 bots, or unknown project |
| `PATCH /api/bots/:id` | Changes name, role or projects | None | 404 no such bot; 400 unknown project |
| `DELETE /api/bots/:id` | Removes the bot and its keys | None | 404 no such bot |
| `POST /api/bots/:id/keys` | Creates a key for the bot; confirms identity (201) | Same shared 20 per hour | 404 no such bot; 400 at 25 keys |
| `DELETE /api/bots/:id/keys/:keyId` | Revokes one of the bot's keys | None | 404 no such bot or key |

JSON body fields:

| Route | Fields |
| --- | --- |
| `POST /api/bots` | `name` (up to 80 characters), `role?` (`Member`, the default, or `Guest`), `projects?` (project ids), `key?` (an object of key fields), `password?` (needed with `key` unless Clerk is on) |
| `PATCH /api/bots/:id` | `name?`, `role?`, `projects?` |
| `POST /api/bots/:id/keys` | The key fields, plus `password` (not needed with Clerk on) |

The key fields are `name`, `scope` and `expiresInDays`, as for [personal keys](#api-keys-apikeys), and `actsForPeople?` (default false). Only an Owner can create a key with `actsForPeople`; an Admin gets 403.

## MCP, docs and health

| Route | Caller | Effect | Notable errors |
| --- | --- | --- | --- |
| `POST /api/mcp` | API key, as a bearer token | Handles MCP messages; tools call `/api/v1` in-process with the same key | 401 missing or bad key; 400 with `Sudo-Acting-For`; 403 foreign `Origin`; 429 |
| `GET /api/docs` | Anyone | HTML reference for the v1 API with a "try it" console | None |
| `GET /api/docs/try.js` | Anyone | The console's script | None |
| `GET /api/health` | Anyone | Returns `{ ok: true }` after a database query succeeds | 503 `Database unavailable.` |

`/api/mcp` is registered for all methods. With a valid key, `DELETE` answers 204 and `GET` and other methods answer 405. Its limit is `API_RATE_LIMIT` messages a minute per person (default 120), and each message in a batch counts. See [MCP server](mcp-server.md).

## Outside `/api`

`GET /.well-known/assetlinks.json` is served from the site root for the Android app. It gives 404 unless both `ANDROID_PACKAGE_NAME` and `ANDROID_CERT_FINGERPRINTS` are set. Every other `/.well-known` path is a 404.
