import { expect, test } from '@playwright/test';
import { openMore, openProject, ownerNow, signIn, synced, watchErrors } from './helpers.js';

/* Due-date groups, the calendar's "+N more" and estimate order, on a clock fixed at 10:00 on
   Mar 10, 2027 in India. Runs after the other journeys, or after 01-auth alone. */
const ANNIE = { name: 'Annie Easley', email: 'annie@example.com', password: 'centaur-stage-55' };
const headers = { 'x-requested-with': 'sudo-sapient' };
const tokenOf = link => link.split('#')[1].split('/')[1];
const BUSY = '2027-03-17';
let token = '';
test.describe.configure({ mode: 'serial' });
test.use({ timezoneId: 'Asia/Kolkata' });

const rest = (rq, method, url, data) => rq.fetch('/api/v1' + url, { method, headers: { authorization: `Bearer ${token}` }, ...(data ? { data } : {}) });

test.beforeAll(async ({ browser }) => {
  const ctx = await browser.newContext();
  const rq = ctx.request;
  const { email, password } = await ownerNow(rq);
  expect((await rq.post('/api/auth/login', { headers, data: { email, password } })).ok()).toBe(true);
  const { link } = await (await rq.post('/api/workspace/invite-link', { headers, data: {} })).json();
  await rq.post('/api/auth/logout', { headers, data: {} });
  const r = await (await rq.post('/api/auth/signup', { headers, data: { ...ANNIE, join: tokenOf(link) } })).json();
  expect((await rq.post('/api/auth/verify', { headers, data: { token: tokenOf(r.devLink) } })).ok()).toBe(true);
  expect((await rq.put('/api/me/state', { headers, data: { prefs: { tz: 'Asia/Kolkata' } } })).ok()).toBe(true);
  ({ token } = await (await rq.post('/api/keys', { headers, data: { name: 'e2e', scope: 'write', expiresInDays: null, password: ANNIE.password } })).json());
  const add = async (url, data) => expect((await rest(rq, 'POST', url, data)).status(), JSON.stringify(data)).toBe(201);
  await add('/projects', { name: 'Orbit Checks', key: 'ORB' });
  await add('/projects', { name: 'apollo Notes', key: 'APN' });
  for (const t of [
    { title: 'Finished late', due: '2027-03-01', status: 'done' },
    // 01:00 today in India (Mar 9 in UTC), and 00:30 tomorrow (still Mar 10 in UTC).
    { title: 'Before dawn', due: '2027-03-09T19:30:00.000Z', estimate: '1d' },
    { title: 'All day today', due: '2027-03-10', estimate: '1h' },
    { title: 'After midnight', due: '2027-03-10T19:00:00.000Z', estimate: '2d' },
    { title: 'Next month', due: '2027-04-20', estimate: '30m' },
    { title: 'Someday', estimate: '4h' },
    ...['One', 'Two', 'Three', 'Four', 'Five'].map(n => ({ title: `Orbit ${n}`, due: BUSY })),
  ])
    await add('/tasks', { project: 'ORB', ...t });
  for (const n of ['One', 'Two']) await add('/tasks', { project: 'APN', title: `Apollo ${n}`, due: BUSY });
  await ctx.close();
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-03-10T04:30:00Z'));
});

const groupBy = async (page, by) => {
  await page.locator('.toolbar [data-pop="group"]').click();
  await page.locator(`.pop [data-a="setGroup"][data-v="${by}"]`).click();
};
/* The list's rows under the group each is in: { Today: ['All day today'], … } */
const listed = page =>
  page.locator('.tlist').evaluate(el => {
    const out = {};
    let g = '';
    for (const x of el.querySelectorAll('.grp, .trow')) {
      if (x.matches('.grp')) out[(g = x.querySelector('span:not(.cnt)').textContent)] = [];
      else out[g].push(x.querySelector('.tt').textContent);
    }
    return out;
  });
const ORBITS = ['Orbit One', 'Orbit Two', 'Orbit Three', 'Orbit Four', 'Orbit Five'];

test('grouped by due date, every task is in exactly one group, and Add task under Today is due today', async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, ANNIE);
  await openProject(page, 'Orbit Checks');
  await groupBy(page, 'due');
  const groups = {
    Overdue: ['Before dawn'],
    Today: ['All day today'],
    'Next 7 days': ['After midnight', ...ORBITS],
    Later: ['Next month'],
    'No due date': ['Someday'],
    Earlier: ['Finished late'],
  };
  await expect.poll(() => listed(page)).toEqual(groups);

  await page.getByRole('button', { name: 'Add task to Today' }).click();
  await page.fill('#composer-in', 'Check the numbers');
  await page.press('#composer-in', 'Enter');
  await page.press('#composer-in', 'Escape');
  await expect.poll(() => listed(page)).toEqual({ ...groups, Today: ['All day today', 'Check the numbers'] });
  await synced(page);
  const { data } = await (await rest(page.request, 'GET', '/tasks?project=ORB&q=Check%20the%20numbers')).json();
  expect(data.map(t => t.due)).toEqual(['2027-03-10']);

  // The filter's ranges still overlap: Next 7 days includes what is due today.
  await page.locator('.toolbar [data-pop="filter"]').click();
  await page.locator('.pop [data-a="addFilter"][data-f="due"]').click();
  await page.locator('.pop [data-a="fToggleVal"][data-v="week"]').click();
  await expect
    .poll(() => listed(page))
    .toEqual({ Overdue: ['Before dawn'], Today: ['All day today', 'Check the numbers'], 'Next 7 days': groups['Next 7 days'] });
  await page.locator('.pop [data-a="clearFilters"]').click();
  await expect.poll(() => listed(page)).toHaveProperty('Later');
  await synced(page);
  expect(await errors()).toEqual([]);
});

test('sorted by estimate, the table goes from the shortest to the longest, none last', async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, ANNIE);
  await openProject(page, 'Orbit Checks', 'table');
  await groupBy(page, 'none');
  await page.locator('.tbl [data-a="sortBy"][data-f="estimate"]').click();
  const cells = page.locator('.tbl td[data-f="estimate"]');
  await expect.poll(async () => (await cells.allInnerTexts()).filter(t => t !== '—')).toEqual(['30m', '1h', '4h', '1d', '2d']);
  expect((await cells.allInnerTexts()).slice(5).every(t => t === '—')).toBe(true);
  expect(await errors()).toEqual([]);
});

test('“+N more” on a calendar lists exactly what that day holds there', async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, ANNIE);
  await openProject(page, 'Orbit Checks', 'calendar');
  const day = page.locator(`.cday[data-drop-day="${BUSY}"]`);
  await expect(day.locator('.cmore')).toHaveText('+2 more');
  await day.locator('.cmore').click();
  await expect(page.locator('.pop .mi .trunc')).toHaveText(ORBITS);
  await page.keyboard.press('Escape');

  // The workspace calendar holds both projects' tasks, and so does its list.
  await openMore(page, 'calendar');
  await expect(day.locator('.cmore')).toHaveText('+4 more');
  await day.locator('.cmore').click();
  await expect(page.locator('.pop .mi .trunc')).toHaveCount(7);
  expect(await errors()).toEqual([]);
});

test('a project with no target date says so, and projects sort by name in any letter case', async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, ANNIE);
  await openProject(page, 'Orbit Checks', 'overview');
  await expect(page.locator('.panel', { has: page.getByRole('heading', { name: 'Progress' }) })).toContainText('No target date');
  await page.goto('/#projects');
  await page.locator('[data-in="projSort"]').selectOption('name');
  const names = await page.locator('.pcard .popen').allInnerTexts();
  expect(names).toContain('apollo Notes');
  expect(names.indexOf('apollo Notes')).toBeLessThan(names.indexOf('Orbit Checks'));
  expect(await errors()).toEqual([]);
});
