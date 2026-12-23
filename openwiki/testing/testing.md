---
type: testing guide
title: Testing
description: How the Vitest and Playwright suites are laid out, which helpers they use, how to run one test, and which tests a change needs. Also covers the credentialed Slack bot live tests and evals.
tags: [testing, vitest, playwright, slack-bot, development]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:51:55.480Z
sources:
  - id: openwiki-source-164e2da859b5277df81c7d94
    resource: repo://.github/workflows/ci.yml
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-089292272ab7d619f917b0df
    resource: repo://e2e/05-settings.spec.js
  - id: openwiki-source-0f3ded4cdfb96d63ee10b36d
    resource: repo://e2e/06-pwa.spec.js
  - id: openwiki-source-f61023f4ae568fa35766c5e7
    resource: repo://e2e/07-access.spec.js
  - id: openwiki-source-4fe3dd4ebb22dd5958f3606a
    resource: repo://e2e/08-xss.spec.js
  - id: openwiki-source-beed9831b9708d607558f316
    resource: repo://e2e/09-api.spec.js
  - id: openwiki-source-7a80f3e677fe497af610cee4
    resource: repo://e2e/10-bots.spec.js
  - id: openwiki-source-b53a1b3628cc5a90734a8d1e
    resource: repo://e2e/11-audit.spec.js
  - id: openwiki-source-cd5f7012c9d2f6bd834f2796
    resource: repo://e2e/12-audit-low.spec.js
  - id: openwiki-source-946a779fb493823fe3b6fd6c
    resource: repo://e2e/13-edit-conflicts.spec.js
  - id: openwiki-source-20d6cb2687f4f1ac33430908
    resource: repo://e2e/13-unsaved.spec.js
  - id: openwiki-source-9b5c303e4412a92138cbaf3a
    resource: repo://e2e/14-time-zones.spec.js
  - id: openwiki-source-b35b86de6b7f61e72a4fda6f
    resource: repo://e2e/15-reader-clock.spec.js
  - id: openwiki-source-a71dd03371f7c86ce7fcf240
    resource: repo://e2e/16-reader-days.spec.js
  - id: openwiki-source-f068f73a8fa03c4aff0a259c
    resource: repo://e2e/20-ui-plurals.spec.js
  - id: openwiki-source-21555f765f1a624f6b82a258
    resource: repo://e2e/20-ui-status-control.spec.js
  - id: openwiki-source-43b3ad3204f8a7f7c781074d
    resource: repo://e2e/helpers.js
  - id: openwiki-source-3698fa9e1fbc0510b31b7241
    resource: repo://e2e/serve.js
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-4b6964316e286cec163caaab
    resource: repo://packages/cli/test/cli.test.js
  - id: openwiki-source-56f32a1f89cbc87e9a738467
    resource: repo://packages/mcp/test/contract.test.js
  - id: openwiki-source-8f5f57c73fd2ce8493124282
    resource: repo://packages/mcp/test/values.test.js
  - id: openwiki-source-80b3c65025adc2256137dc4f
    resource: repo://packages/slack-bot/evals/gauntlet/gauntlet.js
  - id: openwiki-source-498d9c6b4c0a4de1bec85ca1
    resource: repo://packages/slack-bot/evals/gauntlet/README.md
  - id: openwiki-source-3bcc0a2b34f00f3bc60a825c
    resource: repo://packages/slack-bot/evals/gauntlet/scenarios.js
  - id: openwiki-source-838775db970f8e98c97bcd00
    resource: repo://packages/slack-bot/package.json
  - id: openwiki-source-d991609455097f583b4c192d
    resource: repo://packages/slack-bot/scripts/seed-staging.js
  - id: openwiki-source-1e259399df303ba68b809358
    resource: repo://packages/slack-bot/src/chat.js
  - id: openwiki-source-c7802183018db9a1a6efecd1
    resource: repo://packages/slack-bot/src/config.js
  - id: openwiki-source-a6c2dad8b406bb6ae7348719
    resource: repo://packages/slack-bot/test/helpers.js
  - id: openwiki-source-2cd6b3b0b04e9685fb3a3af3
    resource: repo://packages/slack-bot/test/live/scenarios.live.js
  - id: openwiki-source-0f11768fcd73ea13d475086c
    resource: repo://packages/slack-bot/test/live/staging.live.js
  - id: openwiki-source-b3d16734797031ed685ef9d8
    resource: repo://packages/slack-bot/test/parity.test.js
  - id: openwiki-source-037f61a77c8c9f1ce886e8d4
    resource: repo://packages/slack-bot/vitest.live.config.js
  - id: openwiki-source-ebee4a6bd315dc1dfbba354d
    resource: repo://playwright.config.js
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-58298d3fd8d5b69cd6ec1892
    resource: repo://server/db.js
  - id: openwiki-source-64e94a8cd210979b09a3c75a
    resource: repo://server/migrations/007_clean_user_content.js
  - id: openwiki-source-87fd13c2f4b50f391c794d10
    resource: repo://test/core/dates-convention.test.js
  - id: openwiki-source-e54c8baa9f6d4dd41d19d58f
    resource: repo://test/core/dom-stub.js
  - id: openwiki-source-3e169ec4dea247b6701b4210
    resource: repo://test/server/due-times.test.js
  - id: openwiki-source-1c5be33477ae246f5f4f990e
    resource: repo://test/server/helpers.js
  - id: openwiki-source-25313221e4e326cf1c527ace
    resource: repo://test/server/review.test.js
  - id: openwiki-source-682de18067d41d29f05b980f
    resource: repo://test/server/sync-guards.test.js
  - id: openwiki-source-21bfa01ef434eb616c08be8a
    resource: repo://test/server/time-zones.test.js
  - id: openwiki-source-1f12f4f91f4aafb3dd101d62
    resource: repo://vitest.config.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:51:55.480Z" }
---

# Testing

There are three layers:

- **Default suite (Vitest).** Runs in Node with no credentials. Server, CLI, MCP and Slack bot tests call the real app in-process on an in-memory database.
- **Browser suite (Playwright).** Drives the built client and a real server on a throwaway database.
- **Live Slack bot checks.** Call a real model, cost money and need credentials. They never run as part of `pnpm test`.

A behaviour change needs a test through the surface people use: an API call, a sync batch, a CLI command, an MCP tool call or a bot tool. A unit test of the helper alone is not enough ([AGENTS.md](../../AGENTS.md)).

## Commands

Run these from the repository root.

| Goal | Command |
| --- | --- |
| Default suite | `pnpm test` |
| Watch mode | `pnpm test:watch` |
| One file | `pnpm exec vitest run test/server/sync.test.js` |
| One case by name | `pnpm exec vitest run packages/mcp/test/contract.test.js -t "projects: create"` |
| One package | `pnpm exec vitest run packages/cli/test` |
| Build, then browser suite | `pnpm test:e2e` |
| Browser suite on the existing `dist/` | `pnpm test:e2e:run` |
| One browser journey | `pnpm build && pnpm exec playwright test e2e/01-auth.spec.js e2e/20-ui-plurals.spec.js` |

The browser suite needs Chromium installed once: `pnpm exec playwright install chromium`.

Before pushing, run `pnpm lint`, `pnpm typecheck` and `pnpm test`. CI also runs `pnpm format:check`, a build, and the browser suite against that build; see [CI and releases](../operations/ci-and-releases.md).

## Which tests a change needs

Run the listed files while working, then the full default suite. A field change usually touches several rows, because the same data is read and written on [every surface](../../AGENTS.md#one-feature-every-surface).

| Change | Run and extend |
| --- | --- |
| Sync API (`server/sync/`) | `pnpm exec vitest run test/server/sync.test.js test/server/sync-guards.test.js test/server/permissions.test.js` |
| REST API (`server/api/`) | `pnpm exec vitest run test/server/api.test.js test/server/api-parity.test.js packages/mcp/test` |
| MCP tools | `pnpm exec vitest run packages/mcp/test packages/slack-bot/test/parity.test.js` |
| CLI | `pnpm exec vitest run packages/cli/test` |
| Shared client | `pnpm exec vitest run packages`, since the CLI, MCP server and bot use it |
| Slack bot tools, cards or handlers | `pnpm exec vitest run packages/slack-bot/test`; consider the live checks for prompt or model changes |
| Dates, times or zones | `pnpm exec vitest run packages/client/test/dates.test.js test/core/dates-convention.test.js test/server/due-times.test.js test/server/time-zones.test.js test/server/reader-clock.test.js` |
| Migration | A case that starts from rows in the old shape; see [Migrations](#migrations) |
| Web app logic (`src/`) | A `test/core/` test, plus a journey if people see the change |
| Web app interface | A spec in `e2e/`, or `e2e/phone/` for touch and narrow layouts |

Three tests compare surfaces, and often fail when only one of them was updated:

- [contract.test.js](../../packages/mcp/test/contract.test.js) runs each operation through the REST API and the hosted MCP server on twin workspaces, then compares stored records, activity and notifications after every step. It ignores timestamps and matches up generated ids. Refusals must agree too, except that MCP reports some bad arguments itself as `invalid_arguments`.
- [values.test.js](../../packages/mcp/test/values.test.js) checks MCP choice lists against the enums in the app's OpenAPI document.
- [parity.test.js](../../packages/slack-bot/test/parity.test.js) requires the Slack bot to have every MCP tool.

### Date changes

Include a time between midnight and 05:30 in `Asia/Kolkata`, which is the previous day in UTC. [dates-convention.test.js](../../test/core/dates-convention.test.js) scans source text in the app, server and packages. It fails on code that reads the machine's zone, cuts a UTC day from a moment, compares dates as strings or formats without a zone.

If it flags your code, use the shared date helpers rather than extending an allowlist. New rules in its later rule sets need `bad` and `good` sample lines, which are tested themselves. See [Dates and clocks](../concepts/dates-and-clocks.md).

### Migrations

Start from rows in the old shape, using one of two patterns:

- **JavaScript migration:** import its default export and call it on an in-memory database holding only the tables it uses. See migration 012 in [due-times.test.js](../../test/server/due-times.test.js#L170-L207) and 014 in [time-zones.test.js](../../test/server/time-zones.test.js#L286-L341).
- **SQL or JavaScript migration that can run again on the current schema:** on a `setup()` database, write the old-shape rows, delete the migration's row from `schema_migrations`, then call `migrate(t.db.raw)`. See migration 021 in [sync-guards.test.js](../../test/server/sync-guards.test.js#L116-L120).

Don't copy `oldDb()` from [review.test.js](../../test/server/review.test.js#L89-L101) for a new migration. It runs every earlier file as SQL, so it fails on the JavaScript ones, starting with `007_clean_user_content.js`.

## Vitest layout and helpers

[vitest.config.js](../../vitest.config.js) collects `test/**/*.test.js` and `packages/*/test/**/*.test.js`, so a file needs the `.test.js` suffix to run. The per-test timeout is 15 seconds because password hashing is slow.

**Server.** [test/server/helpers.js](../../test/server/helpers.js) is shared by the server, CLI, MCP and Slack bot tests:

- `setup(env, deps)` builds the real app on an in-memory database, with rate limiting off. `lastLink(email)` returns the newest emailed link.
- `account(t)` signs up and verifies a person, and returns a client that keeps cookies. Its `sync(ops)` posts a sync batch.
- `apiKey(c)` and `bot(c)` create keys; `keyClient(app, token)` calls `/api/v1` with one.

```js
const t = setup();
const { c } = await account(t);
const api = keyClient(t.app, await apiKey(c));
const res = await api.get('/tasks');
```

**App modules.** Import [test/core/dom-stub.js](../../test/core/dom-stub.js) before any `src/` module that touches `document` at import time. It is a minimal stub, not a DOM; test rendering and interaction in Playwright.

**Slack bot.** [packages/slack-bot/test/helpers.js](../../packages/slack-bot/test/helpers.js) provides `tracker()` (a real in-memory tracker with people of different roles), `fakeSlack()` (records Web API calls) and `harness()` (the real handlers and agent with a scripted model). Pass one list of tool calls per model turn in `turns`.

## Playwright journeys

[playwright.config.js](../../playwright.config.js) starts [e2e/serve.js](../../e2e/serve.js), which deletes and recreates `test-results/e2e-data` on each run. The port is 8790; set `E2E_PORT` to change it. An already running server is not reused.

The journeys share one workspace and run in order with one worker, so they depend on earlier state:

- `01-auth.spec.js` creates the owner and workspace. Most later specs need it when you run them without the full suite, and some need other journeys too; check the file's header comment. Specs `06` to `12` sign in with the password `05-settings` sets, so they need that journey as well.
- Both `13-` specs, `14-time-zones`, `15-reader-clock` and `16-reader-days` can run by themselves, for example `pnpm exec playwright test e2e/14-time-zones.spec.js`. They create the workspace if there is none, and otherwise expect the `05-settings` password, so adding only `01-auth` makes them fail.
- `01-auth` and `05-settings` change the owner's password. Sign in with `ownerNow(request)` in specs that can run after either.
- The `phone` project depends on `chromium`, so selecting a phone spec normally runs the desktop journeys first. To avoid that:

```sh
pnpm exec playwright test --no-deps e2e/01-auth.spec.js e2e/phone/01-phone.spec.js
```

In [e2e/helpers.js](../../e2e/helpers.js), call `watchErrors(page)` before navigating and assert that its result is empty at the end; it catches page errors and error toasts. Use `synced(page)` to wait for local changes to reach the server, and `emailLink(address)` to read the newest emailed link.

Failures keep a trace and screenshot in `test-results/`. There are no retries.

## Live Slack bot tests and evals

Both use the real model and spend tokens. Neither posts to Slack.

| Check | Command | Needs |
| --- | --- | --- |
| Live scenarios | `pnpm --filter @sudosapient/slack-bot test:live test/live/scenarios.live.js` | Model credentials |
| Staging | `pnpm --filter @sudosapient/slack-bot test:live test/live/staging.live.js` | Model credentials, `SUDO_STAGING_URL`, `SUDO_STAGING_KEY` |
| Gauntlet eval | `node packages/slack-bot/evals/gauntlet/gauntlet.js` | Model credentials |
| Part of the gauntlet | `node packages/slack-bot/evals/gauntlet/gauntlet.js --only 5.1,6.3` | Model credentials |
| Gauntlet probes | `node packages/slack-bot/evals/gauntlet/gauntlet.js --probes` | Model credentials |

Model credentials are `LLM_PROXY_BASE_URL` and `LLM_PROXY_API_KEY`, or the overriding `SLACK_BOT_LLM_BASE_URL` and `SLACK_BOT_LLM_API_KEY`. The provider's own variables are the last resort.

- **Live scenarios** use an in-memory tracker and check what was stored, not the reply's wording. They match `*.live.js` through [vitest.live.config.js](../../packages/slack-bot/vitest.live.config.js), which is why the default suite skips them.
- **Staging** writes to a deployed tracker and tries to archive its tasks afterwards. A failed archive request is ignored, so check the tracker for leftover test tasks. It is skipped unless both staging variables are set, so `test:live` without a file runs only the live scenarios by default. The key must belong to a bot named "Sudo Tracker", and the tracker needs the people and projects that [seed-staging.js](../../packages/slack-bot/scripts/seed-staging.js) creates. The key must also be allowed to act for people, because the test sends `Sudo-Acting-For`. That script writes a new bot key to a file, revoking earlier ones, but doesn't ask for `actsForPeople`, so make the key for this test as an Owner with that turned on. If the seeded owner's email is not at `sudosapient.dev`, set `STAGING_EMAIL_DOMAIN` to its domain.
- **The gauntlet** checks replies and stored state in one in-memory workspace. State carries between prompts, so `--only` suits reads and permission cases best. `--probes` runs a separate set of prompts instead, to measure what one Confirm click does. Results go to `packages/slack-bot/evals/gauntlet/out/` unless you pass `--out <dir>`; see its [README](../../packages/slack-bot/evals/gauntlet/README.md).

## Related pages

- [Architecture overview](../architecture/overview.md)
- [Quickstart](../quickstart.md)
