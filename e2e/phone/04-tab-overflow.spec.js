/* Sideways tab strips on a phone (a project's views, Settings sections): a strip wider than the
   screen fades out on the side that has more (data-more, see markStrip in src/shell/render.js), the
   hint follows the scroll, and the open tab is in view when a late one is opened. */
import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from '../helpers.js';

test.describe.configure({ mode: 'serial' });

const hash = page => page.evaluate(() => location.hash);
async function visit(page, h) {
  await page.evaluate(h => (location.hash = h), h);
  await expect.poll(() => hash(page)).toBe('#' + h);
}
/* The fade on each side, as the mask's gradient stops say it. */
const fades = strip =>
  strip.evaluate(el => {
    const m = getComputedStyle(el).maskImage;
    return { more: el.dataset.more, masked: m !== 'none' && m.includes('gradient') };
  });
/* Scroll a strip to its far end, as a swipe would (scroll events fire). */
const toEnd = strip => strip.evaluate(el => el.scrollTo({ left: el.scrollWidth }));
/* The element sits fully inside its strip's visible width. */
const inView = el =>
  el.evaluate(on => {
    const s = /** @type {HTMLElement} */ (on.parentElement).getBoundingClientRect(),
      r = on.getBoundingClientRect();
    return r.left >= s.left - 1 && r.right <= s.right + 1;
  });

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

test('project tabs: more on the right at the start, none after scrolling to the end; a late tab opens in view', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signInPhone(page, request);
  await visit(page, `project/${key}/overview`);
  const strip = page.locator('nav.tabs[aria-label="Project views"]');
  await expect(strip).toHaveAttribute('data-more', 'right');
  expect(await fades(strip)).toEqual({ more: 'right', masked: true });

  await toEnd(strip);
  await expect(strip).toHaveAttribute('data-more', 'left');

  // Back to the start, then open the last view by its URL: the strip brings it into view.
  await strip.evaluate(el => el.scrollTo({ left: 0 }));
  await expect(strip).toHaveAttribute('data-more', 'right');
  await visit(page, `project/${key}/activity`);
  const on = strip.locator('.tab.on');
  await expect(on).toHaveAttribute('data-tab', 'activity');
  await expect.poll(() => inView(on)).toBe(true);
  await expect(strip).toHaveAttribute('data-more', /left/);
  expect(await errors()).toEqual([]);
});

test('Settings sections: more on the right at the start, none after scrolling to the end; a late section opens in view', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signInPhone(page, request);
  await visit(page, 'settings/workspace');
  const strip = page.locator('nav.set-nav');
  await expect(strip).toHaveAttribute('data-more', 'right');
  expect(await fades(strip)).toEqual({ more: 'right', masked: true });

  await toEnd(strip);
  await expect(strip).toHaveAttribute('data-more', 'left');

  await visit(page, 'mytasks');
  await visit(page, 'settings/sessions');
  const on = page.locator('nav.set-nav .sitem.on');
  await expect(on).toHaveAttribute('data-sec', 'sessions');
  await expect.poll(() => inView(on)).toBe(true);
  // Brought in from past the right edge, so the strip now has more on its left.
  await expect(page.locator('nav.set-nav')).toHaveAttribute('data-more', /left/);
  expect(await errors()).toEqual([]);
});
