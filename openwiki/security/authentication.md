---
type: Security Concept
title: Authentication and security
description: How people sign in with a password or Clerk, how sessions, two-factor, emailed tokens, API keys and trusted devices work, and which rate limits, CSRF checks and security headers protect the API.
tags: [security, authentication, sessions, two-factor, clerk, csrf, rate-limiting, csp]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:55:35.377Z
sources:
  - id: openwiki-source-7501e61db97f4591cd581692
    resource: repo://docs/security.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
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
  - id: openwiki-source-e7c141bbbff96d0002fc9c49
    resource: repo://server/lib/crypto.js
  - id: openwiki-source-8d25561050a432fd3c073fc9
    resource: repo://server/lib/rate-limit.js
  - id: openwiki-source-54eab202f4658431815db35b
    resource: repo://server/lib/rich-text.js
  - id: openwiki-source-74a91ec80c8d34f97e27a2d5
    resource: repo://server/routes/auth.js
  - id: openwiki-source-9e8595cfb7339a2578ed1856
    resource: repo://server/routes/files.js
  - id: openwiki-source-ca4e3f6076f9407560be2334
    resource: repo://server/routes/keys.js
  - id: openwiki-source-3e78d85b6b4bc30ab3939943
    resource: repo://server/routes/workspace.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
  - id: openwiki-source-7c35868707646d63c5f60e4b
    resource: repo://src/actions/clerk.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:51:55.480Z" }
---

# Authentication and security

The server has two sign-in modes: its own passwords (with optional TOTP), or Clerk. Both end in the same place, an opaque app session held in a cookie, so everything downstream of a session works the same way.

The main code is [server/auth.js](../../server/auth.js) (sessions, devices, CSRF), [server/routes/auth.js](../../server/routes/auth.js) (endpoints under `/api/auth`), [server/lib/clerk.js](../../server/lib/clerk.js) (Clerk verification) and [server/app.js](../../server/app.js) (middleware and headers).

## Sessions

A session is a random token in the `ss_sid` cookie, which is `HttpOnly` and `SameSite=Lax`, and `Secure` by default in production. The database stores only the token's SHA-256. A remembered session lasts 30 days, any other one day. An unremembered cookie has no `maxAge`, so it also ends with the browser ([server/auth.js](../../server/auth.js#L9-L43)).

`requireAuth` has three levels ([server/auth.js](../../server/auth.js#L138-L161)):

| Level | Requires |
| --- | --- |
| `session` | Any session, even one waiting for a two-factor code |
| `account` | Two-factor complete |
| `member` (default) | Also a verified email, when verification is required |

`requireAuth` refuses a request with no valid session before reading its body. The body cap runs earlier, though: it answers an oversized request with 413 first, and reads a body sent without a `Content-Length` up to the cap. For non-streaming writes, the session is read again once the body has arrived. Writes can also call `currentAuth` inside their transaction to re-read the credential, user and role, so access removed mid-request does not survive ([server/auth.js](../../server/auth.js#L99-L135)).

## Creating accounts

The first account creates the workspace and becomes its Owner. If a setup token is in force, that sign-up must present it. In production without `SETUP_TOKEN`, and with no workspace yet, the server generates a token for that run and logs a `#setup/` link ([server/app.js](../../server/app.js#L74-L80)). Clerk sign-in applies the same check.

After that, joining needs an invite, a join link or `ALLOW_OPEN_SIGNUP`. An invited address and its role can be claimed only by someone who proved they own the address: through the invite link, or because Clerk verified it. Join links and open sign-up always make a Member ([server/routes/auth.js](../../server/routes/auth.js#L149-L171)). Invite-only refusals give one generic answer, so sign-up does not reveal who is in the workspace.

## Password sign-in

Passwords need at least 10 characters including a number or symbol, and are hashed with salted scrypt ([server/lib/crypto.js](../../server/lib/crypto.js#L5-L29)). An unknown email still costs a password check, so timing does not reveal whether the account exists.

Each attempt is counted before the password is checked and refunded if it was right, so parallel guesses cannot outrun the limit. The session is created only if the stored password is still the one just checked ([server/routes/auth.js](../../server/routes/auth.js#L409-L441)).

A reset ends every session, forgets every trusted device, cancels pending email changes and deletes the person's API keys and the bot keys they made. It also marks the email verified if it wasn't already, because following the emailed link proves the address. A password change makes the same removals but keeps the current session and trusts the current browser again ([server/routes/auth.js](../../server/routes/auth.js#L658-L725)).

### Trusted devices

A browser that completes password sign-in, including any two-factor step, gets an `ss_dev` cookie: random, `HttpOnly`, valid for 365 days, scoped to `/api/auth` and stored hashed ([server/auth.js](../../server/auth.js#L45-L71)). Its failures count against its own budget rather than the email's, so strangers cannot lock the owner out. Once that budget is spent, it falls back to the email's budget. Signing out keeps the cookie.

## Two-factor authentication

Codes are standard TOTP: SHA-1, 6 digits, 30-second steps, accepting one step either side. Each step works once. Enabling two-factor also issues 8 single-use recovery codes, stored hashed. Both kinds are consumed with conditional updates, so concurrent requests cannot share one ([server/routes/auth.js](../../server/routes/auth.js#L95-L110)).

- Setup needs the current password. Turning it off needs the password, a current code or a recovery code.
- 5 wrong codes end the session that is waiting for one.
- 10 wrong codes within 15 minutes pause two-factor sign-in for the account for 15 minutes. This lock is in the database, so it survives a restart. During password sign-in the person is also emailed.
- The Owner can turn off someone else's two-factor after confirming their own identity. That person is emailed and signed out everywhere ([server/routes/workspace.js](../../server/routes/workspace.js#L114-L147)).

### Sealing with SECRET_KEY

With `SECRET_KEY` set, TOTP secrets are stored encrypted with AES-256-GCM, under a key derived by SHA-256 from `SECRET_KEY` ([server/lib/crypto.js](../../server/lib/crypto.js#L98-L126)). The server refuses to start if the value is shorter than 32 bytes. At startup it seals any secret still in plaintext. If sealed secrets exist but the key is missing, it logs an error and authenticator codes fail until the key is restored ([server/app.js](../../server/app.js#L82-L87)). Without the setting, secrets stay in plaintext.

## Emailed and shared links

Tokens are random and stored hashed. Lifetimes come from one table ([server/routes/auth.js](../../server/routes/auth.js#L49)):

| Link | Lifetime |
| --- | --- |
| Password reset | 30 minutes |
| Email change | 24 hours |
| Email verification | 48 hours |
| Invite | 14 days |
| Join | 30 days |

A new verify, reset or email-change link retires the older unused ones. Join links are reusable, and stop working when their maker is no longer an Owner or Admin.

A pending email change is also cancelled whenever the account is secured again, so a stolen session cannot request one and confirm it later. That happens on a password reset or change, on revoking another session, on turning two-factor on or off (including an Owner's reset), and when the linked Clerk user is deleted ([server/routes/auth.js](../../server/routes/auth.js#L118-L122), [server/routes/workspace.js](../../server/routes/workspace.js#L133-L136)).

## Clerk sign-in

The browser learns that Clerk is on from `GET /api/auth/session`, which returns the publishable key. It loads Clerk only then, and exchanges Clerk's session token for an app session ([src/actions/clerk.js](../../src/actions/clerk.js)). Clerk's screens replace the app's own sign-in and sign-up forms ([src/core/clerk.js](../../src/core/clerk.js#L26-L39)).

```mermaid
sequenceDiagram
    participant B as Browser
    participant K as Clerk
    participant A as App server
    participant D as Database
    B->>A: GET /api/auth/session
    A-->>B: Clerk publishable key
    B->>K: Sign in or sign up
    K-->>B: Active Clerk session
    B->>K: Request session token
    K-->>B: Session token
    B->>A: POST /api/auth/clerk with token
    A->>A: Verify signature, origin and token type
    A->>D: Find user linked to this Clerk user
    opt Not linked yet
        A->>K: Look up verified primary email
        K-->>A: Email and name
        A->>D: Link existing account or admit new member
    end
    A->>D: Create session with Clerk session id
    A-->>B: ss_sid cookie and session state
```

*Exchanging a Clerk session token for the app's own session.*

The token must be signed by this Clerk instance, made for an authorized origin, be a session token rather than a JWT-template token, and belong to a session that is not pending ([server/lib/clerk.js](../../server/lib/clerk.js#L39-L56)).

Linking an existing account by email has these safeguards ([server/routes/auth.js](../../server/routes/auth.js#L443-L541)):

- Clerk must have verified the address.
- If the account has the app's own two-factor on and a verified email, one of its codes is needed once. After linking, Clerk handles the second factor.
- If nobody had verified the address in the app, the old password, two-factor, API keys and sessions are removed before handover.
- An account already linked to a different Clerk user is refused with `409`.

### What turning Clerk on changes

- **Password sessions end.** At startup the server deletes every session not opened from Clerk. API keys keep working ([server/app.js](../../server/app.js#L89-L96)).
- **The app's credential endpoints answer `410`.** This covers sign-up, login, reset, verification, password and email changes, two-factor, and revoking sessions. Reading the session, listing sessions and signing out remain.
- **Password prompts become re-verification.** Sensitive actions need a `Clerk-Token` header for the same linked person, with a first-factor check in the last 10 minutes. Otherwise they answer `403` with code `reverify` ([server/routes/auth.js](../../server/routes/auth.js#L196-L249)).

### Webhooks

`POST /api/auth/clerk/webhook` is exempt from the CSRF header and is checked by its signature instead. Unsigned, wrongly signed and stale requests get `400` and change nothing. When Clerk ends, removes or revokes a session, only the app session opened from it ends. When a Clerk user is deleted, all their sessions end, their API keys and the bot keys they made are deleted, and the account is unlinked ([server/routes/auth.js](../../server/routes/auth.js#L543-L573)).

Because the app's own session revoking is off, the webhook is what ends an app session when its Clerk session ends. Outside development and tests, the server therefore refuses to start with Clerk on and no `CLERK_WEBHOOK_SIGNING_SECRET` ([server/config.js](../../server/config.js#L40-L56)).

## Personal API keys

API keys are bearer credentials for `/api/v1` and `/api/mcp`. A key is shown once and only its SHA-256 is stored. Creating one needs a signed-in session plus the current password, or Clerk re-verification. A key has a `read` or `write` scope and an optional expiry of 30, 90 or 365 days, and each person can hold 25 ([server/routes/keys.js](../../server/routes/keys.js#L17-L49), [server/api/keys.js](../../server/api/keys.js#L12-L63)). See [REST API v1](../api/rest-v1.md) for how requests use them.

## Rate limits

The limiter is a fixed window held in memory, so counts reset on restart and are not shared between processes ([server/lib/rate-limit.js](../../server/lib/rate-limit.js#L22-L76)). Per-IP limits group IPv6 clients by /64. The main authentication limits are:

| Action | Limit | Counted per |
| --- | --- | --- |
| Password sign-in | 10 per minute | IP |
| Clerk exchange | 30 per minute | IP |
| Two-factor code | 10 per minute | IP |
| Sign-up | 10 per 10 minutes | IP |
| Reset request | 5 per 10 minutes | IP |
| Failed sign-ins | 10 per 15 minutes | Email, or trusted device |
| Wrong password while signed in | 10 per 15 minutes | Person |

A wrong password while signed in also counts towards the email's sign-in budget, so a stolen session cannot be used to guess faster ([server/routes/auth.js](../../server/routes/auth.js#L177-L195)).

### Trusted proxies

The client address is the socket's unless `TRUST_PROXY` gives a number of hops. The server then takes the `X-Forwarded-For` entry that many places from the right, because entries further left are written by the client ([server/app.js](../../server/app.js#L32-L43)). In production, seeing that header without `TRUST_PROXY` logs one warning, because every client would share the proxy's budget ([server/app.js](../../server/app.js#L98-L111)).

## Request protection

- **CSRF:** every method except `GET` and `HEAD` needs `X-Requested-With: sudo-sapient`. `/api/v1`, `/api/mcp` and the Clerk webhook are exempt because they do not use the session cookie ([server/app.js](../../server/app.js#L165-L168)).
- **Body size:** 64 KB under `/api/auth/`, 10 MB for `/api/sync` and 1 MB elsewhere. File uploads have their own limit ([server/app.js](../../server/app.js#L147-L164)).
- **Caching:** every `/api` response is `Cache-Control: no-store`. Signing out also sends `Clear-Site-Data: "cache"`.
- **Logging:** production logs method, path, status and time, with reset, invite and join tokens removed from paths ([server/app.js](../../server/app.js#L112-L120)).

### Content Security Policy

By default scripts load only from the app itself. Framing, plugins and `base` URLs are blocked, and forms may post only to the app. Inline styles, Google Fonts and PostHog connections are allowed. `X-Frame-Options: DENY` backs this up in older browsers ([server/app.js](../../server/app.js#L121-L145)).

With Clerk on, the policy also admits Clerk's Frontend API, Clerk avatars, Cloudflare's bot check, Clerk Protect hosts and `blob:` workers ([server/app.js](../../server/app.js#L45-L64)).

Files served from `/api/files/` get a separate `sandbox` policy. Inline PDFs from there are the exception, because Chromium will not render them sandboxed; they get a restrictive policy without `sandbox` ([server/routes/files.js](../../server/routes/files.js#L179-L186)). Every download through `/api/v1/files/{id}/content` gets the app's own policy instead.

### Rich text

Task descriptions are normally sanitised on write against the same allowlist the client renders with. They are limited to 100,000 characters and 64 levels of nesting, and links over 2,048 characters lose their `href` ([server/lib/rich-text.js](../../server/lib/rich-text.js#L10-L41)).

There is one exception to the nesting limit. A description that is nested too deeply but exactly matches one already stored on a task in the same project is saved as is, without being sanitised again. This lets older descriptions, stored before the limit existed, be copied, for example into a task's next repeat ([server/sync/rules.js](../../server/sync/rules.js#L136-L143)).

## Where docs/security.md differs

- It lists Clerk's CSP additions without the Clerk Protect hosts and `blob:` workers that the code allows.
- It says the two-factor lock emails the person, but a lock reached while linking an account through Clerk sends no email.
- Its "Emailed links" section calls all links single-use, but join links are reusable, as its own setup section says.

## Related pages

- [App routes](../api/app-routes.md)
- [REST API v1](../api/rest-v1.md)
- [Permissions](../concepts/permissions.md)
- [Identity and access tables](../database/identity-and-access-tables.md)
- [Configuration](../operations/configuration.md)
