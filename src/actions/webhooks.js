/* =====================================================================
   ACTIONS · WEBHOOKS (Settings → API → Webhooks, Owners and Admins)
   ===================================================================== */
import { $, $$ } from '../core/utils.js';
import { D, S, me } from '../core/store.js';
import { api, del, get, patch, post } from '../core/api.js';
import { WEBHOOK_EVENTS } from '../../packages/client/values.js';
import { withClerkToken } from './clerk.js';
import { toast } from '../ui/toast.js';
import { render, renderErrors } from '../shell/render.js';
import { A, IN, busy, confirmDlg } from './actions.js';

const admin = () => ['Owner', 'Admin'].includes(me()?.role);
const at = (id, rest = '') => `/api/webhooks/${encodeURIComponent(id)}${rest}`;
const put = w => {
  D().webhooks = (D().webhooks || []).map(x => (x.id === w.id ? w : x));
};
const failed = err => toast(err.message, { kind: 'err' });

/* Deliveries change a webhook's state while nobody looks: refresh whenever Settings → API opens. */
const go = A.go;
A.go = el => {
  const onApi = el.dataset.r === 'settings' && el.dataset.sec === 'api';
  if (!onApi) S.ui.newHook = null;
  go(el);
  if (onApi && admin())
    get('/api/webhooks')
      .then(list => {
        D().webhooks = list;
        if (S.ui.route === 'settings') render();
      })
      .catch(() => {});
};

const checkedKinds = () => $$('[name="hook-kind"]:checked').map(x => /** @type {HTMLInputElement} */ (x).value);
IN.hookKind = () => {
  S.ui.hookKinds = checkedKinds();
};

A.createHook = async () => {
  const url = $('#hook-url').value.trim();
  const password = $('#hook-pw')?.value || '';
  const kinds = (S.ui.hookKinds = checkedKinds());
  const e = (S.ui.errors = {});
  if (!url) e.hookUrl = 'Enter the address to send to';
  if (!kinds.length) e.hookKind = 'Choose at least one';
  if (!password && !S.ui.clerk) e.hookPw = 'Enter your current password';
  if (Object.keys(e).length) return renderErrors();
  const body = {
    url,
    name: $('#hook-name').value.trim(),
    events: WEBHOOK_EVENTS.filter(x => kinds.includes(x.split('.')[0])),
    project: $('#hook-project').value || null,
    ...(S.ui.clerk ? {} : { password }),
  };
  try {
    const r = await busy('hook-create', () => withClerkToken(headers => api('POST', '/api/webhooks', body, { headers })));
    D().webhooks = [...(D().webhooks || []), r.webhook];
    S.ui.newHook = r.secret;
    S.ui.hookKinds = null;
    for (const f of ['#hook-url', '#hook-name', '#hook-project', '#hook-pw']) if ($(f)) $(f).value = '';
    render();
    $('#hook-secret')?.select();
  } catch (err) {
    S.ui.errors[err.field === 'password' && !S.ui.clerk ? 'hookPw' : 'hookUrl'] = err.message;
    renderErrors();
  }
};
A.dismissHook = () => {
  S.ui.newHook = null;
  render();
};

/* The open webhook's deliveries and state, read again. */
async function refresh(id) {
  try {
    const [log, list] = await Promise.all([get(at(id, '/deliveries')), get('/api/webhooks')]);
    D().webhooks = list;
    if (S.ui.hookOpen !== id) return;
    S.ui.hookLog = log;
    render();
  } catch (err) {
    failed(err);
  }
}
A.openHook = el => {
  const { id } = el.dataset;
  S.ui.hookOpen = S.ui.hookOpen === id ? null : id;
  S.ui.hookLog = null;
  render();
  if (S.ui.hookOpen) refresh(id);
};
/* A delivery is sent just after it's asked for, so look again once it has had a moment. */
const sent = async (id, url) => {
  try {
    await post(url);
    toast('Sending…');
    await refresh(id);
    setTimeout(() => S.ui.hookOpen === id && S.ui.route === 'settings' && refresh(id), 1500);
  } catch (err) {
    failed(err);
  }
};
A.pingHook = el => sent(el.dataset.id, at(el.dataset.id, '/ping'));
A.resendHook = el => sent(el.dataset.id, at(el.dataset.id, `/deliveries/${encodeURIComponent(el.dataset.deliveryId)}/redeliver`));

const setActive = async (id, active) => {
  try {
    put(await patch(at(id), { active }));
    render();
    toast(active ? 'Webhook on' : 'Webhook paused');
    refresh(id);
  } catch (err) {
    failed(err);
  }
};
A.hookOn = el => setActive(el.dataset.id, true);
A.hookOff = el => setActive(el.dataset.id, false);

A.removeHook = el => {
  const w = (D().webhooks || []).find(x => x.id === el.dataset.id);
  if (!w) return;
  confirmDlg({
    title: 'Remove this webhook?',
    body: 'Nothing more is sent to it, and its deliveries are forgotten.',
    ok: 'Remove webhook',
    danger: true,
    icon: 'webhook',
    run: async () => {
      try {
        D().webhooks = await del(at(w.id));
        S.ui.hookOpen = null;
        render();
        toast('Webhook removed');
      } catch (err) {
        failed(err);
      }
    },
  });
};
