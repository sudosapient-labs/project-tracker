import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, watchErrors } from './helpers.js';

/* Empty lists say so one way: a card from empty() where the list is the page's main content, and one
   line (emptyLine) of the same size and padding inside a panel, a settings block or the task drawer.
   Runs after the other journeys, or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

/** The computed type and spacing of an element, the parts an empty line must share with the others. */
const look = el =>
  el.evaluate(n => {
    const s = getComputedStyle(n);
    return { size: s.fontSize, color: s.color, top: s.paddingTop, bottom: s.paddingBottom, margin: s.marginTop };
  });

test('an empty list in Settings and in the task drawer is the same one line', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await page.locator('.side [data-r="settings"]').first().click();
  await page.locator('.set-nav [data-sec="api"]').click();
  const bots = page.locator('.empty-line', { hasText: 'No bots yet.' });
  await expect(bots).toBeVisible();
  const settingsLook = await look(bots);
  expect(settingsLook.top).toBe('10px');
  expect(settingsLook.bottom).toBe('10px');
  // No hand-built "No …" text left with its own inline size or padding.
  await expect(page.locator('.set-body .faint[style]', { hasText: /^No / })).toHaveCount(0);

  await openProject(page, 'Analytical Engine');
  await page.locator('[data-a="startComposer"]').first().click();
  await page.fill('#composer-in', 'Check the empty comments');
  await page.press('#composer-in', 'Enter');
  await page.press('#composer-in', 'Escape');
  const row = page.locator('[data-task-row]', { hasText: 'Check the empty comments' }).first();
  await row.locator('[data-a="openTask"]').first().click();
  const none = page.locator('.drawer .empty-line', { hasText: 'No comments yet.' });
  await expect(none).toBeVisible();
  // Polled: the drawer can re-render (a save coming back) between finding the line and measuring it.
  await expect.poll(() => look(none)).toEqual(settingsLook);
  expect(await errors()).toEqual([]);
});
