---
type: Configuration Reference
title: Configuration
description: Environment variables read by the server, web build, CLI, MCP server and Slack bot, with defaults, effects and what fails when a value is wrong.
tags: [configuration, environment-variables, operations, deployment]
verified:
  - by: openwiki/0.11.0
    at: 2026-12-23T19:51:55.480Z
sources:
  - id: openwiki-source-5f5b95b3d6a215fa02ceb945
    resource: repo://.env.example
  - id: openwiki-source-62722a85e0a7435c2ec82326
    resource: repo://apps/android/build.sh
  - id: openwiki-source-8451388bda3e1da2037247f2
    resource: repo://docker-entrypoint.sh
  - id: openwiki-source-0f3ded4cdfb96d63ee10b36d
    resource: repo://e2e/06-pwa.spec.js
  - id: openwiki-source-a2b1345e30d13d0912ac744f
    resource: repo://e2e/28-project-slack-channel.spec.js
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-b1c6e23d77e19ee8047e6ca6
    resource: repo://packages/cli/src/cli.js
  - id: openwiki-source-f4a1106c5127344828a2c706
    resource: repo://packages/client/config.js
  - id: openwiki-source-4900a272bd8124acdfd51f48
    resource: repo://packages/mcp/bin/sudo-mcp.js
  - id: openwiki-source-838775db970f8e98c97bcd00
    resource: repo://packages/slack-bot/package.json
  - id: openwiki-source-f841ea59e13e497cef414a45
    resource: repo://packages/slack-bot/README.md
  - id: openwiki-source-d991609455097f583b4c192d
    resource: repo://packages/slack-bot/scripts/seed-staging.js
  - id: openwiki-source-6d1de7c8546bf55672c6241f
    resource: repo://packages/slack-bot/src/agent.js
  - id: openwiki-source-a95631dc45fcd832c1a2149b
    resource: repo://packages/slack-bot/src/app.js
  - id: openwiki-source-c7802183018db9a1a6efecd1
    resource: repo://packages/slack-bot/src/config.js
  - id: openwiki-source-7225c1a6cd549cfbb30d2393
    resource: repo://packages/slack-bot/src/mcp.js
  - id: openwiki-source-0f11768fcd73ea13d475086c
    resource: repo://packages/slack-bot/test/live/staging.live.js
  - id: openwiki-source-c99dcdd9279d08fcd33679b1
    resource: repo://scripts/capture-mocks.js
  - id: openwiki-source-e78a4304df06eb3dd0fc5c46
    resource: repo://server/api/middleware.js
  - id: openwiki-source-af0a28d68220442f3202d3c1
    resource: repo://server/app.js
  - id: openwiki-source-d849069a764ee8171c755bd7
    resource: repo://server/config.js
  - id: openwiki-source-4e8bbe724044e4f4062cbfda
    resource: repo://server/index.js
  - id: openwiki-source-986ba1c12b458ebf5a51a0a4
    resource: repo://server/lib/backup.js
  - id: openwiki-source-e7c141bbbff96d0002fc9c49
    resource: repo://server/lib/crypto.js
  - id: openwiki-source-354d58e4e87d9730ecc6beff
    resource: repo://server/lib/mailer.js
  - id: openwiki-source-2a5295d74f3f6a5fc4d6ab71
    resource: repo://server/lib/push.js
  - id: openwiki-source-74a91ec80c8d34f97e27a2d5
    resource: repo://server/routes/auth.js
  - id: openwiki-source-9e8595cfb7339a2578ed1856
    resource: repo://server/routes/files.js
  - id: openwiki-source-864d1121b7a949712e27ee40
    resource: repo://server/routes/mcp.js
  - id: openwiki-source-9e47b655b25d39a7a752b685
    resource: repo://server/scripts/seed-demo.js
  - id: openwiki-source-581dc5746c844c4ee0b781c7
    resource: repo://vite.config.js
generated: { by: "openwiki/0.11.0", at: "2026-12-23T19:51:55.480Z" }
---

# Configuration

Each process reads its own environment. The server parses its variables once in [server/config.js](../../server/config.js), the CLI and MCP server share [packages/client/config.js](../../packages/client/config.js), and the Slack bot has [its own loader](../../packages/slack-bot/src/config.js). Names are not global: `PORT`, `HOST` and booleans behave differently in the server and the bot.

Failures fall into three groups:

- **Startup stops:** a short `SECRET_KEY`, an out-of-range `PORT`, incomplete Clerk settings, malformed Android values, or invalid bot settings.
- **A warning is logged:** missing production email or encryption settings, or an apparent proxy without `TRUST_PROXY`.
- **The value is silently replaced:** most invalid server numbers fall back to a default, and unrecognised booleans take a fixed side.

## Server

### Runtime and network

| Variable | Default | Effect | When wrong |
| --- | --- | --- | --- |
| `NODE_ENV` | `production` | Only `development` and `test` relax security | Any other value gets production behaviour |
| `PORT` | `8787` | HTTP port | Non-numeric or `0` uses the default. A number outside the valid port range, such as `-1` or `70000`, is kept, and Node stops startup with `ERR_SOCKET_BAD_PORT` |
| `HOST` | `0.0.0.0` in production, else `127.0.0.1` | Listen address | A loopback address is unreachable from other machines |
| `APP_URL` | `http://localhost:5173` | Base of emailed, setup and API links; one trailing `/` is dropped | Links point to the wrong place; with Clerk on, an unparsable URL stops startup |
| `STATIC_DIR` | `dist` | Built client directory | Without an `index.html` there, the client is silently not served |
| `SERVE_STATIC` | on in production, else off | Serves the built client | Any non-empty value except `true` turns it off |
| `SECURE_COOKIES` | on in production, else off | Marks cookies `Secure` | Any non-empty value except `true` turns it off |
| `TRUST_PROXY` | `0` | Trusted proxy count; `true` means 1 | Invalid or negative becomes `0`. Behind a proxy, all clients then share one rate-limit address; production warns once |

### Storage and limits

| Variable | Default | Effect | When wrong |
| --- | --- | --- | --- |
| `DATABASE_PATH` | `data/sudo-sapient.db`, or an existing `data/gr8r.db` if the former is absent | SQLite file | A different path opens a different database |
| `UPLOAD_DIR` | `data/uploads` | Uploaded files | Existing files are not found at a new path |
| `MAX_UPLOAD_MB` | `250` | Per-file limit; larger gets `413` | Non-numeric or `0` uses the default. A negative value is kept and refuses every upload with `413` |
| `UPLOAD_QUOTA_MB` | `5120` | Total stored files; beyond it gets `507` | Invalid or negative uses the default; `0` is accepted and blocks uploads |
| `MIN_FREE_DISK_MB` | `1024` | Free space reserved on the upload volume; otherwise `507` | Invalid or negative uses the default; `0` removes the reserve |
| `UPLOADS_PER_HOUR` | `60` | Uploads per person; beyond it gets `429` | Invalid or `0` uses the default; negative becomes 1 |
| `API_RATE_LIMIT` | `120` | Requests per minute across a person's keys, counted separately for `/api/v1` and `/api/mcp`. A hosted MCP tool call uses both: one MCP request plus each `/api/v1` call the tool makes | Invalid or `0` uses the default; negative becomes 1 |
| `DISABLE_RATE_LIMIT` | off | `true` disables the rate limiter; for tests only | Setting it in production removes the in-memory limits; the two-factor lock on an account stays |

### Accounts and encryption

| Variable | Default | Effect | When wrong |
| --- | --- | --- | --- |
| `SETUP_TOKEN` | none | Token for creating the first Owner | If unset in production with no workspace, a token is generated for that run and its link is logged. In development and test, the first sign-up needs no token unless this is set |
| `ALLOW_OPEN_SIGNUP` | off | Allows later sign-ups without an invite | Only `true` enables it |
| `REQUIRE_EMAIL_VERIFICATION` | on | Requires a verified email | Only `false` disables it |
| `SECRET_KEY` | none | Encrypts TOTP secrets at rest; plaintext ones are sealed at startup | Under 32 bytes stops startup. Unset in production warns. Removing or changing it after encryption breaks authenticator codes |

### Clerk

Clerk is off when both main keys are unset. See [authentication](../security/authentication.md).

| Variable | Default | Effect | When wrong |
| --- | --- | --- | --- |
| `CLERK_SECRET_KEY` | none | Clerk backend key | Missing its partner or malformed stops startup |
| `CLERK_PUBLISHABLE_KEY` | none | Clerk browser key | Missing its partner or malformed stops startup |
| `CLERK_WEBHOOK_SIGNING_SECRET` | none | Verifies webhooks that end app sessions | With Clerk on in production, missing or malformed stops startup |
| `CLERK_JWT_KEY` | none | Public key for checking tokens without calling Clerk | |
| `CLERK_AUTHORIZED_PARTIES` | none beyond the `APP_URL` origin | Extra accepted origins, comma separated | |

Turning Clerk on deletes sessions that Clerk did not open, so those people must sign in again.

### Email and Web Push

| Variable | Default | Effect | When wrong |
| --- | --- | --- | --- |
| `RESEND_API_KEY` | none | Sends mail through Resend | Unset, mail is only logged and production warns. A permanent rejection such as a bad key is not retried |
| `MAIL_FROM` | `Sudo Tracker <no-reply@localhost>` | Sender | An address Resend rejects fails permanently |
| `LOG_EMAIL_LINKS` | off | Adds links to production logs when mail is not configured | `true` exposes usable sign-in, reset and invite links to log readers |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | a stored generated pair | Web Push keys | If either is missing, both are ignored in favour of the stored pair |
| `VAPID_SUBJECT` | `mailto:` plus the bracketed `MAIL_FROM` address, else `mailto:admin@localhost` | Push contact | |

See [notifications and jobs](../workflows/notifications-and-jobs.md) for delivery.

### Backups and Android

| Variable | Default | Effect | When wrong |
| --- | --- | --- | --- |
| `BACKUP_DIR` | none | Enables daily server backups | Unset disables them; the manual script uses `backups` beside the database. Failures are logged, not fatal |
| `BACKUP_KEEP` | `14` | Database copies retained | Invalid or `0` uses the default; negative becomes 1 |
| `ANDROID_PACKAGE_NAME` | none | App named by `assetlinks.json` | Malformed stops startup |
| `ANDROID_CERT_FINGERPRINTS` | none | Comma-separated SHA-256 fingerprints | Malformed stops startup |

`/.well-known/assetlinks.json` returns `404` unless both Android variables are set. Setting only one also logs a warning.

### Docker

The [Dockerfile](../../Dockerfile) sets `NODE_ENV`, `PORT`, `DATABASE_PATH` and `UPLOAD_DIR`, placing data under `/data`. When started as root, the [entrypoint](../../docker-entrypoint.sh) refuses a `BACKUP_DIR` in a system directory, and refuses database or upload directories outside `/data` and `BACKUP_DIR`. The container then exits before the server starts. See [deployment and backups](deployment-and-backups.md).

## Web build

The client bundle takes no custom environment variables. [vite.config.js](../../vite.config.js) reads `API_PORT` (default `8787`) for the development proxy only. If it does not match the API's `PORT`, proxied `/api` and `/.well-known` requests go to the wrong port.

## CLI and MCP server

Both use this precedence: command-line flag, environment variable, then the file saved by `sudo-cli login`.

| Variable | Process | Default | Effect | When wrong |
| --- | --- | --- | --- | --- |
| `SUDO_URL` | both | saved URL | Workspace address | Missing stops the command. Remote plain HTTP is refused without `--insecure`; saved consent does not apply to this variable |
| `SUDO_API_KEY` | both | saved key | API key | Missing stops the CLI and stdio MCP. HTTP MCP uses each request's bearer key instead |
| `XDG_CONFIG_HOME` | both | `~/.config` | Parent of `sudo-sapient/config.json` | An unreadable or invalid file is treated as not logged in |
| `SUDO_PROJECT` | CLI | none | Project for listing and creating tasks when `-p` is absent | Unset, listing shows your own tasks and creation requires `-p` |
| `NO_COLOR` | CLI | none | Any non-empty value disables colour | |
| `SUDO_MCP_READ_ONLY` | MCP | off | `1` or `true` registers only read tools | Any other value, including `yes`, leaves write tools available |

See [client and CLI](../integrations/client-and-cli.md).

## Slack bot

Bot booleans accept `1`, `true`, `yes` or `on`, in any case. See [Slack bot](../integrations/slack-bot.md).

### Connections

| Variable | Default | Effect | When wrong |
| --- | --- | --- | --- |
| `SLACK_BOT_TOKEN` | none | Slack bot token | Missing fails the Slack readiness check |
| `SLACK_SOCKET_MODE` | on | Socket Mode instead of HTTP | An unrecognised value selects HTTP |
| `SLACK_APP_TOKEN` | none | Socket Mode token | Required in Socket Mode |
| `SLACK_SIGNING_SECRET` | none | HTTP request verification | Required in HTTP mode |
| `SUDO_URL`, `SUDO_API_KEY` | none | Tracker connection; no saved-login fallback | Both required, including in terminal chat. The Slack app refuses to start if the key cannot act for people; a read-only key only warns |
| `PORT` | `3000` in HTTP mode; no health server in Socket Mode | HTTP or health port | Unset in Socket Mode means no health endpoint |
| `HOST` | `127.0.0.1` for HTTP, `0.0.0.0` for health | Listen address | |

### Behaviour and model

| Variable | Default | Effect | When wrong |
| --- | --- | --- | --- |
| `SLACK_BOT_NAME` | `Sudo Tracker` | Name used in prompts and messages | |
| `SLACK_BOT_DATA_DIR` | `data` under the working directory | Bot store and conversation checkpoints | A changed path starts with different state |
| `SLACK_BOT_CONFIRM` | `edits` | Confirmation policy: `none`, `edits` or `all` | Any other value stops startup |
| `SLACK_BOT_TIMEZONE` | `UTC` | Time zone of the bot's own requests, which alerts about changed dates are worded in, and the last resort for a person's | An invalid zone stops startup |
| `SLACK_BOT_UNFURL_HOSTS` | none | Hosts to unfurl in addition to `SUDO_URL`'s | Unlisted hosts are not unfurled |
| `SLACK_BOT_MCP_SERVERS` | none | JSON map of server name to `url`, optional `headers`, and `tools` | Invalid JSON stops startup. A server without a non-empty `tools` list loads nothing and warns; an unavailable server is skipped |
| `SLACK_BOT_MODEL` | `anthropic:claude-opus-5-5` | `provider:model`; without a provider, Anthropic is assumed | Only `@langchain/anthropic` is a dependency in the bot's [package.json](../../packages/slack-bot/package.json); another provider needs its LangChain package added |
| `SLACK_BOT_EFFORT` | `medium` | Effort for Anthropic models | Ignored for other providers |
| `SLACK_BOT_MAX_TOKENS` | `16000` | Output token limit | A non-numeric value is not replaced by the default |
| `SLACK_BOT_LLM_BASE_URL` | `LLM_PROXY_BASE_URL`, then `ANTHROPIC_BASE_URL` for Anthropic models | Model endpoint | For non-Anthropic providers `/v1` is appended, so including it doubles the path |
| `SLACK_BOT_LLM_API_KEY` | `LLM_PROXY_API_KEY`, then `ANTHROPIC_API_KEY` for Anthropic models | Model key | |

The bot does not read the `ANTHROPIC_*` variables itself: when the others are empty it passes no endpoint or key, and the Anthropic client uses its own variables.

The bot's [Dockerfile](../../packages/slack-bot/Dockerfile) sets `PORT` to `3000`, which enables the Socket Mode health server, and puts data in `/data`.

## Development tooling

The [Android generator](../../apps/android/generate.js) reads `JAVA_HOME` and `ANDROID_HOME`, then `ANDROID_SDK_ROOT`, using a placeholder when unset because generation does not need those tools. [build.sh](../../apps/android/build.sh) does require them, along with the signing inputs below. Its matching flags override the signing variables.

| Variable | Read by | Default | Effect |
| --- | --- | --- | --- |
| `ANDROID_KEYSTORE`, `ANDROID_KEYSTORE_PASS_FILE` | `build.sh` | none | Keystore and the file holding its password. Both are required, and must be readable and outside the repository |
| `ANDROID_KEY_ALIAS` | `build.sh` | `sudo-sapient` | Signing key alias; a wrong one fails signing |
| `ANDROID_KEY_PASS_FILE` | `build.sh` | the keystore password file | File holding the key's password, under the same file rules |
| `DEMO_PASSWORD` | [seed-demo.js](../../server/scripts/seed-demo.js), [capture-mocks.js](../../scripts/capture-mocks.js) | `sapient-demo-123` | Password for every active demo person. The script refuses production settings, but `pnpm db:seed` always sets `NODE_ENV=development`; only the check for an existing workspace protects a real database |
| `MOCKS_PORT` | `capture-mocks.js` | `8796` | Port of the screenshot server; the Clerk one uses the next port |
| `MOCKS_CLERK_PUBLISHABLE_KEY` | `capture-mocks.js` | none | Photographs Clerk's sign-in as well; unset, only the app's own form is shown |
| `STAGING_URL`, `STAGING_OWNER_EMAIL`, `STAGING_OWNER_PASSWORD` | [seed-staging.js](../../packages/slack-bot/scripts/seed-staging.js) | none | Staging address and Owner sign-in; the password is also used for the other test people. All are required, and a URL containing `production` is refused |
| `STAGING_SETUP_TOKEN` | `seed-staging.js` | none | Setup token for a new deployment's first account |
| `SUDO_STAGING_URL`, `SUDO_STAGING_KEY` | [staging.live.js](../../packages/slack-bot/test/live/staging.live.js) | none | Tracker and bot key for the live tests, which are skipped unless both are set |
| `STAGING_EMAIL_DOMAIN` | `staging.live.js` | `sudosapient.dev` | Domain of the seeded test people; must match that of `STAGING_OWNER_EMAIL` |
| `E2E_PORT` | [playwright.config.js](../../playwright.config.js), [serve.js](../../e2e/serve.js) | `8790` | Port of the server the browser tests start |
| `PUSH_SHOTS` | [06-pwa.spec.js](../../e2e/06-pwa.spec.js) | `test-results/push-shots` | Directory for push settings screenshots |
| `SHOT` | [28-project-slack-channel.spec.js](../../e2e/28-project-slack-channel.spec.js) | none | File for a screenshot of the project settings dialog; unset, none is taken |

## Documentation disagreements

- [.env.example](../../.env.example) and [docs/configuration.md](../../docs/configuration.md) say the example lists every server variable, but it omits all five `CLERK_*` variables.
- [.env.example](../../.env.example) describes `API_RATE_LIMIT` as one budget across `/api/v1` and MCP; the code keeps a separate bucket for each.
