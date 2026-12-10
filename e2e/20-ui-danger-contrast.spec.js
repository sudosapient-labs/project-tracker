import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

/* WCAG contrast of an element's text against its own background. */
const contrast = el =>
  el.evaluate(e => {
    const rgb = c =>
      c
        .match(/\d+(\.\d+)?/g)
        .slice(0, 3)
        .map(Number);
    const lum = ([r, g, b]) => {
      const f = v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const s = getComputedStyle(e);
    const [a, b] = [lum(rgb(s.color)), lum(rgb(s.backgroundColor))];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });

test('a delete button reads at 4.5:1 or better, in light and in dark', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await page.goto('/#settings/appearance');
  const was = await page.locator('[data-a="setTheme"][aria-checked="true"]').getAttribute('data-v');
  for (const theme of ['light', 'dark']) {
    await page.goto('/#settings/appearance');
    await page.locator(`[data-a="setTheme"][data-v="${theme}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await openProject(page, 'Analytical Engine');
    await page.locator('.trow[data-task-row] [data-a="ctxBtn"]').first().click();
    await page.locator('.pop .mi', { hasText: 'Delete' }).click();
    const del = page.locator('.modal .btn-danger');
    await expect(del).toBeVisible();
    expect(await contrast(del), theme).toBeGreaterThanOrEqual(4.5);
    await page.locator('.modal [data-a="closeModal"]').last().click();
    await expect(page.locator('.modal')).toHaveCount(0);
  }
  await page.goto('/#settings/appearance');
  await page.locator(`[data-a="setTheme"][data-v="${was}"]`).click();
  expect(await errors()).toEqual([]);
});
