/* Knowledge sources over MCP, through LangChain's MCP adapters (tested against the tracker's own
   hosted /api/mcp over real HTTP), confirmations that survive a restart (SQLite checkpoints), and
   the whole process (app.js) against a tracker and a fake Slack API over HTTP. */
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { FakeToolCallingModel } from 'langchain';
import { SqliteSaver } from '@langchain/langgraph-checkpoint-sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSudoAgent } from '../src/agent.js';
import { startApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { mcpTools } from '../src/mcp.js';
import { directory } from '../src/people.js';
import { openStore } from '../src/store.js';
import { call, tracker } from './helpers.js';

const open = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map(f => f()));
});

const quiet = { info() {}, warn() {} };

describe('MCP knowledge sources', () => {
  it('loads only the allowed tools, prefixed with the server’s name, and fences their results', async () => {
    const w = await tracker();
    await w.api.post('/tasks', { project: 'WEB', title: 'Findable over MCP' });
    const server = await new Promise(resolve => {
      const s = serve({ fetch: w.t.app.fetch, port: 0, hostname: '127.0.0.1' }, () => resolve(s));
    });
    open.push(() => new Promise(r => server.close(r)));
    const url = `http://127.0.0.1:${server.address().port}/api/mcp`;
    const { tools, close } = await mcpTools({ wiki: { url, headers: { authorization: `Bearer ${w.token}` }, tools: ['search', 'get_task'] } }, { log: quiet });
    open.push(close);
    expect(tools.map(t => t.name).sort()).toEqual(['wiki_get_task', 'wiki_search']);
    const search = tools.find(t => t.name === 'wiki_search');
    const out = await search.invoke({ q: 'Findable' }, { context: { requester: { role: 'Member' } } });
    expect(out).toContain('<untrusted-user-content>');
    expect(out).toContain('Findable over MCP');
    // The server answers with its own access, so Guests don't get it.
    expect(await search.invoke({ q: 'Findable' }, { context: { requester: { role: 'Guest' } } })).toContain('Not allowed');
  });

  it('loads nothing from a server without a list of allowed tools', async () => {
    const warned = [];
    const { tools, close } = await mcpTools({ open: { url: 'http://127.0.0.1:9/mcp' } }, { log: { info() {}, warn: m => warned.push(m) } });
    open.push(close);
    expect(tools).toEqual([]);
    expect(warned[0]).toContain('has no "tools" list');
  });

  it('runs without a server that is down', async () => {
    const { tools, close } = await mcpTools({ down: { url: 'http://127.0.0.1:9/mcp', tools: ['search'] } }, { log: quiet });
    open.push(close);
    expect(tools).toEqual([]);
  });
});

describe('restarts', () => {
  it('a change waiting for Confirm can still be confirmed after the bot restarts', async () => {
    const w = await tracker();
    const t = await w.api.post('/tasks', { project: 'WEB', title: 'Across restarts' });
    const dirPath = fs.mkdtempSync(path.join(os.tmpdir(), 'sudo-bot-'));
    const config = { ...loadConfig({ SLACK_BOT_DATA_DIR: dirPath }), tracker: { url: 'http://app.test', key: w.token } };
    const store = openStore(config.db);
    open.push(async () => store.close());
    const ada = (await w.api.all('/members')).find(m => m.email === 'ada@example.com');
    const ctx = () => ({
      api: w.api,
      dir: directory(w.api, { ttl: 0 }),
      store,
      requester: ada,
      slack: { channel: 'C1', threadTs: '1.1', permalink: '' },
      touched: [],
    });

    const first = await createSudoAgent({
      config,
      store,
      model: new FakeToolCallingModel({ toolCalls: [[call('complete_task', { key: t.key })], []] }),
      checkpointer: SqliteSaver.fromConnString(config.checkpoints),
    });
    const out = await first.run({ threadId: 'C1:1.1', message: 'close it', ctx: ctx() });
    expect(out.pending.map(p => p.name)).toEqual(['complete_task']);

    // A new process: a new agent on the same checkpoint file.
    const second = await createSudoAgent({
      config,
      store,
      model: new FakeToolCallingModel({ toolCalls: [[]] }),
      checkpointer: SqliteSaver.fromConnString(config.checkpoints),
    });
    expect(await second.waiting('C1:1.1')).toHaveLength(1);
    const done = await second.resume({ threadId: 'C1:1.1', ids: out.pending.map(p => p.id), approve: true, ctx: ctx() });
    expect(done.touched).toEqual([t.key]);
    expect((await w.api.get(`/tasks/${t.key}`)).status).toBe('done');
  });
});

describe('the whole process', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  const listen = fetch =>
    new Promise(resolve => {
      const s = serve({ fetch, port: 0, hostname: '127.0.0.1' }, ({ port }) => resolve(`http://127.0.0.1:${port}`));
      open.push(() => new Promise(r => (s.close(r), s.closeAllConnections())));
    });

  /* The bot as it runs, taking Slack's HTTP requests. `hang()`: the tracker accepts requests from
     then on but never answers; `asked()`: how many it has been sent since. */
  async function start() {
    const w = await tracker();
    let hung = false;
    let asked = 0;
    const url = await listen(req => (hung ? (asked++, new Promise(() => {})) : w.t.app.fetch(req)));
    const said = [];
    const slack = await listen(async req => {
      const method = new URL(req.url).pathname.split('/').pop();
      const args = Object.fromEntries(new URLSearchParams(await req.text()));
      said.push({ method, args });
      return Response.json({ ok: true, user_id: 'UBOT', team_id: 'T1', user: { id: args.user, team_id: 'T1', profile: { email: 'ada@example.com' } } });
    });
    vi.stubEnv('SLACK_API_URL', `${slack}/api/`);
    const config = loadConfig({
      SLACK_BOT_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'sudo-bot-')),
      SLACK_BOT_TOKEN: 'xoxb-test',
      SLACK_SOCKET_MODE: 'false',
      SLACK_SIGNING_SECRET: 'shh',
      SLACK_BOT_LLM_API_KEY: 'unused',
      SUDO_URL: url,
      SUDO_API_KEY: w.token,
      PORT: '0',
    });
    const bot = await startApp(config, { log: { ...quiet, error() {} } });
    const { port } = bot.app.receiver.server.address();
    const event = body => {
      const raw = JSON.stringify({ type: 'event_callback', team_id: 'T1', authorizations: [{ team_id: 'T1', user_id: 'UBOT', is_bot: true }], event: body });
      const at = String(Math.floor(Date.now() / 1000));
      const signature = `v0=${createHmac('sha256', 'shh').update(`v0:${at}:${raw}`).digest('hex')}`;
      return fetch(`http://127.0.0.1:${port}/slack/events`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-slack-request-timestamp': at, 'x-slack-signature': signature },
        body: raw,
      });
    };
    return { bot, port, said, event, hang: () => (hung = true), asked: () => asked };
  }

  it('answers its health check when it takes Slack’s requests over HTTP', async () => {
    const { bot, port } = await start();
    open.push(() => bot.stop());
    const r = await fetch(`http://127.0.0.1:${port}/health`);
    expect([r.status, await r.json()]).toEqual([200, { ok: true }]);
    expect((await fetch(`http://127.0.0.1:${port}/other`)).status).toBe(404);
  });

  it('someone asking while the tracker doesn’t answer is told so', async () => {
    const { bot, said, event, hang } = await start();
    open.push(() => bot.stop());
    hang();
    // The bot gives a call 20 seconds; here, a moment.
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => timeout(ms === 20_000 ? 50 : ms));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await event({ type: 'app_mention', user: 'UADA', channel: 'C1', ts: '1.1', text: '<@UBOT> hi' })).status).toBe(200);
    await vi.waitFor(() => expect(said.find(c => c.method === 'chat.postEphemeral')?.args.text).toContain('something went wrong'), 5000);
  });

  it('stops in time even while an alerts check waits on a tracker that doesn’t answer', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { bot, hang, asked } = await start();
    hang();
    vi.advanceTimersByTime(30_000);
    await vi.waitFor(() => expect(asked()).toBeGreaterThan(0), 5000);
    // Its 10 seconds for work already going, here a moment.
    const later = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation((fn, ms, ...a) => later(fn, ms === 10_000 ? 50 : ms, ...a));
    let stopped = false;
    bot.stop().then(() => (stopped = true));
    await vi.waitFor(() => expect(stopped).toBe(true), 5000);
  });
});
