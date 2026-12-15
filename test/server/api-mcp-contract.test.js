/* The API ⇄ MCP contract: each operation runs through /api/v1 in one workspace and through the
   hosted MCP (/api/mcp) in its twin, and both must leave the same stored records and activity.
   Ids, times and other values that legitimately differ between two workspaces are left out.

   To add once MCP takes them (other PRs): project and team icon & colour, milestones, templates,
   subtask notes. */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';
import { dayOf } from '@sudosapient/client/dates';
import { unfence } from '../../packages/mcp/src/tools.js';
import { account, apiKey, keyClient, setup } from './helpers.js';

const put = (c, v) => ({ c, id: v.id, k: 'put', v });
const project = (id, key, extra = {}) => ({
  id,
  key,
  name: 'Project ' + key,
  icon: 'globe',
  color: 'indigo',
  status: 'active',
  team: '',
  lead: null,
  due: null,
  start: null,
  members: [],
  desc: '',
  milestones: [],
  ...extra,
});

const open = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map(x => x.close()));
});

/* An MCP client on the app's hosted endpoint; it labels activity "via Claude". */
async function hosted(t, token) {
  const client = new Client({ name: 'claude-ai', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL('http://app.test/api/mcp'), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
    fetch: (url, init) => t.app.request(String(url), init),
  });
  await client.connect(transport);
  open.push(client);
  return async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    const text = r.content[0].text;
    return r.isError ? { error: text } : unfence(text);
  };
}

/* One workspace: Ada (Owner, in India), Bob (Member) and Gus (Guest); WEB is open, OPS lists Gus
   with Can comment. Ada's write key is used both ways; the API one says it's Claude too, so the
   activity reads the same. */
async function workspace() {
  const t = setup();
  const ada = await account(t);
  const join = async (id, name, email, role) => {
    await ada.c.sync([put('members', { id, name, email, role, team: '', title: '', c: '#6B7280', status: 'invited', tz: '' })]);
    return (await account(t, { name, email, invite: t.lastLink(email).split('#invite/')[1] })).c;
  };
  await join('mbob', 'Bob Lee', 'bob@example.com', 'Member');
  const gus = await join('mgus', 'Gus Guest', 'gus@example.com', 'Guest');
  await ada.c.sync([put('projects', project('pweb', 'WEB')), put('projects', project('pops', 'OPS', { members: ['mgus'], perms: { mgus: 'Can comment' } }))]);
  const token = await apiKey(ada.c);
  const api = keyClient(t.app, token, { client: 'Claude' });
  expect((await api.patch('/me/preferences', { preferences: { tz: 'Asia/Kolkata' } })).body.timeZone).toBe('Asia/Kolkata');
  return { t, ada: ada.c, gus, api, token };
}
async function twin() {
  const [a, b] = await Promise.all([workspace(), workspace()]);
  return { rest: a, mcp: { ...b, call: await hosted(b.t, b.token) } };
}

/* What a workspace has stored, with ids turned into names (members, projects, tasks, teams) and
   the fields that differ between two workspaces dropped. */
const TABLES = ['projects', 'tasks', 'comments', 'teams', 'members', 'activity'];
const DROP = new Set(['id', 'created', 'updated', 'at', 'ts', 'last', 'archivedAt', 'editedAt', 'deletedAt', 'order']);
function stored(t, tables = TABLES) {
  const rows = table => t.db.all(`SELECT data FROM ${table} ORDER BY created_at, rowid`).map(r => JSON.parse(r.data));
  const name = new Map();
  for (const m of rows('members')) name.set(m.id, '@' + m.name);
  for (const p of rows('projects')) name.set(p.id, '#' + p.key);
  for (const x of rows('tasks')) name.set(x.id, x.key);
  for (const x of rows('teams')) name.set(x.id, 'team:' + x.name);
  const clean = v =>
    Array.isArray(v)
      ? v.map(clean)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v)
              .filter(([k]) => !DROP.has(k))
              .map(([k, x]) => [name.get(k) ?? k, clean(x)]),
          )
        : (name.get(v) ?? v);
  return Object.fromEntries(tables.map(table => [table, rows(table).map(clean)]));
}
const same = (w, tables) => expect(stored(w.rest.t, tables)).toEqual(stored(w.mcp.t, tables));
const id = (t, sql, ...args) => t.db.get(sql, ...args).id;

describe('projects', () => {
  it('create, update, archive and delete store the same project and activity', async () => {
    const w = await twin();
    const { api } = w.rest;
    const { call } = w.mcp;

    expect(
      (
        await api.post('/projects', {
          name: 'Launch',
          key: 'LCH',
          description: 'Go live',
          status: 'active',
          lead: 'Bob Lee',
          members: [{ member: 'Gus Guest', permission: 'Can view' }],
        })
      ).status,
    ).toBe(201);
    await call('create_project', {
      name: 'Launch',
      key: 'LCH',
      description: 'Go live',
      status: 'active',
      lead: 'Bob Lee',
      members: [{ who: 'Gus Guest', permission: 'Can view' }],
    });
    same(w);

    await api.patch('/projects/LCH', { name: 'Launch v2', status: 'risk', start: '2026-11-02', due: '2026-12-01', private: true });
    await call('update_project', { project: 'LCH', name: 'Launch v2', status: 'risk', start: '2026-11-02', due: '2026-12-01', private: true });
    same(w);

    await api.post('/projects/LCH/archive');
    await call('update_project', { project: 'LCH', archived: true });
    same(w);

    expect((await api.del('/projects/LCH')).body).toMatchObject({ deleted: true });
    expect(await call('delete', { kind: 'project', ref: 'LCH' })).toMatchObject({ deleted: expect.anything() });
    same(w);
  });

  it('sharing lists people with the same permissions, and taking them off removes them', async () => {
    const w = await twin();
    const { api } = w.rest;
    const { call } = w.mcp;

    await api.put('/projects/WEB/members/Bob%20Lee', { permission: 'Can edit' });
    await api.put('/projects/WEB/members/Gus%20Guest', {});
    await call('share_project', { project: 'WEB', add: [{ who: 'Bob Lee', permission: 'Can edit' }, { who: 'Gus Guest' }] });
    same(w, ['projects', 'activity']);

    await api.put('/projects/WEB/members/Bob%20Lee', { permission: 'Full access' });
    await api.del('/projects/WEB/members/Gus%20Guest');
    await call('share_project', { project: 'WEB', add: [{ who: 'Bob Lee', permission: 'Full access' }], remove: ['Gus Guest'] });
    same(w, ['projects', 'activity']);
    expect(stored(w.mcp.t).projects[0]).toMatchObject({ members: ['@Ada Owner', '@Bob Lee'], perms: { '@Bob Lee': 'Full access' } });
  });
});

describe('tasks', () => {
  it('create and update store the same task, with a date-only due and a due time after midnight in India', async () => {
    const w = await twin();
    const { api } = w.rest;
    const { call } = w.mcp;

    await api.post('/tasks', { project: 'WEB', title: 'Ship it', status: 'progress', priority: 'high', assignee: 'Bob Lee', due: '2026-11-20' });
    await call('create_task', { project: 'WEB', title: 'Ship it', status: 'progress', priority: 'high', assignee: 'Bob Lee', due: '2026-11-20' });
    same(w);

    // 02:30 on 21 November in Kolkata is 21:00 on the 20th in UTC. The API takes the instant; MCP
    // takes the wall-clock time and reads it on Ada's clock.
    await api.patch('/tasks/WEB-201', { title: 'Ship it tonight', status: 'review', priority: 'urgent', due: '2026-11-20T21:00:00.000Z' });
    await call('update_task', { key: 'WEB-201', title: 'Ship it tonight', status: 'review', priority: 'urgent', due: '2026-11-21 02:30' });
    same(w);
    const { due } = stored(w.mcp.t).tasks[0];
    expect(due).toBe('2026-11-20T21:00:00.000Z');
    expect(dayOf(due, 'Asia/Kolkata')).toBe('2026-11-21');
  });

  it('subtasks added and ticked are stored the same', async () => {
    const w = await twin();
    const { api } = w.rest;
    const { call } = w.mcp;
    await api.post('/tasks', { project: 'WEB', title: 'Release' });
    await call('create_task', { project: 'WEB', title: 'Release' });

    await api.post('/tasks/WEB-201/subtasks', { title: 'Tag' });
    await api.post('/tasks/WEB-201/subtasks', { title: 'Announce' });
    await call('edit_subtasks', { key: 'WEB-201', add: ['Tag', 'Announce'] });
    same(w);

    const sub = t => JSON.parse(t.db.get("SELECT data FROM tasks WHERE json_extract(data, '$.key') = 'WEB-201'").data).subtasks[0].id;
    await api.patch(`/tasks/WEB-201/subtasks/${sub(w.rest.t)}`, { done: true });
    await call('edit_subtasks', { key: 'WEB-201', update: [{ id: sub(w.mcp.t), done: true }] });
    same(w);
    expect(stored(w.mcp.t).tasks[0].subtasks).toEqual([
      { title: 'Tag', done: true },
      { title: 'Announce', done: false },
    ]);
  });

  it('comments, and an edit to one, are stored the same', async () => {
    const w = await twin();
    const { api } = w.rest;
    const { call } = w.mcp;
    await api.post('/tasks', { project: 'WEB', title: 'Talk' });
    await call('create_task', { project: 'WEB', title: 'Talk' });

    await api.post('/tasks/WEB-201/comments', { text: 'Started, see **notes**' });
    await call('comment', { key: 'WEB-201', text: 'Started, see **notes**' });
    same(w);

    const comment = t => id(t, 'SELECT id FROM comments');
    await api.patch(`/comments/${comment(w.rest.t)}`, { text: 'Done' });
    await call('manage_comment', { id: comment(w.mcp.t), action: 'edit', text: 'Done' });
    same(w);
  });
});

describe('teams and members', () => {
  it('a team created and edited is stored the same, with the same people on it', async () => {
    const w = await twin();
    const { api } = w.rest;
    const { call } = w.mcp;

    await api.post('/teams', { name: 'Platform', description: 'Infra', members: ['Bob Lee'] });
    await call('manage_team', { action: 'create', name: 'Platform', description: 'Infra', members: ['Bob Lee'] });
    same(w);

    await api.patch(`/teams/${id(w.rest.t, "SELECT id FROM teams WHERE json_extract(data, '$.name') = 'Platform'")}`, {
      name: 'Core',
      description: 'Infra and tools',
      members: ['Ada Owner'],
    });
    await call('manage_team', { action: 'update', team: 'Platform', name: 'Core', description: 'Infra and tools', members: ['Ada Owner'] });
    same(w);
  });

  it('an invite stores the same member and sends the same email', async () => {
    const w = await twin();
    await w.rest.api.post('/members', { email: 'Cy@Example.com', name: 'Cy Doe', role: 'Member', title: 'Designer' });
    await w.mcp.call('manage_member', { action: 'invite', email: 'Cy@Example.com', name: 'Cy Doe', role: 'Member', title: 'Designer' });
    same(w);
    const mail = t => t.db.all('SELECT to_addr, subject FROM outbox ORDER BY id');
    expect(mail(w.rest.t)).toEqual(mail(w.mcp.t));
  });
});

describe('refusals carry the same code both ways', () => {
  /* The API's error code, and MCP's ("code: message"). */
  const codes = async (res, out) => [(await res).body.code, (await out).error?.split(':')[0]];

  it('a read-only key is refused a write', async () => {
    const w = await twin();
    const restRead = keyClient(w.rest.t.app, await apiKey(w.rest.ada, { scope: 'read' }));
    const mcpRead = await hosted(w.mcp.t, await apiKey(w.mcp.ada, { scope: 'read' }));
    const [rest, mcp] = await codes(restRead.post('/tasks', { project: 'WEB', title: 'Nope' }), mcpRead('create_task', { project: 'WEB', title: 'Nope' }));
    expect(rest).toBe('insufficient_scope');
    expect(mcp).toBe(rest);
    same(w);
  });

  it('a Guest is refused a task in a project they can only comment on, and a new project', async () => {
    const w = await twin();
    const restGus = keyClient(w.rest.t.app, await apiKey(w.rest.gus));
    const mcpGus = await hosted(w.mcp.t, await apiKey(w.mcp.gus));
    for (const [path, body, tool, args] of [
      ['/tasks', { project: 'OPS', title: 'Nope' }, 'create_task', { project: 'OPS', title: 'Nope' }],
      ['/projects', { name: 'Mine' }, 'create_project', { name: 'Mine' }],
    ]) {
      const [rest, mcp] = await codes(restGus.post(path, body), mcpGus(tool, args));
      expect(rest).toBe('forbidden');
      expect(mcp).toBe(rest);
    }
    same(w);
  });
});
