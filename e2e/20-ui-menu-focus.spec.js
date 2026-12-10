import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

test('the menu item with keyboard focus shows the focus ring; one under the mouse does not', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await openProject(page, 'Analytical Engine');
  await page.locator('.trow[data-task-row] [data-a="ctxBtn"]').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.pop .mi').first()).toBeVisible();
  await page.keyboard.press('ArrowDown');
  const focused = page.locator('.pop .mi:focus');
  await expect(focused).toHaveCount(1);
  await expect(focused).toHaveCSS('box-shadow', /inset/);
  const other = page.locator('.pop .mi:not(:focus)').last();
  await other.hover();
  await expect(other).toHaveCSS('box-shadow', 'none');
  await page.keyboard.press('Escape');
  expect(await errors()).toEqual([]);
});
