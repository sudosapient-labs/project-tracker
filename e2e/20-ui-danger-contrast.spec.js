import { expect, test } from '@playwright/test';
import { contrast, createMenu, openProject, ownerNow, signIn, toastWith, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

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

/* One file of each type, so each tone a badge can have. */
const FILES = ['mill.fig', 'mill.pdf', 'mill.zip', 'mill.png', 'mill.csv', 'mill.txt', 'mill.json', 'mill.bin'];

test('toast icons, file badges and the tick on a colour read in light and in dark', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await page.goto('/#settings/appearance');
  const was = await page.locator('[data-a="setTheme"][aria-checked="true"]').getAttribute('data-v');
  await createMenu(page, 'newProject');
  await page.fill('#p-name', 'Contrast Checks');
  await page.locator('[data-a="submitProject"]').click();
  await toastWith(page, 'Created Contrast Checks');
  const pick = page.locator('label.btn input[data-in="uploadFiles"]');
  const file = name => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from('1') });
  for (const theme of ['light', 'dark']) {
    await page.goto('/#settings/appearance');
    await page.locator(`[data-a="setTheme"][data-v="${theme}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

    // An upload that works, and one the server refuses.
    await openProject(page, 'Contrast Checks', 'files');
    await pick.setInputFiles(theme === 'light' ? FILES.map(file) : [file('again.bin')]);
    const ok = page.locator('#toasts .toast .i.ok').last();
    await expect(ok).toBeVisible();
    expect(await contrast(ok), `${theme} success icon`).toBeGreaterThanOrEqual(3);
    await page.route('**/api/files**', r => r.fulfill({ status: 400, json: { error: 'Refused.' } }));
    await pick.setInputFiles([file('refused.bin')]);
    const bad = page.locator('#toasts .toast .i.bad').last();
    await expect(bad).toBeVisible();
    expect(await contrast(bad), `${theme} error icon`).toBeGreaterThanOrEqual(3);
    await page.unroute('**/api/files**');

    for (const name of FILES) {
      const ext = page.locator('.fcard', { hasText: name }).locator('.ext');
      expect(await contrast(ext), `${theme} ${name}`).toBeGreaterThanOrEqual(4.5);
    }

    await page.locator('[data-a="editProject"]').first().click();
    const colours = page.locator('.modal .sw');
    for (let i = 0; i < (await colours.count()); i++) {
      await colours.nth(i).click();
      const tick = colours.nth(i).locator('.i');
      await expect(tick).toBeVisible();
      expect(await contrast(tick), `${theme} tick ${i}`).toBeGreaterThanOrEqual(3);
    }
    await page.locator('.modal [data-a="closeModal"]').last().click();
  }
  await page.goto('/#settings/appearance');
  await page.locator(`[data-a="setTheme"][data-v="${was}"]`).click();
  expect(await errors(['Refused.'])).toEqual([]);
});
