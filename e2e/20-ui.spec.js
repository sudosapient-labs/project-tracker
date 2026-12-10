import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

test('a calendar offers no Sort (it places tasks by date); a list still does', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  const sort = page.locator('.toolbar [data-pop="sort"]');
  await openProject(page, 'Analytical Engine', 'calendar');
  await expect(page.locator('.toolbar [data-pop="filter"]')).toBeVisible();
  await expect(sort).toHaveCount(0);
  await page.goto('/#calendar');
  await expect(page.locator('.toolbar [data-pop="filter"]')).toBeVisible();
  await expect(sort).toHaveCount(0);
  await openProject(page, 'Analytical Engine', 'list');
  await expect(sort).toBeVisible();
  expect(await errors()).toEqual([]);
});
