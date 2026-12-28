/* Long lists draw the rows near the screen and the rest as they're scrolled to (src/shell/rows.js):
   drawing every row at every click froze the page for seconds. Nothing they say or do may depend on
   which rows are drawn. */
import { expect, test } from '@playwright/test';
import { ownerNow, signIn, synced, watchErrors } from './helpers.js';

const headers = { 'x-requested-with': 'sudo-sapient' };
const N = 600;
const pid = 'plonglist';
const put = (c, v) => ({ c, id: v.id, k: 'put', v });
const project = {
  id: pid,
  key: 'LONG',
  name: 'Long lists',
  icon: 'code',
  color: 'teal',
  status: 'active',
  team: '',
  lead: null,
  members: [],
  desc: '',
  milestones: [],
};
/* Every task is To do but the last, so one group and one column are long. */
const tasks = Array.from({ length: N }, (_, i) => ({
  id: `tlonglist${i}`,
  key: `LONG-${201 + i}`,
  project: pid,
  title: `Row ${String(i).padStart(3, '0')}`,
  status: i === N - 1 ? 'done' : 'todo',
  assignee: null,
  priority: 'none',
  labels: [],
  subtasks: [],
  attachments: [],
  deps: [],
  desc: '',
  created: 1,
  updated: 1,
  order: 10_000 + i,
}));
const last = `Row ${N - 2}`;
const rows = page => page.locator('.tlist [data-task-row]');
/* Scroll to the end as a wheel would, until nothing is left to draw. */
const toEnd = (page, sel) =>
  expect
    .poll(() =>
      page.evaluate(s => {
        const el = document.querySelector(s);
        el.scrollTop = el.scrollHeight;
        return [...el.querySelectorAll('.rest')].filter(r => r.getBoundingClientRect().height).length;
      }, sel),
    )
    .toBe(0);

test.describe.configure({ mode: 'serial' });
test.beforeEach(async ({ page, request }) => {
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.side')).toBeVisible();
  const ops = [put('projects', project), ...tasks.map(t => put('tasks', t))];
  for (let i = 0; i < ops.length; i += 400) {
    const r = await page.request.post('/api/sync', { headers, data: { ops: ops.slice(i, i + 400).map(op => ({ ...op, new: true })) } });
    expect(r.ok()).toBe(true);
  }
});

test('a long list draws what’s near the screen, and every task as it’s scrolled to', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/#project/long/list');
  await expect(rows(page).first()).toBeVisible();
  expect(await rows(page).count()).toBeLessThan(150);
  // The groups after the long one are there, and the counts are of every task.
  await expect(page.locator('.tlist .grp', { hasText: 'To do' }).locator('.cnt')).toHaveText(String(N - 1));
  await expect(page.locator('.tlist .grp', { hasText: 'Done' }).locator('.cnt')).toHaveText('1');
  // The blank is as tall as the rows it stands for, so the page doesn't grow under the scrollbar.
  const height = () => page.evaluate(() => document.querySelector('.content').scrollHeight);
  const before = await height();

  // Jumping into the middle leaves no gap on the screen.
  await page.evaluate(() => (document.querySelector('.content').scrollTop = 12_000));
  await expect.poll(() => page.evaluate(() => !!document.elementFromPoint(600, 400)?.closest('.trow'))).toBe(true);
  await toEnd(page, '.content');
  await expect(rows(page)).toHaveCount(N);
  await expect(page.locator('.tlist .rest')).toHaveCount(0);
  expect(Math.abs((await height()) - before)).toBeLessThan(5);

  // A click redraws the page; it stays where it was, with the row that was clicked.
  const row = rows(page).filter({ hasText: last });
  await row.scrollIntoViewIfNeeded();
  const top = () => page.evaluate(() => document.querySelector('.content').scrollTop);
  const was = await top();
  await row.locator('[data-a="selRow"]').click();
  await expect(page.locator('.bulkbar')).toContainText('1 selected');
  expect(await top()).toBe(was);
  // Rows drawn on scroll take the keyboard like the others.
  expect(await row.locator('.ttl').getAttribute('tabindex')).toBe('0');
  expect(await errors()).toEqual([]);
});

test('Select all takes every task of the list, drawn or not, and none in a closed group', async ({ page }) => {
  await page.goto('/#project/long/list');
  await expect(rows(page).first()).toBeVisible();
  const all = page.locator('.tlist [data-a="selAll"]');
  await all.click();
  await expect(page.locator('.bulkbar')).toContainText(`${N} selected`);
  await all.click();
  await expect(page.locator('.bulkbar')).toHaveCount(0);
  await page.locator('.tlist .grp', { hasText: 'Done' }).locator('[data-a="toggleGroup"]').click();
  await all.click();
  await expect(page.locator('.bulkbar')).toContainText(`${N - 1} selected`);
});

test('searching finds a task that wasn’t drawn, and a new one shows at the end', async ({ page }) => {
  await page.goto('/#project/long/list');
  await expect(rows(page).first()).toBeVisible();
  await expect(rows(page).filter({ hasText: last })).toHaveCount(0);
  const search = page.getByRole('textbox', { name: 'Search tasks' });
  await search.fill(last);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText(last);
  await search.fill('');

  await toEnd(page, '.content');
  await page.locator('.tlist [data-a="startComposer"].addrow[data-group="todo"]').click();
  await page.fill('#composer-in', 'Added at the end');
  await page.press('#composer-in', 'Enter');
  await expect(rows(page).filter({ hasText: 'Added at the end' })).toBeVisible();
  await synced(page);
});

test('a long board column and a long table draw the rest on scroll too', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/#project/long/board');
  const col = '[data-col-body="todo"]';
  const cards = page.locator(`${col} .kcard`);
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeLessThan(150);
  await page.evaluate(() => (document.querySelector('.content').scrollTop = 1e6));
  await toEnd(page, col).catch(() => toEnd(page, '.content'));
  await expect(cards.filter({ hasText: last })).toHaveCount(1);

  await page.locator('.tab[data-tab="table"]').click();
  const trs = page.locator('.tbl tbody tr[data-id]');
  await expect(trs.first()).toBeVisible();
  expect(await trs.count()).toBeLessThan(150);
  await page.evaluate(() => (document.querySelector('.content').scrollTop = 1e6));
  await toEnd(page, '.tbl-wrap').catch(() => toEnd(page, '.content'));
  await expect(trs.filter({ hasText: last })).toHaveCount(1);
  expect(await errors()).toEqual([]);
});
