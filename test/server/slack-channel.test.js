/* A project's Slack channel: set from the app (sync) and the API, by Members who can edit the
   project, and one channel serves one project. */
import { describe, expect, it } from 'vitest';
import { account, apiKey, keyClient, setup } from './helpers.js';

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
const put = (c, v) => ({ c, id: v.id, k: 'put', v });
const patch = (c, id, v) => ({ c, id, k: 'patch', v });

/* Ada (Owner); Bob (Member) who can edit WEB and only view DOCS; Gus (Guest) who can edit WEB. */
async function workspace() {
  const t = setup();
  const ada = await account(t);
  const join = async (id, name, email, role) => {
    await ada.c.sync([put('members', { id, name, email, role, team: '', title: '', c: '#6B7280', status: 'invited', tz: '' })]);
    return (await account(t, { name, email, invite: t.lastLink(email).split('#invite/')[1] })).c;
  };
  const bob = await join('mbob', 'Bob Lee', 'bob@example.com', 'Member');
  const gus = await join('mgus', 'Gus Guest', 'gus@example.com', 'Guest');
  const r = await ada.c.sync([
    put('projects', project('pweb', 'WEB', { members: ['mgus'], perms: { mgus: 'Can edit' } })),
    put('projects', project('pdoc', 'DOCS', { perms: { mbob: 'Can view' }, members: ['mbob'], private: true })),
    put('projects', project('pops', 'OPS')),
  ]);
  expect(r.body.results.every(x => x.ok)).toBe(true);
  const key = async c => keyClient(t.app, await apiKey(c));
  return { t, ada: await key(ada.c), adaApp: ada.c, bob: await key(bob), bobApp: bob, gus: await key(gus) };
}

describe('a project’s Slack channel', () => {
  it('is set from the API by id or link, read back on the project, and cleared with null', async () => {
    const { bob, ada } = await workspace();
    let r = await bob.patch('/projects/WEB', { slackChannel: 'https://sudo.slack.com/archives/C0123ABCD' });
    expect(r.status).toBe(200);
    expect(r.body.slackChannel).toBe('C0123ABCD');
    expect((await ada.get('/projects/WEB')).body.slackChannel).toBe('C0123ABCD');
    expect((await ada.get('/projects/OPS')).body.slackChannel).toBeNull();

    r = await bob.patch('/projects/WEB', { slackChannel: null });
    expect(r.status).toBe(200);
    expect(r.body.slackChannel).toBeNull();
  });

  it('refuses what isn’t a channel id or link, such as a channel’s name', async () => {
    const { bob } = await workspace();
    for (const v of ['#general', 'general', 'not a channel']) {
      const r = await bob.patch('/projects/WEB', { slackChannel: v });
      expect(r.status).toBe(400);
    }
    expect((await bob.get('/projects/WEB')).body.slackChannel).toBeNull();
  });

  it('links a channel to one project only', async () => {
    const { ada } = await workspace();
    expect((await ada.patch('/projects/WEB', { slackChannel: 'C0123ABCD' })).status).toBe(200);
    const r = await ada.patch('/projects/OPS', { slackChannel: 'C0123ABCD' });
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toMatch(/already linked to another project/);
    expect((await ada.get('/projects/OPS')).body.slackChannel).toBeNull();
    // Once WEB lets it go, OPS can have it.
    await ada.patch('/projects/WEB', { slackChannel: null });
    expect((await ada.patch('/projects/OPS', { slackChannel: 'C0123ABCD' })).body.slackChannel).toBe('C0123ABCD');
  });

  it('is set only by Members and up who can edit the project', async () => {
    const { gus, bob } = await workspace();
    // Gus can edit WEB's tasks, but Guests don't link channels (as in Slack's `/sudo project`).
    expect((await gus.patch('/projects/WEB', { slackChannel: 'C0123ABCD' })).status).toBe(403);
    // Bob can only view DOCS.
    expect((await bob.patch('/projects/DOCS', { slackChannel: 'C0123ABCD' })).status).toBe(403);
    expect((await bob.get('/projects/WEB')).body.slackChannel).toBeNull();
  });

  it('is set from the app (a sync batch) under the same rules', async () => {
    const { adaApp, bobApp, ada } = await workspace();
    let r = await bobApp.sync([patch('projects', 'pweb', { slackChannel: 'G0123ABCD' })]);
    expect(r.body.results[0].ok).toBe(true);
    expect((await ada.get('/projects/WEB')).body.slackChannel).toBe('G0123ABCD');
    r = await adaApp.sync([patch('projects', 'pops', { slackChannel: 'G0123ABCD' })]);
    expect(r.body.results[0].ok).toBe(false);
    r = await adaApp.sync([patch('projects', 'pops', { slackChannel: 'general' })]);
    expect(r.body.results[0].ok).toBe(false);
    expect((await ada.get('/projects/OPS')).body.slackChannel).toBeNull();
  });

  it('isn’t carried to a duplicate of the project', async () => {
    const { ada } = await workspace();
    await ada.patch('/projects/WEB', { slackChannel: 'C0123ABCD' });
    const r = await ada.post('/projects/WEB/duplicate');
    expect(r.status).toBe(201);
    expect(r.body.slackChannel).toBeNull();
  });
});
