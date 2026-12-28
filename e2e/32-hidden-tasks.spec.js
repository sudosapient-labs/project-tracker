/* A filter, a search or a saved view hides tasks; the column menu and the bar for selected tasks
   leave those alone. */
import { expect, test } from '@playwright/test';
import { ownerNow, signIn, synced, toastWith, watchErrors } from './helpers.js';

const headers = { 'x-requested-with': 'sudo-sapient' };
const put = (c, v) => ({ c, id: v.id, k: 'put', v });
const project = (id, key, name) =>
  put('projects', { id, key, name, icon: 'code', color: 'teal', status: 'active', team: '', lead: null, members: [], desc: '', milestones: [] });
let n = 200;
const task = (id, pid, title, extra = {}) =>
  put('tasks', {
    id,
    key: `HID-${++n}`,
    project: pid,
    title,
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
    order: n,
    ...extra,
  });
const sync = async (page, ops) => expect((await page.request.post('/api/sync', { headers, data: { ops } })).ok()).toBe(true);
/* The project's tasks as the server has them, in their manual order. */
const saved = async (page, pid) =>
  (await (await page.request.get('/api/bootstrap')).json()).data.tasks.filter(t => t.project === pid).sort((a, b) => a.order - b.order);
const titles = ts => ts.map(t => t.title).sort();
const row = (page, title) => page.locator('[data-task-row]', { hasText: title });
const search = page => page.getByRole('textbox', { name: 'Search tasks' });
const column = async (page, status, action) => {
  await page.locator(`.bcol[data-drop-col="${status}"] [data-a="ctxBtn"][data-ctx="column"]`).click();
  await page.locator(`.pop [data-a="${action}"]`).click();
};

test.describe.configure({ mode: 'serial' });
let errors;
test.beforeEach(async ({ page, request }) => {
  errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.side')).toBeVisible();
});
test.afterEach(async () => expect(await errors()).toEqual([]));

test('Mark all as done finishes every card the filtered board shows, and no other', async ({ page }) => {
  // More matching cards than a screen holds: the ones further down count as shown.
  const many = Array.from({ length: 70 }, (_, i) => task(`thid${i}`, 'phid', `Lathe ${i}`));
  await sync(page, [project('phid', 'HID', 'Hidden one'), project('phid2', 'HIDB', 'Hidden two')]);
  await sync(page, [...many, task('thidx', 'phid', 'Forge'), task('thidy', 'phid2', 'Lathe elsewhere')]);

  await page.goto('/#tasks');
  await page.locator('[data-a="setViewMode"][data-v="board"]').click();
  await page.locator('.toolbar [data-pop="filter"]').click();
  await page.locator('.pop [data-a="addFilter"][data-f="project"]').click();
  await page.locator('.pop [data-a="fToggleVal"][data-v="phid"]').click();
  await page.keyboard.press('Escape');
  await search(page).fill('lathe');
  await expect(page.locator('.bcol[data-drop-col="todo"] .cnt')).toHaveText('70');

  await column(page, 'todo', 'colDoneAll');
  await toastWith(page, 'Marked 70 tasks as done');
  await synced(page);
  const mine = await saved(page, 'phid');
  expect(mine.filter(t => t.status === 'done')).toHaveLength(70);
  expect(titles(mine.filter(t => t.status !== 'done'))).toEqual(['Forge']);
  expect((await saved(page, 'phid2')).map(t => t.status)).toEqual(['todo']);
});

test('on a saved view, Sort by priority and Archive completed leave the hidden tasks as they were', async ({ page }) => {
  await sync(page, [
    project('phidv', 'HIDV', 'Hidden view'),
    put('savedViews', { id: 'vhid', project: 'phidv', name: 'Ranked', type: 'board', filters: [{ f: 'priority', op: 'not', v: ['none'] }] }),
    task('tv1', 'phidv', 'Low', { priority: 'low', order: 1 }),
    task('tv2', 'phidv', 'Unranked A', { order: 2 }),
    task('tv3', 'phidv', 'High', { priority: 'high', order: 3 }),
    task('tv4', 'phidv', 'Unranked B', { order: 4 }),
    task('tv5', 'phidv', 'Urgent', { priority: 'urgent', order: 5 }),
    task('tv6', 'phidv', 'Finished', { priority: 'low', status: 'done', order: 6 }),
    task('tv7', 'phidv', 'Finished unranked', { status: 'done', order: 7 }),
  ]);
  await page.goto('/#project/hidv');
  await page.locator('.tab', { hasText: 'Ranked' }).click();
  const cards = page.locator('.bcol[data-drop-col="todo"] .kcard .title');
  await expect(cards).toHaveText(['Low', 'High', 'Urgent']);

  await column(page, 'todo', 'colSortPrio');
  await expect(cards).toHaveText(['Urgent', 'High', 'Low']);
  await synced(page);
  // The hidden ones keep their places between them.
  const todo = (await saved(page, 'phidv')).filter(t => t.status === 'todo');
  expect(todo.map(t => t.title)).toEqual(['Urgent', 'Unranked A', 'High', 'Unranked B', 'Low']);

  await column(page, 'done', 'colArchive');
  await toastWith(page, 'Archived 1 completed tasks');
  await synced(page);
  expect(titles((await saved(page, 'phidv')).filter(t => t.archived))).toEqual(['Finished']);
});

/* A new project's list with its four tasks selected. */
async function selectFour(page, pid, key) {
  const names = ['Anvil', 'Bellows', 'Crucible', 'Drill'];
  await sync(page, [project(pid, key, `Hidden ${key}`), ...names.map((t, i) => task(`${pid}${i}`, pid, t, { order: i }))]);
  await page.goto(`/#project/${key.toLowerCase()}/list`);
  for (const t of names) await row(page, t).locator('[data-a="selRow"]').click();
  await expect(page.locator('.bulkbar')).toContainText('4 selected');
  return page.locator('.bulkbar');
}

test('the bar for selected tasks changes and deletes only the ones it counts', async ({ page }) => {
  const bar = await selectFour(page, 'phids', 'HIDS');

  await search(page).fill('anvil');
  await expect(bar).toContainText('1 selected');
  await bar.getByRole('button', { name: 'Priority' }).click();
  await page.locator('.pop [data-a="bulkSet"][data-v="high"]').click();
  await toastWith(page, 'Updated 1 task');
  await synced(page);
  expect(titles((await saved(page, 'phids')).filter(t => t.priority === 'high'))).toEqual(['Anvil']);
  await bar.getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('.modal')).toContainText('Delete 1 task?');
  await page.keyboard.press('Escape');
});

test('selected tasks someone else deletes are skipped', async ({ page }) => {
  const bar = await selectFour(page, 'phidg', 'HIDG');
  await sync(page, [{ c: 'tasks', id: 'phidg1', k: 'del' }]);
  await expect(row(page, 'Bellows')).toHaveCount(0);
  await expect(bar).toContainText('3 selected');
  await bar.getByRole('button', { name: 'Priority' }).click();
  await page.locator('.pop [data-a="bulkSet"][data-v="low"]').click();
  await toastWith(page, 'Updated 3 tasks');
  await synced(page);
  expect((await saved(page, 'phidg')).map(t => t.priority)).toEqual(['low', 'low', 'low']);

  // And one while the dialog asks.
  await bar.getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('.modal')).toContainText('Delete 3 tasks?');
  await sync(page, [{ c: 'tasks', id: 'phidg2', k: 'del' }]);
  await expect(row(page, 'Crucible')).toHaveCount(0);
  await page.locator('.modal [data-a="confirmOk"]').click();
  await toastWith(page, 'Deleted 2 tasks');
  await synced(page);
  expect(await saved(page, 'phidg')).toEqual([]);
});
