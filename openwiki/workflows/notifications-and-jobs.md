---
type: Workflow
title: Notifications and jobs
description: Who is notified of what, which preferences gate the inbox, email and Web Push, how the email outbox retries, and what the reminder, digest and housekeeping jobs do and when.
tags: [notifications, email, web-push, jobs, preferences]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:18:17.420Z
sources:
  - id: openwiki-source-d9a126c7b65e7504a3f0c163
    resource: repo://public/sw.js
  - id: openwiki-source-d849069a764ee8171c755bd7
    resource: repo://server/config.js
  - id: openwiki-source-4e8bbe724044e4f4062cbfda
    resource: repo://server/index.js
  - id: openwiki-source-2789953b782cf0772719c8fa
    resource: repo://server/jobs.js
  - id: openwiki-source-a057f4d39ba25df2dfd5a7ef
    resource: repo://server/lib/clock.js
  - id: openwiki-source-354d58e4e87d9730ecc6beff
    resource: repo://server/lib/mailer.js
  - id: openwiki-source-2a5295d74f3f6a5fc4d6ab71
    resource: repo://server/lib/push.js
  - id: openwiki-source-6b9914fd4a99b5f4c85a33c0
    resource: repo://server/migrations/006_sessions_devices.sql
  - id: openwiki-source-14084a9fb94e3ca195b9e41a
    resource: repo://server/notify.js
  - id: openwiki-source-74a91ec80c8d34f97e27a2d5
    resource: repo://server/routes/auth.js
  - id: openwiki-source-3e78d85b6b4bc30ab3939943
    resource: repo://server/routes/workspace.js
  - id: openwiki-source-ab433a66c815b63b5342d4e2
    resource: repo://server/sync/bootstrap.js
  - id: openwiki-source-1308204e2f4ddda0ab9785b0
    resource: repo://server/sync/engine.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
  - id: openwiki-source-351d60caa046c9f2c8b24d4e
    resource: repo://server/sync/task-status.js
  - id: openwiki-source-0ebb2d252946a4abc858ccdd
    resource: repo://src/core/push-prefs.js
  - id: openwiki-source-6e7a148490a46cc746a1aff1
    resource: repo://src/pages/settings.js
  - id: openwiki-source-3a3679d62e5e93c4ca3ea787
    resource: repo://test/server/notify.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T18:58:27.469Z" }
---

# Notifications and jobs

Every notification goes through `notify()` in [server/notify.js](../../server/notify.js). It decides whether the recipient gets an inbox record, then whether that record is also pushed and emailed. Sync rules, access requests and the reminder job call it. The daily digest and account emails use the outbox directly.

## How one notification flows

```mermaid
flowchart TD
  A["Sync rule, access request or reminder job"] --> B["notify()"]
  B --> C{"Active human, not the actor, can see the project, in-app preference on?"}
  C -- no --> D["Nothing on any channel"]
  C -- yes --> E["Inbox record saved"]
  E --> F{"Email preference on?"}
  F -- yes --> G["Row queued in outbox"]
  E --> H{"Push preference on?"}
  H -- yes --> I["Push attached to the change"]
  G --> J["mailer.drain()"]
  I --> K["engine.publish() after commit"]
  E --> K
  K --> L["Live update to open apps and Web Push to subscribed browsers"]
```

*From event to inbox, email and push. The in-app check comes first and blocks every channel.*

`notify()` sends nothing when:

- the recipient is the person who acted;
- the recipient is not an active member, or is a bot;
- the in-app preference for the event is off;
- the recipient cannot see the project. Access requests are exempt from this check.

The inbox record and outbox row are written in the caller's transaction. Delivery starts after commit, so a rejected sync operation leaves neither behind and sends no push. See [Sync engine](../architecture/sync-engine.md).

## Events, recipients and preferences

Defaults come from `DEFAULT_NOTIF_PREFS`; saved values are laid over them. "Always" means no preference controls that channel, and "Never" means the channel is not used.

| Event | Recipient | In-app (default) | Email (default) | Push (default) |
| --- | --- | --- | --- | --- |
| `@Name` in a new comment | The named member | `mention_all` (on) | `email_mention` (on) | `push_mention` (on) |
| `@Team` in a new comment | Members of that team | `mention_team` (on) | `email_mention` (on) | `push_mention` (on) |
| `@workspace` or `@everyone` in a new comment | All active members | `mention_ws` (**off**) | `email_mention` (on) | `push_mention` (on) |
| Task created with, or changed to, an assignee | The assignee | `assign_self` (on) | `email_assign` (on) | `push_assign` (on) |
| New comment | The assignee, unless the comment's mentions already reach them | Always | `email_comment` (**off**) | `push_comment` (on) |
| Status change, without an assignee change | The assignee | `assign_status` (on) | Never | Never |
| Task due tomorrow | The assignee | `push_due` (on) | Never | `push_due` (on) |
| Task overdue | The assignee | `assign_over` (on) | Never | `push_due` (on) |
| Access request | The project lead, or an Owner if there is no lead | Always | Never | On while any push kind is on |
| Daily digest | Each member who opted in | Not an inbox event | `email_digest` (**off**) | Never |

Consequences worth knowing:

- **The in-app preference is a master switch.** With `assign_self` off, no assignment email or push is sent, whatever `email_assign` and `push_assign` say.
- **`push_due` also controls the inbox.** Turning off due reminders under Push removes the "due tomorrow" inbox record. Overdue records remain, without push.
- **One mention per comment.** A person matched by name, team and workspace gets one notification, with that order of precedence. If its preference is off, they do not fall back to the assignee's comment notification.
- **Names match as plain text.** A member or team is mentioned wherever the comment contains `@` followed by their exact name, including case, even as the start of a longer name: `@Anna` also notifies a member named Ann, while `@anna` matches neither. Only `@workspace` and `@everyone` ignore case and must end at a word boundary.
- **Repeating tasks assign again.** Finishing one creates the next occurrence as a new task, so its assignee gets an assignment notification unless they finished it themselves.
- **Undo is silent.** Restoring a deleted task or comment notifies nobody again.
- **Editing a comment does not notify** people newly mentioned in it.

Two labels in [Settings](../../src/pages/settings.js) promise more than these rules do. The email Comments row says "On tasks you created or are assigned", but only the assignee is notified. The mentions row names "comments and descriptions", but the task rules do not notify for mentions in descriptions.

## Inbox

The [inbox](../../src/pages/inbox.js) filters by `mention`, `assign`, `comment` and `update`, and can show unread only. Status changes, reminders and access requests are all `update`. Clients may change only a notification's `read` state; they cannot create or delete one.

The app loads up to 500 of the newest visible notifications. Records about a project the person can no longer see are hidden in the app and the public API, and return if access does. Access requests stay visible because an Owner may receive one for a private project they cannot open.

## Email outbox

[server/lib/mailer.js](../../server/lib/mailer.js) stores each message in `outbox`, then `drain()` delivers it. Draining happens after sync commits, after the jobs, after account and invite requests that send mail, and every minute.

| Rule | Value |
| --- | --- |
| Messages per drain | 50, oldest first |
| Overlapping drains | Skipped while one is running in the process |
| Request timeout | 15 seconds |
| Attempts | 5 (`MAX_ATTEMPTS`) |
| Retried | 429, 5xx, timeouts and network errors |
| Given up at once | Other 4xx, such as an unverified sender domain |

There is no backoff: a failed message is tried again at the next drain. Each message keeps the same Resend idempotency key across retries. Once a message is sent or abandoned, its link and bodies are erased, because they can hold live sign-in, reset or invite tokens. Development and test without a provider are the exception. Addresses ending in `@bot.invalid` are never queued.

Invites and account emails (verification, password reset, email changes and two-factor alerts) are queued directly, so notification preferences do not affect them.

### When no email provider is configured

Without `RESEND_API_KEY`, nothing is sent. The row is still **marked as sent**, so adding a key later does not deliver earlier messages.

| Environment | What happens |
| --- | --- |
| Production | Logs recipient and subject, and erases the link and bodies. `LOG_EMAIL_LINKS=true` also logs the link. Startup warns that verification, reset and invite emails are lost. |
| Development | Logs the link, keeps the message in `outbox`, and enables links in API responses for local flows. |
| Test | Logs nothing, but keeps the message and enables those links. |

Inbox records and Web Push do not depend on the email provider. See [Configuration](../operations/configuration.md).

## Web Push

Push works without setup: [server/lib/push.js](../../server/lib/push.js) uses `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` when both are set, and otherwise generates a pair once and stores it in `server_keys`.

Two separate things must be true for a device to receive push:

1. **The account wants it.** The four `push_*` preferences apply to all devices. With all four off, nothing is pushed, including access requests.
2. **The browser is subscribed.** It needs permission and a subscription accepted by the server. Settings shows this state, and the inbox offers a dismissible prompt.

Each push goes to all of the person's subscribed browsers, even if the app is open, with a 24-hour time to live. A subscription belongs to the session that made it, so ending the session removes it. Endpoints must use HTTPS and belong to the Google, Mozilla, Apple or Windows push services.

A 404 or 410 reply deletes the subscription. Other errors are logged and the subscription is kept, but that push is **not retried**. If the browser replaces its subscription, the [service worker](../../public/sw.js) registers the new one with the server. Browser support and the installed app are covered in [PWA and Android](../architecture/pwa-and-android.md).

## Scheduled jobs

[server/index.js](../../server/index.js) runs these on timers inside the server process.

| Work | Interval | At startup |
| --- | --- | --- |
| Housekeeping, then an outbox drain | 1 minute | Housekeeping runs immediately |
| Reminders, then digests | 5 minutes | First run after 5 minutes |
| Backup check, if `BACKUP_DIR` is set | 1 hour, for one backup a day | Runs immediately |

Reminder and digest failures are caught separately, so one does not stop the other.

### Reminders

`runReminders` considers assigned tasks that have a due date and are neither done nor archived. It uses the assignee's time zone, then the workspace's, then UTC. See [Dates and clocks](../concepts/dates-and-clocks.md).

- **Due tomorrow:** the due date falls on the assignee's next calendar day.
- **Overdue:** the due time has passed or, for an all-day date, the day has ended.

The `reminders` table allows each kind once per task, due value and assignee. Changing the due date or assigning someone new can therefore trigger another reminder; returning the task to an earlier assignee with the same due date does not. The reminder is recorded before preferences are checked, so one suppressed by a preference is not sent later if it is turned back on.

### Daily digest

`runDigests` emails active, non-bot members who have an account and have turned on `email_digest`.

- It is sent Monday to Friday, on the first run at or after 08:00 local time, at most once per local day.
- It covers notifications created since the last digest that are still unread. Monday's therefore includes the weekend.
- The first digest looks back one day. Later ones look back at most seven.
- It lists the newest 15 and counts the rest.
- With nothing unread, no email is sent, but the day still counts as done.
- Tasks the person can no longer see are described without identifying details, and deleted tasks are not named.

### Housekeeping and retention

| Data | Removed when |
| --- | --- |
| Sessions and devices | They expire |
| Read notifications | 180 days after creation |
| Unread notifications | Not removed by age |
| Auth tokens | 7 days after expiry |
| Sent email | 30 days after sending |
| Abandoned email | 30 days after creation |
| API idempotency records | After 1 day |
| Deleted records kept for Undo | After 10 minutes |
| Reminder records | The task is done or gone |

Because reminder records are removed when a task is done, reopening it can produce a new reminder for the same due date. For the wider picture see [Data lifecycle](../database/data-lifecycle.md) and [Personal and system tables](../database/personal-and-system-tables.md).

## Changing this safely

- For a new event, choose a `reason` and add it to `GATE`, `EMAIL` and `PUSH` as needed. A reason missing from `GATE` always reaches the inbox; one missing from the other maps never uses that channel.
- Call `notify()` in the transaction that makes the change, then publish `ctx.changes` after commit. Without publishing, the record is saved but neither live updates nor push go out.
- Jobs accept `now`, so tests can run them at any moment. See [notify.test.js](../../test/server/notify.test.js), [push.test.js](../../test/server/push.test.js) and [mailer.test.js](../../test/server/mailer.test.js).
