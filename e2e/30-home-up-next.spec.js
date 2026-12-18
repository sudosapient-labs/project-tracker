import { expect, test } from '@playwright/test';
import { ownerNow, signIn, synced, toastWith, watchErrors } from './helpers.js';

/* Home says what to do next, activity shows what each entry did, and My Tasks with nothing open says
   so once instead of showing empty groups. Runs after the other journeys, or after 01-auth and
   02-work alone. */
test.describe.configure({ mode: 'serial' });

const ORDER = ['overdue', 'today', 'started', 'week', 'priority', 'later'];

test('Up next lists my open tasks, most pressing first, each with why', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await page.goto('/#mytasks');
  await page.locator('.ph [data-a="newTask"]').click();
  await page.fill('#f-title', 'Next step gear');
  await page.click('#f-submit');
  await toastWith(page, 'Created');
  await synced(page);

  await page.goto('/#home');
  const panel = page.locator('section.upnext');
  await expect(panel.getByRole('heading', { name: 'Up next' })).toBeVisible();
  const rows = panel.locator('.nx[data-why]');
  await expect(rows.first()).toBeVisible();
  // Every row says why it's there, and the reasons come in order.
  const whys = await rows.evaluateAll(els => els.map(e => e.getAttribute('data-why')));
  expect(whys.every(w => ORDER.includes(w))).toBe(true);
  expect(whys.map(w => ORDER.indexOf(w))).toEqual([...whys.map(w => ORDER.indexOf(w))].sort((a, b) => a - b));
  await expect(rows.locator('.nx-why').first()).not.toBeEmpty();

  // Recent activity shows the action, not the person's picture; the person is in the words.
  const created = page.locator('.feed .fitem', { hasText: 'Next step gear' }).first();
  await expect(created).toHaveAttribute('data-act', 'plus');
  await expect(created.locator('.act-ic svg')).toHaveCount(1);
  await expect(page.locator('.feed .fitem .av')).toHaveCount(0);
  expect(await errors()).toEqual([]);
});

test('My Tasks with nothing open says so once, without empty groups', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await page.goto('/#mytasks');
  await expect(page.locator('.tlist .grp', { hasText: 'Upcoming' })).toBeVisible();
  await page.getByPlaceholder('Search tasks').fill('zz-no-task-has-this');
  await expect(page.locator('.mt-clear')).toContainText('You’re all caught up');
  await expect(page.locator('.mt-clear')).toContainText('that matches these filters');
  for (const g of ['Overdue', 'Today', 'Upcoming']) await expect(page.locator('.tlist .grp', { hasText: g })).toHaveCount(0);
  await expect(page.locator('.tlist .addrow')).toHaveCount(0);
  await page.getByPlaceholder('Search tasks').fill('');
  expect(await errors()).toEqual([]);
});
