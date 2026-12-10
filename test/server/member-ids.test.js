import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { PW, account, setup } from './helpers.js';
import { migrate } from '../../server/db.js';

const put = (c, v) => ({ c, id: v.id, k: 'put', v });
const patch = (c, id, v) => ({ c, id, k: 'patch', v });
const invite = (id, email) =>
  put('members', { id, name: email.split('@')[0], email, role: 'Member', team: '', title: '', c: '#6B7280', status: 'invited', tz: '' });
const project = {
  id: 'p1',
  key: 'WEB',
  name: 'Web',
  icon: 'globe',
  color: 'indigo',
  status: 'active',
  team: '',
  lead: null,
  start: null,
  due: null,
  desc: '',
  members: [],
  milestones: [],
};
const task = {
  id: 't1',
  key: 'WEB-1',
  project: 'p1',
  title: 'Budget',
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
};

/* Ada (Owner), Bob (who comments, then leaves) and Dan, both Members. */
async function workspace() {
  const t = setup();
  const ada = await account(t);
  const join = async (id, name, email) => {
    await ada.c.sync([invite(id, email)]);
    return (await account(t, { name, email, invite: t.lastLink(email).split('#invite/')[1] })).c;
  };
  const bob = await join('mbob', 'Bob Lee', 'bob@example.com');
  const dan = await join('mdan', 'Dan Day', 'dan@example.com');
  await ada.c.sync([put('projects', project), put('tasks', task)]);
  await bob.sync([put('comments', { id: 'c1', task: 't1', by: 'mbob', at: Date.now(), text: 'Approved the budget', re: {} })]);
  return { t, ada: ada.c, bob, dan };
}
const commentText = t => JSON.parse(t.db.get('SELECT data FROM comments WHERE id = ?', 'c1').data).text;

describe('a member id that belonged to someone who left', () => {
  it('can’t be given to a newcomer, so nobody inherits their comments and history', async () => {
    const { t, ada, dan } = await workspace();
    expect((await ada.sync([{ c: 'members', id: 'mbob', k: 'del' }])).body.results[0].ok).toBe(true);

    const r = await dan.sync([invite('mbob', 'eve@example.com')]);
    expect(r.body.results[0]).toMatchObject({ ok: false, status: 409 });
    expect(t.lastLink('eve@example.com')).toBeUndefined();

    // A fresh id works, and the newcomer can't touch Bob's comment.
    expect((await dan.sync([invite('meve', 'eve@example.com')])).body.results[0].ok).toBe(true);
    const eve = (await account(t, { name: 'Eve', email: 'eve@example.com', invite: t.lastLink('eve@example.com').split('#invite/')[1] })).c;
    expect((await eve.sync([patch('comments', 'c1', { text: 'Rejected the budget' })])).body.results[0].ok).toBe(false);
    expect(commentText(t)).toBe('Approved the budget');
  });

  it('is retired too when someone deletes their own account', async () => {
    const { t, bob, dan } = await workspace();
    expect((await bob.post('/api/auth/account/delete', { password: PW })).status).toBe(200);
    expect((await dan.sync([invite('mbob', 'eve@example.com')])).body.results[0]).toMatchObject({ ok: false, status: 409 });
    expect(commentText(t)).toBe('Approved the budget');
  });

  it('is retired by the migration when records still name someone who already left', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-mig-'));
    const migs = path.resolve('server/migrations');
    for (const f of fs.readdirSync(migs).filter(f => f < '016')) fs.symlinkSync(path.join(migs, f), path.join(dir, f));
    const db = new DatabaseSync(':memory:');
    migrate(db, dir);
    const row = db.prepare('INSERT INTO comments (id, project_id, data, created_at, updated_at) VALUES (?, ?, ?, 0, 0)');
    row.run('c1', 'p1', JSON.stringify({ id: 'c1', task: 't1', by: 'mgone', text: 'hi' }));
    row.run('c2', 'p1', JSON.stringify({ id: 'c2', task: 't1', by: 'mhere', text: 'hi' }));
    db.prepare('INSERT INTO members (id, data, created_at, updated_at) VALUES (?, ?, 0, 0)').run(
      'mhere',
      JSON.stringify({ id: 'mhere', email: 'h@example.com' }),
    );
    db.prepare('INSERT INTO activity (id, project_id, data, created_at, updated_at) VALUES (?, ?, ?, 0, 0)').run(
      'a1',
      'p1',
      JSON.stringify({ id: 'a1', by: 'mold' }),
    );

    migrate(db);
    expect(
      db
        .prepare('SELECT id FROM retired_members ORDER BY id')
        .all()
        .map(r => r.id),
    ).toEqual(['mgone', 'mold']);
  });
});
