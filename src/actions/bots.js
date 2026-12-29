/* =====================================================================
   ACTIONS · BOT MEMBERS (Settings → API → Bots, Owners and Admins)
   ===================================================================== */
import { $, esc } from '../core/utils.js';
import { D, S, me } from '../core/store.js';
import { isAdminRole } from '../core/access.js';
import { api, del, get, patch } from '../core/api.js';
import { withClerkToken } from './clerk.js';
import { toast } from '../ui/toast.js';
import { render, renderErrors } from '../shell/render.js';
import { A, busy, confirmDlg } from './actions.js';

const admin = () => isAdminRole(me());
const put = b => {
  D().bots = (D().bots || []).map(x => (x.id === b.id ? b : x));
};

/* Key use changes "last used": refresh whenever Settings → API opens. */
const go = A.go;
A.go = el => {
  const onApi = el.dataset.r === 'settings' && el.dataset.sec === 'api';
  if (!onApi) S.ui.newBotKey = null;
  go(el);
  if (onApi && admin())
    get('/api/bots')
      .then(b => {
        D().bots = b;
        if (S.ui.route === 'settings') render();
      })
      .catch(() => {});
};

/* "How it acts" on Add a bot: for whoever asks (the Slack bot) or as itself. Kept without a render so
   the password and key options typed so far stay. */
A.botUse = el => {
  S.ui.botUse = el.value;
  const name = $('#bot-name');
  if (name) name.placeholder = el.value === 'people' ? 'e.g. Slack bot' : 'e.g. Release Bot';
  const key = $('#bot-add-key');
  if (key) key.placeholder = el.value === 'people' ? 'Slack' : 'Automation';
};

/* Add a bot in one step: the bot, workspace-wide, and its first key, shown once. */
A.createBot = async () => {
  const name = $('#bot-name').value.trim();
  const password = $('#bot-add-pw')?.value || '';
  S.ui.errors = {};
  S.ui.botName = name;
  // Key options stay open across the re-render that shows an error.
  S.ui.botAddOpts = !!(/** @type {HTMLDetailsElement | null} */ ($('#bot-add-opts'))?.open);
  if (!name) S.ui.errors.botName = 'Name the bot, e.g. “Slack bot”';
  if (!password && !S.ui.clerk) S.ui.errors.botAddPw = 'Enter your current password';
  if (Object.keys(S.ui.errors).length) return renderErrors();
  const people = me()?.role === 'Owner' && (S.ui.botUse ?? 'people') === 'people';
  const exp = $('#bot-add-exp').value;
  const body = {
    name,
    ...(S.ui.clerk ? {} : { password }),
    key: {
      name: $('#bot-add-key')?.value.trim() || (people ? 'Slack' : 'Automation'),
      scope: $('#bot-add-scope').value,
      expiresInDays: exp ? Number(exp) : null,
      ...(people ? { actsForPeople: true } : {}),
    },
  };
  try {
    const r = await busy('bot-create', () => withClerkToken(headers => api('POST', '/api/bots', body, { headers })));
    D().bots = [...(D().bots || []).filter(x => x.id !== r.bot.id), r.bot];
    S.ui.newBotKey = { key: r.key, token: r.token, bot: r.bot.name, botId: r.bot.id };
    S.ui.botName = '';
    S.ui.botAddOpts = false;
    S.ui.botOpen = null;
    for (const f of ['#bot-add-pw', '#bot-add-key']) if ($(f)) $(f).value = '';
    render();
    $('#bot-token')?.select();
  } catch (err) {
    S.ui.errors[err.field === 'password' && !S.ui.clerk ? 'botAddPw' : 'botName'] = err.message;
    renderErrors();
  }
};

/* A bot restricted through the API (a Guest) made workspace-wide: one change of role. */
A.botWorkspace = async el => {
  try {
    put(await busy('bot-workspace', () => patch(`/api/bots/${encodeURIComponent(el.dataset.id)}`, { role: 'Member' })));
    render();
    toast('It now works across the workspace');
  } catch (err) {
    toast(err.message, { kind: 'err' });
  }
};

A.openBot = el => {
  const id = el.dataset.id;
  if (S.ui.botOpen && S.ui.botOpen !== id) S.ui.botEditName = undefined;
  S.ui.botKeyPeople = null;
  S.ui.botOpen = S.ui.botOpen === id ? null : id;
  S.ui.errors = {};
  render();
};

A.saveBot = async el => {
  const id = el.dataset.id;
  const name = $('#bot-edit-name').value.trim();
  S.ui.errors = {};
  if (!name) {
    S.ui.errors.botEdit = 'Name the bot, e.g. “Slack bot”';
    return renderErrors();
  }
  try {
    put(await busy('bot-save', () => patch(`/api/bots/${encodeURIComponent(id)}`, { name })));
    S.ui.botEditName = undefined;
    render();
    toast('Bot renamed');
  } catch (err) {
    S.ui.errors.botEdit = err.message;
    renderErrors();
  }
};

A.removeBot = el => {
  const b = (D().bots || []).find(x => x.id === el.dataset.id);
  if (!b) return;
  confirmDlg({
    title: `Remove ${b.name}?`,
    body: 'Its keys stop working straight away. What it made stays, shown as a former member.',
    ok: 'Remove bot',
    danger: true,
    icon: 'bot',
    run: async () => {
      try {
        D().bots = await del(`/api/bots/${encodeURIComponent(b.id)}`);
        S.ui.botOpen = null;
        if (S.ui.newBotKey?.botId === b.id) S.ui.newBotKey = null;
        render();
        toast('Bot removed');
      } catch (err) {
        toast(err.message, { kind: 'err' });
      }
    },
  });
};

A.createBotKey = async el => {
  const id = el.dataset.id;
  const name = $('#bot-key-name').value.trim();
  const password = $('#bot-key-pw')?.value || '';
  S.ui.errors = {};
  S.ui.botKeyName = name;
  if (!name) S.ui.errors.botKey = 'Name the key, e.g. “GitHub Actions”';
  if (!password && !S.ui.clerk) S.ui.errors.botKeyPw = 'Enter your current password';
  if (Object.keys(S.ui.errors).length) return renderErrors();
  const exp = $('#bot-key-exp').value;
  try {
    const body = {
      name,
      ...(S.ui.clerk ? {} : { password }),
      scope: $('#bot-key-scope').value,
      expiresInDays: exp ? Number(exp) : null,
      ...($('#bot-key-people')?.checked ? { actsForPeople: true } : {}),
    };
    const r = await busy('bot-key-create', () => withClerkToken(headers => api('POST', `/api/bots/${encodeURIComponent(id)}/keys`, body, { headers })));
    put(r.bot);
    S.ui.newBotKey = { key: r.key, token: r.token, bot: r.bot.name, botId: id };
    S.ui.botKeyName = '';
    S.ui.botKeyPeople = null;
    render();
    $('#bot-token')?.select();
  } catch (err) {
    S.ui.errors[err.field === 'password' && !S.ui.clerk ? 'botKeyPw' : 'botKey'] = err.message;
    renderErrors();
  }
};

A.dismissBotKey = () => {
  S.ui.newBotKey = null;
  render();
};

A.revokeBotKey = el => {
  const b = (D().bots || []).find(x => x.id === el.dataset.id);
  const k = b?.keys.find(x => x.id === el.dataset.key);
  if (!k) return;
  confirmDlg({
    title: `Revoke “${k.name}”?`,
    body: `Anything using this key as ${esc(b.name)} stops working straight away.`,
    ok: 'Revoke key',
    danger: true,
    icon: 'key-round',
    run: async () => {
      try {
        put(await del(`/api/bots/${encodeURIComponent(b.id)}/keys/${encodeURIComponent(k.id)}`));
        if (S.ui.newBotKey?.key.id === k.id) S.ui.newBotKey = null;
        render();
        toast('Key revoked');
      } catch (err) {
        toast(err.message, { kind: 'err' });
      }
    },
  });
};
