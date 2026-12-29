/* ---------- skeletons (loading states) ---------- */
export const sk = (w, h = 10, extra = '') => `<span class="sk" style="width:${w};height:${h}px;${extra}"></span>`;
export function skRows(n = 8) {
  return Array.from(
    { length: n },
    (_, i) =>
      `<div class="row" style="height:40px;border-bottom:1px solid var(--divider);gap:12px;padding:0 8px">${sk('15px', 15, 'border-radius:0')}${sk(38 + ((i * 13) % 30) + '%', 10)}<span class="sp"></span>${sk('70px', 18, 'border-radius:0')}${sk('22px', 22, 'border-radius:50%')}${sk('54px', 10)}</div>`,
  ).join('');
}
export function skeleton() {
  const head = `<div class="ph"><div class="col" style="gap:8px">${sk('220px', 20)}${sk('320px', 11)}</div></div>`;
  return `<div class="page" aria-busy="true" aria-label="Loading">${head}${skRows(10)}</div>`;
}
