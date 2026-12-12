import { expect, test } from '@playwright/test';
import { OWNER_AFTER_RESET, signIn, watchErrors } from './helpers.js';

const OWNER = { ...OWNER_AFTER_RESET, password: 'jacquard-loom-42' };

test('a bot made in Settings → API → Bots works through its own key and shows as the bot in Activity', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, OWNER);
  await expect(page.locator('.side')).toBeVisible();

  const ops = [
    {
      c: 'projects',
      id: 'prel',
      k: 'put',
      v: {
        id: 'prel',
        key: 'REL',
        name: 'Releases',
        icon: 'rocket',
        color: 'teal',
        status: 'active',
        team: '',
        lead: null,
        members: [],
        desc: '',
        milestones: [],
        private: true,
      },
    },
  ];
  expect((await page.request.post('/api/sync', { headers: { 'x-requested-with': 'sudo-sapient' }, data: { ops } })).ok()).toBe(true);

  // Add the bot in one step: no role, no list of projects. As itself (automation); the key needs the
  // admin's password and is shown once.
  await page.goto('/#settings/api');
  const bots = page.locator('#bots');
  await expect(bots).toContainText('No bots yet.');
  await expect(bots.locator('input[type="checkbox"][name^="bot-"]')).toHaveCount(0);
  await expect(page.locator('#bot-role')).toHaveCount(0);
  await page.fill('#bot-name', 'Release Bot');
  await bots.getByText('As itself', { exact: true }).click();
  await page.locator('#bot-add-opts summary').click();
  await page.fill('#bot-add-key', 'GitHub Actions');
  await page.click('#bot-create');
  await expect(bots.locator('.err')).toContainText('Enter your current password');
  await page.fill('#bot-add-pw', OWNER.password);
  await page.click('#bot-create');
  const token = await page.inputValue('#bot-token');
  expect(token).toMatch(/^ssk_/);
  // Not acting for people, so no Slack setup to show.
  await expect(page.locator('#bot-new-key')).not.toContainText('SUDO_API_KEY');
  await expect(bots.locator('.srow', { hasText: 'Release Bot' }).first()).toContainText('All workspace projects · 1 key');
  await bots.locator('[data-a="openBot"]').click();
  // Acts for people is off for a new key, and stays as chosen through an error.
  const people = page.locator('#bot-key-people');
  await expect(people).not.toBeChecked();
  await people.check();
  await page.click('#bot-key-create');
  await expect(bots.locator('#bot-key-name.is-error')).toBeVisible();
  await expect(page.locator('#bot-key-people')).toBeChecked();
  await page.locator('#bot-key-people').uncheck();
  await page.click('#bot-key-create');
  await expect(page.locator('#bot-key-people')).not.toBeChecked();
  // Records the admin who made it (renamed to hostile markup by the XSS journey, shown as text).
  const keyRow = bots.locator('#bot-panel .srow', { hasText: 'GitHub Actions' });
  await expect(keyRow).toContainText('Created by <img src=x');
  await expect(keyRow).not.toContainText('Former member');
  // It isn't one of the admin's personal keys.
  await expect(page.locator('.sblock', { hasText: 'Your keys' }).first()).not.toContainText('GitHub Actions');

  const api = (method, url, data) => request.fetch(`/api/v1${url}`, { method, headers: { authorization: `Bearer ${token}` }, data });
  expect(await (await api('GET', '/me')).json()).toMatchObject({ name: 'Release Bot', kind: 'bot', role: 'Member' });
  // Releases is private: like a person, the bot reaches it once it's shared with it.
  expect((await api('GET', '/projects/REL')).status()).toBe(404);
  const botId = (await (await api('GET', '/me')).json()).id;
  const boot = await (await page.request.get('/api/bootstrap')).json();
  const rel = (boot.data || boot).projects.find(p => p.id === 'prel');
  const share = [{ c: 'projects', id: 'prel', k: 'patch', v: { members: [...rel.members, botId] } }];
  expect((await page.request.post('/api/sync', { headers: { 'x-requested-with': 'sudo-sapient' }, data: { ops: share } })).ok()).toBe(true);
  // And it creates projects of its own.
  expect((await api('POST', '/projects', { name: 'Bot launch', key: 'BOTL' })).status()).toBe(201);

  // The bot works in the open app's project, live.
  await page.goto('/#project/rel/list');
  const made = await (await api('POST', '/tasks', { project: 'REL', title: 'Publish 1.4.0' })).json();
  const row = page.locator('[data-a="openTask"]', { hasText: 'Publish 1.4.0' });
  await expect(row).toBeVisible();
  expect((await api('POST', `/tasks/${made.key}/comments`, { text: 'Tagged v1.4.0' })).status()).toBe(201);

  // Bots aren't offered as assignees.
  await page.locator('.trow', { hasText: 'Publish 1.4.0' }).locator('[data-pop="assignee"]').first().click();
  await expect(page.locator('.pop')).toContainText('Unassigned');
  await expect(page.locator('.pop')).not.toContainText('Release Bot');
  await page.keyboard.press('Escape');

  await row.click();
  const drawer = page.locator('.drawer');
  await drawer.locator('[data-k="drawerTab"][data-v="comments"]').click();
  await expect(drawer.locator('.cmt', { hasText: 'Tagged v1.4.0' })).toContainText('Release Bot');
  await expect(drawer.locator('.cmt', { hasText: 'Tagged v1.4.0' }).locator('.bot-badge')).toHaveText('Bot');
  await drawer.locator('[data-k="drawerTab"][data-v="activity"]').click();
  const created = drawer.locator('.act-line', { hasText: 'created' }).first();
  await expect(created).toContainText('Release Bot');
  await expect(created).toContainText('via GitHub Actions');
  await expect(created.locator('.bot-badge')).toHaveText('Bot');

  // Listed with the badge among the members.
  await page.keyboard.press('Escape');
  await page.goto('/#members');
  await expect(page.locator('tr', { hasText: 'Release Bot' }).locator('.bot-badge')).toBeVisible();

  // Removing the bot revokes its key.
  await page.goto('/#settings/api');
  await bots.locator('[data-a="dismissBotKey"]').click();
  await expect(page.locator('#bot-token')).toHaveCount(0);
  // The bot stays open where it was left.
  await expect(bots.locator('#bot-panel')).toBeVisible();
  await bots.locator('[data-a="removeBot"]').click();
  await page.locator('[data-a="confirmOk"]').click();
  await expect(bots).toContainText('No bots yet.');
  expect((await api('GET', '/me')).status()).toBe(401);

  // The Owner's key manages bots too (but never makes their keys), and Settings shows the result.
  const made2 = await page.request.post('/api/keys', {
    headers: { 'x-requested-with': 'sudo-sapient' },
    data: { name: 'Bot admin', scope: 'write', expiresInDays: 30, password: OWNER.password },
  });
  const admin = { authorization: `Bearer ${(await made2.json()).token}` };
  const nb = await (
    await request.fetch('/api/v1/bots', { method: 'POST', headers: admin, data: { name: 'Docs Bot', role: 'Guest', projects: ['REL'] } })
  ).json();
  expect(nb).toMatchObject({ name: 'Docs Bot', role: 'Guest', projects: ['prel'] });
  // Settings loads bots when it opens, so reload it.
  await page.reload();
  // Restricted through the API: marked so, and given workspace access in one click.
  await expect(bots.locator('.srow', { hasText: 'Docs Bot' })).toContainText('Guest on 1 project · 0 keys');
  await bots.locator('.srow', { hasText: 'Docs Bot' }).locator('[data-a="openBot"]').click();
  await expect(page.locator('#bot-restricted')).toBeVisible();
  await page.click('#bot-workspace');
  await expect(bots.locator('.srow', { hasText: 'Docs Bot' }).first()).toContainText('All workspace projects');
  await expect(page.locator('#bot-restricted')).toHaveCount(0);
  expect((await request.fetch(`/api/v1/bots/${nb.id}`, { method: 'DELETE', headers: admin })).status()).toBe(200);
  await page.reload();
  await expect(bots).toContainText('No bots yet.');
  expect(await errors()).toEqual([]);
});
