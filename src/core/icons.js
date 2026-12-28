/* ---------- icons: inlined Lucide subset (virtual:icons, built by vite.config.js), rendered to inline svg ---------- */
import { ICONS } from 'virtual:icons';
import { esc } from './utils.js';
import { tone } from './tone.js';

export const _icCache = {};
export function ic(name, size = 16, cls = '') {
  const k = name + '|' + size + '|' + cls;
  if (_icCache[k]) return _icCache[k];
  const inner = ICONS[name] || '<rect x="5" y="5" width="14" height="14" rx="3"/>';
  return (_icCache[k] =
    `<svg class="i ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`);
}
/* Sudo Sapient brand kit v1.0 (public/logo.svg, public/favicon.svg): the cut-paper wordmark and
   its S mark, traced vectors from https://brand-identity.sudosapient.dev/ (fixed: never redraw,
   recolour or animate them). The wordmark is one solid colour and follows the theme's text colour;
   the small mark is the S in white on a black tile. */
export const LOGO_D =
  'M69.5,0 289.1,0 289.1,61.1 159.8,58.4 140.4,86.2 140.4,90.3 148.7,93.1 289.1,132 222.4,353 0,353 9.7,244.6 140.4,258.5 144.5,180.7 23.6,130.6 13.9,82Z M483.6,0 569.8,4.2 579.5,344.7 307.1,353 315.5,8.3 394.7,4.2 398.9,250.2 404.4,250.2 489.2,237.6Z M600.4,0 746.3,0 836.6,55.6 845,63.9 857.5,179.3 822.7,287.7 746.3,353 605.9,353Z M921.4,0 1077.1,5.6 1129.9,69.5 1125.7,280.7 1117.4,294.6 1060.4,353 915.9,347.4 868.6,279.3 874.2,68.1Z M731,69.5 686.5,73.7 690.7,278 742.1,272.4 782.4,183.4 769.9,88.9Z M957.5,80.6 942.3,168.2 957.5,259.9 958.9,262.7 971.4,264.1 1042.3,268.2 1056.2,179.3 1045.1,86.2Z M1348.1,0 1567.1,0 1567.1,62 1439.1,58 1418.1,88 1419.1,91 1432.1,95 1567.1,132 1500.1,353 1278.1,353 1288.1,246 1419.1,259 1422.1,182 1304.1,132 1301.1,128 1292.1,84Z M1807.1,0 1810.1,2 1901.1,342 1823.1,353 1775.1,238 1724.1,244 1680.1,353 1588.1,338 1587.1,335 1591.1,324 1713.1,16Z M1994.1,0 2113.1,14 2139.1,125 2093.1,205 1996.1,212 2001.1,346 1917.1,353 1909.1,7Z M2183.1,0 2266.1,11 2254.1,353 2158.1,344Z M2286.1,0 2469.1,2 2476.1,71 2372.1,74 2371.1,126 2475.1,138 2471.1,196 2371.1,201 2374.1,275 2506.1,262 2515.1,353 2290.1,353Z M2625.1,0 2628.1,0 2631.1,4 2726.1,172 2725.1,7 2812.1,1 2822.1,353 2723.1,353 2631.1,189 2628.1,346 2536.1,353 2546.1,10Z M2840.1,0 3136.1,0 3136.1,91 3006.1,69 3036.1,353 2925.1,353 2968.1,69 2840.1,90Z M2065.1,46 2005.1,55 2008.1,162 2068.1,157 2091.1,103 2091.1,98 2068.1,47Z';
const MARK_D = 'M70,0 289,0 289,62 161,58 140,88 141,91 154,95 289,132 222,353 0,353 10,246 141,259 144,182 26,132 23,128 14,84Z';
export const LOGO = (h = 22) =>
  `<svg class="logo" height="${h}" width="${Math.round((h * 3136.14) / 353)}" viewBox="0 0 3136.14 353" role="img" aria-label="Sudo Sapient"><path fill-rule="evenodd" d="${LOGO_D}" fill="currentColor"/></svg>`;
/* The product's logo for a top bar: the S mark and the product name in Sapient Stone. */
export const productLogo = name =>
  `<svg class="brand-mark" width="18" height="22" viewBox="0 0 289 353" aria-hidden="true"><path d="${MARK_D}" fill="currentColor"/></svg><span class="brand-name">${name}</span>`;
/* The product's endorsed lockup: S mark, the product name (set in Sapient Stone, approved for it),
   "by" and the Sudo Sapient wordmark at about 45% of the name's cap height. The marks are the
   company's; only the name is the product's. */
export const lockup = name =>
  `<div class="lockup"><svg class="lockup-mark" width="29" height="36" viewBox="0 0 289 353" aria-hidden="true"><path d="${MARK_D}" fill="currentColor"/></svg><div class="lockup-name">${name}</div><div class="lockup-by"><span>by</span>${LOGO(9)}</div></div>`;
export const MARK = (px = 22) =>
  `<svg width="${px}" height="${px}" viewBox="-140.5 -108.5 570 570" aria-hidden="true"><rect x="-140.5" y="-108.5" width="570" height="570" fill="#000"/><path d="${MARK_D}" fill="#fff"/></svg>`;
export function wsLogo(w, px = 22) {
  return w && w.brand
    ? `<span class="ws-logo brand" style="width:${px}px;height:${px}px">${MARK(px)}</span>`
    : `<span class="ws-logo" style="--c:${tone(w.c)};width:${px}px;height:${px}px;font-size:${Math.max(9, Math.round(px * 0.46))}px">${esc(w.name[0])}</span>`;
}
