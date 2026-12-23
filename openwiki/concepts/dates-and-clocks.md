---
type: Domain concept
title: Dates and clocks
description: The two stored shapes for start and due values, how the reader's time zone is resolved, which helpers to use, and what the date convention test enforces.
tags: [dates, time-zones, clocks, conventions, testing]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T18:58:27.469Z
sources:
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-b1c6e23d77e19ee8047e6ca6
    resource: repo://packages/cli/src/cli.js
  - id: openwiki-source-3ddd570de22ea679f2ddab40
    resource: repo://packages/cli/src/clock.js
  - id: openwiki-source-0f84bb49ab4dce90a4e4fe03
    resource: repo://packages/client/dates.js
  - id: openwiki-source-a835f2ebb986fbd4cfea388f
    resource: repo://packages/client/test/dates.test.js
  - id: openwiki-source-5cce180d9e73766916e07fa0
    resource: repo://packages/mcp/src/tools.js
  - id: openwiki-source-bc485d36d93e2fe5bafe7b75
    resource: repo://packages/slack-bot/src/clock.js
  - id: openwiki-source-102c6145fd52ab117f80c05c
    resource: repo://server/api/v1.js
  - id: openwiki-source-a057f4d39ba25df2dfd5a7ef
    resource: repo://server/lib/clock.js
  - id: openwiki-source-291b4b95ab98922fe58e8964
    resource: repo://server/migrations/001_init.sql
  - id: openwiki-source-29e787fb754567276459ad4f
    resource: repo://server/migrations/012_canonical_dates.js
  - id: openwiki-source-2132f6a45c7096a1eb0308d1
    resource: repo://server/migrations/014_workspace_time_zone.js
  - id: openwiki-source-d5d6dff18c9d5eca30134b05
    resource: repo://server/migrations/015_event_moments.js
  - id: openwiki-source-a66538eb68217c22f2ac227a
    resource: repo://server/repo.js
  - id: openwiki-source-0873e2c388b4ad9d24807ef5
    resource: repo://src/actions/session.js
  - id: openwiki-source-f2ccc0c3385935e5ebcc6ff9
    resource: repo://src/core/activity.js
  - id: openwiki-source-20d2377fdf56cb824b31f545
    resource: repo://src/core/clock.js
  - id: openwiki-source-bf172d7a97c289a1d4798620
    resource: repo://src/core/utils.js
  - id: openwiki-source-87fd13c2f4b50f391c794d10
    resource: repo://test/core/dates-convention.test.js
  - id: openwiki-source-8286939234c96d25a4fdc441
    resource: repo://test/server/reader-clock.test.js
  - id: openwiki-source-21bfa01ef434eb616c08be8a
    resource: repo://test/server/time-zones.test.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T18:58:27.469Z" }
---

# Dates and clocks

Two questions come up whenever code touches a date: what shape is the value, and whose clock is it read on? The shape rules live in [packages/client/dates.js](../../packages/client/dates.js), shared by the web app, server, CLI, MCP server and Slack bot. The clock is chosen separately, by a resolver on the server and another in the app.

## The two stored shapes

Starts, dues, milestone dates, a calendar event's `when`, and the value an activity entry set are one of exactly two strings:

| Shape | Example | Meaning |
| --- | --- | --- |
| All day | `2026-11-09` | A calendar day with no time or zone. It is the same day for every reader, and counts as the end of that day for overdue checks and ordering. |
| Timed | `2026-11-09T18:29:00.000Z` | One moment, stored in UTC as `Date#toISOString` writes it. Its day and time depend on the reader's zone. |

`checkWhen` validates API input. It keeps a real day, converts a date-time with `Z` or an offset to UTC, and refuses a date-time without a zone.

### Activity entries

An activity entry that sets a start or due keeps the value itself in `when` (`null` if it was cleared). `whenAct` in [src/core/activity.js](../../src/core/activity.js) builds those fields, and `actExtra` words `when` on each reader's clock. The entry's `extra` holds the text as the writer saw it. It is shown when an older entry has no `when`, or when `when` isn't one of the two shapes.

### Not the same as column timestamps

Database columns such as `created_at` and `updated_at` are `INTEGER` Unix milliseconds that record when a row was written. They are not start or due values and never take the all-day shape. The two can sit in one row: a task's `due` is a string inside its JSON `data`, while `updated_at` is a number in its own column. To show a millisecond moment as a day, pass it to `dayOf` with the reader's zone.

## Whose clock

The server resolver, `clockOf` in [server/lib/clock.js](../../server/lib/clock.js), uses the first valid zone in this order:

1. The person's saved zone (source `person`).
2. The workspace's zone (source `workspace`).
3. `UTC` (source `default`).

An invalid saved value counts as none. The server machine's zone is never used.

```mermaid
flowchart TD
  A["Person's saved zone valid?"] -->|yes| P["Use it, source person"]
  A -->|no| B["Workspace zone valid?"]
  B -->|yes| W["Use it, source workspace"]
  B -->|no| U["Use UTC, source default"]
```

The server's zone resolution order.

### One-request override

A client acting for someone else can send the `Sudo-Time-Zone` header. The [v1 API](../../server/api/v1.js#L41-L51) then words and reads the caller's dates on that zone, for that request only. It saves nothing, ignores invalid zones, and keeps the key owner's 12- or 24-hour format. Notifications, reminders and repeats ignore the header.

### Other surfaces

Clients take the server's answer when they can, with their own fallbacks. The app resolves the zone itself:

| Surface | Order |
| --- | --- |
| Web app, [src/core/clock.js](../../src/core/clock.js) | Person, browser, workspace, UTC |
| CLI, [packages/cli/src/clock.js](../../packages/cli/src/clock.js) | `timeZone` from `/me/preferences`; the computer's zone only if the server doesn't say or can't be asked |
| MCP server, [packages/mcp/src/tools.js](../../packages/mcp/src/tools.js) | `timeZone` from `/me/preferences`, then the saved `preferences.tz`, then the computer's zone |
| Slack bot, [packages/slack-bot/src/clock.js](../../packages/slack-bot/src/clock.js) | The tracker member's `timeZone`; only if absent, the Slack profile's zone, then the configured fallback |

The app puts the browser before the workspace, yet normally agrees with the server. When it loads a person's data and finds no valid saved zone, [src/actions/session.js](../../src/actions/session.js) saves the browser's zone as theirs and shows a message saying so. The server then finds it at step 1. A valid zone the person already saved is never replaced.

The CLI has one known gap: `sudo-cli search` prints task dues without passing a zone, so timed dues show on the computer's clock. `sudo-cli ls` passes the person's zone. The difference is in [packages/cli/src/cli.js](../../packages/cli/src/cli.js#L489-L502).

## Helpers to use

| Need | Helper |
| --- | --- |
| Validate and normalize API input | `checkWhen` |
| Test for exactly one of the two stored shapes | `isCanonical` |
| Read the day or time | `dayOf`, `timeOf` |
| Get a moment's full wall clock (year to second, plus weekday) | `zoneParts` |
| Get a moment in Unix ms | `instant` (pass `end` for the end of an all-day value) |
| Check lateness or sort | `isOverdue`, `compareDue` |
| Move by days, keeping wall-clock time | `shiftDays` |
| Move a plain `YYYY-MM-DD` by days | `addDaysToDay` |
| Turn wall-clock input into a value | `fromWallClock`, `parseWhen` |
| Read a typed time such as `4:30 pm` as `HH:MM` | `parseTime` (`''` if empty, `null` if unreadable) |
| Read back a label that names its zone | `parseZoned` (`null` if it names another clock's zone) |
| Show a value | `label` |
| Show `HH:MM` in 12- or 24-hour form | `fmtHM` |
| Name a zone at a moment, such as `GMT+5:30` | `zoneName` |
| Check or modernize a zone name | `validZone`, `modernZone` |

### What `parseWhen` accepts

`parseWhen` reads typed words in the zone it is given. It returns an all-day value without a time, a timed value with one, and `null` for anything it can't read.

| Input | Result |
| --- | --- |
| `2026-11-20`, `today`, `tomorrow` | That day |
| `friday`, `fri` | The next one, counting today |
| `next week` | The next Monday, never today |
| `+3d`, `2w` | That many days or weeks from today; the `+` is optional |
| Any of these with a time, such as `fri 5pm` or `today at 23:59` | That day at that time |
| `5pm`, a time alone | Today at that time, even if it has passed |
| A date-time with `Z` or an offset | That moment, stored in UTC |

### Rules for using them

Do not cut a day with `slice(0, 10)` or compare values as strings. On the server, get the zone from `clockOf(repo, uid)` rather than adding a `UTC` default in feature code.

In the app, use the wrappers in [src/core/utils.js](../../src/core/utils.js), such as `dayKey`, `timeOf`, `instant` and `compareDue`. They apply the selected zone for you.

### The after-midnight case

`2026-11-09T20:30:00.000Z` is 02:00 on **November 10** in `Asia/Kolkata`, but its first ten characters say November 9. The [client date tests](../../packages/client/test/dates.test.js) check that `dayOf` returns `2026-11-10` and `timeOf` returns `02:00`. The [time zone tests](../../test/server/time-zones.test.js) check the same moment through the API: activity reads "to Nov 10, 2:00 AM" when the workspace is on `Asia/Kolkata`.

[AGENTS.md](../../AGENTS.md) asks time zone changes to test a time between midnight and 05:30 in `Asia/Kolkata`, because that is still the previous day in UTC. The convention test does not run this case; it scans source for code that would get it wrong.

The [reader clock tests](../../test/server/reader-clock.test.js) cover two readers of one value: a due set for 6:30 PM in India reads 5:00 PM in Dubai. Both server suites set the machine to Pacific time, so a leak of the machine's zone would show.

## What the convention test checks

[test/core/dates-convention.test.js](../../test/core/dates-convention.test.js) scans the text of `.js` files in `server/`, `src/`, `packages/client/`, and the `src/` directories of the CLI, MCP server and Slack bot. It skips `test`, `migrations` and `node_modules` directories. It does not scan those three packages' `bin/`, `scripts/` or `evals/` directories, so check dates there by hand.

| Check | Scope or exception |
| --- | --- |
| No start, due, date or `when` cut with `.slice(0, 10)` | All scanned code |
| No start, due or `when` compared through a `'9999'` string fallback | All scanned code |
| No event `date` or `time` read as saved | App only |
| No machine time zone or `DEFAULT_TZ` | Allowed in the app and CLI clock files and `packages/mcp/src/tools.js` |
| No local day or time getters or setters, or local date formatting | Server and packages |
| No second zone validator or renamed-zone list | Allowed only in `packages/client/dates.js` |
| No UTC day cut from a moment | Exempt: `packages/client/dates.js` |
| No UTC day or time getters | Exempt: `packages/client/dates.js` and `src/core/constants.js` |
| No starts, dues or `when` compared as strings | All scanned code |
| No date formatted without `timeZone` | All scanned code |
| No moment read on the browser's clock, directly or through a held `Date` | App only; exempt: `src/core/utils.js` and `src/core/clock.js` |

The test also checks itself. The last five rows' rules run against known bad and good samples. Most exempt files must still contain the code they are exempt for. For the last row's two app files, the test checks only that they exist, so an exemption no longer needed there would go unnoticed. These are text patterns, so passing does not prove that every date is handled correctly.

## How older data was brought in line

- [Migration 012](../../server/migrations/012_canonical_dates.js) made task, subtask, project and milestone dates canonical. It read zoneless date-times as UTC and cleared values it could not read.
- [Migration 014](../../server/migrations/014_workspace_time_zone.js) gave a workspace without a zone the one most members had saved. Ties go to the earliest `updated_at`; with no valid saved zone it stays unset.
- [Migration 015](../../server/migrations/015_event_moments.js) added `when` to events, reading the old day and time on the workspace's clock, else UTC. It kept `date` and `time` for older apps.

## Related pages

- [JSON documents](../database/json-documents.md)
- [Client and CLI](../integrations/client-and-cli.md)
- [Slack bot](../integrations/slack-bot.md)
- [Notifications and jobs](../workflows/notifications-and-jobs.md)
- [Task lifecycle](../workflows/task-lifecycle.md)
- [Testing](../testing/testing.md)
