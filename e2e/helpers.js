import { expect } from '@playwright/test';

export const OWNER = { name: 'Ada Lovelace', email: 'ada@example.com', password: 'analytical-engine-1' };
// 01-auth resets the owner's password to this; later journeys sign in with it.
export const OWNER_AFTER_RESET = { ...OWNER, password: 'new-engine-pass-7' };
// 05-settings changes the password again, to this.
export const OWNER_LATER = { ...OWNER, password: 'jacquard-loom-42' };
/* The owner as the workspace has them now: 05-settings changes the password again, so a check that
   runs after every journey (or after 01-auth only) asks the server which password is current. */
export async function ownerNow(request) {
  const r = await request.post('/api/auth/login', {
    headers: { 'x-requested-with': 'sudo-sapient' },
    data: { email: OWNER_LATER.email, password: OWNER_LATER.password },
  });
  return r.ok() ? OWNER_LATER : OWNER_AFTER_RESET;
}
export const MATE = { name: 'Grace Hopper', email: 'grace@example.com', password: 'compiler-nanosecond-2' };

/* Collect uncaught page errors and error toasts (e.g. a change the server rejected), so every
   journey also asserts the app never crashed or silently failed to save. Toasts are logged to the
   console as they appear, so one shown before a reload counts too. Call `errors()` at the end. */
const TOAST = 'error toast: ';
export function watchErrors(page) {
  const list = [];
  page.on('pageerror', e => list.push(e.message));
  page.on('console', m => {
    if (m.text().startsWith(TOAST)) list.push(m.text().slice(TOAST.length));
    else if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) list.push(m.text());
  });
  page.addInitScript(prefix => {
    addEventListener('DOMContentLoaded', () =>
      new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.querySelector?.('.bad') && console.debug(prefix + n.textContent)))).observe(
        document.getElementById('toasts'),
        { childList: true },
      ),
    );
  }, TOAST);
  return async (allow = []) => {
    // A round trip to the page, so what it logged before this has arrived.
    await page.evaluate(() => {});
    return list.filter(e => !allow.some(a => e.includes(a)));
  };
}

export async function signIn(page, { email, password }) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await page.fill('#l-email', email);
  await page.fill('#l-pw', password);
  await page.click('#login-btn');
}

export async function signOut(page) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.locator('.pop [data-a="signOut"]').click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
}

/* Toast text appears in #toasts; wait for one containing `text`. */
export const toastWith = (page, text) => expect(page.locator('#toasts .toast', { hasText: text }).first()).toBeVisible();

/* WCAG contrast of an element's text (or an icon's ink) against the nearest background behind it. */
export const contrast = el =>
  el.evaluate(e => {
    const rgba = c => c.match(/\d+(\.\d+)?/g).map(Number);
    const lum = ([r, g, b]) => {
      const f = v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    let on = e;
    while (on.parentElement && rgba(getComputedStyle(on).backgroundColor)[3] === 0) on = on.parentElement;
    const [a, b] = [lum(rgba(getComputedStyle(e).color)), lum(rgba(getComputedStyle(on).backgroundColor))];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });

/* Every local change has reached the server (see <html data-sync>). */
export async function synced(page) {
  await page.waitForTimeout(200);
  await expect(page.locator('html')).toHaveAttribute('data-sync', 'saved');
}

/* Open a project with the ⌘K menu (the sidebar doesn't list projects) and switch to one of its tabs. */
export async function openProject(page, name, tab = 'list') {
  await page.locator('.topbar [data-a="openPalette"]').click();
  await page.fill('#pal-in', name);
  await page
    .locator('#pal-list .pi', { has: page.locator('.pdot'), hasText: name })
    .first()
    .click();
  await page.locator(`.tab[data-tab="${tab}"]`).click();
}

/* The Projects page (from the sidebar) lists the project. */
export async function expectProjectListed(page, name) {
  await page.locator('.side .sitem[data-r="projects"]').click();
  await expect(page.locator('.pcard', { hasText: name }).first()).toBeVisible();
}

/* The newest link emailed to `to` (the e2e server records outgoing mail in its outbox table). */
import { DatabaseSync } from 'node:sqlite';
export const emailLink = to => withDb(db => db.prepare('SELECT link FROM outbox WHERE to_addr = ? ORDER BY id DESC').get(to)?.link);
/* Run `fn` on the e2e server's own database. */
export function withDb(fn) {
  const db = new DatabaseSync('test-results/e2e-data/db.sqlite');
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    return fn(db);
  } finally {
    db.close();
  }
}

/* A workspace page that sits under the sidebar's More menu (Members, Teams, Calendar…). */
export async function openMore(page, route) {
  await page.locator('.side [data-pop="more"]').click();
  await page.locator(`.pop [data-a="go"][data-r="${route}"]`).click();
}

/* An item of the topbar's Create menu (newTask, newProject, newTeam, invite). */
export async function createMenu(page, action) {
  await page.locator('.topbar [data-pop="create"]').click();
  await page.locator(`.pop [data-a="${action}"]`).click();
}

const headers = { 'x-requested-with': 'sudo-sapient' };
/* Sync ops for a project and a task. `extra` overrides any field. */
export const project = (id, key, extra = {}) => ({
  c: 'projects',
  id,
  k: 'put',
  v: { id, key, name: `Audit ${key}`, icon: 'code', color: 'teal', status: 'active', team: '', lead: null, members: [], desc: '', milestones: [], ...extra },
});
export const task = (id, pid, key, title, extra = {}) => ({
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
/* Save ops as the page's person; every one must be accepted. */
export const sync = async (page, ops) => {
  const r = await page.request.post('/api/sync', { headers, data: { ops } });
  expect(r.ok()).toBe(true);
  const { results } = await r.json();
  expect(results.filter(x => !x.ok)).toEqual([]);
  return results;
};
export const serverData = async page => (await (await page.request.get('/api/bootstrap')).json()).data;
export const serverTask = async (page, id) => (await serverData(page)).tasks.find(t => t.id === id);

export const tokenOf = link => link.split('#')[1].split('/')[1];
/* Sign the owner in, or, when a journey runs on its own, sign them up: the first account makes the workspace. */
export async function ownerIn(rq, owner) {
  const s = await (await rq.get('/api/auth/session')).json();
  if (!s.workspace) {
    const r = await (await rq.post('/api/auth/signup', { headers, data: owner })).json();
    expect((await rq.post('/api/auth/verify', { headers, data: { token: tokenOf(r.devLink) } })).ok()).toBe(true);
    expect((await rq.post('/api/workspace/onboarded', { headers, data: {} })).ok()).toBe(true);
  } else expect((await rq.post('/api/auth/login', { headers, data: { email: owner.email, password: owner.password } })).ok()).toBe(true);
}
/* The workspace's invite link's token, leaving the owner signed out. */
export async function inviteToken(rq) {
  const { link } = await (await rq.post('/api/workspace/invite-link', { headers, data: {} })).json();
  await rq.post('/api/auth/logout', { headers, data: {} });
  return tokenOf(link);
}
/* Sign `person` up through the invite link, with their zone saved (`tz`). Leaves them signed in. */
export async function joinMember(rq, { name, email, password }, join, tz) {
  const r = await (await rq.post('/api/auth/signup', { headers, data: { name, email, password, join } })).json();
  expect((await rq.post('/api/auth/verify', { headers, data: { token: tokenOf(r.devLink) } })).ok()).toBe(true);
  if (tz) expect((await rq.put('/api/me/state', { headers, data: { prefs: { tz } } })).ok()).toBe(true);
}
/* An API key for whoever is signed in. */
export async function makeKey(rq, password, name = 'e2e') {
  return (await (await rq.post('/api/keys', { headers, data: { name, scope: 'write', expiresInDays: null, password } })).json()).token;
}

export const hash = page => page.evaluate(() => location.hash);
/* Go to a page as a link would (a new history entry). */
export async function visit(page, h) {
  await page.evaluate(h => (location.hash = h), h);
  await expect.poll(() => hash(page)).toBe('#' + h);
}
/* Sign the owner in on a phone, returning the key of the first project they can open (a restricted one has no tabs). */
export async function phoneProjectKey(page, request) {
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.bottomnav')).toBeVisible();
  await page.evaluate(() => (location.hash = 'projects'));
  await page.locator('.pcard', { hasNotText: 'Restricted' }).locator('.popen').first().tap();
  await expect.poll(() => hash(page)).toMatch(/^#project\//);
  return (await hash(page)).split('/')[1];
}

/* Replace the drawer's description as typing would (an input event on the editor). */
export const setDesc = (page, html) =>
  page.evaluate(h => {
    const ed = document.querySelector('#d-desc');
    ed.innerHTML = h;
    ed.dispatchEvent(new Event('input', { bubbles: true }));
  }, html);
export const openSettings = async (page, sec) => {
  await page.locator('.side [data-r="settings"]').first().click();
  await page.locator(`.set-nav [data-sec="${sec}"]`).click();
};
