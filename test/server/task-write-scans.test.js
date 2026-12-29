/* Creating and deleting tasks reads only what it needs, not every task in the workspace once per
   task: that ran inside the write transaction and stopped the server for everyone (a bulk delete of
   200 tasks took seconds with thousands of tasks). What it decides (keys, order, dependencies) is unchanged. */
import { describe, expect, it } from 'vitest';
import { account, apiKey, keyClient, setup } from './helpers.js';

const project = (id, key) => ({ id, key, name: key, icon: 'globe', color: 'indigo', status: 'active', team: '', lead: null, start: null, due: null, desc: '', members: [], milestones: [] }); // prettier-ignore
const task = (id, p, n, more = {}) => ({ id, key: `${p.key}-${n}`, project: p.id, title: 'Task ' + n, status: 'todo', assignee: null, priority: 'none', due: null, start: null, labels: [], subtasks: [], attachments: [], deps: [], desc: '', estimate: null, created: 1, updated: 1, order: n, recur: null, ...more }); // prettier-ignore
const WEB = project('pweb', 'WEB');
const WEBX = project('pwebx', 'WEBX');
const put = (c, v) => ({ c, id: v.id, k: 'put', v });
const del = id => ({ c: 'tasks', id, k: 'del' });

async function workspace() {
  const t = setup();
  const { c } = await account(t);
  await c.sync([put('projects', WEB), put('projects', WEBX)]);
  return { t, c, stored: id => t.repo.get('tasks', id), seed: tasks => t.db.tx(() => tasks.forEach(x => t.repo.put('tasks', x, x.project))) };
}

describe('creating tasks', () => {
  it('numbers a task after the highest key of its own project, not of one whose key starts the same', async () => {
    const { t, c, seed } = await workspace();
    seed([task('a', WEB, 340), task('b', WEB, 99), task('x', WEBX, 9000)]);
    const api = keyClient(t.app, await apiKey(c));
    expect((await api.post('/tasks', { project: 'WEB', title: 'By API' })).body.key).toBe('WEB-341');
    // The app's own number is already taken: the next free one, from the same rule.
    const r = await c.sync([put('tasks', task('n1', WEB, 340)), put('tasks', task('n2', WEB, 340))]);
    expect(r.body.results.map(x => x.v.key)).toEqual(['WEB-342', 'WEB-343']);
    expect((await api.post('/tasks', { project: 'WEBX', title: 'Other' })).body.key).toBe('WEBX-9001');
  });

  it('reuses the lowest free number once a project’s numbers run out', async () => {
    const { c, seed } = await workspace();
    seed([task('last', WEB, 9_999_999), task('first', WEB, 201)]);
    const r = await c.sync([put('tasks', task('n', WEB, 9_999_999))]);
    expect(r.body.results[0].v.key).toBe('WEB-202');
  });

  it('puts a task made by the API, and the next of a repeating one, after every other', async () => {
    const { t, c, stored, seed } = await workspace();
    seed([task('a', WEB, 1, { order: 70.5 }), task('r', WEB, 2, { order: 3, recur: 'Weekly', due: '2026-11-09' })]);
    const api = keyClient(t.app, await apiKey(c));
    expect(stored((await api.post('/tasks', { project: 'WEB', title: 'New' })).body.id).order).toBe(71.5);
    await c.sync([{ c: 'tasks', id: 'r', k: 'patch', v: { status: 'done' } }]);
    expect(stored(stored('r').nextId).order).toBe(72.5);
  });
});

describe('deleting tasks', () => {
  it('a bulk delete takes each task out of what waited on it, in every project, and nothing else', async () => {
    const { c, stored, seed } = await workspace();
    seed([
      task('d1', WEB, 1),
      task('d2', WEB, 2, { deps: ['d1'] }),
      task('keep', WEB, 3),
      task('w1', WEB, 4, { deps: ['d1', 'keep', 'd2'] }),
      task('w2', WEBX, 1, { deps: ['d2'] }),
      task('w3', WEBX, 2, { deps: ['keep'] }),
    ]);
    // One op adds a dependency and a later one in the same batch deletes what it names.
    const r = await c.sync([{ c: 'tasks', id: 'keep', k: 'patch', v: { deps: ['d1'] } }, del('d1'), del('d2')]);
    expect(r.body.results.every(x => x.ok)).toBe(true);
    expect(['keep', 'w1', 'w2', 'w3'].map(id => stored(id).deps)).toEqual([[], ['keep'], [], ['keep']]);
    // The tab that sent it hears about the others, as before.
    expect(r.body.changes.filter(x => x.c === 'tasks').map(x => x.id).sort()).toEqual(['w1', 'w2']); // prettier-ignore
  });
});

describe('a record from before dependencies were checked', () => {
  it('doesn’t stop a delete, whatever its deps hold', async () => {
    const { c, stored, seed } = await workspace();
    seed([
      task('gone', WEB, 1),
      task('text', WEB, 2, { deps: 'gone' }),
      task('json', WEB, 3, { deps: '["gone"]' }),
      task('none', WEB, 4, { deps: null }),
      task('w', WEB, 5, { deps: ['gone'] }),
    ]);
    expect((await c.sync([del('gone')])).body.results[0].ok).toBe(true);
    expect(stored('w').deps).toEqual([]);
    expect(stored('text').deps).toBe('gone');
  });
});

describe('none of it scans the tasks table', () => {
  it('each lookup is answered from an index', async () => {
    const { t, c, seed } = await workspace();
    seed([task('a', WEB, 1), task('b', WEB, 2, { deps: ['a'] }), task('r', WEB, 3, { recur: 'Weekly', due: '2026-11-09' })]);
    const api = keyClient(t.app, await apiKey(c));
    const seen = new Set();
    const { get, all } = t.db;
    t.db.get = (sql, ...p) => (seen.add(sql), get(sql, ...p));
    t.db.all = (sql, ...p) => (seen.add(sql), all(sql, ...p));
    await api.post('/tasks', { project: 'WEB', title: 'New' });
    await c.sync([put('tasks', task('n', WEB, 1)), { c: 'tasks', id: 'r', k: 'patch', v: { status: 'done' } }, del('a')]);
    Object.assign(t.db, { get, all });

    const onTasks = [...seen].filter(sql => /\bFROM tasks\b/.test(sql));
    expect(onTasks.length).toBeGreaterThan(3);
    for (const sql of onTasks) {
      const plan = t.db.raw.prepare('EXPLAIN QUERY PLAN ' + sql).all(...Array(sql.split('?').length - 1).fill('[]'));
      for (const { detail } of plan) if (/\btasks\b/.test(detail)) expect(detail, sql).toMatch(/USING (COVERING )?INDEX|USING INTEGER PRIMARY KEY/);
    }
  });
});
