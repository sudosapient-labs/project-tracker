import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth alone. */
test.describe.configure({ mode: 'serial' });

test('one Inbox: one unread count everywhere, updates included, and old Notifications links open it', async ({ page, request }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  // Five notifications as the workspace arrives (nothing is saved): four unread, two of them updates.
  await page.route('**/api/bootstrap', async route => {
    const res = await route.fetch();
    const b = await res.json();
    const d = b.data;
    const project = d.projects[0]?.id || null;
    const at = Date.now();
    const n = (id, type, read, ago) => ({ id, type, by: null, task: null, project, text: `${type} ${id}`, snippet: '', at: at - ago, read });
    d.notifs = [
      n('n-in-1', 'mention', false, 1000),
      n('n-in-2', 'update', false, 2000),
      n('n-in-3', 'assign', false, 3000),
      n('n-in-4', 'update', false, 4000),
      n('n-in-5', 'comment', true, 5000),
    ];
    await route.fulfill({ response: res, json: b });
  });
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.side')).toBeVisible();

  // The sidebar has one feed, and its badge counts every unread notification, updates too.
  await expect(page.locator('.side [data-r="notifications"]')).toHaveCount(0);
  await expect(page.locator('.side .sitem[data-r="inbox"] .ct')).toHaveText('4');

  // The topbar bell opens the Inbox; its "All" tab and its unread rows say the same 4.
  await page.evaluate(() => (location.hash = 'home'));
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#home');
  await page.locator('.topbar [data-tip="Inbox"]').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#inbox');
  await expect(page.getByRole('heading', { name: 'Inbox', level: 1 })).toBeVisible();
  await expect(page.locator('.inbox-tabs [data-v="all"] .cnt')).toHaveText('4');
  await expect(page.locator('.inbox-tabs [data-v="update"] .cnt')).toHaveText('2');
  await expect(page.locator('.inbox-list [aria-label="Unread"]')).toHaveCount(4);

  // Notification preferences, which only the old Notifications page linked to, are one click away.
  await page.locator('main [data-tip="Notification preferences"]').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#settings/notif-email');

  // An old link to Notifications opens the Inbox, and the address says so.
  await page.goto('/#notifications');
  await expect(page.getByRole('heading', { name: 'Inbox', level: 1 })).toBeVisible();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#inbox');
  await expect(page.locator('.side .sitem[data-r="inbox"]')).toHaveAttribute('aria-current', 'page');
  expect(await errors()).toEqual([]);
});
