import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

test('files can be chosen from the keyboard: Tab reaches each upload button and Enter opens the picker', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await openProject(page, 'Analytical Engine', 'files');
  const upload = page.locator('.pbody label', { hasText: 'Upload' }).locator('input[type=file]');
  await page.locator('.pbody input').first().focus();
  for (let i = 0; i < 12 && !(await page.evaluate(() => document.activeElement?.matches('input[type=file]'))); i++) await page.keyboard.press('Tab');
  await expect(upload).toBeFocused();
  let chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Enter');
  expect((await chooser).isMultiple()).toBe(true);

  await page.locator('.tab[data-tab="list"]').click();
  await page.locator('[data-a="newTask"]').first().click();
  const attach = page.locator('.modal input[type=file]');
  await attach.focus();
  await expect(attach).toBeFocused();
  chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Enter');
  await chooser;
  await page.keyboard.press('Escape');
  expect(await errors()).toEqual([]);
});
