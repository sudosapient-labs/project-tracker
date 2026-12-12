import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, watchErrors } from './helpers.js';

test.describe.configure({ mode: 'serial' });

test('a calendar has no Sort button; List still does', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await openProject(page, 'Analytical Engine', 'list');
  const sort = page.locator('.toolbar [data-pop="sort"]');
  await expect(sort).toHaveCount(1);

  // A calendar places tasks by date, so a sort order would change nothing.
  await page.locator('.tab[data-tab="calendar"]').click();
  await expect(page.locator('.toolbar [data-pop="filter"]').first()).toBeVisible();
  await expect(sort).toHaveCount(0);

  await page.goto('/#calendar');
  await expect(page.locator('.toolbar [data-pop="filter"]').first()).toBeVisible();
  await expect(sort).toHaveCount(0);
  expect(await errors()).toEqual([]);
});

test('Projects, Files and Activity toolbar selects share one style', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  const look = async label => {
    const btn = page.getByRole('button', { name: label, exact: true });
    await expect(btn).toBeVisible();
    await expect(btn).toHaveClass(/\bselect-sm\b/);
    return btn.evaluate(el => {
      const s = getComputedStyle(el);
      return { inline: el.getAttribute('style') || '', height: s.height, font: s.fontSize };
    });
  };

  await page.goto('/#projects');
  const projects = await look('Filter by status');
  await openProject(page, 'Analytical Engine', 'files');
  const files = await look('Filter by type');
  await page.goto('/#activity');
  const activity = await look('Filter by person');

  expect(projects.inline).toBe('');
  expect(files.inline).toBe('');
  expect(activity.inline).toBe('');
  expect(files).toEqual(projects);
  expect(activity).toEqual(projects);
  // --h-sm in styles/tokens.css.
  expect(projects.height).toBe('28px');
  expect(await errors()).toEqual([]);
});
