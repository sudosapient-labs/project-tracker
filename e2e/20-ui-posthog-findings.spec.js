import { DatabaseSync } from 'node:sqlite';
import { expect, test } from '@playwright/test';
import { OWNER, ownerNow, signIn, synced, watchErrors } from './helpers.js';

/* Problems PostHog's session replays and a walk through the live site found
   (docs/audit/FINDINGS-posthog-2026-12-11.md). Runs after the other journeys, or after 01-auth alone. */
test.describe.configure({ mode: 'serial' });

function withDb(fn) {
  const db = new DatabaseSync('test-results/e2e-data/db.sqlite');
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    return fn(db);
  } finally {
    db.close();
  }
}

test('a notification whose task and project are gone opens in the Inbox instead of breaking the page', async ({ page, request }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  // Stored, not only shown: opening it marks it read on the server, which refuses one it doesn't have.
  const n = {
    id: 'n-gone',
    type: 'update',
    by: null,
    task: null,
    project: null,
    text: 'A task you followed was deleted',
    snippet: 'It was in a project you can no longer open',
    at: Date.now(),
    read: false,
  };
  withDb(db =>
    db
      .prepare('INSERT INTO notifications (id, user_id, data, created_at, updated_at) SELECT ?, id, ?, ?, ? FROM users WHERE email = ?')
      .run(n.id, JSON.stringify(n), n.at, n.at, OWNER.email),
  );
  await signIn(page, await ownerNow(request));
  await page.evaluate(() => (location.hash = 'inbox'));
  await page.locator('.inbox-list').getByText('A task you followed was deleted').click();
  await expect(page.locator('main .alert.danger').getByText('It was in a project you can no longer open')).toBeVisible();
  await expect(page.getByText('Something went wrong.')).toHaveCount(0);
  await expect(page.locator('main').getByRole('button', { name: 'Open project' })).toHaveCount(0);
  await synced(page);
  expect(withDb(db => JSON.parse(db.prepare('SELECT data FROM notifications WHERE id = ?').get(n.id).data).read)).toBe(true);
  expect(await errors()).toEqual([]);
});

test('a click on a calendar day’s empty space starts a task due that day', async ({ page, request }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, await ownerNow(request));
  await page.evaluate(() => (location.hash = 'calendar'));
  // Earlier journeys leave some days full. A click on a chip or "+N more" opens that day's
  // list, so pick a day whose cell is still empty under the date.
  const day = page.locator('.cday:not(.out):not(:has(.cev)):not(:has(.cmore))').first();
  await expect(day).toBeVisible();
  const box = await day.boundingBox();
  // Bottom-left corner: below the date, on the empty part of the cell.
  await page.mouse.click(box.x + 8, box.y + box.height - 8);
  // The day's own Add button names the day the way the form does ("Add task on Dec 21" → "Due Dec 21").
  const named = (await day.locator('.add').getAttribute('aria-label')).replace('Add task on ', '');
  await expect(page.getByRole('dialog').locator('[data-field="due"]')).toHaveText(`Due ${named}`);
  expect(await errors()).toEqual([]);
});

test('the Tasks page fits a 1280px screen with the sidebar open: no sideways scroll, More is in view', async ({ page, request }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.side')).toBeVisible();
  await page.evaluate(() => (location.hash = 'tasks'));
  const more = page.locator('.tlist .trow .c-more').first();
  await expect(more).toBeVisible();
  const fit = await page.evaluate(() => {
    const c = document.querySelector('.content');
    const m = document.querySelector('.tlist .trow .c-more').getBoundingClientRect();
    return { scrolls: c.scrollWidth > c.clientWidth, right: m.right, edge: c.getBoundingClientRect().right };
  });
  expect(fit.scrolls, JSON.stringify(fit)).toBe(false);
  expect(fit.right).toBeLessThanOrEqual(fit.edge);
  expect(await errors()).toEqual([]);
});
