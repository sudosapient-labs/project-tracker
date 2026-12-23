---
type: Integration reference
title: Client library and CLI
description: The modules of @sudosapient/client and who depends on each, plus every sudo-cli command, its credential storage, output rules and failure behavior.
tags: [client, cli, api, credentials, integrations]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:26:59.156Z
sources:
  - id: openwiki-source-92450a7065eb85e0f30b5461
    resource: repo://packages/cli/package.json
  - id: openwiki-source-7d9acef4cfff69c22fbdb7f3
    resource: repo://packages/cli/README.md
  - id: openwiki-source-b1c6e23d77e19ee8047e6ca6
    resource: repo://packages/cli/src/cli.js
  - id: openwiki-source-3ddd570de22ea679f2ddab40
    resource: repo://packages/cli/src/clock.js
  - id: openwiki-source-5b99a8174061db358f9c56ab
    resource: repo://packages/cli/src/commands.js
  - id: openwiki-source-4b6964316e286cec163caaab
    resource: repo://packages/cli/test/cli.test.js
  - id: openwiki-source-c5a00d28c3209226340b718c
    resource: repo://packages/client/access.js
  - id: openwiki-source-f4a1106c5127344828a2c706
    resource: repo://packages/client/config.js
  - id: openwiki-source-0f84bb49ab4dce90a4e4fe03
    resource: repo://packages/client/dates.js
  - id: openwiki-source-03c721bee50d8f5449267f35
    resource: repo://packages/client/index.js
  - id: openwiki-source-9d6f72149e64b0a5e6cc1842
    resource: repo://packages/client/package.json
  - id: openwiki-source-147f1d7eb073b18c604596ce
    resource: repo://packages/client/templates.js
  - id: openwiki-source-424c11a0927114c7d1aefa13
    resource: repo://packages/client/values.js
  - id: openwiki-source-4900a272bd8124acdfd51f48
    resource: repo://packages/mcp/bin/sudo-mcp.js
  - id: openwiki-source-5cce180d9e73766916e07fa0
    resource: repo://packages/mcp/src/tools.js
  - id: openwiki-source-d5ec8a4a3ad4361ca4ff761f
    resource: repo://packages/slack-bot/src/people.js
  - id: openwiki-source-e79f14abbd37895b7a0a6ded
    resource: repo://packages/slack-bot/src/tools.js
  - id: openwiki-source-8f329472991a34cf876d33cc
    resource: repo://packages/slack-bot/src/tracker.js
  - id: openwiki-source-482fa4ca84f42b04ba025fc1
    resource: repo://release-please-config.json
  - id: openwiki-source-47cdd385e2855f026a42eed2
    resource: repo://server/api/schemas.js
  - id: openwiki-source-a0fb952c09cf8a13ce1edd93
    resource: repo://server/api/v1-more.js
  - id: openwiki-source-864d1121b7a949712e27ee40
    resource: repo://server/routes/mcp.js
  - id: openwiki-source-8e39bd9d09efe5ea5d37fe9d
    resource: repo://server/sync/rules.js
  - id: openwiki-source-8ef10d9516eae9ece8da45e2
    resource: repo://src/actions/actions.js
  - id: openwiki-source-c642887901d34da572a3a830
    resource: repo://src/core/access.js
  - id: openwiki-source-c5578b576ac0d8db875eb1c9
    resource: repo://src/core/constants.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T18:58:27.469Z" }
---

# Client library and CLI

`@sudosapient/client` ([packages/client](../../packages/client/package.json)) holds a small HTTP client for the public API and the shared definitions of dates, field values, permissions and templates. `@sudosapient/cli` ([packages/cli](../../packages/cli/README.md)) installs the `sudo-cli` command, which works only through `/api/v1` with an API key. See [REST API v1](../api/rest-v1.md) for the endpoints and [MCP server](../api/mcp-server.md) for the other main API consumer.

The unscoped npm package `sudo-cli` belongs to someone else. Use `npx @sudosapient/cli`, not `npx sudo-cli`.

## Client modules

The package needs Node 22 or later and exposes six entry points.

| Import | Responsibility | Used by | A change affects |
| --- | --- | --- | --- |
| `@sudosapient/client` | `createClient`, `ApiError`, rate-limit retries, `seg`, `plainHttpRemote` | Server (hosted MCP route), CLI, MCP, Slack bot | How API consumers authenticate, retry and report errors |
| `@sudosapient/client/config` | Saved workspace URL and key | CLI, MCP | Existing logins for both tools |
| `@sudosapient/client/dates` | Parsing, validating, comparing and labelling dates | Server, app, CLI, MCP, Slack bot | Stored dates, overdue checks and displayed times |
| `@sudosapient/client/values` | Allowed statuses, priorities, labels, roles and similar values | Server, app, CLI, MCP, Slack bot | Validation and available choices |
| `@sudosapient/client/access` | Project permission levels | Server, app, Slack bot | Permission enforcement and what the app and bot allow |
| `@sudosapient/client/templates` | Project templates and starter tasks | Server, app, CLI, MCP | Template choices and new projects' starter tasks |

The server and app import these files by relative path, so searching only for `@sudosapient/client` misses them. Both reach the permission rules through the re-export in [src/core/access.js](../../src/core/access.js). The hosted MCP route, [server/routes/mcp.js](../../server/routes/mcp.js), calls the API in-process with shorter retry limits than the client's defaults.

### HTTP client

[`createClient`](../../packages/client/index.js) adds `/api/v1` to the workspace URL and sends the key as a bearer token. The `client` label identifies the caller in activity, for example "via CLI". Two options change whose context a request uses:

- `timeZone` sends `Sudo-Time-Zone`, for a client serving someone on a different clock from the key's owner.
- `actingFor` sends `Sudo-Acting-For`, for a bot key that is allowed to act for people.

A `429` with `Retry-After` is retried for every method, because the API refuses it before applying anything. The defaults are 3 retries, at most 60 seconds per wait and 120 seconds in total per request. A `429` without that header fails at once. Network failures are not retried; they become an `ApiError` with status `0` and code `offline`.

`all()` follows pages up to 500 items by default. `latest()` returns the newest 1–100 items, oldest first, with a count of older ones, and falls back to reading pages on servers that don't return a `total`.

### Dates, values, access and templates

- **Dates:** a stored value is either an all-day `YYYY-MM-DD` or a UTC timestamp. An all-day value counts as the end of its day for overdue checks and ordering. API input with a time but no zone is refused. See [Dates and clocks](../concepts/dates-and-clocks.md).
- **Values:** the CLI derives its status, priority, permission, recurrence and view-type checks from these lists. It keeps separate lists for reactions, filter fields and invite roles in `commands.js`, so update those too.
- **Access:** a project lead has full access. Listed people get their set permission, defaulting to comment for Guests and edit for others. That level holds even when the project is open to the workspace, so someone listed with view access can only view. Non-Guests who aren't listed can edit projects open to the workspace. Owners and Admins can manage a private project's settings even when they can't open its work.
- **Templates:** starter tasks are staggered by 5 days. The first is To Do, high priority and assigned to the creator; the rest are unassigned, medium-priority Backlog tasks.

## Credentials

The CLI and MCP server share `$XDG_CONFIG_HOME/sudo-sapient/config.json`, or `~/.config/sudo-sapient/config.json` when `XDG_CONFIG_HOME` is unset. It holds the workspace URL, the API key in plain text, and optionally the consent to use plain HTTP.

[`saveConfig`](../../packages/client/config.js) sets the directory to `0700`, writes a new `0600` temporary file and renames it over the old one. This protects the key from other users through file permissions, not encryption.

`SUDO_URL` and `SUDO_API_KEY` override the saved values independently. Overriding only the URL, by variable or `--url`, therefore sends the saved key to that URL.

`login` takes the key from `--key`, the hidden prompt or piped input, and checks it against `/me` before saving it. It never reads `SUDO_API_KEY`; set that variable (with `SUDO_URL`, unless a URL is saved) to use the CLI without logging in. Avoid `--key`: it triggers a warning because it exposes the key in shell history and the process list. Plain HTTP to another machine is refused without `--insecure`. `login --insecure` remembers the consent, but not for a URL given by `SUDO_URL` or `--url`.

`logout` deletes the file. The key keeps working on the server unless you pass `--revoke` or accept the prompt, which appears only at a terminal without `--json`. Revoking applies to the key in effect: `--key`, else `SUDO_API_KEY`, else the saved key. With the variable set, a different saved key is therefore removed from the computer but not revoked. A `401` counts as already revoked; if revoking fails in any other way, the file is kept.

See [Configuration](../operations/configuration.md) for other settings.

## Commands

[cli.js](../../packages/cli/src/cli.js) handles everyday commands; the `NOUNS` table in [commands.js](../../packages/cli/src/commands.js) handles the rest and generates `sudo-cli help <noun>`.

### Top-level commands

| Command | Purpose |
| --- | --- |
| `login`, `logout`, `whoami` | Manage and inspect the login |
| `new`, `done`, `assign`, `show` | Shortcuts for the matching `tasks` commands |
| `ls` | Lists tasks, like `tasks list` |
| `comment <KEY> "<text>"` | Comment on a task |
| `react`, `unreact` | Add or remove a comment reaction |
| `open <KEY>` | Open a task or project in the browser |
| `search "<text>"` | Search tasks, projects and people |
| `api <METHOD> <path>` | Call any endpoint and print JSON |
| `help [noun]` | Show general or noun-specific help |

### Noun commands

| Noun | Subcommands |
| --- | --- |
| `tasks` | `list`, `new`, `show`, `done`, `assign`, `edit`, `rm`, `undelete`, `archive`, `restore`, `dup`, `fav`, `unfav` |
| `subtask` | `add`, `done`, `undo`, `edit`, `rm`, `promote` |
| `comment` | `edit`, `rm`, `undelete` |
| `projects` | `list`, `show`, `new`, `edit`, `archive`, `restore`, `dup`, `rm`, `share`, `unshare`, `request-access`, `fav`, `unfav`, `order` |
| `teams` | `list`, `new`, `edit`, `rm` |
| `people` | `list`, `show`, `invite`, `resend`, `edit`, `role`, `rm` |
| `me` | No subcommand (same as `whoami`), `edit` |
| `bots` | `list`, `new`, `edit`, `rm`, `revoke-key` |
| `files` | `list`, `show`, `upload`, `download`, `rename`, `attach`, `detach`, `dup`, `rm` |
| `events` | `list`, `new`, `edit`, `rm` |
| `views` | `list`, `new`, `edit`, `rm` |
| `inbox` | `list`, `read`, `unread` |
| `activity` | `list` |
| `workspace` | `show`, `edit`, `invite-link` |
| `prefs` | `show`, `set` |
| `notify-prefs` | `show`, `set` |
| `favorites` | `list` |

These aliases also work:

- Singular or plural forms: `task`, `project`, `subtasks`, `comments`, `team`, `bot`, `file`, `event`, `view`, `pref`
- `people`: `person`, `member`, `members`
- `events`: `calendar`
- `inbox`: `notifications`
- `prefs`: `preferences`
- `favorites`: `favourites`, `favs`

`comment add` and `comment react` are not subcommands: the parser treats `add` or `react` as the task key. Use `comment <KEY>` and top-level `react`. An unrecognized word after `tasks` or `projects` produces a list rather than an error.

`tasks` lists your own open tasks unless a project is given. `SUDO_PROJECT` supplies the default project for listing and creating tasks only.

### Flags

Every command accepts `--json`, `--url`, `--key` and `--insecure`. `-h` shows help and `-v` the version. Run `sudo-cli help <noun>` for the full syntax; these are the flags that matter most:

| Command | Flags |
| --- | --- |
| `logout` | `--revoke` |
| `ls`, `tasks list` | `-p` project, `--mine`, `-s` status, `--all` (every status, not just open), `--archived`, `-n` limit (default 50, at most 500) |
| `new`, `tasks new` | `-p` project (required unless `SUDO_PROJECT` is set), `--due`, `-a` assignee, `--priority`, `-s` status, `-d` description |
| `tasks edit` | The `tasks new` flags (`-p` moves the task), `--title`, `--start`, `--label` (replaces all labels), `--repeat`, `--estimate`, `--depends`, `--order` |
| `subtask add`, `subtask edit` | `-a`, `--due`; `edit` also takes `--title` and `--note` |
| `open` | `--print` prints the URL instead of opening it |
| `projects list` | `--archived` |
| `projects new`, `projects edit` | `-d`, `-s`, `--lead`, `--team`, `--start`, `--due`, `--private`, `--icon`, `--color`, `--milestone "Name=date"` (repeatable). `new` only: `--prefix`, `--members`, `--perm`, `--template`. `edit` only: `--name`, `--public`, `--slack` |
| `projects share` | `--perm` with `view`, `comment`, `edit` or `full` |
| `teams new`, `teams edit` | `-d`, `--icon`, `--color`, `--members` (`edit` replaces the list); `edit` also takes `--name` |
| `people invite`, `people edit` | `--name`, `--title`, `--team`; `invite` also takes `--role` |
| `me edit` | `--name`, `--title`, `--team`, `--color` |
| `bots new`, `bots edit` | `--role`, `--projects` (`edit` replaces the list); `edit` also takes `--name` |
| `files list`, `files upload` | `-p` or `--task` (`upload` needs one); `upload` also takes `--name` |
| `files download` | `-o` path (`-` writes to stdout), `--force` |
| `events list` | `-p`, `--from`, `--to` |
| `events new`, `events edit` | `--date` (required for `new`), `--time`, `-p`; `edit` also takes `--title` |
| `views list`, `views new`, `views edit` | `list`: `-p`. `new`: `-p` (required), `--type`, `--filter` (repeatable). `edit`: `--name`, `--type`, `--filter` (replaces) |
| `inbox list`, `inbox read` | `list`: `--unread`, `-n` (default 30, at most 500). `read`: `--all` |
| `activity list` | `-p`, `-n` (default 30, at most 500) |
| `workspace edit` | `--name`, `--color`, `--brand`, `--tz` |
| `projects rm`, `people rm`, `bots rm`, `teams rm`, `files rm` | `--yes` or `-y` skips the confirmation |
| `api` | `--data` JSON body, `-f key=value` string field, `-F key=value` typed field. Fields go in the query for `GET` and `DELETE`, otherwise in the body |

`prefs set` and `notify-prefs set` take `key=value` arguments instead of flags.

## Behavior to rely on

### Output and exit codes

`--json` prints machine-readable output and keeps API times in UTC.

| Exit code | Meaning |
| --- | --- |
| `0` | Success |
| `1` | The API refused the request, the server couldn't be reached, a bulk run was incomplete, a confirmation was declined, or `open` refused a link outside the workspace |
| `2` | Usage error, including not being logged in, plain HTTP without consent, a missing `--yes` without a terminal, and a download target that already exists |

Dates are read and shown in the time zone reported by `/me/preferences`. The computer's zone is used if the server doesn't report one or the lookup fails. `search` is the exception: its human-readable output always shows timed due dates on the computer's clock.

Human-readable output strips control characters from server text. `open` refuses links outside the workspace's origin.

### Bulk operations and retries

Commands that take several task keys or notification IDs send one request each, in order, and stop at the first failure. They report what succeeded, what failed and what was not tried. After a connection or server error, check the failed item before retrying because the change may have gone through.

Creating a task and adding a comment send an idempotency key. The CLI reports rate-limit waits on stderr.

### Deletion and files

Deleting a project, person, bot, team or file asks first and requires `--yes` without a terminal. Tasks and comments don't ask, but can be undeleted for 10 minutes. Events, views and subtasks are deleted without a prompt or an undo command.

Three other commands take effect without a prompt: `bots revoke-key` stops a bot's key, `projects unshare` takes someone off a project, and `workspace invite-link` creates a new link and disables the old one.

Downloads don't overwrite an existing file without `--force`. Names supplied by the server are reduced to a safe file name.

## Changing these packages

- Check every user in the module table when changing a shared export, including the relative imports in `/server` and `/src`.
- Add a noun command to `NOUNS` so that dispatch and help stay together. New flags also need an entry in `OPTIONS` in `cli.js`.
- The CLI's `VERSION` must match its `package.json`; release-please updates both. See [CI and releases](../operations/ci-and-releases.md).
- [CLI tests](../../packages/cli/test/cli.test.js) run commands in-process against the app and cover credentials, clocks, bulk failures and rate limits.
