/* Settings → API → Webhooks (Owners and Admins): addresses told about changes as they happen
   (server/lib/webhooks.js). Making one shows its signing secret once; opening one shows its recent
   deliveries. */
import { ago, esc } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { D, S, canSee } from '../core/store.js';
import { emptyLine, errAttrs, fieldErr } from '../ui/helpers.js';

/* The form offers whole kinds; each stands for its created, updated and deleted events. */
export const HOOK_KINDS = [
  ['task', 'Tasks'],
  ['comment', 'Comments'],
  ['project', 'Projects'],
  ['member', 'People'],
];
const STATUS = {
  active: ['', ''],
  failing: ['Failing', 'The last tries failed. It’s tried again with growing waits.'],
  paused: ['Paused', ''],
  disabled: ['Turned off', 'Its address failed for days, or asked us to stop. Turn it on once it works again.'],
  no_access: ['Stopped', 'The person who made it is no longer an Owner or Admin.'],
};
const DELIVERY = { delivered: 'Delivered', pending: 'Waiting', failed: 'Failed' };

const kindsOf = w => {
  const has = new Set(w.events.map(e => e.split('.')[0]));
  return HOOK_KINDS.filter(([k]) => has.has(k))
    .map(([, t]) => t)
    .join(', ');
};
const btn = (a, w, text, cls = 'btn-secondary', more = '') =>
  `<button type="button" class="btn ${cls} btn-sm" data-a="${a}" data-id="${esc(w.id)}" ${more}>${text}</button>`;

function deliveries(w) {
  const list = S.ui.hookLog;
  if (!list) return '<p class="muted" style="font-size:12.5px;margin:0">Loading…</p>';
  if (!list.length) return emptyLine('Nothing sent yet.');
  return list
    .map(
      d =>
        `<div class="srow" data-delivery="${esc(d.id)}"><div class="grow"><b class="mono" style="font-weight:500">${esc(d.event)}</b><p>${DELIVERY[d.status]}${
          d.response ? ` · ${d.response}` : ''
        } · ${ago(d.createdAt)}${d.attempts > 1 ? ` · ${d.attempts} tries` : ''}${d.error ? ` · ${esc(d.error)}` : ''}</p></div>${
          d.status === 'pending' ? '' : btn('resendHook', w, 'Send again', 'btn-ghost', `data-delivery-id="${esc(d.id)}"`)
        }</div>`,
    )
    .join('');
}

export function webhooksSection({ srow, pwField }) {
  const hooks = D().webhooks || [];
  const e = S.ui.errors;
  const fresh = S.ui.newHook;
  const kinds = S.ui.hookKinds || ['task'];
  const row = w => {
    const open = S.ui.hookOpen === w.id;
    const [label, why] = STATUS[w.status];
    const p = w.project && D().projects.find(x => x.id === w.project);
    const head = srow(
      `<span class="row" style="gap:8px">${ic('webhook', 14)}${esc(w.name || new URL(w.url).host)}${label ? `<span class="badge" ${why ? `data-tip="${esc(why)}"` : ''}>${label}</span>` : ''}</span>`,
      `<span class="mono" style="overflow-wrap:anywhere">${esc(w.url)}</span> · ${kindsOf(w)}${w.project ? ` · ${esc(p?.name || 'One project')}` : ''}`,
      btn('openHook', w, open ? 'Close' : 'Manage', 'btn-secondary', `aria-expanded="${open}"`),
    );
    if (!open) return head;
    const off = w.status === 'paused' || w.status === 'disabled';
    return `${head}<div class="panel" style="padding:14px;margin:4px 0 12px" id="hook-panel">
      ${why ? `<div class="alert" style="margin-bottom:12px">${ic('info', 15)}<span>${why}</span></div>` : ''}
      <h3 style="font-size:13px;margin:0 0 4px">Recent deliveries</h3>${deliveries(w)}
      <div class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap">${off ? btn('hookOn', w, 'Turn on') : `${btn('pingHook', w, 'Send a test')}${btn('hookOff', w, 'Pause')}`}<span class="sp"></span>${btn('removeHook', w, 'Remove webhook', 'btn-danger-ghost')}</div></div>`;
  };
  const projects = D().projects.filter(p => canSee(p) && !p.archived);
  return `<div class="sblock" id="webhooks"><h2>Webhooks</h2><p class="muted" style="font-size:13px;margin:4px 0 12px">Tell another system, such as Zapier or your own server, when work changes. Each sends only what the person who made it can see, and stops if they’re no longer an Owner or Admin.</p>
  ${
    fresh
      ? `<div class="alert ok" style="margin-bottom:14px;display:block" id="hook-new"><div class="row" style="gap:8px;margin-bottom:6px">${ic('circle-check', 15)}<b>Copy the signing secret now. You won’t see it again.</b></div>
      <div class="row" style="gap:8px"><input class="input mono" id="hook-secret" readonly value="${esc(fresh)}" style="flex:1" aria-label="Signing secret"><button class="btn btn-primary btn-sm" data-a="copyText" data-text="${esc(fresh)}">${ic('copy', 13)}Copy</button><button class="btn btn-ghost btn-sm" data-a="dismissHook">Done</button></div><p class="muted" style="font-size:12.5px;margin:8px 0 0">Your server checks <span class="mono">X-Sudo-Signature</span> with it to know a request came from here.</p></div>`
      : ''
  }
  ${hooks.map(row).join('') || emptyLine('No webhooks yet.')}
  <form data-submit="createHook" class="col" style="gap:12px;margin-top:14px" id="hook-add"><h3 style="font-size:13px;margin:0">Add a webhook</h3>
    <div class="field" style="max-width:520px"><label class="label" for="hook-url">Address</label><input class="input ${e.hookUrl ? 'is-error' : ''}" id="hook-url" type="url" inputmode="url" ${errAttrs('hook-url', e.hookUrl)} data-hold maxlength="2000" placeholder="https://example.com/hooks/sudo">${fieldErr('hook-url', e.hookUrl)}</div>
    <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Send changes to</legend><div class="row" style="gap:14px;flex-wrap:wrap">${HOOK_KINDS.map(
      ([k, t]) =>
        `<label class="row" style="gap:6px;font-size:13px;min-height:32px"><input type="checkbox" class="check" name="hook-kind" value="${k}" data-in="hookKind" ${kinds.includes(k) ? 'checked' : ''}>${t}</label>`,
    ).join('')}</div>${fieldErr('hook-kind', e.hookKind)}</fieldset>
    <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-start">
      <div class="field" style="min-width:180px"><label class="label" for="hook-name">Name (optional)</label><input class="input" id="hook-name" data-hold maxlength="60" placeholder="e.g. Zapier"></div>
      <div class="field"><label class="label" for="hook-project">Project</label><select class="select" id="hook-project" data-hold style="width:auto;min-width:160px"><option value="">Every project</option>${projects.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
      ${pwField('hook-pw', e.hookPw)}<div class="field"><span class="label" aria-hidden="true">&nbsp;</span><button class="btn btn-primary" data-a="createHook" id="hook-create">${ic('plus', 14)}Add webhook</button></div></div>
  </form></div>`;
}
