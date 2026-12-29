---
type: Database reference
title: Identity and access tables
description: Column-level reference for the users, sessions, auth_tokens, devices, api_keys and api_idempotency tables, including keys, indexes, hashed and sealed values, and the code that writes and reads them.
tags: [database, schema, authentication, sessions, api-keys]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-65a8f6cf15117fed90a2b18c
    resource: repo://server/api/bots.js
  - id: openwiki-source-dcfe835b868188e15d4221a5
    resource: repo://server/api/keys.js
  - id: openwiki-source-e78a4304df06eb3dd0fc5c46
    resource: repo://server/api/middleware.js
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
  - id: openwiki-source-af0a28d68220442f3202d3c1
    resource: repo://server/app.js
  - id: openwiki-source-8454591f0a4c706623f57e29
    resource: repo://server/auth.js
  - id: openwiki-source-58298d3fd8d5b69cd6ec1892
    resource: repo://server/db.js
  - id: openwiki-source-4e8bbe724044e4f4062cbfda
    resource: repo://server/index.js
  - id: openwiki-source-2789953b782cf0772719c8fa
    resource: repo://server/jobs.js
  - id: openwiki-source-e7c141bbbff96d0002fc9c49
    resource: repo://server/lib/crypto.js
  - id: openwiki-source-291b4b95ab98922fe58e8964
    resource: repo://server/migrations/001_init.sql
  - id: openwiki-source-e4cead04ad1b0ab03e3e4377
    resource: repo://server/migrations/005_hardening.sql
  - id: openwiki-source-6b9914fd4a99b5f4c85a33c0
    resource: repo://server/migrations/006_sessions_devices.sql
  - id: openwiki-source-4cd9ec5dc14667d473ec117b
    resource: repo://server/migrations/008_api_keys.sql
  - id: openwiki-source-ee5e309faee7eb50a2f98424
    resource: repo://server/migrations/009_bots.sql
  - id: openwiki-source-7c1e04b844418eb4f6b02580
    resource: repo://server/migrations/018_clerk_identity.sql
  - id: openwiki-source-cdbb5472e730f5d0deea27e4
    resource: repo://server/migrations/019_bot_keys_follow_admin.sql
  - id: openwiki-source-cd16d273431abbdbb1682d89
    resource: repo://server/migrations/023_bot_keys_act_for_people.sql
  - id: openwiki-source-74a91ec80c8d34f97e27a2d5
    resource: repo://server/routes/auth.js
  - id: openwiki-source-6933b67645066495895b25fe
    resource: repo://server/routes/bots.js
  - id: openwiki-source-ca4e3f6076f9407560be2334
    resource: repo://server/routes/keys.js
  - id: openwiki-source-3e78d85b6b4bc30ab3939943
    resource: repo://server/routes/workspace.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:18:17.420Z" }
---

# Identity and access tables

These six tables hold accounts and the credentials that act for them. This page describes the final schema after every migration in `server/migrations/`. For sign-in flows see [Authentication](../security/authentication.md); for what a role allows see [Permissions](../concepts/permissions.md).

Conventions used below:

- Timestamps are integer milliseconds. The one time-like exception is `users.totp_last_step`.
- "Not declared" under Null means a `TEXT PRIMARY KEY` without `NOT NULL`. SQLite does not itself reject nulls there, but the application always supplies a value.
- Collation is SQLite's default (`BINARY`) unless `NOCASE` is shown.
- Flags are plain `INTEGER` columns holding 0 or 1, with no CHECK.

## Relationships

```mermaid
erDiagram
  users ||--o{ sessions : "user_id, cascade"
  users ||--o{ devices : "user_id, cascade"
  users ||--o{ api_keys : "user_id, cascade"
  users |o--o{ api_keys : "created_by, set null"
  api_keys ||--o{ api_idempotency : "key_id, cascade"
  users |o..o{ auth_tokens : "user_id, no foreign key"
  members ||..o| users : "same id, no foreign key"
```

Solid lines are declared foreign keys; dashed lines are references kept consistent by application code.

[`openDb`](../../server/db.js#L15-L22) turns `foreign_keys` on, so cascades run in normal operation. They are off while a migration runs, and each migration must pass `foreign_key_check` before it commits. See [Migrations](migrations.md).

## Hashed and sealed values

| Value | Stored as |
| --- | --- |
| `users.password_hash` | Salted scrypt, with its parameters in the string |
| `users.totp_secret` | Sealed with AES-256-GCM (`enc:v1:` prefix) when `SECRET_KEY` is set, otherwise plaintext |
| `users.recovery_codes` | JSON array of SHA-256 hashes |
| `token_hash` in `sessions`, `auth_tokens`, `devices`, `api_keys` | SHA-256 of a random token |
| `api_idempotency.fingerprint` | SHA-256 of the request |

At startup, [`server/app.js`](../../server/app.js#L82-L87) seals any plaintext TOTP secrets if `SECRET_KEY` is set. If secrets are sealed but the key is missing, it logs an error and authenticator codes fail until the key is restored.

Everything else is readable in the database, including emails, session IP addresses and user agents, the API key `prefix`, and saved response bodies in `api_idempotency.body`. The primitives are in [`server/lib/crypto.js`](../../server/lib/crypto.js).

## users

One row per person who has joined, or per bot. Someone who is only invited has a `members` row but no `users` row.

| Column | Type | Null | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `id` | TEXT | not declared | none | Primary key; same value as `members.id` |
| `email` | TEXT | NOT NULL | none | UNIQUE, `COLLATE NOCASE`; bots get an undeliverable `bot.invalid` address |
| `password_hash` | TEXT | nullable | none | Null for bots, for accounts created through Clerk, and after Clerk sign-in takes over an account whose email was never verified |
| `email_verified_at` | INTEGER | nullable | none | When the address was proved; null for bots |
| `totp_secret` | TEXT | nullable | none | Set when setup starts, so it can exist while `totp_enabled` is 0 |
| `totp_enabled` | INTEGER | NOT NULL | `0` | Flag |
| `recovery_codes` | TEXT | NOT NULL | `'[]'` | Unused recovery codes, hashed |
| `created_at` | INTEGER | NOT NULL | none | |
| `totp_last_step` | INTEGER | nullable | none | Last accepted 30-second TOTP step number, which stops code reuse |
| `tfa_failed` | INTEGER | NOT NULL | `0` | Wrong two-factor codes in the current window |
| `tfa_failed_since` | INTEGER | nullable | none | Start of that window |
| `tfa_locked_until` | INTEGER | nullable | none | End of the two-factor pause |
| `kind` | TEXT | NOT NULL | `'person'` | `CHECK (kind IN ('person', 'bot'))` |
| `clerk_user_id` | TEXT | nullable | none | Linked Clerk user; unique when set |

| Index | Columns | WHERE |
| --- | --- | --- |
| `users_clerk` (unique) | `clerk_user_id` | `clerk_user_id IS NOT NULL` |

**Written by**

- [`server/routes/auth.js`](../../server/routes/auth.js): sign-up, Clerk sign-in and linking, verification, password and email changes, and two-factor state. Ten wrong codes within 15 minutes set `tfa_locked_until` 15 minutes ahead.
- [Clerk takeover of an unverified account](../../server/routes/auth.js#L503-L514): when Clerk sign-in matches an unlinked account whose email was never verified, it clears `password_hash`, the `totp_*` columns and `recovery_codes` before linking. The same transaction deletes the account's sessions and its own API keys (not bot keys it made), and retires its unused `reset`, `verify` and `email` tokens.
- [Owner's two-factor reset](../../server/routes/workspace.js#L116-L147) (`POST /api/members/:id/reset-2fa`): clears the person's `totp_*`, `recovery_codes` and `tfa_*` values, retires their unused `email` tokens and deletes all their sessions.
- [`createBot`](../../server/api/bots.js#L64-L72): bot rows. The routes that call it count existing bots and refuse a new one at 50; the schema has no such limit.
- [`removeMemberCascade`](../../server/sync/rules.js#L294-L321): deletes the row when a person or bot is removed.
- [`server/app.js`](../../server/app.js#L82-L87): seals TOTP secrets. The [demo seed script](../../server/scripts/seed-demo.js) also inserts accounts.

**Read by** session and key resolution ([`readSession`, `currentAuth`](../../server/auth.js#L79-L130), [`readKey`, `actingFor`](../../server/api/keys.js#L67-L106)), the auth routes, bot listing, and the email digest job. Email sign-in, password reset and Clerk lookups filter on `kind = 'person'`, so they never return a bot.

## sessions

One row per signed-in browser, including one still waiting for a two-factor code.

| Column | Type | Null | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `id` | TEXT | not declared | none | Primary key |
| `token_hash` | TEXT | NOT NULL | none | UNIQUE; hash of the `ss_sid` cookie |
| `user_id` | TEXT | NOT NULL | none | References `users(id)` ON DELETE CASCADE |
| `user_agent` | TEXT | NOT NULL | `''` | Truncated to 400 characters by the writer |
| `ip` | TEXT | NOT NULL | `''` | |
| `pending_2fa` | INTEGER | NOT NULL | `0` | Flag; 1 until the second factor is accepted |
| `created_at` | INTEGER | NOT NULL | none | |
| `last_seen_at` | INTEGER | NOT NULL | none | Refreshed at most about once a minute |
| `expires_at` | INTEGER | NOT NULL | none | 30 days after creation if remembered, otherwise 1 day; not extended by use |
| `failed_2fa` | INTEGER | NOT NULL | `0` | Wrong codes in this session; the fifth deletes it |
| `clerk_session_id` | TEXT | nullable | none | Clerk session this one was opened from |

| Index | Columns | WHERE |
| --- | --- | --- |
| `sessions_user` | `user_id` | none |
| `sessions_clerk` | `clerk_session_id` | `clerk_session_id IS NOT NULL` |

**Written by** [`createSession` and `readSession`](../../server/auth.js#L17-L98), which insert, touch and drop expired rows. The auth routes update two-factor state and delete rows on sign-out, revocation, password change or reset, email change, Clerk takeover of an unverified account, and Clerk webhooks. An Owner's two-factor reset deletes all of that person's sessions. Account removal and housekeeping also delete rows. When Clerk is configured, startup deletes every session whose `clerk_session_id` is null.

**Read by** `readSession` on each cookie request, `currentAuth` inside write transactions, `listSessions` for Settings, the live-update route in [`server/routes/data.js`](../../server/routes/data.js), and [`server/sync/bootstrap.js`](../../server/sync/bootstrap.js) for each person's latest activity.

Outside this group, `push_subscriptions.session_id` references `sessions(id)` ON DELETE CASCADE, so ending a session also removes its push subscriptions.

## auth_tokens

Tokens carried by emailed links and by the reusable workspace join link.

| Column | Type | Null | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `token_hash` | TEXT | not declared | none | Primary key |
| `kind` | TEXT | NOT NULL | none | `CHECK (kind IN ('verify', 'reset', 'invite', 'join', 'email'))` |
| `user_id` | TEXT | nullable | none | No foreign key; meaning depends on `kind` |
| `email` | TEXT | NOT NULL | none | `COLLATE NOCASE` |
| `created_at` | INTEGER | NOT NULL | none | |
| `expires_at` | INTEGER | NOT NULL | none | |
| `used_at` | INTEGER | nullable | none | Set when the token is used or retired |

| Index | Columns | WHERE |
| --- | --- | --- |
| `auth_tokens_email` | `email, kind` | none |

| Kind | Lifetime | `user_id` | `email` |
| --- | --- | --- | --- |
| `verify` | 48 hours | The account | Address to verify |
| `reset` | 30 minutes | The account | Account address |
| `invite` | 14 days | Null | Invited address |
| `join` | 30 days | Owner or Admin who made it | `*` |
| `email` | 24 hours | The account | New address |

**Written by** [`issueToken`](../../server/routes/auth.js#L59-L80), the only insert path, which refuses bots. It is called from the auth routes, [`server/routes/workspace.js`](../../server/routes/workspace.js#L17-L47) (join links and resent invites) and the `members` create rule in [`server/sync/rules.js`](../../server/sync/rules.js#L530-L557). Tokens are retired by setting `used_at`, not by deletion; housekeeping deletes them later. Besides use and replacement, unused `email` tokens are retired when the account is secured again, including by an Owner's two-factor reset, and Clerk takeover of an unverified account retires its `reset`, `verify` and `email` tokens.

**Read by** `findToken`, which requires a matching kind, no `used_at`, and an unexpired row. `findJoinToken` also requires the maker to still be an Owner or Admin. Join links are not consumed by use; they end by expiry, replacement, or the maker losing that role.

## devices

One row per account and browser remembered after a password sign-in (including any second factor) or a password change. Sign-up and Clerk sign-in do not create one. A valid device cookie gives that browser its own failed-password budget, so strangers' failures don't lock the owner out.

| Column | Type | Null | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `token_hash` | TEXT | not declared | none | Primary key; hash of the `ss_dev` cookie |
| `user_id` | TEXT | NOT NULL | none | References `users(id)` ON DELETE CASCADE |
| `created_at` | INTEGER | NOT NULL | none | |
| `last_used_at` | INTEGER | NOT NULL | none | |
| `expires_at` | INTEGER | NOT NULL | none | 365 days ahead, renewed at each completed password sign-in |

| Index | Columns | WHERE |
| --- | --- | --- |
| `devices_user` | `user_id` | none |

**Written by** [`rememberDevice` and `forgetDevices`](../../server/auth.js#L46-L71). Rows are added or renewed after a password sign-in, once any second factor passes. A password change or reset forgets all of the account's devices; a change then remembers the current browser again. Signing out keeps the row.

**Read by** `readDevice`, during password sign-in and when renewing the cookie.

## api_keys

Bearer keys for the [REST API](../api/rest-v1.md) and MCP endpoint. A key belongs to a person or a bot.

| Column | Type | Null | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `id` | TEXT | not declared | none | Primary key |
| `user_id` | TEXT | NOT NULL | none | The person or bot it belongs to; references `users(id)` ON DELETE CASCADE |
| `name` | TEXT | NOT NULL | none | |
| `prefix` | TEXT | NOT NULL | none | First 12 characters of the key, for display |
| `token_hash` | TEXT | NOT NULL | none | UNIQUE |
| `scope` | TEXT | NOT NULL | none | `CHECK (scope IN ('read', 'write'))` |
| `created_at` | INTEGER | NOT NULL | none | |
| `last_used_at` | INTEGER | nullable | none | Null until first use; refreshed at most about once a minute |
| `expires_at` | INTEGER | nullable | none | Null means it does not expire |
| `created_by` | TEXT | nullable | none | Who made it; references `users(id)` ON DELETE SET NULL |
| `acts_for_people` | INTEGER | NOT NULL | `0` | Flag; the key may use the `Sudo-Acting-For` header |

| Index | Columns | WHERE |
| --- | --- | --- |
| `api_keys_user` | `user_id` | none |

**Written by** [`createKey`, `revokeKey` and `readKey`](../../server/api/keys.js#L34-L78), called from the [personal key](../../server/routes/keys.js) and [bot key](../../server/routes/bots.js) routes and the bearer middleware. The hosted MCP route calls `readKey` itself. [`DELETE /api/v1/bots/{id}/keys/{keyId}`](../../server/api/v1-more.js#L1010-L1023) also calls `revokeKey`, and a key can revoke itself through `DELETE /api/v1/me/key`. Before inserting, the key routes count existing rows, expired ones included, and refuse more than 25 keys per person or bot; the schema has no such limit.

**Read by** `readKey` for each API request, `currentAuth` inside write transactions, and `listKeys` for Settings. The full key is returned only once, at creation.

Two behaviors go beyond what the schema shows:

- **Bot keys follow their maker.** Despite `ON DELETE SET NULL`, [`revokeBotKeysMadeBy`](../../server/sync/rules.js#L287-L291) deletes the bot keys someone made before that person's row is deleted, and also when they stop being an Owner or Admin. A password change or reset, or deletion of the linked Clerk account, removes both the person's own keys and the bot keys they made. Clerk takeover of an unverified account removes only its own keys.
- **Acting for people is rechecked.** `acts_for_people` works only while the key's maker is an active Owner. This is checked when the request arrives and again inside write transactions.

`created_by` was added without a backfill, so personal keys older than that migration can have a null value.

## api_idempotency

Saved responses to mutating API requests that sent an `Idempotency-Key`.

| Column | Type | Null | Default | Constraints and meaning |
| --- | --- | --- | --- | --- |
| `key_id` | TEXT | NOT NULL | none | References `api_keys(id)` ON DELETE CASCADE |
| `idem_key` | TEXT | NOT NULL | none | The client's header value |
| `fingerprint` | TEXT | NOT NULL | none | Hash of method, path, person acted for (if any) and body |
| `status` | INTEGER | NOT NULL | none | HTTP status to replay |
| `body` | TEXT | NOT NULL | none | Response body to replay |
| `created_at` | INTEGER | NOT NULL | none | |

The primary key is `(key_id, idem_key)`. The table has no separately created index.

**Written and read by** the [`idempotent`](../../server/api/middleware.js#L107-L150) middleware. A matching fingerprint replays the response; a different one gets a 422. The lookup does not check `created_at`, so a row counts until housekeeping deletes it. Server errors are not saved unless the write had already committed, and nothing is saved if the request revoked its own key. Requests still in progress are tracked in process memory, not in this table.

## References without a foreign key

| Reference | What keeps it consistent |
| --- | --- |
| `users.id` = `members.id` | Joining and bot creation write both rows in one transaction, and removal deletes both. Session and key resolution reject a user with no member row. |
| `auth_tokens.user_id` → `users.id` | Removal sets `used_at` on unused tokens matching the person's id or email. Email confirmation looks the user up again, and join links recheck the maker's role. |
| `auth_tokens.email` → `users.email` or `members.email` | Changing an address retires unused tokens for the old one. Reset looks the account up by email again. |
| `users.clerk_user_id`, `sessions.clerk_session_id` | These identify records in Clerk. Clerk webhooks end the matching sessions or unlink the account. |

## Expiry and cleanup

Readers reject expired sessions, tokens, devices and keys themselves, so cleanup timing does not affect access. `api_idempotency` is different: a saved reply is replayed until cleanup deletes it, even past 24 hours. [`housekeep`](../../server/jobs.js#L88-L101) runs at startup and every minute:

| Table | Rows deleted |
| --- | --- |
| `sessions`, `devices` | Past `expires_at` |
| `auth_tokens` | More than 7 days past `expires_at`, used or not |
| `api_idempotency` | Older than 24 hours |

Expired `api_keys` rows are refused but not deleted by this job. See [Data lifecycle](data-lifecycle.md) for retention elsewhere and the [Database overview](overview.md) for the other tables.

## Schema history

| Migration | Change to these tables |
| --- | --- |
| [`001_init.sql`](../../server/migrations/001_init.sql) | Creates `users`, `sessions` and `auth_tokens` |
| [`002_join_links.sql`](../../server/migrations/002_join_links.sql) | Rebuilds `auth_tokens` to allow `join` |
| [`005_hardening.sql`](../../server/migrations/005_hardening.sql) | Rebuilds `auth_tokens` to allow `email`; adds `totp_last_step` and `failed_2fa` |
| [`006_sessions_devices.sql`](../../server/migrations/006_sessions_devices.sql) | Adds the `tfa_*` columns and `devices` |
| [`008_api_keys.sql`](../../server/migrations/008_api_keys.sql) | Creates `api_keys` and `api_idempotency` |
| [`009_bots.sql`](../../server/migrations/009_bots.sql) | Adds `users.kind` and `api_keys.created_by` |
| [`018_clerk_identity.sql`](../../server/migrations/018_clerk_identity.sql) | Adds the Clerk columns and their partial indexes |
| [`019_bot_keys_follow_admin.sql`](../../server/migrations/019_bot_keys_follow_admin.sql) | Data only: deletes bot keys whose maker is gone or no longer an Owner or Admin, and those keys' `api_idempotency` rows (cascades are off during migrations) |
| [`023_bot_keys_act_for_people.sql`](../../server/migrations/023_bot_keys_act_for_people.sql) | Adds `acts_for_people` |

[`017_hot_path_indexes.sql`](../../server/migrations/017_hot_path_indexes.sql) adds no indexes to these tables.
