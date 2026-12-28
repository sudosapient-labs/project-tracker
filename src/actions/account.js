/* =====================================================================
   ACTIONS · ACCOUNT SECURITY: password, signed-in sessions, two-factor,
   changing the sign-in email and deleting the account
   ===================================================================== */
import { $, esc } from '../core/utils.js';
import { D, S, keysRevokedByPasswordChange } from '../core/store.js';
import { api, del, get, post } from '../core/api.js';
import { toast } from '../ui/toast.js';
import { render, renderErrors } from '../shell/render.js';
import { EMAIL_RE, PASSWORD_HINT, strongPassword } from '../core/credentials.js';
import { A, busy, confirmDlg } from './actions.js';
import { signedOut } from './session.js';
import { openClerkProfile, withClerkToken } from './clerk.js';

/* With Clerk on, Clerk's account screen stands in for the password, two-factor, email and sessions
   panels. */
A.openClerkProfile = () => openClerkProfile().catch(err => toast(`Couldn't open your account settings. ${err.message}`, { kind: 'err' }));

A.savePassword = async () => {
  const e = (S.ui.errors = {});
  const cur = $('#pw-cur').value,
    nw = $('#pw-new').value,
    cf = $('#pw-conf').value;
  S.ui.pwDone = false;
  if (!cur) e.pwCur = 'Enter your current password';
  if (!strongPassword(nw)) e.pwNew = PASSWORD_HINT;
  if (nw !== cf) e.pwConf = "Passwords don't match";
  if (Object.keys(e).length) return renderErrors();
  try {
    const revoked = keysRevokedByPasswordChange();
    const r = await busy('pw-save', () => post('/api/auth/password', { current: cur, password: nw }));
    D().sessions = r.sessions || D().sessions;
    // The server revoked this person's API keys and the bot keys they made.
    D().apiKeys = r.apiKeys || [];
    if (r.bots) D().bots = r.bots;
    S.ui.pwDone = true;
    S.ui.pwRevoked = revoked;
    S.ui.pwNew = '';
    render();
    toast('Password updated');
  } catch (err) {
    S.ui.errors = { [err.field === 'current' ? 'pwCur' : 'pwNew']: err.message };
    renderErrors();
  }
};

/* Settings → Sessions shows live data: refresh the list whenever the section opens. */
export async function refreshSessions() {
  try {
    D().sessions = await get('/api/auth/sessions');
    if (S.ui.route === 'settings') render();
  } catch {
    /* keep the list from bootstrap */
  }
}
const go = A.go;
A.go = el => {
  go(el);
  if (el.dataset.r === 'settings' && el.dataset.sec === 'sessions') refreshSessions();
};

A.revokeSession = async el => {
  try {
    D().sessions = await del(`/api/auth/sessions/${encodeURIComponent(el.dataset.id)}`);
    render();
    toast('Session signed out');
  } catch (err) {
    toast(err.message, { kind: 'err' });
  }
};
A.revokeAll = () =>
  confirmDlg({
    title: 'Sign out of all other sessions?',
    body: "You'll stay signed in on this device. Other devices will need to sign in again.",
    ok: 'Sign out others',
    danger: true,
    icon: 'log-out',
    run: async () => {
      try {
        D().sessions = await post('/api/auth/sessions/revoke-others');
        render();
        toast('Signed out of other sessions');
      } catch (err) {
        toast(err.message, { kind: 'err' });
      }
    },
  });

/* ---------- two-factor ---------- */
/* Setting it up starts with the current password. */
A.ask2fa = () => {
  S.ui.errors = {};
  S.ui.tfaAsk = true;
  render();
  setTimeout(() => $('#tfa-pw')?.focus(), 0);
};
A.setup2fa = async () => {
  const password = $('#tfa-pw')?.value || '';
  S.ui.errors = {};
  S.ui.recoveryCodes = null;
  if (!password) {
    S.ui.errors.tfaPw = 'Enter your current password';
    return renderErrors();
  }
  try {
    S.ui.tfaSetup = await busy('tfa-setup', () => post('/api/auth/2fa/setup', { password }));
    S.ui.tfaAsk = false;
    render();
    setTimeout(() => $('#tfa-code')?.focus(), 0);
  } catch (err) {
    S.ui.errors.tfaPw = err.message;
    renderErrors();
  }
};
A.cancel2fa = () => {
  S.ui.tfaSetup = null;
  S.ui.tfaAsk = false;
  S.ui.errors = {};
  render();
};
A.verify2fa = async () => {
  const v = $('#tfa-code').value.trim();
  if (!/^\d{6}$/.test(v)) {
    S.ui.errors.tfa = 'Enter the 6-digit code from your app';
    renderErrors();
    return;
  }
  try {
    const r = await busy('tfa-verify', () => post('/api/auth/2fa/enable', { code: v }));
    S.ui.errors = {};
    S.ui.tfaSetup = null;
    S.ui.recoveryCodes = r.recoveryCodes;
    D().tfa = true;
    render();
    toast('Two-factor authentication enabled');
  } catch (err) {
    S.ui.errors.tfa = err.message;
    renderErrors();
    $('#tfa-code')?.select();
  }
};
/* Turning it off asks for the password or a current code first. */
A.disable2fa = () => {
  S.ui.tfaOff = true;
  S.ui.errors = {};
  render();
  setTimeout(() => $('#tfa-off')?.focus(), 0);
};
A.cancelDisable2fa = () => {
  S.ui.tfaOff = false;
  S.ui.errors = {};
  render();
};
A.confirmDisable2fa = async () => {
  const v = ($('#tfa-off')?.value || '').trim();
  if (!v) {
    S.ui.errors = { tfaOff: 'Enter your password or a code from your authenticator app' };
    return renderErrors();
  }
  // Six digits or a recovery code (XXXX-XXXX) is a code; anything else is the password.
  const body = /^(\d{6}|[A-Z0-9]{4}-[A-Z0-9]{4})$/i.test(v.replace(/\s/g, '')) ? { code: v } : { password: v };
  try {
    await busy('tfa-off-btn', () => post('/api/auth/2fa/disable', body));
    Object.assign(S.ui, { tfaOff: false, recoveryCodes: null, errors: {} });
    D().tfa = false;
    render();
    toast('Two-factor authentication turned off');
  } catch (err) {
    S.ui.errors = { tfaOff: err.message };
    renderErrors();
  }
};

/* ---------- email and account ---------- */
A.requestEmailChange = async () => {
  const em = ($('#em-new')?.value || S.ui.emailDraft || '').trim(),
    pw = $('#em-pw')?.value || '';
  S.ui.emailDraft = em;
  const e = (S.ui.errors = {});
  if (!EMAIL_RE.test(em)) e.emNew = 'Enter a valid email, like name@company.com';
  if (!pw) e.emPw = 'Enter your current password';
  if (Object.keys(e).length) {
    renderErrors();
    return;
  }
  try {
    const r = await busy('em-save', () => post('/api/auth/email', { email: em, password: pw }));
    S.ui.emailSent = em;
    S.ui.devLink = r.devLink || null;
    render();
  } catch (err) {
    S.ui.errors = { [err.field === 'password' ? 'emPw' : 'emNew']: err.message };
    renderErrors();
  }
};
A.deleteAccount = async () => {
  const pw = $('#del-pw')?.value || '';
  // With Clerk on, Clerk confirms it's them instead (withClerkToken).
  if (!pw && !S.ui.clerk) {
    S.ui.errors = { delPw: 'Enter your current password' };
    return renderErrors();
  }
  confirmDlg({
    title: 'Delete your account?',
    body: `You'll lose access to ${esc(D().ws.name)} immediately. This can't be undone.`,
    ok: 'Delete account',
    danger: true,
    icon: 'user-x',
    run: async () => {
      try {
        await withClerkToken(headers => api('POST', '/api/auth/account/delete', S.ui.clerk ? {} : { password: pw }, { headers }));
        signedOut('Your account was deleted.');
      } catch (err) {
        S.ui.errors = { delPw: err.message };
        renderErrors();
      }
    },
  });
};
