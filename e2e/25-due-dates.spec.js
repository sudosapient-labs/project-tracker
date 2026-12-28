import { expect, test } from '@playwright/test';
import { dayOf, fromWallClock } from '../packages/client/dates.js';
import { ownerNow, signIn, watchErrors } from './helpers.js';

/* A due reads the same in the List and the Table, under the same header, and the List's Due and
   Project cells show the whole date and name when there's room. */
test.describe.configure({ mode: 'serial' });
test.use({ viewport: { width: 1600, height: 900 } });

const headers = { 'x-requested-with': 'sudo-sapient' };
const PROJECT = 'Marketing Campaign Launch';
const TITLE = 'Print the launch posters';
const EARLY = 'Book the print shop';

/* A member of their own with India's zone saved, so nothing the other journeys leave on the owner
   (password, zone, saved views) matters, and 01:30 there is the day before in UTC. */
const MARGARET = { name: 'Margaret Hamilton', email: 'margaret@example.com', password: 'apollo-guidance-11' };
const IST = 'Asia/Kolkata';
const tokenOf = link => link.split('#')[1].split('/')[1];
test.use({ timezoneId: IST });

/* The year after next: always far enough off to be shown with its year, never as a weekday. */
const YEAR = Number(dayOf(Date.now(), IST).split('-')[0]) + 2;

test.beforeAll(async ({ browser }) => {
  const ctx = await browser.newContext();
  const rq = ctx.request;
  const owner = await ownerNow(rq);
  expect((await rq.post('/api/auth/login', { headers, data: { email: owner.email, password: owner.password } })).ok()).toBe(true);
  const { link } = await (await rq.post('/api/workspace/invite-link', { headers, data: {} })).json();
  await rq.post('/api/auth/logout', { headers, data: {} });
  const r = await rq.post('/api/auth/signup', { headers, data: { ...MARGARET, join: tokenOf(link) } });
  if (r.ok()) expect((await rq.post('/api/auth/verify', { headers, data: { token: tokenOf((await r.json()).devLink) } })).ok()).toBe(true);
  else expect((await rq.post('/api/auth/login', { headers, data: { email: MARGARET.email, password: MARGARET.password } })).ok()).toBe(true);
  expect((await rq.put('/api/me/state', { headers, data: { prefs: { tz: IST } } })).ok()).toBe(true);
  const { token } = await (
    await rq.post('/api/keys', { headers, data: { name: 'e2e-dues', scope: 'write', expiresInDays: null, password: MARGARET.password } })
  ).json();
  const rest = (method, url, data) => rq.fetch('/api/v1' + url, { method, headers: { authorization: `Bearer ${token}` }, ...(data ? { data } : {}) });
  if (!(await rest('GET', '/projects/MCL')).ok()) expect((await rest('POST', '/projects', { name: PROJECT, key: 'MCL' })).status()).toBe(201);
  // The longest due there is (like "Sep 30, 2028, 12:30 PM"), and one at 01:30 in India (Dec 31 in UTC).
  for (const [title, due] of [
    [TITLE, fromWallClock(`${YEAR}-09-30`, '12:30', IST)],
    [EARLY, fromWallClock(`${YEAR}-01-01`, '01:30', IST)],
  ])
    expect((await rest('POST', '/tasks', { project: 'MCL', title, due })).status()).toBe(201);
  await rq.post('/api/auth/logout', { headers, data: {} });
  await ctx.close();
});

/* Each task's due as shown, and whether the text fits its cell. */
async function listDues(page) {
  const out = {};
  for (const title of [TITLE, EARLY]) {
    const due = page.locator('.tlist [data-task-row]', { hasText: title }).first().locator('.c-due [data-pop="date"] .num');
    await expect(due).toBeVisible();
    out[title] = (await due.innerText()).trim();
    const fit = await due.evaluate(el => {
      const cell = el.closest('.c-meta').getBoundingClientRect();
      const btn = el.closest('.pillbtn');
      return { right: el.getBoundingClientRect().right, cell: cell.right, sw: btn.scrollWidth, cw: btn.clientWidth };
    });
    expect(fit.right, `${title}: due text inside its cell`).toBeLessThanOrEqual(fit.cell);
    expect(fit.sw, `${title}: due not clipped`).toBeLessThanOrEqual(fit.cw);
  }
  return out;
}
async function tableDues(page) {
  const out = {};
  for (const title of [TITLE, EARLY]) {
    const td = page.locator('.tbl tr', { hasText: title }).first().locator('td[data-field="due"]');
    await expect(td).toBeVisible();
    out[title] = (await td.innerText()).trim();
    const fit = await td.evaluate(el => ({ sw: el.scrollWidth, cw: el.clientWidth }));
    expect(fit.sw, `${title}: table due not clipped`).toBeLessThanOrEqual(fit.cw);
  }
  return out;
}

test('a task’s due reads the same in the List and the Table, under one header', async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, MARGARET);
  await expect(page.locator('.side')).toBeVisible();

  await page.goto('/#project/mcl/list');
  const list = await listDues(page);
  expect(list[TITLE]).toBe(`Sep 30, ${YEAR}, 12:30 PM`);
  expect(list[EARLY]).toBe(`Jan 1, ${YEAR}, 1:30 AM`);
  await expect(page.locator('.tlist .thead')).toContainText('Due');
  await expect(page.locator('.tlist .thead')).not.toContainText('Due date');

  await page.goto('/#project/mcl/table');
  expect(await tableDues(page)).toEqual(list);
  await expect(page.locator('.tbl thead th', { hasText: /^Due/ })).toHaveCount(1);
  expect(await errors()).toEqual([]);
});

test('in Tasks the due and the project name aren’t clipped, and the Table matches', async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, MARGARET);
  await expect(page.locator('.side')).toBeVisible();

  await page.goto('/#tasks');
  await page.locator('[data-a="setViewMode"][data-v="list"]').click();
  // By now Tasks has more than fit the screen, and rows further down aren't drawn yet: search finds both.
  const search = page.getByRole('textbox', { name: 'Search tasks' });
  await search.fill('print');
  const list = await listDues(page);
  const name = page.locator('.tlist [data-task-row]', { hasText: TITLE }).first().locator('.c-project .trunc');
  await expect(name).toHaveText(PROJECT);
  const fit = await name.evaluate(el => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  expect(fit.sw, 'project name not clipped').toBeLessThanOrEqual(fit.cw);

  await page.locator('[data-a="setViewMode"][data-v="table"]').click();
  expect(await tableDues(page)).toEqual(list);
  await search.fill('');
  // Back to the List, so later journeys find Tasks as they left it.
  await page.locator('[data-a="setViewMode"][data-v="list"]').click();
  expect(await errors()).toEqual([]);
});
