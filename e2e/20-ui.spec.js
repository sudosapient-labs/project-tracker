import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth alone. */
test.describe.configure({ mode: 'serial' });

test('a link to no page shows Page not found and keeps the link', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.side')).toBeVisible();
  for (const bad of ['doesnotexist', 'project/zzz/board', 'constructor', 'member/bad%25id']) {
    await page.evaluate(() => (location.hash = 'projects'));
    await expect(page.locator('.ph h1')).toHaveText('Projects');
    await page.evaluate(h => (location.hash = h), bad);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`#${bad}$`));
  }
  await page.locator('.fullstate [data-a="back"]').click();
  await expect(page.locator('.ph h1')).toHaveText('Projects');

  await page.goto('/#nope/really');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.locator('.fullstate [data-a="go"][data-r="home"]').click();
  await expect(page).toHaveURL(/#home$/);
  expect(await errors()).toEqual([]);
});
