import { describe, expect, it } from 'vitest';
import { account, setup } from './helpers.js';

const put = (c, v) => ({ c, id: v.id, k: 'put', v });
const del = (c, id) => ({ c, id, k: 'del' });
const project = (id, key) => ({
  id,
  key,
  name: key,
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
});
const task = (id, p, n, deps = []) => ({
  id,
  key: `${p.key}-${n}`,
  project: p.id,
  title: 'Task ' + n,
  status: 'todo',
  assignee: null,
  priority: 'none',
  labels: [],
  subtasks: [],
  attachments: [],
  deps,
  desc: '',
  created: 1,
  updated: 1,
  order: n,
});
const WEB = project('pweb', 'WEB');
const OPS = project('pops', 'OPS');

async function workspace() {
  const t = setup();
  const ada = await account(t);
  await ada.c.sync([put('projects', WEB), put('projects', OPS)]);
  return { t, ada: ada.c, adaId: ada.user.id };
}
const stored = (t, id) => t.repo.get('tasks', id);

describe('deleting work clears what pointed at it', () => {
  it('deleting a project takes its tasks out of other projects’ dependencies, in one pass', async () => {
    const { t, ada } = await workspace();
    await ada.sync([put('tasks', task('w1', WEB, 1)), put('tasks', task('w2', WEB, 2, ['w1'])), put('tasks', task('o1', OPS, 1, ['w1', 'w2']))]);
    await ada.sync([put('tasks', task('o2', OPS, 2, ['o1', 'w2']))]);

    const r = await ada.sync([del('projects', 'pweb')]);
    expect(r.body.results[0].ok).toBe(true);
    expect(stored(t, 'w1')).toBeNull();
    expect(stored(t, 'o1').deps).toEqual([]);
    expect(stored(t, 'o2').deps).toEqual(['o1']);
  });

  it('deleting a task clears it from dependencies, comments and favourites', async () => {
    const { t, ada, adaId } = await workspace();
    await ada.sync([put('tasks', task('w1', WEB, 1)), put('tasks', task('o1', OPS, 1, ['w1']))]);
    await ada.sync([
      put('comments', { id: 'c1', task: 'w1', by: adaId, at: Date.now(), text: 'hi', re: {} }),
      { c: 'tasks', id: 'w1', k: 'patch', v: { fav: true } },
    ]);
    expect(t.db.get("SELECT 1 x FROM favorites WHERE kind = 'tasks' AND entity_id = 'w1'")).toBeTruthy();

    expect((await ada.sync([del('tasks', 'w1')])).body.results[0].ok).toBe(true);
    expect(stored(t, 'o1').deps).toEqual([]);
    expect(t.repo.get('comments', 'c1')).toBeNull();
    expect(t.db.get("SELECT 1 x FROM favorites WHERE kind = 'tasks' AND entity_id = 'w1'")).toBeUndefined();
  });

  it('deleting a large project doesn’t stall the server (it was quadratic in the number of tasks)', async () => {
    const { t, ada, adaId } = await workspace();
    t.db.tx(() => {
      for (let i = 1; i <= 2000; i++) t.repo.put('tasks', task('w' + i, WEB, i, i > 1 ? ['w' + (i - 1)] : []), WEB.id);
      for (let i = 1; i <= 2000; i++) t.repo.put('tasks', task('o' + i, OPS, i, ['w' + i]), OPS.id);
      // Other projects' files and history: each deleted task used to scan all of them.
      for (let i = 1; i <= 5000; i++) t.repo.put('files', { id: 'f' + i, task: 'o' + ((i % 2000) + 1), project: OPS.id, name: 'notes.txt' }, OPS.id);
      for (let i = 1; i <= 2000; i++) t.db.run("INSERT INTO favorites (user_id, kind, entity_id) VALUES (?, 'tasks', ?)", adaId, 'o' + i);
    });
    const start = performance.now();
    expect((await ada.sync([del('projects', 'pweb')])).body.results[0].ok).toBe(true);
    // Under a second now; 10 s before.
    expect(performance.now() - start).toBeLessThan(5000);
    expect(t.db.get("SELECT COUNT(*) n FROM tasks WHERE json_array_length(data, '$.deps') > 0").n).toBe(0);
  }, 30_000);
});
