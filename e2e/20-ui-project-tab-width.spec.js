import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

test('a project’s Files and Activity tabs use the width they have', async ({ page, request }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, await ownerNow(request));
  await openProject(page, 'Analytical Engine', 'files');
  const width = async sel => (await page.locator(sel).boundingBox())?.width ?? 0;
  await expect(page.locator('.pbody > .page')).toBeVisible();
  expect(await width('.pbody > .page')).toBe(await width('.pbody'));
  await page.locator('.tab[data-tab="activity"]').click();
  await expect(page.locator('.pbody > .page')).toBeVisible();
  // Activity reads best at its own, narrower max width, centred.
  const max = await page.locator('.pbody > .page').evaluate(el => parseFloat(getComputedStyle(el).maxWidth));
  expect(await width('.pbody > .page')).toBe(max);
  expect(await errors()).toEqual([]);
});
