import { expect, test } from '@playwright/test';
import { OWNER_AFTER_RESET, ownerNow, synced, toastWith, watchErrors } from './helpers.js';

/* Small fixes across the app, each checked where people meet it. Runs after the other journeys, or
   on its own (it then creates the workspace). Bea is a Member who can only view one project. */
const BEA = { name: 'Bea Arthur', email: 'bea@example.com', password: 'golden-lanai-85' };
const headers = { 'x-requested-with': 'sudo-sapient' };
const tokenOf = link => link.split('#')[1].split('/')[1];
test.describe.configure({ mode: 'serial' });

let ada, bea, adaErrors, beaErrors, adaId, beaId;
const serverData = async page => (await (await page.request.get('/api/bootstrap')).json()).data;
const serverTask = async (page, id) => (await serverData(page)).tasks.find(t => t.id === id);
const sync = async (page, ops) => {
  const r = await page.request.post('/api/sync', { headers, data: { ops } });
  expect(r.ok()).toBe(true);
  expect((await r.json()).results.filter(x => !x.ok)).toEqual([]);
};
const project = (id, key, name, extra = {}) => ({
  c: 'projects',
  id,
  k: 'put',
  v: {
    id,
    key,
    name,
    icon: 'code',
    color: 'teal',
    status: 'active',
    team: '',
    lead: null,
    members: [adaId, beaId],
    desc: '',
    milestones: [],
    ...extra,
  },
});
const task = (id, pid, key, title, extra = {}) => ({
  c: 'tasks',
  id,
  k: 'put',
  v: {
    id,
    key,
    project: pid,
    title,
    status: 'todo',
    assignee: null,
    priority: 'none',
    labels: [],
    subtasks: [],
    attachments: [],
    deps: [],
    desc: '',
    created: Date.now(),
    updated: Date.now(),
    order: 1,
    ...extra,
  },
});
/* Open a page fresh (a reload: nothing left open by the previous test). */
const visit = async (page, hash) => {
  await page.goto('/' + hash);
  await page.reload();
  await expect(page.locator('nav.side')).toBeVisible();
};
const openTask = async (page, title) => {
  await page.locator('[data-a="openTask"]', { hasText: title }).first().click();
  await expect(page.locator('#d-title')).toHaveValue(title);
};
/* Load `page` with its bootstrap changed by `edit`. */
const visitWith = async (page, hash, edit) => {
  await page.route('**/api/bootstrap', async route => {
    const res = await route.fetch();
    const b = await res.json();
    edit(b.data);
    await route.fulfill({ response: res, json: b });
  });
  await visit(page, hash);
  await page.unroute('**/api/bootstrap');
};

test.beforeAll(async ({ browser }) => {
  ada = await (await browser.newContext()).newPage();
  bea = await (await browser.newContext()).newPage();
  adaErrors = watchErrors(ada);
  beaErrors = watchErrors(bea);
  const rq = ada.request;
  if (!(await (await rq.get('/api/auth/session')).json()).workspace) {
    const r = await (await rq.post('/api/auth/signup', { headers, data: OWNER_AFTER_RESET })).json();
    expect((await rq.post('/api/auth/verify', { headers, data: { token: tokenOf(r.devLink) } })).ok()).toBe(true);
    expect((await rq.post('/api/workspace/onboarded', { headers, data: {} })).ok()).toBe(true);
  } else {
    const { email, password } = await ownerNow(rq);
    expect((await rq.post('/api/auth/login', { headers, data: { email, password } })).ok()).toBe(true);
  }
  const { link } = await (await rq.post('/api/workspace/invite-link', { headers, data: {} })).json();
  const r = await (await bea.request.post('/api/auth/signup', { headers, data: { ...BEA, join: tokenOf(link) } })).json();
  expect((await bea.request.post('/api/auth/verify', { headers, data: { token: tokenOf(r.devLink) } })).ok()).toBe(true);
  adaId = (await serverData(ada)).me;
  beaId = (await serverData(bea)).me;
  await sync(ada, [
    project('pswb', 'SWB', 'Lanai'),
    project('pswv', 'SWV', 'Verandah', { perms: { [beaId]: 'Can view' }, desc: 'Only to look at' }),
    project('pswl', 'SWL', 'Verandah extension', { desc: 'x'.repeat(90) }),
    project('pswe', 'SWE', 'Verandah empty'),
    task('tswm', 'pswb', 'SWB-201', 'Mention someone'),
    task('tswf', 'pswb', 'SWB-202', 'Two alike files'),
    task('tsws', 'pswb', 'SWB-203', 'Three steps', { subtasks: ['One', 'Two', 'Three'].map((title, i) => ({ id: `sw${i + 1}`, title, done: false })) }),
    task('tswv', 'pswv', 'SWV-201', 'Look only'),
  ]);
});
test.afterAll(async () => {
  await ada?.context().close();
  await bea?.context().close();
});

test('picking a person puts the mention where it was typed, not only at the end', async () => {
  await visit(ada, '#project/swb/list');
  await openTask(ada, 'Mention someone');
  const box = ada.locator('#d-cmt');
  await box.fill('hello  and more');
  await box.evaluate(el => /** @type {HTMLTextAreaElement} */ (el).setSelectionRange(6, 6));
  await box.pressSequentially('@bea');
  await ada.locator('[data-a="pickMention"]', { hasText: BEA.name }).click();
  await expect(box).toHaveValue('hello @Bea Arthur and more');
  // The caret is after the name, so typing goes on from there.
  await ada.keyboard.type('please ');
  await expect(box).toHaveValue('hello @Bea Arthur please and more');
});

test('deleting a file detaches only that one from its task, not another of the same name', async () => {
  for (const text of ['first', 'second']) {
    const r = await ada.request.post('/api/files?project=pswb&name=notes.txt&task=tswf', {
      headers: { ...headers, 'content-type': 'application/octet-stream' },
      data: Buffer.from(text),
    });
    expect(r.ok()).toBe(true);
  }
  await visit(ada, '#project/swb/files');
  const cards = ada.locator('.fcard', { hasText: 'notes.txt' });
  await expect(cards).toHaveCount(2);
  const gone = await cards.first().getAttribute('data-id');
  await cards.first().click({ button: 'right' });
  await ada.locator('.pop [data-a="delFile"]').click();
  await ada.locator('.modal [data-a="confirmOk"]').click();
  await toastWith(ada, 'Deleted notes.txt');
  await synced(ada);
  const { attachments } = await serverTask(ada, 'tswf');
  expect(attachments).toHaveLength(1);
  expect(attachments[0].id).not.toBe(gone);
});
