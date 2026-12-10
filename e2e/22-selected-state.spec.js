import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from './helpers.js';

/* Segmented controls and tab strips say which option is chosen, not only by colour: a tab strip is a
   tablist whose chosen tab is aria-selected (ui/helpers.js tabs()), a segment is a toggle button with
   aria-pressed (seg()). The state follows the choice. */
test.describe.configure({ mode: 'serial' });

const open = (page, route) => page.locator(`[data-a="go"][data-r="${route}"]:visible`).first().click();

async function switchesTabs(page, list, from, to) {
  await expect(list.getByRole('tab', { selected: true })).toHaveAccessibleName(from);
  await expect(list.getByRole('tab', { selected: true })).toHaveCount(1);
  await list.getByRole('tab', { name: to }).click();
  await expect(list.getByRole('tab', { selected: true })).toHaveAccessibleName(to);
  await expect(list.getByRole('tab', { name: from })).toHaveAttribute('aria-selected', 'false');
}

test('tab strips announce the chosen tab and follow the choice', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));

  await open(page, 'mytasks');
  await switchesTabs(page, page.getByRole('tablist', { name: 'View' }), 'List', 'Calendar');
  await page.getByRole('tab', { name: 'List' }).click();

  await open(page, 'projects');
  await switchesTabs(page, page.getByRole('tablist', { name: 'Layout' }), 'Grid', 'List');
  await page.getByRole('tab', { name: 'Grid' }).click();

  await open(page, 'home');
  await switchesTabs(page, page.getByRole('tablist', { name: 'My tasks' }), /^Upcoming/, /^Overdue/);
  // Only the chosen tab is in the Tab order; arrow keys move to the next tab and choose it.
  const homeTabs = page.getByRole('tablist', { name: 'My tasks' });
  await expect(homeTabs.locator('[tabindex="0"]')).toHaveCount(1);
  await homeTabs.getByRole('tab', { selected: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(homeTabs.getByRole('tab', { selected: true })).toHaveAccessibleName(/^Completed/);
  await expect(homeTabs.getByRole('tab', { selected: true })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(homeTabs.getByRole('tab', { selected: true })).toHaveAccessibleName(/^Upcoming/);

  await open(page, 'inbox');
  await switchesTabs(page, page.getByRole('tablist', { name: 'Inbox' }), /^All/, /^Mentions/);

  expect(await errors()).toEqual([]);
});

test('a segmented control flips aria-pressed on the chosen segment', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await open(page, 'activity');
  const show = page.getByRole('group', { name: 'Show' });
  const all = show.getByRole('button', { name: 'All', exact: true });
  const comments = show.getByRole('button', { name: 'Comments', exact: true });
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(comments).toHaveAttribute('aria-pressed', 'false');
  await comments.click();
  await expect(comments).toHaveAttribute('aria-pressed', 'true');
  await expect(all).toHaveAttribute('aria-pressed', 'false');
  await all.click();
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  expect(await errors()).toEqual([]);
});
