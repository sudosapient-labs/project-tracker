import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, watchErrors } from './helpers.js';

test.describe.configure({ mode: 'serial' });

test('inside a project the timeline’s group label reads what it uses, and the workspace keeps Project', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.side')).toBeVisible();
  const group = page.locator('select[data-in="tlGroup"]');

  // The workspace Timeline grouped by Project.
  await page.goto('/#timeline');
  await group.selectOption('project');
  await expect(group.locator('option:checked')).toHaveText('Group: Project');

  // In a project every task is in that project, so it groups by Status, and says so.
  await openProject(page, 'Analytical Engine', 'timeline');
  await expect(group).toHaveValue('status');
  await expect(group.locator('option:checked')).toHaveText('Group: Status');
  await expect(group.locator('option[value="project"]')).toHaveCount(0);

  // The workspace setting is unchanged.
  await page.goto('/#timeline');
  await expect(group).toHaveValue('project');
  await expect(group.locator('option:checked')).toHaveText('Group: Project');
  expect(await errors()).toEqual([]);
});
