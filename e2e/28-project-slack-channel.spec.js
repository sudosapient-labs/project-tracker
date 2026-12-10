import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, synced, toastWith, watchErrors } from './helpers.js';

/* A project's Slack channel, set in Project settings from the channel's link. Runs after the other
   journeys (the owner's password is whatever they left), or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

test('Project settings link the project to a Slack channel from its link', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await openProject(page, 'Analytical Engine');
  await page.locator('[data-tip="Project settings"]').first().click();
  const field = page.getByLabel('Slack channel');

  // A channel's name isn't enough to find it: the form says what to paste instead.
  await field.fill('#general');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('.modal .err', { hasText: 'link from Slack' })).toBeVisible();

  await field.fill('https://acme.slack.com/archives/C0123ABCD');
  await expect(page.locator('.modal .err')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await toastWith(page, 'Project updated');
  await synced(page);

  // Saved on the server: after a reload, the settings show it.
  await page.reload();
  await openProject(page, 'Analytical Engine');
  await page.locator('[data-tip="Project settings"]').first().click();
  await expect(page.getByLabel('Slack channel')).toHaveValue('C0123ABCD');
  if (process.env.SHOT) await page.locator('.modal').screenshot({ path: process.env.SHOT });
  expect(await errors()).toEqual([]);
});
