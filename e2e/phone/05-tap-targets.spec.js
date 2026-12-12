/* Tap targets on a phone (Pixel 7): small controls take a tap about 18px from their centre (a 40px
   area), and a tap just off one control never lands on the control beside it. */
import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from '../helpers.js';

test.describe.configure({ mode: 'serial' });

const hash = page => page.evaluate(() => location.hash);
async function visit(page, h) {
  await page.evaluate(h => (location.hash = h), h);
  await expect.poll(() => hash(page)).toBe('#' + h);
}
const box = async el => /** @type {{ x: number, y: number, width: number, height: number }} */ (await el.boundingBox());
/* Whether a tap at (x, y) reaches `el` (the element there is it or inside it). */
const hits = (el, x, y) => el.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x, y)), [x, y]);
/* A tap 18px from the centre in each of `dirs` reaches the control. */
async function takes18(el, dirs = ['up', 'down', 'left', 'right']) {
  await el.evaluate(async e => {
    e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    // Measure once things have stopped moving (a drawer sliding in, say).
    const moving = document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity);
    await Promise.all(moving.map(a => a.finished.catch(() => {})));
  });
  const b = await box(el);
  const cx = b.x + b.width / 2,
    cy = b.y + b.height / 2;
  const at = { up: [cx, cy - 18], down: [cx, cy + 18], left: [cx - 18, cy], right: [cx + 18, cy] };
  for (const d of dirs) expect((await hits(el, ...at[d])) ? 'it' : await what(el, ...at[d]), `18px ${d} of centre`).toBe('it');
}
/* What a tap at (x, y) reaches instead, for the failure message. */
const what = (el, x, y) =>
  el.evaluate(
    (el, [x, y]) => {
      const o = document.elementFromPoint(x, y);
      return `${el.getAttribute('data-a') || el.className} -> ${o?.tagName}.${o?.className} ${o?.getAttribute('data-a') || ''}`;
    },
    [x, y],
  );
/* `a` and `b` side by side (a on the left): just outside either one doesn't reach the other. */
async function apart(a, b) {
  const p = await box(a),
    q = await box(b);
  const y = p.y + p.height / 2;
  expect(await hits(b, p.x + p.width + 0.5, y), 'just right of the left one').toBe(false);
  expect(await hits(a, q.x - 0.5, y), 'just left of the right one').toBe(false);
}
/* `a` above `b`: just outside either one doesn't reach the other. */
async function apartV(a, b) {
  const p = await box(a),
    q = await box(b);
  expect(await hits(b, p.x + p.width / 2, p.y + p.height + 0.5), 'just below the upper one').toBe(false);
  expect(await hits(a, q.x + q.width / 2, q.y - 0.5), 'just above the lower one').toBe(false);
}

let key = '';
async function signInPhone(page, request) {
  await signIn(page, await ownerNow(request));
  await expect(page.locator('.bottomnav')).toBeVisible();
  if (key) return;
  await page.evaluate(() => (location.hash = 'projects'));
  // The first project the owner can open (a restricted one has no tabs).
  await page.locator('.pcard', { hasNotText: 'Restricted' }).locator('.popen').first().tap();
  await expect.poll(() => hash(page)).toMatch(/^#project\//);
  key = (await hash(page)).split('/')[1];
}

test('project header icons, list checkboxes and the drawer’s fields take a near tap, and never the neighbour’s', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signInPhone(page, request);
  await visit(page, `project/${key}/list`);

  await takes18(page.locator('.proj-h [data-a="toggleFavProj"]'));
  const icons = page.locator('.proj-h .row > .ibtn-sm');
  await expect(icons).toHaveCount(3);
  for (let i = 0; i < 3; i++) await takes18(icons.nth(i), ['up', 'down']);
  await apart(icons.nth(0), icons.nth(1));
  await apart(icons.nth(1), icons.nth(2));

  const rows = page.locator('.tlist .trow[data-task-row]');
  const check = rows.nth(0).locator('.check');
  await takes18(check, ['up', 'down']);
  await takes18(rows.nth(1).locator('.check'), ['up', 'down']);
  await apart(check, rows.nth(0).locator('.ttl'));
  await apartV(check, rows.nth(1).locator('.check'));

  await rows.nth(0).locator('.ttl').click();
  const pills = page.locator('.drawer .kv > dd > .pillbtn');
  await expect(pills.first()).toBeVisible();
  for (let i = 0; i < 3; i++) {
    expect((await box(pills.nth(i))).height).toBeGreaterThan(39.5);
    await takes18(pills.nth(i), ['up', 'down']);
  }
  await apartV(pills.nth(0), pills.nth(1));
  await apartV(pills.nth(1), pills.nth(2));
  expect(await errors()).toEqual([]);
});

test('calendar Previous/Next and segments, a card’s menu, the Inbox’s Mark all read and Settings switches', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signInPhone(page, request);

  await visit(page, `project/${key}/calendar`);
  const prev = page.locator('.cal [data-a="calNav"][data-d="-1"]'),
    next = page.locator('.cal [data-a="calNav"][data-d="1"]');
  await takes18(prev, ['up', 'down', 'left']);
  await takes18(next, ['up', 'down', 'right']);
  // They touch: each keeps its own half.
  const p = await box(prev);
  expect(await hits(prev, p.x + p.width - 3, p.y + p.height / 2)).toBe(true);
  expect(await hits(next, p.x + p.width + 3, p.y + p.height / 2)).toBe(true);
  const segs = page.locator('.cal .seg button');
  await takes18(segs.nth(0), ['up', 'down']);
  await takes18(segs.nth(1), ['up', 'down']);
  await apart(segs.nth(0), segs.nth(1));
  // On a phone the toolbar wraps: the segments sit just under Previous.
  await apartV(prev, segs.nth(0));

  await visit(page, `project/${key}/board`);
  const more = page.locator('.kcard .hacts [data-a="ctxBtn"]').first();
  await takes18(more, ['up', 'down', 'right']);
  const m = await box(more);
  expect(await hits(more, m.x + 0.5, m.y + m.height / 2), 'its own left edge, over the small button beside it').toBe(true);

  await visit(page, 'inbox');
  const markAll = page.locator('[data-a="markAllRead"]');
  await takes18(markAll, ['up', 'down', 'right']);
  await apart(page.locator('label:has([data-a="toggleUnreadOnly"])'), markAll);

  await visit(page, 'settings/permissions');
  const switches = page.locator('.toggle');
  await expect(switches.first()).toBeVisible();
  await takes18(switches.nth(0));
  await takes18(switches.nth(1));
  expect(await errors()).toEqual([]);
});
