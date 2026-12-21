import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from './helpers.js';

/* Problems PostHog's session replays and a walk through the live site found
   (docs/audit/FINDINGS-posthog-2026-12-11.md). Runs after the other journeys, or after 01-auth alone. */
test.describe.configure({ mode: 'serial' });

test('a notification whose task and project are gone opens in the Inbox instead of breaking the page', async ({ page, request }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('**/api/bootstrap', async route => {
    const res = await route.fetch();
    const b = await res.json();
    b.data.notifs = [
      {
        id: 'n-gone',
        type: 'update',
        by: null,
        task: null,
        project: null,
        text: 'A task you followed was deleted',
        snippet: 'It was in a project you can no longer open',
        at: Date.now(),
        read: false,
      },
    ];
    await route.fulfill({ response: res, json: b });
  });
  await signIn(page, await ownerNow(request));
  await page.evaluate(() => (location.hash = 'inbox'));
  await page.locator('.inbox-list').getByText('A task you followed was deleted').click();
  await expect(page.locator('main .alert.danger').getByText('It was in a project you can no longer open')).toBeVisible();
  await expect(page.getByText('Something went wrong.')).toHaveCount(0);
  await expect(page.locator('main').getByRole('button', { name: 'Open project' })).toHaveCount(0);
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
  await expect(page.getByRole('dialog')).toBeVisible();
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
