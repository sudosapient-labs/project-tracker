import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth alone. */
test.describe.configure({ mode: 'serial' });

test('a refused password change shows the server’s message as text, never as markup', async ({ page, request }) => {
  const errors = watchErrors(page);
  const message = 'Wrong password <img src=x onerror="window.__xss=1"><b>bold</b>';
  await page.route('**/api/auth/password', route => route.fulfill({ status: 400, json: { error: message, field: 'current' } }));
  await signIn(page, await ownerNow(request));
  await page.goto('/#settings/password');
  await page.fill('#pw-cur', 'not-my-password');
  await page.fill('#pw-new', 'a-new-pass-123');
  await page.fill('#pw-conf', 'a-new-pass-123');
  await page.locator('#pw-save').click();
  const err = page.locator('#pw-cur').locator('xpath=..').locator('.err');
  await expect(err).toHaveText(message);
  await expect(err.locator('img, b')).toHaveCount(0);
  expect(await page.evaluate(() => /** @type {any} */ (window).__xss)).toBeUndefined();
  expect(await errors()).toEqual([]);
});
