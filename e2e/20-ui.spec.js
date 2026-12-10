import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth alone. */
test.describe.configure({ mode: 'serial' });

test('segmented controls and tab strips tell screen readers which one is chosen', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.side')).toBeVisible();
  // A segmented control: pressed follows the choice.
  await page.goto('/#notifications');
  await expect(page.getByRole('button', { name: 'All', exact: true, pressed: true })).toBeVisible();
  await page.getByRole('button', { name: 'Unread', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Unread', exact: true, pressed: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'All', exact: true, pressed: false })).toBeVisible();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  // A tablist: its buttons are tabs, and one is selected.
  await page.goto('/#inbox');
  const tabs = page.locator('.inbox-tabs').getByRole('tab');
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await tabs.nth(1).click();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'false');
  // Every segment and tab on these pages says whether it's chosen, and only the chosen one says so.
  for (const h of ['home', 'activity', 'tasks', 'mytasks', 'projects', 'members', 'search', 'settings/appearance']) {
    await page.goto('/#' + h);
    await expect(page.locator('main .page')).toBeVisible();
    const marks = await page.evaluate(() =>
      [...document.querySelectorAll('.seg > button, div.tabs > button')].map(b => [
        b.classList.contains('on'),
        b.getAttribute('aria-pressed') ?? b.getAttribute('aria-selected'),
      ]),
    );
    for (const [on, said] of marks) expect(said, h).toBe(String(on));
  }
  expect(await errors()).toEqual([]);
});
