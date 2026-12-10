import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from './helpers.js';

/* UI behaviour from the UI/UX audit (docs/audit/FINDINGS-ui-ux.md). Runs after the other journeys
   (the owner's password is whatever they left), or after 01-auth alone. */
test.describe.configure({ mode: 'serial' });

test('a count of one reads in the singular: 1 member, 1 project', async ({ page, request }) => {
  const errors = watchErrors(page);
  // A team of one person with one project, as the workspace arrives (nothing is saved).
  await page.route('**/api/bootstrap', async route => {
    const res = await route.fetch();
    const b = await res.json();
    const d = b.data;
    d.teams = [...d.teams, { id: 'tm-one', name: 'Singular Guild', desc: '', icon: 'users', c: '#5A67D8' }];
    d.members = d.members.map(m => (m.id === d.me ? { ...m, team: 'tm-one' } : m));
    d.projects = d.projects.map((p, i) => (i === 0 ? { ...p, team: 'tm-one' } : p));
    await route.fulfill({ response: res, json: b });
  });
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.side')).toBeVisible();
  await page.goto('/#teams');
  const card = page.locator('.pcard', { hasText: 'Singular Guild' });
  // The card's counts sit side by side ("1 member", "1 project"), each in its own span.
  await expect(card.locator('.foot > span.row')).toHaveText(['1 member', '1 project']);
  expect(await errors()).toEqual([]);
});
