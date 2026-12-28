/* =====================================================================
   EVENT WIRING
   ===================================================================== */
import { $$ } from '../core/utils.js';
import { S } from '../core/store.js';
import { STRIPS, markStrip, moreRows, render } from '../shell/render.js';
import { rowPlace } from '../components/task-list.js';
import { A, BLUR, DBL, IN, saveDatePop } from './actions.js';

/* Edits started by clicking or double-clicking inside a project I can only view or comment in
   (data-ro, see core/store.js). The server would refuse them; don't start them. */
const RO_EDITS = new Set(['editTask', 'editCell', 'toggleDone', 'toggleSub']);
const readOnly = el => !!el.closest('[data-ro]');

document.addEventListener(
  'click',
  e => {
    if (S.ui.suppressClick) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const el = e.target.closest('[data-a]');
    const inPop = e.target.closest('[data-pop-root]');
    if (S.ui.pop && !inPop) {
      const trig = el && (el.dataset.a === 'pop' || el.dataset.a === 'ctxBtn' || el.dataset.a === 'addFilter');
      // A date popover keeps its edits when dismissed by a click outside.
      if (S.ui.pop.type === 'date') saveDatePop(true);
      if (!trig) {
        S.ui.pop = null;
        if (!el) {
          render();
          return;
        }
      }
    }
    if (S.ui.mention && !e.target.closest('.cbox') && !(el && el.dataset.a === 'pickMention')) {
      S.ui.mention = null;
      if (!el) render();
    }
    if (!el) return;
    if (el.tagName === 'BUTTON' || (el.tagName === 'INPUT' && el.type === 'checkbox' && el.dataset.a)) e.preventDefault();
    const fn = RO_EDITS.has(el.dataset.a) && readOnly(el) ? null : A[el.dataset.a];
    if (fn) {
      e.stopPropagation();
      fn(el, e);
    }
  },
  false,
);
document.addEventListener('dblclick', e => {
  const el = e.target.closest('[data-dbl]');
  if (el && DBL[el.dataset.dbl] && !readOnly(el)) DBL[el.dataset.dbl](el, e);
});
document.addEventListener('contextmenu', e => {
  const el = e.target.closest('[data-ctx]');
  if (!el || e.target.closest('input,textarea,[contenteditable]')) return;
  e.preventDefault();
  S.ui.pop = {
    type: 'ctx',
    ctx: el.dataset.ctx,
    id: el.dataset.id,
    key: el.dataset.key,
    vid: el.dataset.vid,
    x: e.clientX,
    y: e.clientY,
    top: e.clientY,
    row: rowPlace(el),
  };
  if (el.dataset.ctx === 'column') S.ui.pop.key = el.dataset.key;
  render();
});
export const isChangeEl = el => el.matches('select, input[type=checkbox], input[type=radio], input[type=file], input[type=date], input[type=time]');
document.addEventListener('input', e => {
  const el = e.target;
  if (!el.dataset || !el.dataset.in || isChangeEl(el)) return;
  IN[el.dataset.in]?.(el, e);
});
document.addEventListener('change', e => {
  const el = e.target;
  if (!el.dataset || !el.dataset.in || !isChangeEl(el)) return;
  IN[el.dataset.in]?.(el, e);
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  const n = f.dataset.submit;
  if (n && A[n]) A[n](f, e);
});
document.addEventListener('focusout', e => {
  const el = e.target;
  if (el?.dataset?.blur && BLUR[el.dataset.blur]) BLUR[el.dataset.blur](el);
});
document.addEventListener('mouseover', e => {
  const el = e.target.closest?.('[data-hover-i]');
  if (!el || !S.ui.palette) return;
  const i = +el.dataset.hoverI;
  if (S.ui.palette.hl === i) return;
  S.ui.palette.hl = i;
  $$('.pi.hl').forEach(x => x.classList.remove('hl'));
  el.classList.add('hl');
});
// Long lists draw more rows as they come near the screen, at most once a frame.
let rowsFrame = 0;
function rowsSoon() {
  rowsFrame ||= requestAnimationFrame(() => {
    rowsFrame = 0;
    moreRows();
  });
}
// Sideways tab strips show which ends have more (see markStrip).
document.addEventListener(
  'scroll',
  e => {
    const el = /** @type {HTMLElement} */ (e.target);
    if (el.matches?.(STRIPS)) markStrip(el);
    rowsSoon();
  },
  { capture: true, passive: true },
);
addEventListener('resize', () => {
  $$(STRIPS).forEach(markStrip);
  rowsSoon();
  if (S.ui.pop) {
    S.ui.pop = null;
    render();
  }
});
try {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (S.prefs.theme === 'system') render();
  });
} catch {
  /* not supported here; safe to skip */
}
