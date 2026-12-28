import http from 'node:http';
import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from './helpers.js';

test('a webhook made in Settings → API gets a test and a new task, and shows what it was sent', async ({ page, request }) => {
  const errors = watchErrors(page);
  /** @type {any[]} */
  const got = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', d => (body += d));
    req.on('end', () => {
      got.push({ signature: req.headers['x-sudo-signature'], ...JSON.parse(body) });
      res.writeHead(204).end();
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  const url = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}/hook`;
  try {
    const owner = await ownerNow(request);
    await signIn(page, owner);
    await expect(page.locator('.side')).toBeVisible();
    await page.goto('/#settings/api');
    const hooks = page.locator('#webhooks');
    await expect(hooks).toContainText('No webhooks yet.');

    // What's missing is said at its field, and what was typed stays.
    await page.fill('#hook-url', url);
    await page.click('#hook-create');
    await expect(hooks.locator('.err')).toContainText('Enter your current password');
    await expect(page.locator('#hook-url')).toHaveValue(url);
    await page.fill('#hook-name', 'Local receiver');
    await page.fill('#hook-pw', owner.password);
    await page.click('#hook-create');
    await expect(page.locator('#hook-secret')).toHaveValue(/^whsec_/);
    await page.locator('#hook-new').getByText('Done').click();
    await expect(page.locator('#hook-secret')).toHaveCount(0);

    await hooks.locator('[data-a="openHook"]').click();
    await expect(page.locator('#hook-panel')).toContainText('Nothing sent yet.');
    await page.locator('[data-a="pingHook"]').click();
    await expect.poll(() => got.map(e => e.event)).toEqual(['ping']);
    expect(got[0].signature).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    await expect(page.locator('#hook-panel')).toContainText('Delivered · 204');

    const project = { id: 'phook', key: 'HOOK', name: 'Hooked', icon: 'zap', color: 'teal', status: 'active', team: '', lead: null, due: null, start: null };
    const task = { id: 'thook', key: 'HOOK-201', project: 'phook', title: 'Tell the hook', status: 'todo', assignee: null, priority: 'none' };
    const now = Date.now();
    const ops = [
      { c: 'projects', id: 'phook', k: 'put', v: { ...project, members: [], desc: '', milestones: [] } },
      {
        c: 'tasks',
        id: 'thook',
        k: 'put',
        v: {
          ...task,
          due: null,
          start: null,
          labels: [],
          subtasks: [],
          attachments: [],
          deps: [],
          desc: '',
          estimate: null,
          created: now,
          updated: now,
          order: 1,
          recur: null,
        },
      },
    ];
    const saved = await (await page.request.post('/api/sync', { headers: { 'x-requested-with': 'sudo-sapient' }, data: { ops } })).json();
    expect(saved.results.map(r => r.error || 'ok')).toEqual(['ok', 'ok']);
    await expect.poll(() => got.at(-1)).toMatchObject({ event: 'task.created', data: { title: 'Tell the hook' } });

    await page.locator('[data-a="removeHook"]').click();
    await page.getByRole('button', { name: 'Remove webhook' }).last().click();
    await expect(hooks).toContainText('No webhooks yet.');
    expect(await errors()).toEqual([]);
  } finally {
    server.close();
  }
});
