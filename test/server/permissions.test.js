import { describe, expect, it } from 'vitest';
import {
  account,
  apiKey,
  boot,
  del,
  joinAs,
  keyClient,
  listen,
  oks,
  oldDb,
  patch,
  project as baseProject,
  put,
  setup,
  task as baseTask,
  upload,
} from './helpers.js';
import { openDb } from '../../server/db.js';
import { runReminders } from '../../server/jobs.js';

const project = (id, extra) =>
  baseProject(
    id,
    id.toUpperCase().replace(/\d/g, d => 'ABCDEFGHIJ'[d]),
    { name: 'Project ' + id, desc: 'Secret plans for ' + id, milestones: [{ name: 'Launch', date: '2026-12-01' }], ...extra },
  );
let n = 200;
const task = (id, pid, extra) => baseTask(id, pid, { key: `X-${++n}`, title: 'Negotiate Acme price', ...extra });
const comment = (id, tid, text = 'hello') => ({ id, task: tid, by: 'x', at: Date.now(), text, re: {} });

/* Ada (Owner), Bob and Dan (Members), Cat (Admin) and Gus (Guest), all signed in. */
async function people() {
  const t = setup();
  const ada = await account(t);
  const join = (...who) => joinAs(t, ada.c, ...who);
  const bob = await join('mbob', 'Bob Lee', 'bob@example.com', 'Member');
  const dan = await join('mdan', 'Dan Day', 'dan@example.com', 'Member');
  const cat = await join('mcat', 'Cat Admin', 'cat@example.com', 'Admin');
  const gus = await join('mgus', 'Gus Guest', 'gus@example.com', 'Guest');
  return { t, ada: ada.c, adaId: ada.user.id, bob, dan, cat, gus };
}

describe('A1 share-dialog privacy', () => {
  it('setting access to private in the share dialog makes the project private, and either field keeps the other in step', async () => {
    const { ada, bob } = await people();
    const c = await ada.sync([put('projects', project('p1')), put('tasks', task('t1', 'p1'))]);
    expect(c.body.results[0].v).toMatchObject({ private: false, access: 'workspace' });
    expect((await boot(bob)).tasks).toHaveLength(1);

    const r = await ada.sync([patch('projects', 'p1', { access: 'private' })]);
    expect(r.body.results[0].v).toMatchObject({ private: true, access: 'private' });
    expect((await boot(bob)).tasks).toEqual([]);
    expect((await bob.sync([patch('tasks', 't1', { title: 'x' })])).body.results[0].ok).toBe(false);

    expect((await ada.sync([patch('projects', 'p1', { private: false })])).body.results[0].v).toMatchObject({ private: false, access: 'workspace' });
    expect((await ada.sync([put('projects', project('p2', { access: 'private' }))])).body.results[0].v).toMatchObject({ private: true, access: 'private' });
  });

  it('the migration makes projects saved with access "private" actually private, and aligns access everywhere', () => {
    const { file, raw } = oldDb('005');
    const ins = raw.prepare('INSERT INTO projects (id, data, created_at, updated_at) VALUES (?, ?, 0, 0)');
    ins.run('p1', JSON.stringify(project('p1', { access: 'private' })));
    ins.run('p2', JSON.stringify(project('p2', { private: true })));
    ins.run('p3', JSON.stringify(project('p3')));
    raw.close();

    const db = openDb(file);
    const got = Object.fromEntries(db.all('SELECT id, data FROM projects').map(r => [r.id, JSON.parse(r.data)]));
    expect(got.p1).toMatchObject({ private: true, access: 'private' });
    expect(got.p2).toMatchObject({ private: true, access: 'private' });
    expect(got.p3).toMatchObject({ private: false, access: 'workspace' });
    db.close();
  });
});

describe('A2 per-person project permissions', () => {
  it('enforces view, comment, edit and full access', async () => {
    const { t, ada, adaId, bob } = await people();
    await ada.sync([put('projects', project('p1', { members: ['mbob'], perms: { mbob: 'Can view' } })), put('tasks', task('t1', 'p1'))]);
    expect((await boot(ada)).projects[0].perms[adaId]).toBe('Full access'); // the creator

    // Can view: reads, nothing else.
    expect((await boot(bob)).tasks).toHaveLength(1);
    let r = await bob.sync([put('tasks', task('t2', 'p1')), patch('tasks', 't1', { title: 'x' }), put('comments', comment('c1', 't1'))]);
    expect(oks(r)).toEqual([false, false, false]);
    expect(r.body.results[0].error).toBe('You can only view this project.');
    expect((await upload(t, bob, { project: 'p1', name: 'a.txt' })).status).toBe(403);

    // Can comment: own comments, reactions and the "commented on" entry, but no task edits or files.
    await ada.sync([patch('projects', 'p1', { perms: { [adaId]: 'Full access', mbob: 'Can comment' } }), put('comments', comment('c0', 't1'))]);
    r = await bob.sync([
      put('comments', comment('c1', 't1')),
      put('activity', { id: 'a1', by: 'mbob', verb: 'commented on', task: 't1', project: 'p1', at: Date.now() }),
      patch('comments', 'c0', { re: { '👍': ['mbob'] } }),
      patch('tasks', 't1', { title: 'x' }),
      put('activity', { id: 'a2', by: 'mbob', verb: 'completed', task: 't1', project: 'p1', at: Date.now() }),
      put('events', { id: 'e1', title: 'Kickoff', date: '2026-11-02', time: '10:00', project: 'p1' }),
    ]);
    expect(oks(r)).toEqual([true, true, true, false, false, false]);
    expect((await bob.sync([patch('comments', 'c1', { text: 'edited' }), del('comments', 'c1')])).body.results.map(x => x.ok)).toEqual([true, true]);
    expect((await upload(t, bob, { project: 'p1', name: 'a.txt' })).status).toBe(403);

    // Can edit: tasks, files, events and views, but not the project's settings.
    await ada.sync([patch('projects', 'p1', { perms: { [adaId]: 'Full access', mbob: 'Can edit' } })]);
    r = await bob.sync([
      patch('tasks', 't1', { title: 'Edited' }),
      put('events', { id: 'e1', title: 'Kickoff', date: '2026-11-02', time: '10:00', project: 'p1' }),
      put('savedViews', { id: 'v1', project: 'p1', name: 'Mine', type: 'list', filters: [] }),
      patch('projects', 'p1', { name: 'Renamed' }),
      patch('projects', 'p1', { private: true }),
      patch('projects', 'p1', { members: ['mbob', 'mdan'] }),
      patch('projects', 'p1', { perms: { mbob: 'Full access' } }),
      patch('projects', 'p1', { archived: true }),
      del('projects', 'p1'),
    ]);
    expect(oks(r)).toEqual([true, true, true, true, false, false, false, false, false]);
    expect((await upload(t, bob, { project: 'p1', name: 'a.txt' })).status).toBe(201);

    // Full access: settings and deleting the project.
    await ada.sync([patch('projects', 'p1', { perms: { [adaId]: 'Full access', mbob: 'Full access' } })]);
    r = await bob.sync([patch('projects', 'p1', { members: ['mbob', 'mdan'], private: true }), del('projects', 'p1')]);
    expect(oks(r)).toEqual([true, true]);
  });

  it('nobody logs activity on a task they can’t open by naming a project they can', async () => {
    const { ada, bob } = await people();
    await ada.sync([
      put('projects', project('p1')),
      put('projects', project('sec', { private: true })),
      put('tasks', task('t1', 'p1')),
      put('tasks', task('t2', 'sec')),
    ]);
    const act = (id, tid, pid) => put('activity', { id, by: 'x', verb: 'completed', task: tid, project: pid, at: Date.now() });
    const r = await bob.sync([act('a1', 't2', 'p1'), act('a2', 't1', 'p1')]);
    expect(oks(r)).toEqual([false, true]);
    expect((await boot(ada)).activity.map(a => a.id)).not.toContain('a1');

    expect((await ada.sync([act('a4', { id: 't1' }, 'p1')])).body.results[0].status).toBe(400);

    // An entry logged before the task moved (both sent together, e.g. after being offline) goes with it.
    const moved = await ada.sync([patch('tasks', 't1', { project: 'sec' }), act('a3', 't1', 'p1')]);
    expect(moved.body.results[1]).toMatchObject({ ok: true, v: { project: 'sec' } });
  });

  it('defaults: the lead has full access, listed Guests comment, and any Member edits a workspace project', async () => {
    const { ada, bob, dan, gus } = await people();
    await ada.sync([put('projects', project('p1', { members: ['mgus'], lead: 'mbob' })), put('tasks', task('t1', 'p1'))]);
    expect(oks(await gus.sync([put('comments', comment('c1', 't1')), patch('tasks', 't1', { title: 'x' })]))).toEqual([true, false]);
    expect(oks(await dan.sync([patch('tasks', 't1', { title: 'Dan was here' }), patch('projects', 'p1', { private: true })]))).toEqual([true, false]);
    expect(oks(await bob.sync([patch('projects', 'p1', { private: true })]))).toEqual([true]);
  });
});

describe('A3 nobody can lock the owner out', () => {
  it('a Member cannot make a workspace project private to themselves', async () => {
    const { ada, bob } = await people();
    await ada.sync([put('projects', project('p1')), put('tasks', task('t1', 'p1'))]);
    const r = await bob.sync([patch('projects', 'p1', { private: true, members: ['mbob'] })]);
    expect(r.body.results[0]).toMatchObject({ ok: false, v: { private: false } });
    expect((await boot(ada)).tasks).toHaveLength(1);
  });

  it('Owners and Admins manage settings of a private project they are not in, without seeing its work', async () => {
    const { t, ada, adaId, bob, cat } = await people();
    await bob.sync([put('projects', project('p1', { private: true })), put('tasks', task('t1', 'p1')), put('comments', comment('c1', 't1'))]);
    const f = (await upload(t, bob, { project: 'p1', name: 'secret.txt' })).body.file;

    const d = await boot(ada);
    expect(d.projects[0]).toMatchObject({ id: 'p1', private: true, members: ['mbob'], perms: { mbob: 'Full access' } });
    expect(d.projects[0].desc).toBeUndefined();
    expect([d.tasks, d.comments, d.files]).toEqual([[], [], []]);
    expect((await ada.sync([patch('tasks', 't1', { title: 'x' })])).body.results[0]).toMatchObject({ ok: false, v: null });
    expect((await t.app.request(f.url, { headers: { cookie: ada.cookie } })).status).toBe(404);
    // Settings work; content doesn't.
    expect((await ada.sync([patch('projects', 'p1', { name: 'Renamed' })])).body.results[0].ok).toBe(false);
    const r = await ada.sync([patch('projects', 'p1', { members: ['mbob', adaId] })]);
    expect(r.body.results[0]).toMatchObject({ ok: true, v: { desc: 'Secret plans for p1' } });
    expect((await boot(ada)).tasks).toHaveLength(1);

    // An Admin can delete one they can't see.
    await bob.sync([put('projects', project('p2', { private: true }))]);
    expect((await cat.sync([del('projects', 'p2')])).body.results[0].ok).toBe(true);
  });
});

describe('A4 notifications respect project visibility', () => {
  it('mentions and @workspace in a private project do not reach non-members, and work cannot be assigned to them', async () => {
    const { t, ada, bob } = await people();
    await bob.sync([{ c: 'notifPrefs', k: 'patch', v: { mention_ws: true, email_comment: true } }]);
    await ada.sync([put('projects', project('sec', { private: true })), put('tasks', task('t1', 'sec'))]);
    await ada.sync([put('comments', comment('c1', 't1', 'Over to you @Bob Lee, and @workspace'))]);
    const r = await ada.sync([patch('tasks', 't1', { assignee: 'mbob' }), put('tasks', task('t2', 'sec', { assignee: 'mbob' }))]);
    expect(r.body.results.map(x => x.error)).toEqual(['Add Bob Lee to the project first.', 'Add Bob Lee to the project first.']);

    expect((await boot(bob)).notifs).toEqual([]);
    const mail = t.db.all("SELECT subject, body_text FROM outbox WHERE to_addr = 'bob@example.com'");
    expect(mail.map(m => m.subject)).toEqual([expect.stringMatching(/invited you/)]);
    expect(JSON.stringify(mail)).not.toContain('Acme');
  });

  it('reminders skip someone who has since lost access to the project', async () => {
    const { t, ada, adaId, bob } = await people();
    const now = Date.parse('2026-11-04T12:00:00Z');
    await bob.put('/api/me/state', { prefs: { tz: 'UTC' } });
    await ada.sync([
      put('projects', project('sec', { private: true, members: ['mbob'] })),
      put('tasks', task('t1', 'sec', { assignee: 'mbob', due: '2026-11-05' })),
    ]);
    await ada.sync([patch('projects', 'sec', { members: [adaId] })]);
    const before = (await boot(bob)).notifs.length;
    expect(runReminders(t, now)).toBe(0);
    expect((await boot(bob)).notifs).toHaveLength(before);
  });
});

describe('A5 private project records are not sent to everyone', () => {
  it('sends a stub to people who cannot see a project, nothing to Guests, and settings to Admins', async () => {
    const { ada, bob, cat, gus } = await people();
    await ada.sync([put('projects', project('sec', { private: true, lead: null })), put('projects', project('pub'))]);
    const stub = (await boot(bob)).projects.find(p => p.id === 'sec');
    expect(stub).toEqual({ id: 'sec', key: 'SEC', name: 'Project sec', icon: 'globe', color: 'indigo', lead: null, private: true, fav: false });
    expect((await boot(gus)).projects).toEqual([]);
    expect((await boot(gus)).projOrder).toEqual([]);
    const admin = (await boot(cat)).projects.find(p => p.id === 'sec');
    expect(Object.keys(admin).sort()).toEqual(['access', 'color', 'fav', 'icon', 'id', 'key', 'lead', 'members', 'name', 'perms', 'private']);
  });

  it('live updates and rejected changes follow the same rules', async () => {
    const { t, ada, adaId, bob } = await people();
    await ada.sync([put('projects', project('sec', { private: true })), put('tasks', task('t1', 'sec'))]);
    const seen = listen(t, 'mbob', 'mcat', 'mgus');
    await ada.sync([patch('projects', 'sec', { desc: 'Even more secret', milestones: [] })]);
    expect(seen.mbob).toEqual([{ c: 'projects', id: 'sec', v: expect.not.objectContaining({ desc: expect.anything() }) }]);
    expect(seen.mcat[0].v.members).toEqual([adaId]);
    expect(seen.mcat[0].v.desc).toBeUndefined();
    expect(seen.mgus).toEqual([]);
    // A refused write returns nothing about the hidden record.
    expect((await bob.sync([patch('tasks', 't1', { title: 'sneaky' })])).body.results[0].v).toBeNull();
    expect((await bob.sync([patch('projects', 'sec', { name: 'x' })])).body.results[0].v.desc).toBeUndefined();
  });
});

describe('A6 moving a task takes its comments, files and activity along', () => {
  it('re-scopes them and updates viewers of both projects', async () => {
    const { t, ada, adaId, bob, dan } = await people();
    await ada.sync([
      put('projects', project('one', { private: true, members: [adaId, 'mdan'] })),
      put('projects', project('two', { private: true, members: [adaId, 'mbob'] })),
      put('tasks', task('t1', 'one')),
      put('comments', comment('c1', 't1')),
      put('activity', { id: 'a1', by: adaId, verb: 'created', task: 't1', project: 'one', at: Date.now() }),
    ]);
    const f = (await upload(t, ada, { project: 'one', task: 't1', name: 'brief.txt' })).body.file;
    const seen = listen(t, 'mbob', 'mdan');

    const r = await ada.sync([patch('tasks', 't1', { project: 'two' })]);
    expect(r.body.results[0].v.key).toMatch(/^TWO-/);
    for (const [table, id] of [
      ['comments', 'c1'],
      ['files', f.id],
      ['activity', 'a1'],
    ]) {
      const row = t.db.get(`SELECT project_id, data FROM ${table} WHERE id = ?`, id);
      expect([row.project_id, JSON.parse(row.data).project]).toEqual(['two', 'two']);
    }
    const b = await boot(bob);
    // The upload logged a second entry for the task.
    expect([b.tasks.length, b.comments.length, b.files.length, b.activity.filter(a => a.task === 't1').length]).toEqual([1, 1, 1, 2]);
    expect((await t.app.request(f.url, { headers: { cookie: bob.cookie } })).status).toBe(200);
    expect((await boot(dan)).comments).toEqual([]);

    const by = (list, c) => list.filter(x => x.c === c);
    expect(by(seen.mbob, 'tasks')[0].v.project).toBe('two');
    expect(by(seen.mbob, 'comments')[0].v.project).toBe('two');
    expect(by(seen.mdan, 'tasks')).toEqual([{ c: 'tasks', id: 't1', v: null }]);
    expect(by(seen.mdan, 'comments')).toEqual([{ c: 'comments', id: 'c1', v: null }]);
    expect(by(seen.mdan, 'files')).toEqual([{ c: 'files', id: f.id, v: null }]);
  });

  it('needs edit rights in both projects', async () => {
    const { ada, adaId, bob } = await people();
    await ada.sync([
      put('projects', project('one', { members: [adaId, 'mbob'] })),
      put('projects', project('two', { members: [adaId, 'mbob'], perms: { mbob: 'Can view' } })),
      put('tasks', task('t1', 'one')),
    ]);
    const r = await bob.sync([patch('tasks', 't1', { project: 'two' })]);
    expect(r.body.results[0]).toMatchObject({ ok: false, error: 'You can only view this project.', v: { project: 'one' } });
  });
});

describe('what Members may do (Settings → Permissions)', () => {
  const invite = (id, role = 'Guest') =>
    put('members', { id, name: id, email: `${id}@example.com`, role, team: '', title: '', c: '#6B7280', status: 'invited', tz: '' });
  const only = what => ({ ok: false, status: 403, error: `Only Owners and Admins can ${what} in this workspace.` });

  it('turning off “Members can create projects” stops Members, copies and keys included, but not Admins', async () => {
    const { t, ada, bob, cat, gus } = await people();
    const seen = listen(t, 'mbob');
    await ada.sync([put('projects', project('p1'))]);
    const keyed = keyClient(t.app, await apiKey(bob));
    expect((await bob.sync([put('projects', project('p2'))])).body.results[0].ok).toBe(true);
    expect((await keyed.get('/workspace')).body).toMatchObject({ membersCreateProjects: true, membersInvite: true });

    // Only an Owner or Admin may flip it; everyone's app hears of it.
    expect((await bob.sync([{ c: 'ws', k: 'patch', v: { membersCreateProjects: false } }])).body.results[0].ok).toBe(false);
    expect((await cat.sync([{ c: 'ws', k: 'patch', v: { membersCreateProjects: false } }])).body.results[0].ok).toBe(true);
    expect(seen.mbob.findLast(c => c.c === 'ws').v).toMatchObject({ membersCreateProjects: false });
    expect((await boot(bob)).ws.membersCreateProjects).toBe(false);

    expect((await bob.sync([put('projects', project('p3'))])).body.results[0]).toMatchObject(only('create projects'));
    expect((await keyed.post('/projects', { name: 'By key' })).status).toBe(403);
    expect((await keyed.post('/projects/PB/duplicate', {})).status).toBe(403);
    expect((await gus.sync([put('projects', project('p4'))])).body.results[0].error).toBe("Guests can't create projects.");
    expect((await cat.sync([put('projects', project('p5'))])).body.results[0].ok).toBe(true);
    // What they already have still works, and inviting has its own switch.
    expect((await bob.sync([patch('projects', 'p2', { name: 'Renamed' }), invite('mnew')])).body.results.map(x => x.ok)).toEqual([true, true]);
  });

  it('turning off “Members can invite people” stops invites to any role, and resending one', async () => {
    const { t, ada, bob, cat } = await people();
    await bob.sync([invite('mone')]);
    const admin = keyClient(t.app, await apiKey(ada));
    expect((await admin.patch('/workspace', { membersInvite: false })).body).toMatchObject({ membersCreateProjects: true, membersInvite: false });

    const r = await bob.sync([invite('mtwo'), invite('mthree', 'Member')]);
    expect(r.body.results).toMatchObject([
      { ok: false, status: 403, error: 'Only Owners and Admins can invite people to this workspace.' },
      { ok: false, status: 403 },
    ]);
    expect((await bob.post('/api/members/mone/resend-invite')).status).toBe(403);
    expect((await keyClient(t.app, await apiKey(bob)).post('/members', { email: 'four@example.com' })).status).toBe(403);
    expect((await cat.sync([invite('mfive')])).body.results[0].ok).toBe(true);
    expect((await cat.post('/api/members/mone/resend-invite')).status).toBe(200);

    await admin.patch('/workspace', { membersInvite: true });
    expect((await bob.sync([invite('mtwo')])).body.results[0].ok).toBe(true);
  });

  it('an app from before the switches that saves the whole workspace leaves them as they are', async () => {
    const { ada, bob } = await people();
    await ada.sync([{ c: 'ws', k: 'patch', v: { membersCreateProjects: false } }]);
    expect((await ada.sync([{ c: 'ws', k: 'put', v: { name: 'Renamed', c: '#5A67D8' } }])).body.results[0].ok).toBe(true);
    expect((await boot(bob)).ws).toMatchObject({ name: 'Renamed', membersCreateProjects: false });
  });
});
