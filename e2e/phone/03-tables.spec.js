/* Wide tables on a phone: names keep a readable width (no letter-per-line wrapping) and the table
   scrolls sideways in its own box while the page stays the width of the screen. */
import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from '../helpers.js';

test.describe.configure({ mode: 'serial' });

let OWNER;
test.beforeEach(async ({ request }) => {
  OWNER ??= await ownerNow(request);
});

/* Go to a page, then measure its table: the first column's cells, its scroll box and the page. */
async function measure(page, hash, table) {
  await page.evaluate(h => (location.hash = h), hash);
  const t = page.locator(table).first();
  await expect(t.locator('tbody tr').first()).toBeVisible();
  return t.evaluate(el => {
    const wrap = el.closest('.dtable-wrap');
    const before = wrap.scrollLeft;
    wrap.scrollLeft = 80;
    const scrolled = wrap.scrollLeft > before;
    wrap.scrollLeft = before;
    const names = [...el.querySelectorAll('tbody tr td:first-child')].map(td => {
      const r = td.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(td).lineHeight) || 20;
      return {
        width: r.width,
        text: td.textContent.trim(),
        lines: Math.round((td.querySelector('.pname, b, span')?.getBoundingClientRect().height || lh) / lh),
      };
    });
    return {
      wrapOverflow: getComputedStyle(wrap).overflowX,
      wrapWidth: wrap.clientWidth,
      tableWidth: el.scrollWidth,
      scrolled,
      names,
      page: document.documentElement.scrollWidth,
      screen: window.innerWidth,
    };
  });
}

test('Portfolio, Members and Permissions scroll in their own box on a phone; names keep their width', async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, OWNER);
  await expect(page.locator('.bottomnav')).toBeVisible();

  // Portfolio and Members are wider than a phone; the permissions matrix may just fit.
  for (const [hash, table, wide] of [
    ['overview', 'table.portfolio', true],
    ['members', '.dtable-wrap table.dtable', true],
    ['settings/permissions', 'table.perm-t', false],
  ]) {
    const m = await measure(page, hash, table);
    // The page itself never scrolls sideways.
    expect(m.page, hash).toBeLessThanOrEqual(m.screen);
    // The box scrolls sideways, so every column (Permissions: the last role) can be reached.
    expect(m.wrapOverflow, hash).toBe('auto');
    if (wide) expect(m.tableWidth, hash).toBeGreaterThan(m.wrapWidth);
    expect(m.scrolled, hash).toBe(m.tableWidth > m.wrapWidth);
    // Names aren't squeezed to a few letters a line: at least 100px wide, at most two lines.
    for (const n of m.names) {
      expect(n.width, `${hash}: ${n.text}`).toBeGreaterThanOrEqual(100);
      expect(n.lines, `${hash}: ${n.text}`).toBeLessThanOrEqual(2);
    }
  }
  expect(await errors()).toEqual([]);
});
