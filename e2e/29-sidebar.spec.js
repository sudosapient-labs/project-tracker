import { expect, test } from '@playwright/test';
import { openMore, ownerNow, signIn, watchErrors } from './helpers.js';

/* The sidebar keeps to the places people go all day and never lists projects (shell/sidebar.js).
   Runs after the other journeys, or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

test('the sidebar lists no projects: Jump to… opens one with ⌘K, and other pages are under More', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  const side = page.locator('.side');
  await expect(side).toBeVisible();
  for (const r of ['home', 'inbox', 'mytasks', 'projects', 'settings']) await expect(side.locator(`.sitem[data-r="${r}"]`)).toHaveCount(1);
  await expect(side.locator('[data-r="project"], [data-ctx="project"]')).toHaveCount(0);

  // Jump to… is the command menu: type a project's name and open it.
  await side.locator('.sjump').click();
  await expect(page.locator('#pal-in')).toBeFocused();
  await page.fill('#pal-in', 'Analytical');
  await page
    .locator('#pal-list .pi', { has: page.locator('.pdot'), hasText: 'Analytical Engine' })
    .first()
    .click();
  await expect(page).toHaveURL(/#project\//);
  await expect(page.locator('.proj-h')).toContainText('Analytical Engine');

  // Pages that don't earn a row of their own.
  for (const r of ['members', 'calendar', 'archive', 'activity']) await expect(side.locator(`.sitem[data-r="${r}"]`)).toHaveCount(0);
  await openMore(page, 'calendar');
  await expect(page).toHaveURL(/#calendar$/);
  await expect(side.locator('[data-pop="more"]')).toHaveClass(/\bon\b/);
  await openMore(page, 'members');
  await expect(page).toHaveURL(/#members/);

  // Collapsed, the rail keeps its icons and the Jump row.
  await page.keyboard.press('[');
  await expect(page.locator('.shell.collapsed')).toBeVisible();
  await expect(side.locator('.sjump')).toBeVisible();
  await expect(side.locator('.sjump')).toHaveAttribute('data-tip', /Jump to/);
  await page.keyboard.press('[');
  await expect(page.locator('.shell.collapsed')).toHaveCount(0);
  expect(await errors()).toEqual([]);
});
