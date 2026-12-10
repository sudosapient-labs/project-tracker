import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth alone. */
test.describe.configure({ mode: 'serial' });

test('the reading pages (Activity, Notifications, Search, Archive) share one column: same width, same left edge', async ({ page, request }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.side')).toBeVisible();
  const boxes = [];
  for (const h of ['activity', 'notifications', 'search', 'archive']) {
    await page.evaluate(h => (location.hash = h), h);
    const col = page.locator('main .page');
    await expect(col).toBeVisible();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#' + h);
    const b = await col.boundingBox();
    boxes.push({ h, x: Math.round(b.x), width: Math.round(b.width) });
  }
  expect(new Set(boxes.map(b => `${b.x}/${b.width}`)), JSON.stringify(boxes)).toHaveProperty('size', 1);
  expect(await errors()).toEqual([]);
});
