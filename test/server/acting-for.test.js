/* Bot keys that act for people (Sudo-Acting-For), as the Slack bot uses: every request runs with the
   named person's own role and project access, never the bot's, checked by the server on every route.
   Only an Owner can make such a key, it stops acting for people when that Owner stops being one, and
   it can only name an active person. */
import { describe, expect, it } from 'vitest';
import { PW, account, apiKey, bot, keyClient, setup } from './helpers.js';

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
  members: [],
  desc: '',
  milestones: [],
  ...extra,
});

/* Ada (Owner), Ann (Admin), Bob (Member), Gus (Guest), Vic (Member, Can view on OPS). WEB is open to
   the workspace; SEC is private (Ada and the bot); OPS lists Gus (Can comment) and Vic (Can view).
   The bot, a Member on SEC, has a key made by Ada that acts for people. */
async function workspace(env) {
  const t = setup(env);
  const ada = await account(t);
  const join = async (id, name, email, role) => {
    await ada.c.sync([put('members', { id, name, email, role, team: '', title: '', c: '#6B7280', status: 'invited', tz: '' })]);
    return (await account(t, { name, email, invite: t.lastLink(email).split('#invite/')[1] })).c;
  };
  const ann = await join('mann', 'Ann Admin', 'ann@example.com', 'Admin');
  await join('mbob', 'Bob Lee', 'bob@example.com', 'Member');
  await join('mgus', 'Gus Guest', 'gus@example.com', 'Guest');
  await join('mvic', 'Vic Viewer', 'vic@example.com', 'Member');
  await ada.c.sync([
    put('projects', project('pweb', 'WEB')),
    put('projects', project('psec', 'SEC', { private: true, lead: ada.user.id })),
    put('projects', project('pops', 'OPS', { members: ['mgus', 'mvic'], perms: { mgus: 'Can comment', mvic: 'Can view' } })),
  ]);
  const b = await bot(ada.c, { name: 'Sudo Tracker', projects: ['psec', 'pops'], key: 'Slack', actsForPeople: true });
  const k = keyClient(t.app, b.token, { client: 'Slack' });
  /* The bot's key acting for `who` (a member id). */
  const as = who => {
    const h = { 'sudo-acting-for': who };
    return {
      get: u => k.get(u, h),
      post: (u, body = {}) => k.post(u, body, h),
      patch: (u, body) => k.patch(u, body, h),
      put: (u, body = {}) => k.put(u, body, h),
      del: u => k.del(u, h),
    };
  };
  return { t, ada: ada.c, adaId: ada.user.id, ann, bot: b, k, as };
}

describe('a bot key acting for a person', () => {
  it('is the person: /me, what they can see, and Activity show them', async () => {
    const w = await workspace();
    const me = await w.as('mbob').get('/me');
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ id: 'mbob', name: 'Bob Lee', actingFor: true, key: { actsForPeople: true } });
    // The bot is on SEC, but Bob isn't: acting for Bob, SEC doesn't exist.
    const keys = (await w.as('mbob').get('/projects')).body.data.map(p => p.key).sort();
    expect(keys).toEqual(['OPS', 'WEB']);
    expect((await w.as('mbob').get('/projects/SEC')).status).toBe(404);
    expect((await w.as('mbob').post('/tasks', { project: 'SEC', title: 'Sneaky' })).status).toBe(404);
    // Without the header the same key is the bot, which can open SEC.
    expect((await w.k.get('/projects/SEC')).status).toBe(200);
    // What Bob makes is his, "via Slack".
    const made = await w.as('mbob').post('/tasks', { project: 'WEB', title: 'From Slack', assignee: 'me' });
    expect(made.status).toBe(201);
    expect(made.body.assignee).toBe('mbob');
    const act = (await w.as('mbob').get(`/tasks/${made.body.key}/activity`)).body.data;
    expect(act[0]).toMatchObject({ by: 'mbob', via: 'Slack' });
  });

  it('gives each share level exactly its own rights: view, comment, edit', async () => {
    const w = await workspace();
    const t = (await w.as(w.adaId).post('/tasks', { project: 'OPS', title: 'Shared' })).body;
    // Vic can view OPS: no comments, no edits.
    expect((await w.as('mvic').get(`/tasks/${t.key}`)).status).toBe(200);
    expect((await w.as('mvic').post(`/tasks/${t.key}/comments`, { text: 'hi' })).status).toBe(403);
    expect((await w.as('mvic').patch(`/tasks/${t.key}`, { title: 'Renamed' })).status).toBe(403);
    // Gus can comment on OPS, but not edit, delete or add tasks.
    expect((await w.as('mgus').post(`/tasks/${t.key}/comments`, { text: 'hi' })).status).toBe(201);
    expect((await w.as('mgus').patch(`/tasks/${t.key}`, { title: 'Renamed' })).status).toBe(403);
    expect((await w.as('mgus').del(`/tasks/${t.key}`)).status).toBe(403);
    expect((await w.as('mgus').post('/tasks', { project: 'OPS', title: 'New' })).status).toBe(403);
    // A Guest sees only the projects they're on, though the bot is a Member.
    expect((await w.as('mgus').get('/projects/WEB')).status).toBe(404);
    // Bob, a Member, edits OPS (open to the workspace).
    expect((await w.as('mbob').patch(`/tasks/${t.key}`, { title: 'Renamed' })).status).toBe(200);
  });

  it('refuses admin actions to people who aren’t Owners or Admins, and allows them to those who are', async () => {
    const w = await workspace();
    expect((await w.as('mbob').patch('/workspace', { name: 'Taken over' })).status).toBe(403);
    expect((await w.as('mbob').patch('/members/mgus', { role: 'Admin' })).status).toBe(403);
    expect((await w.as('mbob').del('/members/mgus')).status).toBe(403);
    expect((await w.as('mbob').get('/bots')).status).toBe(403);
    expect((await w.as('mbob').post('/bots', { name: 'Mine' })).status).toBe(403);
    expect((await w.as('mbob').del('/projects/SEC')).status).toBe(404);
    expect((await w.as('mann').patch('/members/mgus', { title: 'Contractor' })).status).toBe(200);
    expect((await w.as(w.adaId).patch('/workspace', { name: 'Renamed' })).status).toBe(200);
  });

  it('acts only for active people: not bots, not the invited, not unknown ids', async () => {
    const w = await workspace();
    await w.ada.sync([
      put('members', { id: 'mnew', name: 'New', email: 'new@example.com', role: 'Member', team: '', title: '', c: '#6B7280', status: 'invited', tz: '' }),
    ]);
    for (const who of [w.bot.id, 'mnew', 'nobody', '']) {
      const r = await w.as(who).get('/me');
      expect(r.status).toBe(403);
      expect(r.body.code).toBe('cannot_act_for');
    }
  });

  it('never revokes the bot’s own key, and isn’t taken over MCP', async () => {
    const w = await workspace();
    expect((await w.as(w.adaId).del('/me/key')).status).toBe(403);
    expect((await w.k.get('/me')).status).toBe(200);
    const mcp = await w.t.app.request('/api/mcp', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${w.bot.token}`,
        'sudo-acting-for': 'mbob',
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(mcp.status).toBe(400);
  });

  it('doesn’t replay one person’s answer to another with the same Idempotency-Key', async () => {
    const w = await workspace();
    const h = who => ({ 'sudo-acting-for': who, 'idempotency-key': 'same-key' });
    const a = await w.k.post('/tasks', { project: 'WEB', title: 'Once' }, h('mbob'));
    expect(a.status).toBe(201);
    // The same request for Gus is a different one: refused, not Bob's task replayed.
    const b = await w.k.post('/tasks', { project: 'WEB', title: 'Once' }, h('mgus'));
    expect(b.status).toBe(422);
    expect(b.headers.get('idempotent-replayed')).toBeNull();
  });
});

describe('the rate limit of a key acting for people', () => {
  it('is the bot’s, whoever it names, and leaves the people’s own budgets alone', async () => {
    const w = await workspace({ DISABLE_RATE_LIMIT: 'false', API_RATE_LIMIT: '3' });
    const statuses = [];
    for (const who of [w.adaId, w.adaId, 'mbob', 'mgus']) statuses.push((await w.as(who).get('/me')).status);
    // Three requests a minute for the key, not three per person it names.
    expect(statuses).toEqual([200, 200, 200, 429]);
    // Ada's own key still has its whole budget.
    const own = keyClient(w.t.app, await apiKey(w.ada));
    for (let i = 0; i < 3; i++) expect((await own.get('/me')).status).toBe(200);
  });
});

describe('who can make a key that acts for people', () => {
  it('only Owners; an ordinary bot key refuses the header', async () => {
    const w = await workspace();
    const made = await w.ann.post('/api/bots', { name: 'Ann Bot' });
    const id = made.body.id;
    const refused = await w.ann.post(`/api/bots/${id}/keys`, { name: 'K', scope: 'write', expiresInDays: null, password: PW, actsForPeople: true });
    expect(refused.status).toBe(403);
    const plain = await w.ann.post(`/api/bots/${id}/keys`, { name: 'K', scope: 'write', expiresInDays: null, password: PW });
    expect(plain.status).toBe(201);
    expect(plain.body.key.actsForPeople).toBe(false);
    const r = await keyClient(w.t.app, plain.body.token).get('/me', { 'sudo-acting-for': 'mbob' });
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('cannot_act_for');
  });

  it('stops acting for people when the Owner who made it is no longer an Owner', async () => {
    const w = await workspace();
    expect((await w.as('mbob').get('/me')).status).toBe(200);
    // Ann (Admin) promotes Bob to Owner, then Bob makes Ada an Admin.
    await w.as(w.adaId).patch('/members/mbob', { role: 'Owner' });
    expect((await w.as('mbob').patch(`/members/${w.adaId}`, { role: 'Admin' })).status).toBe(200);
    const r = await w.as('mbob').get('/me');
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('cannot_act_for');
  });

  it('keeps a read-only key read-only for the person it acts for', async () => {
    const w = await workspace();
    const ro = await bot(w.ada, { name: 'Reader', key: 'RO', scope: 'read', actsForPeople: true });
    const k = keyClient(w.t.app, ro.token);
    expect((await k.get('/me', { 'sudo-acting-for': w.adaId })).status).toBe(200);
    expect((await k.post('/tasks', { project: 'WEB', title: 'x' }, { 'sudo-acting-for': w.adaId })).status).toBe(403);
  });
});
