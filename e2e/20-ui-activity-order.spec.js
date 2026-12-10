import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth alone. */
test.describe.configure({ mode: 'serial' });

test('the workspace activity feed lists days newest first, whatever order it arrives in', async ({ page, request }) => {
  const errors = watchErrors(page);
  const day = 864e5;
  const at = Date.now();
  // Oldest first and shuffled, as a feed merged from live updates can be.
  const feed = [
    { id: 'ui-a1', verb: 'zqorder earlier', at: at - 20 * day },
    { id: 'ui-a2', verb: 'zqorder this week', at: at - 3 * day },
    { id: 'ui-a3', verb: 'zqorder today', at },
    { id: 'ui-a4', verb: 'zqorder yesterday', at: at - day },
    { id: 'ui-a5', verb: 'zqorder much earlier', at: at - 40 * day },
  ];
  await page.route('**/api/bootstrap', async route => {
    const res = await route.fetch();
    const b = await res.json();
    b.data.activity = [...feed.map(a => ({ ...a, by: b.data.me, extra: '' })), ...(b.data.activity || [])];
    await route.fulfill({ response: res, json: b });
  });
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.side')).toBeVisible();
  await page.goto('/#activity');
  await expect(page.locator('.day-h')).toHaveText(['Today', 'Yesterday', 'This week', 'Earlier']);
  await expect(page.locator('.fitem .muted', { hasText: 'zqorder' })).toHaveText([
    'zqorder today',
    'zqorder yesterday',
    'zqorder this week',
    'zqorder earlier',
    'zqorder much earlier',
  ]);
  expect(await errors()).toEqual([]);
});
