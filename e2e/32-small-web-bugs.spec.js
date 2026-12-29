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

test('a subtask’s open menu stays on that subtask when an earlier one is removed', async () => {
  const drop = async id => {
    const { subtasks } = await serverTask(bea, 'tsws');
    await sync(bea, [{ c: 'tasks', id: 'tsws', k: 'patch', v: { subtasks: subtasks.filter(s => s.id !== id) } }]);
    await ada.waitForTimeout(1500); // the change reaches the tab over the live stream
  };
  await visit(ada, '#project/swb/list');
  await openTask(ada, 'Three steps');
  await ada.locator('.drawer .subt .s', { hasText: 'Two' }).click();
  await ada.locator('.drawer [data-pop="subassignee"]').click();
  await expect(ada.locator('.pop')).toBeVisible();
  await drop('sw1');
  await ada.locator('#pop-q').blur(); // a render waits while someone is typing
  await expect(ada.locator('.drawer')).toContainText('Subtask 1 of 2');
  await ada.locator('.pop [data-a="popPick"]', { hasText: BEA.name }).click();
  await synced(ada);
  const who = async () => Object.fromEntries((await serverTask(ada, 'tsws')).subtasks.map(s => [s.id, s.assignee ?? null]));
  expect(await who()).toEqual({ sw2: beaId, sw3: null });

  await ada.locator('.drawer [data-a="subNav"][data-d="1"]').click();
  await ada.locator('.drawer [data-field="subdue"]').click();
  await ada.locator('.pop .dp-chip', { hasText: 'Tomorrow' }).click();
  await drop('sw2');
  await ada.locator('.pop [data-a="popDateSave"]').click();
  await synced(ada);
  const { subtasks } = await serverTask(ada, 'tsws');
  expect(subtasks.map(s => [s.id, !!s.due])).toEqual([['sw3', true]]);
});

test('someone who can only view a project gets no edit window from E and no edits in a file’s menu', async () => {
  const r = await ada.request.post('/api/files?project=pswv&name=plan.txt', {
    headers: { ...headers, 'content-type': 'application/octet-stream' },
    data: Buffer.from('plan'),
  });
  expect(r.ok()).toBe(true);
  await visit(bea, '#project/swv/list');
  await openTask(bea, 'Look only');
  await bea.locator('.drawer').focus();
  await bea.keyboard.press('e');
  await bea.waitForTimeout(300);
  await expect(bea.locator('.modal')).toHaveCount(0);

  await visit(bea, '#project/swv/files');
  await bea.locator('.fcard', { hasText: 'plan.txt' }).click({ button: 'right' });
  await expect(bea.locator('.pop .mi')).toHaveText(['Preview', 'Copy link']);

  // Someone who can edit still gets the window from E, and a menu without a key that does nothing.
  await visit(ada, '#project/swv/list');
  await ada.locator('[data-task-row]', { hasText: 'Look only' }).click({ button: 'right' });
  await expect(ada.locator('.pop [data-a="delTask"]')).toHaveText('Delete');
  await ada.locator('.pop [data-a="openTask"]').click();
  await ada.locator('.drawer').focus();
  await ada.keyboard.press('e');
  await expect(ada.locator('.modal #f-title')).toHaveValue('Look only');
});

test('Settings shows a Member no control the server would refuse, and names the time zone picker', async () => {
  await visit(bea, '#settings/workspace');
  await expect(bea.locator('button.select-btn[data-for="ws-tz"]')).toBeDisabled();
  await visit(bea, '#settings/members');
  await expect(bea.locator('.mini', { hasText: BEA.name })).toContainText('Member');
  await expect(bea.locator('[data-pop="role"]')).toHaveCount(0);
  await visit(bea, '#settings/datetime');
  await expect(bea.getByRole('button', { name: 'Time zone', exact: true })).toBeVisible();

  // An Owner changes people's roles there, but not a bot's.
  await visitWith(ada, '#settings/members', d =>
    d.members.push({
      id: 'mswbot',
      name: 'Lanai Bot',
      email: '',
      role: 'Member',
      team: '',
      title: '',
      c: '#6B7280',
      status: 'active',
      last: null,
      tz: '',
      kind: 'bot',
    }),
  );
  await expect(ada.locator('.mini', { hasText: BEA.name }).locator('[data-pop="role"]')).toBeVisible();
  await expect(ada.locator('.mini', { hasText: 'Lanai Bot' }).locator('[data-pop="role"]')).toHaveCount(0);
});

test('when someone was last active grows in an open tab, and editing them doesn’t make them online', async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: await ada.context().storageState() });
  const page = await ctx.newPage();
  await page.clock.install();
  await visit(page, '#members');
  const row = page.locator('tr', { hasText: BEA.name });
  await expect(row).toContainText('Online');
  await page.clock.fastForward('03:00:00');
  await page.locator('.side [data-r="projects"]').click();
  await expect(page.locator('.pcard', { hasText: 'Lanai' })).toContainText('3h ago');
  await visitMembers(page);
  await expect(row).toContainText('3h ago');
  // The reader is there, reading.
  await expect(page.locator('tr', { hasText: '(you)' })).toContainText('Online');
  await sync(ada, [{ c: 'members', id: beaId, k: 'patch', v: { role: 'Admin' } }]);
  await expect(row).toContainText('Admin');
  await expect(row).toContainText('3h ago');
  await sync(ada, [{ c: 'members', id: beaId, k: 'patch', v: { role: 'Member' } }]);
  await ctx.close();
});
/* The Members page without a reload. */
const visitMembers = page => page.evaluate(() => void (location.hash = '#members'));

test('the Design system and System states pages work in a workspace with no demo data', async () => {
  await visitWith(ada, '#system', d => (d.tasks = []));
  await expect(ada.getByRole('heading', { name: 'Design system' })).toBeVisible();
  await expect(ada.getByText('No tasks yet')).toBeVisible();

  await visit(ada, '#states');
  const sent = [];
  ada.on('request', r => r.url().includes('/api/sync') && sent.push(r.url()));
  for (const name of ['Delete project', 'Delete task', 'Remove member', 'Archive project']) {
    await ada.locator('.page').getByRole('button', { name }).click();
    await ada.locator('.modal').getByRole('button', { name }).click();
    await expect(ada.locator('.modal')).toHaveCount(0);
    await toastWith(ada, 'nothing was changed');
  }
  await ada.waitForTimeout(400);
  expect(sent).toEqual([]);
});

test('the Inbox names someone who left, and an expired bot key says so', async () => {
  await visitWith(ada, '#inbox', d =>
    d.notifs.unshift({ id: 'nswb', type: 'assign', by: 'm-left', task: 'tswm', text: 'assigned you', snippet: '', at: Date.now(), read: false }),
  );
  await expect(ada.locator('.inbox-list [data-a="selNotif"][data-id="nswb"]')).toContainText('Former member assigned you');

  const key = (id, name, expiresAt) => ({ id, name, prefix: 'ssk_x', scope: 'write', createdAt: 1, createdBy: adaId, lastUsedAt: null, expiresAt });
  await visitWith(ada, '#settings/api', d =>
    d.bots.push({
      id: 'mswbot',
      name: 'Lanai Bot',
      role: 'Member',
      projects: [],
      createdAt: 1,
      keys: [key('k1', 'Old key', 1000), key('k2', 'New key', Date.now() + 9e9)],
    }),
  );
  await ada.locator('.srow', { hasText: 'Lanai Bot' }).locator('[data-a="openBot"]').click();
  const old = ada.locator('.srow', { hasText: 'Old key' });
  await expect(old.locator('.badge.red')).toHaveText('Expired');
  await expect(old).not.toContainText('Expires');
  await expect(ada.locator('.srow', { hasText: 'New key' })).toContainText('Expires');
  await expect(ada.locator('.srow', { hasText: 'New key' })).not.toContainText('Expired');
});

test('the password meter calls a password too short until the form would take it', async () => {
  await visit(ada, '#settings/password');
  await ada.locator('#pw-new').pressSequentially('Abcdef1!x');
  const field = ada.locator('.field', { has: ada.locator('#pw-new') });
  await expect(field).toContainText('Too short');
  await ada.locator('#pw-new').pressSequentially('y');
  await expect(field).toContainText('Good');
});

test('search cuts only a long project description with an ellipsis', async () => {
  await visit(ada, '#search');
  await ada.locator('.page input').first().fill('Verandah');
  const row = id => ada.locator(`.mini[data-r="project"][data-id="${id}"] .tt`);
  await expect(row('pswv')).toHaveText('Verandah — Only to look at');
  await expect(row('pswe')).toHaveText('Verandah empty');
  await expect(row('pswl')).toHaveText(`Verandah extension — ${'x'.repeat(70)}…`);
});

test('the upload bar in a task is as long as its percentage says, also after a render', async () => {
  await visit(ada, '#project/swb/list');
  await openTask(ada, 'Mention someone');
  // Hold the upload at 60% until told to go on.
  await ada.evaluate(() => {
    const { send } = XMLHttpRequest.prototype;
    XMLHttpRequest.prototype.send = function (body) {
      XMLHttpRequest.prototype.send = send;
      this.upload.dispatchEvent(new ProgressEvent('progress', { lengthComputable: true, loaded: 60, total: 100 }));
      window.__goOn = () => send.call(this, body);
    };
  });
  await ada.locator('.drawer .dsec-h input[type=file]').setInputFiles({ name: 'slow.txt', mimeType: 'text/plain', buffer: Buffer.from('slow') });
  await expect(ada.locator('.drawer [id^="upct-"]')).toHaveText('60%');
  await ada.locator('.drawer [data-a="toggleFavTask"]').click();
  const bar = ada.locator('.drawer [id^="upbar-"]');
  const part = () => bar.evaluate(el => el.getBoundingClientRect().width / /** @type {HTMLElement} */ (el.parentElement).getBoundingClientRect().width);
  await expect.poll(part).toBeCloseTo(0.6, 1);
  await ada.evaluate(() => window.__goOn());
  await toastWith(ada, 'Uploaded slow.txt');
});

test('an open menu or Share dialog closes when what it is about is deleted', async () => {
  // Sent outside the page, so it reaches it over the live stream like anyone else's change.
  const del = (c, id) => sync(ada, [{ c, id, k: 'del' }]);
  await sync(ada, [
    project('pswg', 'SWG', 'Short lived'),
    project('pswh', 'SWH', 'Shared briefly'),
    task('tswg', 'pswb', 'SWB-210', 'Blocked for now'),
    {
      c: 'members',
      id: 'mswg',
      k: 'put',
      v: { id: 'mswg', name: 'Gil Gone', email: 'gil@example.com', role: 'Member', team: '', title: '', c: '#6B7280', status: 'invited', last: null, tz: '' },
    },
  ]);
  const pop = ada.locator('.pop');
  // Not by locator: it may have closed already, when its field didn't have the focus.
  const leaveField = () => ada.evaluate(() => /** @type {HTMLElement | null} */ (document.activeElement)?.blur());

  await visit(ada, '#project/swb/list');
  await openTask(ada, 'Blocked for now');
  await ada.locator('.drawer [data-pop="deps"]').click();
  await expect(pop).toBeVisible();
  await del('tasks', 'tswg');
  await ada.waitForTimeout(1000);
  await leaveField(); // a render waits while someone is typing
  await expect(pop).toHaveCount(0);
  await expect(ada.locator('.drawer')).toHaveCount(0);

  await visit(ada, '#project/swg/overview');
  await ada.locator('[data-pop="pstatus"]').first().click();
  await expect(pop).toBeVisible();
  await del('projects', 'pswg');
  await expect(pop).toHaveCount(0);

  await visit(ada, '#members');
  await ada.locator('tr', { hasText: 'Gil Gone' }).locator('[data-pop="role"]').click();
  await expect(pop).toBeVisible();
  await del('members', 'mswg');
  await expect(pop).toHaveCount(0);
  await expect(ada.locator('tr', { hasText: 'Gil Gone' })).toHaveCount(0);

  await visit(ada, '#project/swh/list');
  await ada.locator('.proj-h [data-a="share"]').last().click();
  await expect(ada.locator('.modal')).toContainText('Shared briefly');
  await del('projects', 'pswh');
  await ada.waitForTimeout(1000);
  await leaveField();
  await expect(ada.locator('.modal')).toHaveCount(0);
  expect(await adaErrors()).toEqual([]);
});

test('Reduce motion in Settings stills what the device setting does, added rows included', async () => {
  const moving = () =>
    ada.evaluate(() => {
      const names = {};
      const box = document.createElement('div');
      box.innerHTML = `<div class="mini fx-added"></div><div class="kcard fx-added"></div><div class="subt fx-added"></div><div class="cev fx-moved"></div>
        <div class="fx-done"><input type="checkbox" class="check"><span class="done-ic"></span><span class="tt">x</span></div><div class="pbody fx-tab"><div><div class="kcard"></div></div></div>
        <div class="fx-route"><div class="bar"></div></div><div class="onb fx-step"><div><div class="ready-row"><span class="ok"></span></div></div></div>`;
      document.body.append(box);
      for (const el of box.querySelectorAll('.fx-added, .fx-moved, .check, .done-ic, .tt, .pbody .kcard, .bar, .ready-row, .ok'))
        names[el.className + ' in ' + el.parentElement.className] = getComputedStyle(el).animationName;
      box.remove();
      return Object.entries(names).filter(([, n]) => n !== 'fadeOnly' && n !== 'none');
    });
  await visit(ada, '#settings/accessibility');
  expect((await moving()).length).toBeGreaterThan(5);
  expect((await ada.request.put('/api/me/state', { headers, data: { prefs: { motion: 'reduce' } } })).ok()).toBe(true);
  await visit(ada, '#home');
  await expect(ada.locator('html')).toHaveAttribute('data-motion', 'reduce');
  expect(await moving()).toEqual([]);
  expect((await ada.request.put('/api/me/state', { headers, data: { prefs: { motion: 'system' } } })).ok()).toBe(true);
  await visit(ada, '#home');
  await ada.emulateMedia({ reducedMotion: 'reduce' });
  expect(await moving()).toEqual([]);
  await ada.emulateMedia({ reducedMotion: null });
});

test('the first project tab starts on the same line as the title', async () => {
  await visit(ada, '#project/swb/list');
  const [title, tab] = await ada.evaluate(() => {
    const t = document.querySelector('.proj-h .tab');
    return [document.querySelector('.proj-h .t').getBoundingClientRect().left, t.getBoundingClientRect().left + parseFloat(getComputedStyle(t).paddingLeft)];
  });
  expect(tab).toBeCloseTo(title, 0);
  expect(await adaErrors()).toEqual([]);
  expect(await beaErrors()).toEqual([]);
});
