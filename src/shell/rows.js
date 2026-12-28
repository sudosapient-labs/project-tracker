/* ---------- long lists ----------
   Every click redraws the page, so what a list costs is how many rows it puts on the page. Lists,
   boards and tables draw the rows that fit the screen and some more; a blank the height of the rest
   (`.rest`) follows them, so the scrollbar is right, and scrolling near it draws the next ones in its
   place (fillRest). Rows once drawn stay drawn on that page, so a redraw keeps the scroll position.
   What a list says about its tasks (counts, Select all) must come from the data, never from the
   rows on the page. */
import { S } from '../core/store.js';

/* Rows a view starts with (across its groups; a board, per column). Shorter ones are drawn whole. */
export const FIRST_ROWS = 50;
/* How far below the screen rows are drawn ahead of the scroll. */
const AHEAD = 600;

/* What each group on the page can still draw: its items and how to draw one. */
const groups = new Map();
export const startRows = () => groups.clear();

/** How many of `total` rows group `id` draws, given `budget` rows left for its view. */
export const rowsShown = (id, total, budget) => Math.min(total, Math.max(budget, S.ui.rows[id] || 0));

/** The rows of group `id` as HTML, then the blank for the rest: `rest(attrs)` draws it (a div; a
    table needs a row), and the CSS makes it as tall as `--n` rows. */
export function drawRows(id, items, row, { budget = FIRST_ROWS, rest = a => `<div ${a}></div>` } = {}) {
  const n = rowsShown(id, items.length, budget);
  const html = items.slice(0, n).map(row).join('');
  if (n === items.length) return html;
  groups.set(id, { items, row });
  return html + rest(`class="rest" data-rest="${id}" data-n="${n}" style="--n:${items.length - n}" aria-hidden="true"`);
}

/** Draw the next rows of every blank on or near the screen. Whether any were drawn. */
export function fillRest() {
  let drew = false;
  for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.rest'))) {
    const g = groups.get(el.dataset.rest);
    const r = el.getBoundingClientRect();
    // Not laid out (a phone's version of a table, on a desktop), too far below, or scrolled past.
    if (!g || !r.height || r.top > innerHeight + AHEAD || r.bottom < -AHEAD) continue;
    const from = Number(el.dataset.n);
    const left = g.items.length - from;
    const n = Math.min(left, Math.ceil((innerHeight + AHEAD - r.top) / (r.height / left)) + 10);
    el.insertAdjacentHTML(
      'beforebegin',
      g.items
        .slice(from, from + n)
        .map(g.row)
        .join(''),
    );
    // A few more than there are once all are drawn, so one added next is drawn with them.
    S.ui.rows[el.dataset.rest] = from + n + (n === left ? 10 : 0);
    if (n === left) el.outerHTML = '';
    else {
      el.dataset.n = String(from + n);
      el.style.setProperty('--n', String(left - n));
    }
    drew = true;
  }
  return drew;
}
