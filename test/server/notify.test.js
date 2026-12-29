import { describe, expect, it } from 'vitest';
import { account, apiKey, keyClient, setup } from './helpers.js';
import { runDigests, runReminders } from '../../server/jobs.js';
import { migrate } from '../../server/db.js';

const P = { id: 'p1', key: 'WEB', name: 'Web', icon: 'globe', color: 'indigo', status: 'active', team: '', lead: null, members: [], desc: '', milestones: [] };
const T = (id, extra = {}) => ({
  id,
  key: 'WEB-' + (200 + Number(id.slice(1))),
  project: 'p1',
  title: 'Task ' + id,
  status: 'todo',
  assignee: null,
  priority: 'none',
  labels: [],
  subtasks: [],
  attachments: [],
  deps: [],
  desc: '',
  created: 1,
  updated: 1,
  order: 1,
  ...extra,
});

async function pair() {
  const t = setup();
  const ada = await account(t);
  await ada.c.sync([
    {
      c: 'members',
      id: 'mbob',
      k: 'put',
      v: { id: 'mbob', name: 'Bob Lee', email: 'bob@example.com', role: 'Member', team: 'eng', title: '', c: '#6B7280', status: 'invited', tz: '' },
    },
    { c: 'projects', id: 'p1', k: 'put', v: P },
  ]);
  const bob = await account(t, { name: 'Bob Lee', email: 'bob@example.com', invite: t.lastLink('bob@example.com').split('#invite/')[1] });
  const mails = to => t.db.all('SELECT subject, body_text, link FROM outbox WHERE to_addr = ? ORDER BY id', to);
  const notifs = async c => (await c.get('/api/bootstrap')).body.data.notifs;
  return { t, ada: ada.c, adaId: ada.user.id, bob: bob.c, mails, notifs };
}

describe('notification preferences', () => {
  it('emails assignments and mentions by default, with a link to the task', async () => {
    const { ada, mails } = await pair();
    await ada.sync([{ c: 'tasks', id: 't1', k: 'put', v: T('t1', { assignee: 'mbob' }) }]);
    await ada.sync([{ c: 'comments', id: 'c1', k: 'put', v: { id: 'c1', task: 't1', by: 'x', at: 1, text: 'Ping @Bob Lee', re: {} } }]);
    const m = mails('bob@example.com').slice(1); // the first is the invite
    expect(m.map(x => x.subject)).toEqual(['Ada Owner assigned you WEB-201: Task t1', 'Ada Owner mentioned you in WEB-201: Task t1']);
    expect(m[0].link).toBe('http://app.test/#task/WEB-201');
  });

  it('respects switched-off preferences for the app and for email', async () => {
    const { ada, bob, mails, notifs } = await pair();
    await bob.sync([{ c: 'notifPrefs', k: 'patch', v: { assign_self: false, email_mention: false } }]);
    await ada.sync([{ c: 'tasks', id: 't1', k: 'put', v: T('t1', { assignee: 'mbob' }) }]);
    await ada.sync([{ c: 'comments', id: 'c1', k: 'put', v: { id: 'c1', task: 't1', by: 'x', at: 1, text: 'Ping @Bob Lee', re: {} } }]);
    expect((await notifs(bob)).map(n => n.type)).toEqual(['mention']);
    expect(mails('bob@example.com')).toHaveLength(1);
  });

  it('reaches whole teams with @Team and everyone with @workspace only when they opt in', async () => {
    const { ada, bob, notifs } = await pair();
    await ada.sync([{ c: 'tasks', id: 't1', k: 'put', v: T('t1') }]);
    await ada.sync([{ c: 'comments', id: 'c1', k: 'put', v: { id: 'c1', task: 't1', by: 'x', at: 1, text: '@Engineering please look', re: {} } }]);
    expect((await notifs(bob)).map(n => n.type)).toEqual(['mention']);
    await ada.sync([{ c: 'comments', id: 'c2', k: 'put', v: { id: 'c2', task: 't1', by: 'x', at: 1, text: 'Heads up @workspace', re: {} } }]);
    expect(await notifs(bob)).toHaveLength(1);
    await bob.sync([{ c: 'notifPrefs', k: 'patch', v: { mention_ws: true } }]);
    await ada.sync([{ c: 'comments', id: 'c3', k: 'put', v: { id: 'c3', task: 't1', by: 'x', at: 1, text: 'Heads up @workspace', re: {} } }]);
    expect(await notifs(bob)).toHaveLength(2);
  });
});

describe('who a comment names', () => {
  it('the longest name after the @ wins, for people and teams; every other form still reaches them', async () => {
    const { t, ada, bob, notifs } = await pair();
    const person = (id, name, team = '') => ({ id, name, email: `${id}@example.com`, role: 'Member', team, title: '', c: '#6B7280', status: 'active', tz: '' });
    const team = (id, name) => ({ id, name, icon: 'code', c: '#3B82C4', desc: '' });
    t.db.tx(() => {
      for (const m of [person('msam', 'Sam', 'web'), person('msamuel', 'Samuel Lee', 'webops')]) t.repo.put('members', m);
      t.repo.put('members', { ...person('mgone', 'Sam Stone'), status: 'invited' });
      for (const x of [team('web', 'Web'), team('webops', 'Web Ops'), team('bobs', 'Bob Lee Fans')]) t.repo.put('teams', x);
    });
    await ada.sync([{ c: 'tasks', id: 't1', k: 'put', v: T('t1') }]);
    let n = 0;
    const reached = async text => {
      t.db.run('DELETE FROM notifications');
      const id = 'c' + ++n;
      const r = await ada.sync([{ c: 'comments', id, k: 'put', v: { id, task: 't1', by: 'x', at: 1, text, re: {} } }]);
      expect(r.body.results[0].ok).toBe(true);
      return t.db.all('SELECT user_id FROM notifications ORDER BY user_id').map(x => x.user_id);
    };
    expect(await reached('@Samuel Lee please look')).toEqual(['msamuel']);
    expect(await reached('@Web Ops please look')).toEqual(['msamuel']);
    // Someone it can't reach yet, and a team named after a person, are still who is meant.
    expect(await reached('@Sam Stone please look')).toEqual([]);
    expect(await reached('@Bob Lee Fans please look')).toEqual([]);
    // Both named, in either order; next to punctuation, inside a word, more than once.
    expect(await reached('@Sam, @Samuel Lee')).toEqual(['msam', 'msamuel']);
    expect(await reached('(@Samuel Lee/@Sam)')).toEqual(['msam', 'msamuel']);
    expect(await reached('@@Sam’s and cc@Sam')).toEqual(['msam']);
    expect(await reached('@Samuel')).toEqual(['msam']);
    expect(await reached('@Web')).toEqual(['msam']);
    expect(await reached('me@example.com')).toEqual([]);
    expect(await notifs(bob)).toEqual([]);
  });
});

describe('scheduled jobs', () => {
  it('reminds assignees the day before a task is due and once when it is overdue', async () => {
    const { t, ada, bob, notifs } = await pair();
    const now = Date.parse('2026-11-04T12:00:00Z');
    await bob.put('/api/me/state', { prefs: { tz: 'UTC' } });
    await ada.sync([
      { c: 'tasks', id: 't1', k: 'put', v: T('t1', { assignee: 'mbob', due: '2026-11-05' }) },
      { c: 'tasks', id: 't2', k: 'put', v: T('t2', { assignee: 'mbob', due: '2026-11-01' }) },
      { c: 'tasks', id: 't3', k: 'put', v: T('t3', { assignee: 'mbob', due: '2026-11-01', status: 'done' }) },
      { c: 'tasks', id: 't4', k: 'put', v: T('t4', { assignee: 'mbob', due: '2026-11-20' }) },
    ]);
    const before = (await notifs(bob)).length;
    expect(runReminders(t, now)).toBe(2);
    expect(runReminders(t, now + 60_000)).toBe(0);
    const n = (await notifs(bob)).slice(0, (await notifs(bob)).length - before);
    expect(n.map(x => [x.task, x.text, x.by]).sort()).toEqual([
      ['t1', 'is due tomorrow', null],
      ['t2', 'is overdue', null],
    ]);
  });

  it('reminds nobody about work in an archived project, until it is restored', async () => {
    const { t, ada, bob } = await pair();
    const now = Date.parse('2026-11-04T12:00:00Z');
    await bob.put('/api/me/state', { prefs: { tz: 'UTC' } });
    await ada.sync([
      { c: 'tasks', id: 't1', k: 'put', v: T('t1', { assignee: 'mbob', due: '2026-11-05' }) },
      { c: 'tasks', id: 't2', k: 'put', v: T('t2', { assignee: 'mbob', due: '2026-11-01' }) },
    ]);
    const archive = archived => ada.sync([{ c: 'projects', id: 'p1', k: 'patch', v: { archived } }]);
    await archive(true);
    expect(runReminders(t, now)).toBe(0);
    await archive(false);
    expect(runReminders(t, now)).toBe(2);
  });

  it('sends a weekday digest after 8:00 local time, once a day, only with unread news', async () => {
    const { t, ada, bob, mails } = await pair();
    await bob.put('/api/me/state', { prefs: { tz: 'Asia/Kolkata' } });
    await bob.sync([{ c: 'notifPrefs', k: 'patch', v: { email_digest: true } }]);
    await ada.sync([{ c: 'tasks', id: 't1', k: 'put', v: T('t1', { assignee: 'mbob' }) }]);
    const thu9 = Date.parse('2026-11-05T03:30:00Z'); // Thursday 09:00 in Kolkata
    t.db.run("UPDATE notifications SET created_at = ? WHERE user_id = 'mbob'", thu9 - 3_600_000);
    const digests = () => mails('bob@example.com').filter(m => m.subject.startsWith('Your Sudo Tracker digest'));

    expect(runDigests(t, thu9 - 2.5 * 3_600_000)).toBe(0); // 06:30: too early
    expect(runDigests(t, thu9)).toBe(1);
    expect(runDigests(t, thu9 + 600_000)).toBe(0); // already sent today
    expect(digests()).toHaveLength(1);
    expect(digests()[0].body_text).toContain('• Ada Owner assigned you WEB-201: Task t1');
    expect(runDigests(t, Date.parse('2026-11-07T03:30:00Z'))).toBe(0); // Saturday
  });

  /* The digest uses the push and email headline: a complete phrase for every kind, and one that
     names nothing when the task has since been deleted. */
  it('digest lines read as complete phrases, including status changes and deleted tasks', async () => {
    const { t, ada, bob, mails } = await pair();
    await bob.put('/api/me/state', { prefs: { tz: 'Asia/Kolkata' } });
    await bob.sync([{ c: 'notifPrefs', k: 'patch', v: { email_digest: true } }]);
    await ada.sync([
      { c: 'tasks', id: 't1', k: 'put', v: T('t1', { assignee: 'mbob' }) },
      { c: 'tasks', id: 't2', k: 'put', v: T('t2', { assignee: 'mbob', due: '2026-11-01' }) },
      { c: 'tasks', id: 't3', k: 'put', v: T('t3', { title: 'Secret plan' }) },
    ]);
    await ada.sync([{ c: 'tasks', id: 't1', k: 'patch', v: { status: 'review' } }]);
    await ada.sync([{ c: 'comments', id: 'c1', k: 'put', v: { id: 'c1', task: 't3', by: 'x', at: 1, text: 'See @Bob Lee', re: {} } }]);
    // 00:30 on Wednesday in Kolkata is still Tuesday in UTC.
    runReminders(t, Date.parse('2026-11-03T19:00:00Z'));
    await ada.sync([
      { c: 'tasks', id: 't2', k: 'del' },
      { c: 'tasks', id: 't3', k: 'del' },
    ]);
    const thu9 = Date.parse('2026-11-05T03:30:00Z'); // Thursday 09:00 in Kolkata
    t.db.run("UPDATE notifications SET created_at = ? WHERE user_id = 'mbob'", thu9 - 3_600_000);
    expect(runDigests(t, thu9)).toBe(1);
    const body = mails('bob@example.com').find(m => m.subject.startsWith('Your Sudo Tracker digest')).body_text;
    expect(body).toContain('• Ada Owner moved WEB-201 to Review: Task t1');
    expect(body).toContain('• Ada Owner assigned you WEB-201: Task t1');
    expect(body).toContain('• Ada Owner mentioned you in a task that’s since been deleted');
    expect(body).toContain('• A task that’s since been deleted is overdue');
    expect(body).not.toContain('Secret plan');
    expect(body).not.toMatch(/ in\n|• is overdue/);
  });

  it('reminds whoever an overdue task is reassigned to', async () => {
    const { t, ada, adaId, bob, notifs } = await pair();
    const now = Date.parse('2026-11-04T12:00:00Z');
    await ada.sync([{ c: 'tasks', id: 't1', k: 'put', v: T('t1', { assignee: 'mbob', due: '2026-11-01' }) }]);
    expect(runReminders(t, now)).toBe(1);
    await ada.sync([{ c: 'tasks', id: 't1', k: 'patch', v: { assignee: adaId } }]);
    const before = (await notifs(ada)).length;
    expect(runReminders(t, now + 60_000)).toBe(1);
    expect((await notifs(ada)).length - before).toBe(1);
    expect((await notifs(ada))[0]).toMatchObject({ task: 't1', text: 'is overdue' });
    expect(runReminders(t, now + 120_000)).toBe(0);
    // Back to the first assignee: already reminded about this due date.
    await ada.sync([{ c: 'tasks', id: 't1', k: 'patch', v: { assignee: 'mbob' } }]);
    const bobs = (await notifs(bob)).length;
    expect(runReminders(t, now + 180_000)).toBe(0);
    expect((await notifs(bob)).length).toBe(bobs);
  });

  it('covers everything since the last digest, so Monday’s includes the weekend', async () => {
    const { t, ada, bob, mails } = await pair();
    const H = 3_600_000;
    await bob.put('/api/me/state', { prefs: { tz: 'UTC' } });
    await bob.sync([{ c: 'notifPrefs', k: 'patch', v: { email_digest: true } }]);
    const fri9 = Date.parse('2026-11-06T09:00:00Z');
    const mon9 = Date.parse('2026-11-09T09:00:00Z');
    expect(runDigests(t, fri9)).toBe(0); // nothing yet, but Friday's digest is done
    await ada.sync([{ c: 'tasks', id: 't1', k: 'put', v: T('t1', { assignee: 'mbob' }) }]);
    await ada.sync([{ c: 'tasks', id: 't2', k: 'put', v: T('t2', { assignee: 'mbob' }) }]);
    const at = (task, ms) => t.db.run("UPDATE notifications SET created_at = ? WHERE user_id = 'mbob' AND json_extract(data, '$.task') = ?", ms, task);
    at('t1', fri9 + 6 * H); // Friday afternoon
    at('t2', mon9 - 30 * H); // Sunday
    expect(runDigests(t, mon9)).toBe(1);
    const digest = mails('bob@example.com').find(m => m.subject.startsWith('Your Sudo Tracker digest'));
    expect(digest.subject).toBe('Your Sudo Tracker digest: 2 updates');
    expect(digest.body_text).toContain('since your last digest');
    // Tuesday's starts where Monday's ended.
    expect(runDigests(t, mon9 + 24 * H)).toBe(0);
  });
});

describe('notifications about projects someone can no longer see', () => {
  it('leave their inbox in the app and the API, and come back with access', async () => {
    const { t, ada, bob, notifs } = await pair();
    const sec = { ...P, id: 'p2', key: 'SEC', name: 'Secret', private: true, members: ['mbob'] };
    await ada.sync([{ c: 'projects', id: 'p2', k: 'put', v: sec }]);
    await ada.sync([
      { c: 'tasks', id: 't1', k: 'put', v: T('t1', { assignee: 'mbob' }) },
      { c: 'tasks', id: 't2', k: 'put', v: T('t2', { key: 'SEC-1', project: 'p2', title: 'Acquire Initech', assignee: 'mbob' }) },
    ]);
    const api = keyClient(t.app, await apiKey(bob));
    const inbox = async () => (await api.get('/notifications')).body.data.map(n => n.task);
    expect((await notifs(bob)).map(n => n.task).sort()).toEqual(['t1', 't2']);
    expect((await inbox()).sort()).toEqual(['t1', 't2']);
    const hidden = (await notifs(bob)).find(n => n.task === 't2').id;

    await ada.sync([{ c: 'projects', id: 'p2', k: 'patch', v: { members: [] } }]);
    expect((await notifs(bob)).map(n => n.task)).toEqual(['t1']);
    expect(await inbox()).toEqual(['t1']);
    expect((await api.patch(`/notifications/${hidden}`, { read: true })).status).toBe(404);
    expect((await api.post('/notifications/read-all', {})).body).toEqual({ updated: 1 });

    await ada.sync([{ c: 'projects', id: 'p2', k: 'patch', v: { members: ['mbob'] } }]);
    expect((await inbox()).sort()).toEqual(['t1', 't2']);
  });

  it('keep access requests for an Owner who can’t open the private project', async () => {
    const { t, ada, adaId, bob, notifs } = await pair();
    const sec = { ...P, id: 'p2', key: 'SEC', name: 'Secret', private: true };
    await ada.sync([{ c: 'projects', id: 'p2', k: 'put', v: sec }]);
    await ada.sync([{ c: 'projects', id: 'p2', k: 'patch', v: { members: [] } }]);
    expect((await bob.post('/api/projects/p2/request-access')).status).toBe(200);
    const api = keyClient(t.app, await apiKey(ada));
    const requests = async () => (await api.get('/notifications')).body.data.filter(n => n.project === 'p2').map(n => n.text);
    expect(await requests()).toEqual(['requested access to Secret']);
    expect((await notifs(ada)).filter(n => n.project === 'p2')).toHaveLength(1);

    // One sent before requests were marked is marked by migration 020.
    t.db.run(`UPDATE notifications SET data = json_remove(data, '$.access') WHERE user_id = ?`, adaId);
    expect(await requests()).toEqual([]);
    t.db.run("DELETE FROM schema_migrations WHERE name = '020_access_request_notifs.sql'");
    migrate(t.db.raw);
    expect(await requests()).toEqual(['requested access to Secret']);
  });
});
