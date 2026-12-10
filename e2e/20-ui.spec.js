import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

test('a project’s timeline says what it groups by, after the workspace timeline grouped by project', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  const group = page.locator('[data-in="tlGroup"]');
  await page.goto('/#timeline');
  await group.selectOption('project');
  await expect(group.locator('option:checked')).toHaveText('Group: Project');
  await openProject(page, 'Analytical Engine', 'timeline');
  // One project grouped by project would be one group: it groups by status, and says so.
  await expect(group.locator('option:checked')).toHaveText('Group: Status');
  await expect(group.locator('option[value="project"]')).toHaveCount(0);
  await group.selectOption('assignee');
  await expect(group.locator('option:checked')).toHaveText('Group: Assignee');
  expect(await errors()).toEqual([]);
});
