import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, synced, toastWith, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

test('a compact task row has one status control, which completes and reopens the task', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await openProject(page, 'Analytical Engine');
  await page.locator('[data-a="newTask"]').first().click();
  await page.fill('#f-title', 'Single status gear');
  await page.click('#f-submit');
  await toastWith(page, 'Created');
  await page.locator('[data-task-row]', { hasText: 'Single status gear' }).locator('[data-a="openTask"]').first().click();
  await page.locator('.drawer [data-a="toggleFavTask"]').click();
  await page.keyboard.press('Escape');
  await synced(page);

  await page.goto('/#favorites');
  const row = page.locator('.mini', { hasText: 'Single status gear' });
  await expect(row.locator('input, button')).toHaveCount(1);
  await row.getByRole('button', { name: 'Complete Single status gear' }).click();
  await toastWith(page, 'Completed “Single status gear”');
  await expect(page.locator('.drawer')).toHaveCount(0);
  await expect(row).toHaveClass(/\bdone\b/);
  await row.getByRole('button', { name: 'Reopen Single status gear' }).click();
  await expect(row).not.toHaveClass(/\bdone\b/);
  await expect(row.getByRole('button', { name: 'Complete Single status gear' })).toHaveAttribute('aria-pressed', 'false');
  await synced(page);
  expect(await errors()).toEqual([]);
});
