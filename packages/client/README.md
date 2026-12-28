# @sudosapient/client

The small fetch client that [`@sudosapient/cli`](../cli) and [`@sudosapient/mcp`](../mcp) use to talk
to a Sudo Sapient workspace's public API (`/api/v1`), plus the config file they share. It has no
dependencies and runs on any `fetch` (Node 22 or later). It is a library, not a command; you get it
with the CLI or the MCP server, or on its own:

```bash
npm install @sudosapient/client
```

```js
import { createClient, ApiError } from '@sudosapient/client';

const api = createClient({ url: 'https://sudo.example.com', key: process.env.SUDO_API_KEY, client: 'My script' });
try {
  const me = await api.get('/me');
  const mine = await api.all('/tasks', { assignee: 'me', status: 'open' });
  await api.post('/tasks', { project: 'WEB', title: 'Fix login bug' });
  await api.upload('/files', { task: 'WEB-212', name: 'trace.txt' }, new TextEncoder().encode('…'), 'text/plain');
} catch (e) {
  if (e instanceof ApiError) console.error(e.status, e.code, e.message);
}
```

- `createClient({ url, key, client, fetch, retry, onRetry, timeZone, actingFor })`: `get`, `post`, `patch`, `put`, `del`,
  `request`, `all` (every page of a list endpoint), `latest(path, n, at)` (the newest `n`, at most
  100, of a task's comments or activity, oldest first, as `{ data, older }` where `older` counts
  those left out; `at(item)` gives an item's time, used with servers from before `order=newest`), `upload(path, query, bytes, type)` (raw bytes as
  the body, for `POST /files`) and `download(path)` (`{ bytes, type, name }`). `client` labels your changes in Activity ("Ada via My
  script"). Errors are `ApiError` with `status`, `code` and `field` (and `retryAfter`, in seconds, on
  a `429`).
- `timeZone` (an IANA zone; `setTimeZone(tz)` changes it, `null` stops it) is for a client acting
  for someone on another clock than the key's person's, such as a bot with one key for a team: it's
  sent as `Sudo-Time-Zone`, and the server words history and events, and reads "today" and
  `sort=due`, on that zone for each request (see [docs/api.md](../../docs/api.md)). Nothing is saved.
  A value that isn't a zone sends nothing.
- `actingFor` (a member id) is for a bot key an Owner made to act for people: it's sent as
  `Sudo-Acting-For`, and the server runs every request as that person, with their role and project
  access, never the bot's (see [docs/api.md](../../docs/api.md)).
- Rate limits are waited out: a `429` with `Retry-After` is sent again after that many seconds, up
  to `retry.retries` times (default 3), as long as each wait is at most `retry.maxDelay` ms (default
  60 000) and the waits for one request add up to at most `retry.maxTotal` ms (default 120 000);
  otherwise the `429` is thrown straight away. A `Retry-After` of 0 still waits a second. The server refuses such a request before handling
  it, so this is safe for writes too. `onRetry({ attempt, delay, method, path })` is called before
  each wait; `retry: { retries: 0 }` turns it off.
- `plainHttpRemote(url)`: true when the URL would send the key unencrypted to another machine.
- `@sudosapient/client/config`: `loadConfig`, `saveConfig`, `clearConfig` and `configPath` for
  `$XDG_CONFIG_HOME/sudo-sapient/config.json`, the file `sudo-cli login` writes (readable only by
  you; `SUDO_URL` and `SUDO_API_KEY` override it).

- `@sudosapient/client/dates`: the one definition of a start or due, shared with the app and the
  server. A value is `'YYYY-MM-DD'` (all day) or a UTC instant (`'2026-11-09T18:29:00.000Z'`); read
  it in a time zone with `dayOf`, `timeOf`, `label`, `instant`, `isOverdue` and `compareDue`, move it
  with `shiftDays` (or `nextRepeat`, to a repeating task's next occurrence), and turn what people
  type (`'fri 5pm'`, `'2026-11-20 17:00'`) into one with `parseWhen` or `fromWallClock`. `checkWhen` is the API's input check. Don't take a timed value's day
  with `slice(0, 10)`: that's its UTC day.
  `validZone` says whether something is a time zone (an IANA name such as `Asia/Dubai`, not an
  offset) and gives it spelled one way (`asia/dubai` → `Asia/Dubai`), and `modernZone` also gives an old name under today's (`Asia/Calcutta` → `Asia/Kolkata`):
  the same check the server makes.
- `@sudosapient/client/access`: the one definition of what a person may do in a project, shared
  with the app and the server. `projectLevel(project, member, perms)` gives 0 (none), `VIEW`,
  `COMMENT`, `EDIT` or `FULL`; pass an `/api/v1` project's `permissions` as `perms` (the share
  dialog's `PERMS`: "Can view", "Can comment", "Can edit", "Full access").

- `@sudosapient/client/values`: the values a field can hold, defined once for the app, the server,
  the CLI, the MCP server and the Slack bot: task statuses, priorities and labels, project statuses,
  colours and icons, repeats, reactions, permission levels, roles, saved view types and filters.
  Add a value here, not in a client.

- `@sudosapient/client/templates`: the project templates the app offers (`TEMPLATES`, `TEMPLATE_IDS`)
  and the starter tasks a project made from one gets (`starterTasks`), for the app, the server's
  `POST /projects` `template`, the CLI and the MCP server.

Endpoints, fields and errors are in the workspace's API reference (`/api/docs`) and in
[docs/api.md](../../docs/api.md).

## License

UNLICENSED, all rights reserved. The package is public on npm so anyone can install and use it, but
no license to copy, modify or redistribute the code is granted.
