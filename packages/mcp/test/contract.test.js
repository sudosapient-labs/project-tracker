/* One operation, two ways: each case runs through /api/v1 on one workspace and through the hosted MCP
   (/api/mcp) on its twin, then compares everything stored: records, activity (with its "via"),
   notifications. Generated ids are matched up by where they first appear, and times are left out;
   anything else that differs is a gap between the two surfaces. Refusals give the same code both
   ways. */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';
import { account, apiKey, keyClient, setup } from '../../../test/server/helpers.js';
import { COLLS } from '../../../server/repo.js';
import { unfence } from '../src/tools.js';

const CLIENT = 'Contract';
const put = (c, v) => ({ c, id: v.id, k: 'put', v });
const member = (id, name, email, role) => put('members', { id, name, email, role, team: '', title: '', c: '#6B7280', status: 'invited', tz: '' });
const WEB = {
  id: 'pweb',
  key: 'WEB',
  name: 'Web',
  icon: 'globe',
  color: 'indigo',
  status: 'active',
  team: '',
  lead: null,
  members: [],
  desc: '',
  milestones: [],
};

const open = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map(x => x.close()));
});

/* Ada (Owner, in India), Bob (Member), Gus (Guest); project WEB. `api` and `mcp` act as Ada, `gusApi`
   and `gusMcp` as Gus. */
async function twin() {
  const t = setup();
  const ada = await account(t);
  await ada.c.put('/api/me/state', { prefs: { tz: 'Asia/Kolkata' } });
  await ada.c.sync([member('mbob', 'Bob Lee', 'bob@example.com', 'Member'), member('mgus', 'Gus Guest', 'gus@example.com', 'Guest')]);
  const join = (name, email) => account(t, { name, email, invite: t.lastLink(email).split('#invite/')[1] });
  await join('Bob Lee', 'bob@example.com');
  const gus = await join('Gus Guest', 'gus@example.com');
  await ada.c.sync([put('projects', WEB)]);
  const adaKey = await apiKey(ada.c);
  const gusKey = await apiKey(gus.c);
  return {
    t,
    api: keyClient(t.app, adaKey, { client: CLIENT }),
    gusApi: keyClient(t.app, gusKey, { client: CLIENT }),
    mcp: await hosted(t, adaKey),
    gusMcp: await hosted(t, gusKey),
  };
}

async function hosted(t, token) {
  const client = new Client({ name: CLIENT, version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://app.test/api/mcp'), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
      fetch: (url, init) => t.app.request(String(url), init),
    }),
  );
  open.push(client);
  return client;
}

/* A tool's result, or `{ refused }` with a refusal's code and message (the API's message is fenced as
   untrusted; an argument check of the tool's own isn't). */
const tool = async (mcp, name, args = {}) => {
  const r = await mcp.callTool({ name, arguments: args });
  if (!r.isError) return unfence(r.content[0].text);
  const text = r.content[0].text;
  const code = text.slice(0, text.indexOf(':'));
  return { refused: { code, error: text.includes('<untrusted') ? unfence(text).error : text.slice(code.length + 1).trim() } };
};
/* An API response's body, failing the test on an error, so a broken step isn't mistaken for a match. */
const ok = async res => {
  const r = await res;
  if (r.status >= 400) throw new Error(`${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
};

// When something happened, and when someone was last seen: never the same twice.
const TIMES = new Set(['at', 'created', 'updated', 'last', 'createdAt', 'updatedAt', 'completedAt', 'archivedAt', 'deletedAt']);

/* Everything stored, with record ids renamed in the order they're met and times left out. Ids the twins
   share (WEB, Bob, Gus, the starter teams) stay as they are. */
const SEEDED = new Set(['pweb', 'mbob', 'mgus', 'design', 'eng', 'mkt', 'product']);
function stored(t) {
  const all = Object.fromEntries(Object.keys(COLLS).map(c => [c, t.repo.all(c)]));
  const made = new Set(
    Object.values(all)
      .flat()
      // Activity and notifications also point at what's since been deleted.
      .flatMap(r => [r.id, r.task, r.project, ...(r.subtasks || []).map(s => s.id)])
      .filter(id => typeof id === 'string')
      .filter(id => !SEEDED.has(id)),
  );
  const names = new Map();
  const rename = id => names.get(id) ?? (names.set(id, `#${names.size + 1}`), names.get(id));
  const GEN = { test: v => made.has(v) };
  const norm = v => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === 'object')
      return Object.fromEntries(
        Object.entries(v)
          .filter(([k]) => !TIMES.has(k))
          .map(([k, x]) => [GEN.test(k) ? rename(k) : k, norm(x)]),
      );
    return typeof v === 'string' && GEN.test(v) ? rename(v) : v;
  };
  return norm(all);
}

/* Runs each step's API half on one twin and its MCP half on the other, comparing everything stored
   after every step, so a field one side drops can't be hidden by a later step that overwrites it. A
   step's halves keep what later steps need (keys, ids) on their twin, `w`. */
async function same(...steps) {
  const [a, m] = [await twin(), await twin()];
  for (const [i, [viaApi, viaMcp]] of steps.entries()) {
    await viaApi(a);
    await viaMcp(m);
    expect(stored(m.t), `after step ${i + 1}`).toEqual(stored(a.t));
  }
  return stored(a.t);
}
const enc = encodeURIComponent;

describe('the API and MCP store the same thing', () => {
  it('projects: create, update, share, archive, restore, delete', async () => {
    const s = await same(
      [
        w =>
          ok(
            w.api.post('/projects', {
              name: 'Alpha',
              key: 'ALP',
              description: 'The plan',
              status: 'active',
              lead: 'Bob Lee',
              start: '2026-11-02',
              due: '2026-11-30T02:00+05:30',
              private: true,
              members: [{ member: 'Gus Guest', permission: 'Can comment' }],
            }),
          ),
        w =>
          tool(w.mcp, 'create_project', {
            name: 'Alpha',
            key: 'ALP',
            description: 'The plan',
            status: 'active',
            lead: 'Bob Lee',
            start: '2026-11-02',
            due: '2026-11-30 02:00',
            private: true,
            members: [{ who: 'Gus Guest', permission: 'Can comment' }],
          }),
      ],
      [
        w => ok(w.api.patch('/projects/ALP', { name: 'Alpha 2', status: 'risk', due: '2026-12-04', milestones: [{ name: 'Beta', date: '2026-11-20' }] })),
        w =>
          tool(w.mcp, 'update_project', {
            project: 'ALP',
            name: 'Alpha 2',
            status: 'risk',
            due: '2026-12-04',
            milestones: [{ name: 'Beta', date: '2026-11-20' }],
          }),
      ],
      [
        async w => {
          await ok(w.api.put(`/projects/ALP/members/${enc('Bob Lee')}`, { permission: 'Can edit' }));
          await ok(w.api.del(`/projects/ALP/members/${enc('Gus Guest')}`));
        },
        w => tool(w.mcp, 'share_project', { project: 'ALP', add: [{ who: 'Bob Lee', permission: 'Can edit' }], remove: ['Gus Guest'] }),
      ],
      [w => ok(w.api.post('/projects/ALP/archive')), w => tool(w.mcp, 'update_project', { project: 'ALP', archived: true })],
      [w => ok(w.api.post('/projects/ALP/restore')), w => tool(w.mcp, 'update_project', { project: 'ALP', archived: false })],
      [w => ok(w.api.post('/projects', { name: 'Gone', key: 'GON' })), w => tool(w.mcp, 'create_project', { name: 'Gone', key: 'GON' })],
      [w => ok(w.api.del('/projects/GON')), w => tool(w.mcp, 'delete', { kind: 'project', ref: 'GON' })],
    );
    // The case is about something: the project is there as asked, the deleted one isn't.
    expect(s.projects.map(p => p.key)).toEqual(['WEB', 'ALP']);
    expect(s.projects[1]).toMatchObject({ name: 'Alpha 2', private: true, due: '2026-12-04' });
    expect(s.activity.map(a => a.via)).toContain(CLIENT);
  });

  it('tasks: create, update, assign, complete, archive, delete and undelete, duplicate', async () => {
    const s = await same(
      [w => ok(w.api.post('/tasks', { project: 'WEB', title: 'Design' })), w => tool(w.mcp, 'create_task', { project: 'WEB', title: 'Design' })],
      [
        w =>
          ok(
            w.api.post('/tasks', {
              project: 'WEB',
              title: 'Build',
              description: 'All of it',
              status: 'progress',
              assignee: 'Bob Lee',
              priority: 'high',
              due: '2026-11-20T02:00+05:30',
              start: '2026-11-18',
              labels: ['backend'],
              estimate: '3h',
              recurrence: 'Weekly',
              dependsOn: ['WEB-201'],
              subtasks: [{ title: 'Spec' }, { title: 'Code' }],
            }),
          ),
        w =>
          tool(w.mcp, 'create_task', {
            project: 'WEB',
            title: 'Build',
            description: 'All of it',
            status: 'progress',
            assignee: 'Bob Lee',
            priority: 'high',
            due: '2026-11-20 02:00',
            start: '2026-11-18',
            labels: ['backend'],
            estimate: '3h',
            recurrence: 'Weekly',
            dependsOn: ['WEB-201'],
            subtasks: ['Spec', 'Code'],
          }),
      ],
      [
        w =>
          ok(
            w.api.patch('/tasks/WEB-202', {
              title: 'Build it',
              status: 'review',
              priority: 'low',
              due: null,
              labels: ['frontend'],
              estimate: null,
              recurrence: null,
              dependsOn: [],
            }),
          ),
        w =>
          tool(w.mcp, 'update_task', {
            key: 'WEB-202',
            title: 'Build it',
            status: 'review',
            priority: 'low',
            due: '',
            labels: ['frontend'],
            estimate: '',
            recurrence: 'none',
            dependsOn: [],
          }),
      ],
      [w => ok(w.api.patch('/tasks/WEB-201', { assignee: 'Bob Lee' })), w => tool(w.mcp, 'assign', { key: 'WEB-201', to: 'Bob Lee' })],
      [w => ok(w.api.post('/tasks/WEB-201/complete')), w => tool(w.mcp, 'complete_task', { key: 'WEB-201' })],
      [w => ok(w.api.post('/tasks/WEB-202/archive')), w => tool(w.mcp, 'update_task', { key: 'WEB-202', archived: true })],
      [w => ok(w.api.post('/tasks/WEB-202/restore')), w => tool(w.mcp, 'update_task', { key: 'WEB-202', archived: false })],
      [w => ok(w.api.post('/tasks', { project: 'WEB', title: 'Scratch' })), w => tool(w.mcp, 'create_task', { project: 'WEB', title: 'Scratch' })],
      [
        async w => (w.gone = (await ok(w.api.del('/tasks/WEB-203'))).id),
        async w => (w.gone = (await tool(w.mcp, 'delete', { kind: 'task', ref: 'WEB-203' })).deleted),
      ],
      [w => ok(w.api.post(`/tasks/${w.gone}/undelete`)), w => tool(w.mcp, 'undelete', { kind: 'task', id: w.gone })],
      [w => ok(w.api.post('/tasks/WEB-202/duplicate')), w => tool(w.mcp, 'duplicate', { kind: 'task', ref: 'WEB-202' })],
    );
    expect(s.tasks.map(t => t.title)).toEqual(['Design', 'Build it', 'Scratch', 'Build it (copy)']);
    expect(s.tasks[1]).toMatchObject({ start: '2026-11-18', labels: ['frontend'], due: null });
  });

  it('a timed due set from India is the same moment both ways', async () => {
    const s = await same([
      w => ok(w.api.post('/tasks', { project: 'WEB', title: 'Ship', due: '2026-11-20T02:00+05:30' })),
      w => tool(w.mcp, 'create_task', { project: 'WEB', title: 'Ship', due: '2026-11-20 02:00' }),
    ]);
    // 02:00 on 20 November in India is still 19 November in UTC.
    expect(s.tasks[0].due).toBe('2026-11-19T20:30:00.000Z');
  });

  it('subtasks: add, tick, assign, date, remove, promote', async () => {
    const subs = async w => (w.subs = (await ok(w.api.get('/tasks/WEB-201'))).subtasks);
    const s = await same(
      [
        async w => (await ok(w.api.post('/tasks', { project: 'WEB', title: 'Build', subtasks: [{ title: 'Spec' }, { title: 'Code' }] })), await subs(w)),
        async w => (await tool(w.mcp, 'create_task', { project: 'WEB', title: 'Build', subtasks: ['Spec', 'Code'] }), await subs(w)),
      ],
      [
        async w => (await ok(w.api.post('/tasks/WEB-201/subtasks', { title: 'Test' })), await subs(w)),
        async w => (await tool(w.mcp, 'edit_subtasks', { key: 'WEB-201', add: ['Test'] }), await subs(w)),
      ],
      [
        w => ok(w.api.patch(`/tasks/WEB-201/subtasks/${w.subs[0].id}`, { done: true, assignee: 'Bob Lee', due: '2026-11-21' })),
        w => tool(w.mcp, 'edit_subtasks', { key: 'WEB-201', update: [{ id: w.subs[0].id, done: true, assignee: 'Bob Lee', due: '2026-11-21' }] }),
      ],
      [w => ok(w.api.del(`/tasks/WEB-201/subtasks/${w.subs[1].id}`)), w => tool(w.mcp, 'edit_subtasks', { key: 'WEB-201', remove: [w.subs[1].id] })],
      [w => ok(w.api.post(`/tasks/WEB-201/subtasks/${w.subs[2].id}/promote`)), w => tool(w.mcp, 'edit_subtasks', { key: 'WEB-201', promote: w.subs[2].id })],
    );
    expect(s.tasks[0].subtasks).toMatchObject([{ title: 'Spec', done: true, due: '2026-11-21' }]);
    expect(s.tasks.map(t => t.title)).toEqual(['Build', 'Test']);
  });

  it('comments: add with a mention, edit, react, unreact, delete and undelete', async () => {
    const s = await same(
      [w => ok(w.api.post('/tasks', { project: 'WEB', title: 'Build' })), w => tool(w.mcp, 'create_task', { project: 'WEB', title: 'Build' })],
      [
        async w => (w.c = (await ok(w.api.post('/tasks/WEB-201/comments', { text: 'Over to @Bob Lee' }))).id),
        async w => (w.c = (await tool(w.mcp, 'comment', { key: 'WEB-201', text: 'Over to @Bob Lee' })).id),
      ],
      [
        w => ok(w.api.patch(`/comments/${w.c}`, { text: 'Over to @Bob Lee, thanks' })),
        w => tool(w.mcp, 'manage_comment', { id: w.c, action: 'edit', text: 'Over to @Bob Lee, thanks' }),
      ],
      [w => ok(w.api.put(`/comments/${w.c}/reactions/${enc('🎉')}`)), w => tool(w.mcp, 'manage_comment', { id: w.c, action: 'react', emoji: '🎉' })],
      [w => ok(w.api.put(`/comments/${w.c}/reactions/${enc('👍')}`)), w => tool(w.mcp, 'manage_comment', { id: w.c, action: 'react', emoji: '👍' })],
      [w => ok(w.api.del(`/comments/${w.c}/reactions/${enc('👍')}`)), w => tool(w.mcp, 'manage_comment', { id: w.c, action: 'unreact', emoji: '👍' })],
      [
        async w => (w.d = (await ok(w.api.post('/tasks/WEB-201/comments', { text: 'Oops' }))).id),
        async w => (w.d = (await tool(w.mcp, 'comment', { key: 'WEB-201', text: 'Oops' })).id),
      ],
      [w => ok(w.api.del(`/comments/${w.d}`)), w => tool(w.mcp, 'manage_comment', { id: w.d, action: 'delete' })],
      [w => ok(w.api.post(`/comments/${w.d}/undelete`)), w => tool(w.mcp, 'undelete', { kind: 'comment', id: w.d })],
    );
    expect(s.comments.map(c => c.text)).toEqual(['Over to @Bob Lee, thanks', 'Oops']);
    // Bob was told about the mention, the same way both times.
    expect(s.notifs.length).toBeGreaterThan(0);
  });

  it('teams and members: create, change and delete a team; invite, change and remove a person', async () => {
    const s = await same(
      [
        async w => (w.team = (await ok(w.api.post('/teams', { name: 'Ops', description: 'Runs it', members: ['Bob Lee'] }))).id),
        w => tool(w.mcp, 'manage_team', { action: 'create', name: 'Ops', description: 'Runs it', members: ['Bob Lee'] }),
      ],
      [
        w => ok(w.api.patch(`/teams/${w.team}`, { name: 'Operations', members: ['Bob Lee', 'Gus Guest'] })),
        w => tool(w.mcp, 'manage_team', { action: 'update', team: 'Ops', name: 'Operations', members: ['Bob Lee', 'Gus Guest'] }),
      ],
      [
        async w => ok(w.api.del(`/teams/${(await ok(w.api.post('/teams', { name: 'Gone' }))).id}`)),
        async w => (await tool(w.mcp, 'manage_team', { action: 'create', name: 'Gone' }), await tool(w.mcp, 'manage_team', { action: 'delete', team: 'Gone' })),
      ],
      [
        w => ok(w.api.post('/members', { email: 'cat@example.com', name: 'Cat Doe', role: 'Member', team: w.team, title: 'SRE' })),
        w => tool(w.mcp, 'manage_member', { action: 'invite', email: 'cat@example.com', name: 'Cat Doe', role: 'Member', team: 'Operations', title: 'SRE' }),
      ],
      [
        w => ok(w.api.patch(`/members/${enc('Bob Lee')}`, { role: 'Admin', title: 'Lead' })),
        w => tool(w.mcp, 'manage_member', { action: 'update', who: 'Bob Lee', role: 'Admin', title: 'Lead' }),
      ],
      [w => ok(w.api.del('/members/cat@example.com')), w => tool(w.mcp, 'manage_member', { action: 'remove', who: 'cat@example.com' })],
    );
    expect(s.teams.map(t => t.name)).toContain('Operations');
    expect(s.members.find(m => m.name === 'Bob Lee')).toMatchObject({ role: 'Admin', title: 'Lead' });
  });
});

describe('the API and MCP refuse the same thing, with the same code', () => {
  it('a Guest creating a project or editing a task they can only see', async () => {
    const [a, m] = [await twin(), await twin()];
    const viaApi = [await a.gusApi.post('/projects', { name: 'Mine', key: 'MIN' }), await a.gusApi.post('/tasks', { project: 'WEB', title: 'Sneaky' })];
    const viaMcp = [
      await tool(m.gusMcp, 'create_project', { name: 'Mine', key: 'MIN' }),
      await tool(m.gusMcp, 'create_task', { project: 'WEB', title: 'Sneaky' }),
    ];
    for (const [i, r] of viaApi.entries()) {
      expect(r.status).toBeGreaterThanOrEqual(400);
      expect(viaMcp[i].refused).toEqual({ code: r.body.code, error: r.body.error });
    }
    expect(stored(m.t)).toEqual(stored(a.t));
  });

  /* MCP checks what it can itself before calling the API (an option, a date), so a model hears what
     to send instead (invalid_arguments); the rest is the API's refusal, word for word. Either way
     nothing is stored. */
  it('bad input: an unknown status, a date that doesn’t exist, a person who isn’t there', async () => {
    const [a, m] = [await twin(), await twin()];
    const cases = [
      [
        { project: 'WEB', title: 'X', status: 'finished' },
        'status',
        { code: 'invalid_arguments', error: expect.stringMatching(/^status must be one of: backlog, todo/) },
      ],
      [{ project: 'WEB', title: 'X', due: '2026-02-31' }, 'due', { code: 'invalid_arguments', error: expect.stringContaining('“2026-02-31”') }],
      [{ project: 'WEB', title: 'X', assignee: 'Nobody Here' }, 'assignee', null],
    ];
    for (const [args, field, ownCheck] of cases) {
      const r = await a.api.post('/tasks', args);
      expect(r.body).toMatchObject({ code: 'invalid_request', field });
      expect((await tool(m.mcp, 'create_task', args)).refused, field).toEqual(ownCheck || { code: r.body.code, error: r.body.error });
    }
    expect(stored(m.t)).toEqual(stored(a.t));
  });
});
