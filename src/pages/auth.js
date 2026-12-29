/* ---------------- AUTH ---------------- */
import { esc, plural } from '../core/utils.js';
import { ic, lockup, productLogo } from '../core/icons.js';
import { S } from '../core/store.js';
import { APP_NAME } from '../core/constants.js';
import { effectiveDark } from '../core/theme.js';
import { TEMPLATES } from '../../packages/client/templates.js';
import { errAttrs, fieldErr } from '../ui/helpers.js';
import { strengthMeter } from './settings.js';
import { seg } from '../ui/helpers.js';
import LOADER from '../brand/loader.svg?raw';
import { reduceMotion } from '../shell/render.js';

export function authShell(inner, topRight = '') {
  return `<div class="auth"><div class="auth-top"><span class="brand">${productLogo(APP_NAME)}</span><div class="row">${topRight}<button class="ibtn" data-a="toggleDark" data-tip="Toggle theme" aria-label="Toggle theme">${ic(effectiveDark() ? 'sun' : 'moon', 16)}</button></div></div>
    <div class="auth-c">${inner}</div>
    <div class="auth-foot" style="padding:18px;font-size:12px" ><span class="faint">© 2026 Sudo Sapient</span></div></div>`;
}
/* The first screen while the session loads: the brand's loader, the one approved logo animation.
   index.html shows the same markup before any script runs, and render() keeps that element rather
   than redrawing it, so the loop and its one-second delay (styles/states.css) don't restart. */
export const bootSplash = () => `<div class="boot" role="status" aria-label="Loading">${LOADER}</div>`;
/* The loader is SVG animation, which CSS can't stop: with reduced motion (the phone's setting, or
   the app's own in Settings) it rests on its first frame, as the brand guidelines do. Until this has
   run, styles/states.css keeps it hidden from people who reduce motion on the phone. Called at
   start-up and after any render that drew it. */
export function holdBootLoader() {
  const svg = /** @type {SVGSVGElement | null} */ (document.querySelector('.boot-logo'));
  if (!svg) return;
  if (reduceMotion()) {
    svg.pauseAnimations();
    svg.setCurrentTime(0);
  }
  svg.classList.add('ready');
}
export const socialBtns = () => `<div class="social">
  <button class="btn btn-secondary btn-lg" data-a="socialAuth" data-v="Google"><svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continue with Google</button>
  <button class="btn btn-secondary btn-lg" data-a="socialAuth" data-v="Microsoft"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect width="6.4" height="6.4" fill="#F25022"/><rect x="7.6" width="6.4" height="6.4" fill="#7FBA00"/><rect y="7.6" width="6.4" height="6.4" fill="#00A4EF"/><rect x="7.6" y="7.6" width="6.4" height="6.4" fill="#FFB900"/></svg>Continue with Microsoft</button>
  <button class="btn btn-secondary btn-lg" data-a="socialAuth" data-v="Apple">${ic('apple', 15)}Continue with Apple</button></div>`;
export const icls = k => (S.ui.errors[k] ? 'is-error' : '');
export function renderAuth() {
  const s = S.ui.auth;
  const e = S.ui.errors;
  const f = S.ui.af || (S.ui.af = { email: '', name: '' });
  // Without a mail server (local development), the API hands back the emailed link instead.
  const devLink = S.ui.devLink
    ? `<div class="alert info">${ic('info', 14)}<span>Email delivery isn't configured on this server. <button type="button" class="link" data-a="openDevLink" id="dev-link">Open the emailed link</button></span></div>`
    : '';
  if (s === 'onboarding') return renderOnboarding();
  if (s === 'boot') return bootSplash();
  if (s === 'boot-error')
    return authShell(
      `<div class="auth-card"><div style="display:flex;justify-content:center"><span class="ftype" style="--c:var(--red);width:44px;height:44px;border-radius:0">${ic('wifi-off', 20)}</span></div><h1>Can't reach ${APP_NAME}</h1><p class="sub">${esc(S.ui.bootError || 'Check your connection and try again.')}</p><button class="btn btn-primary btn-lg btn-block" data-a="retryBoot">Try again</button></div>`,
    );
  // Clerk's sign-in or sign-up (actions/clerk.js moves it into the slot after each render).
  if (s === 'clerk-signin' || s === 'clerk-signup')
    return authShell(
      `<div class="auth-clerk col" style="gap:14px;align-items:center">${lockup(APP_NAME)}${e.clerk ? `<div class="alert danger" role="alert" style="max-width:400px">${ic('circle-alert', 15)}<span>${esc(e.clerk)}</span></div>` : ''}<div id="clerk-slot"></div></div>`,
    );
  if (s === 'tfa')
    return authShell(
      `<form class="auth-card${S.ui.fx.auth ? ' fx-auth' : ''}" data-submit="doTfa" novalidate>
    <div style="display:flex;justify-content:center"><span class="ftype" style="--c:var(--accent);width:44px;height:44px;border-radius:0">${ic('shield-check', 20)}</span></div><h1>Two-factor authentication</h1><p class="sub">Enter the 6-digit code from your authenticator app, or one of your recovery codes.</p>
    <div class="field"><label class="label" for="t-code">Authentication code</label><input class="input input-lg mono ${icls('code')}" id="t-code" ${errAttrs('t-code', S.ui.errors.code)} inputmode="numeric" data-hold autocomplete="one-time-code" maxlength="12" style="letter-spacing:.15em">${fieldErr('t-code', S.ui.errors.code)}</div>
    <button class="btn btn-primary btn-lg btn-block" data-a="doTfa" id="tfa-btn">Verify</button>
    <p class="auth-foot"><button type="button" class="link" data-a="signOut">Sign in with a different account</button></p></form>`,
    );
  if (s === 'login')
    return authShell(
      `<form class="auth-card${S.ui.fx.auth ? ' fx-auth' : ''}" data-submit="doLogin" novalidate>
    ${lockup(APP_NAME)}<h1>Welcome back</h1><p class="sub">${S.ui.wsName ? `Sign in to ${esc(S.ui.wsName)}` : 'Sign in to your workspace'}</p>
    ${e.login ? `<div class="alert danger" role="alert">${ic('circle-alert', 15)}<span>${esc(e.login)}</span></div>` : ''}
    <div class="field"><label class="label" for="l-email">Email</label><input class="input input-lg ${icls('email')}" id="l-email" ${errAttrs('l-email', S.ui.errors.email)} type="email" data-in="af" data-f="email" value="${esc(f.email)}" autocomplete="email">${fieldErr('l-email', S.ui.errors.email)}</div>
    <div class="field"><div class="row"><label class="label" for="l-pw">Password</label><span class="sp"></span><button type="button" class="link" style="font-size:12.5px" data-a="auth" data-v="forgot">Forgot password?</button></div>
      <div class="inwrap"><input class="input input-lg ${icls('pw')}" id="l-pw" ${errAttrs('l-pw', S.ui.errors.pw)} type="${S.ui.showPw ? 'text' : 'password'}" data-in="afPw" data-hold autocomplete="current-password" style="padding-right:38px"><button type="button" class="ibtn ibtn-sm" style="position:absolute;right:5px" data-a="toggleShowPw" aria-label="${S.ui.showPw ? 'Hide' : 'Show'} password">${ic(S.ui.showPw ? 'eye-off' : 'eye', 15)}</button></div>${fieldErr('l-pw', S.ui.errors.pw)}</div>
    <label class="row" style="font-size:13px;gap:8px;cursor:pointer"><input type="checkbox" class="check" id="l-rem" data-in="af" data-f="remember" ${f.remember !== false ? 'checked' : ''}>Remember me for 30 days</label>
    <button class="btn btn-primary btn-lg btn-block" data-a="doLogin" id="login-btn">Sign in</button>
    <div class="or">or</div>${socialBtns()}
    <p class="auth-foot">Don't have an account? <button type="button" class="link" data-a="auth" data-v="signup">Sign up</button></p></form>`,
      `<button class="btn btn-ghost btn-sm" data-a="auth" data-v="signup">Sign up</button>`,
    );
  if (s === 'signup')
    return authShell(
      `<form class="auth-card${S.ui.fx.auth ? ' fx-auth' : ''}" data-submit="doSignup" novalidate>
    ${lockup(APP_NAME)}<h1>${S.ui.invite ? `Join ${esc(S.ui.invite.workspace || 'your team')}` : 'Create your account'}</h1><p class="sub">${S.ui.invite?.email ? `You were invited as ${esc(S.ui.invite.email)}.` : S.ui.invite ? 'Create your account to join.' : 'Set up your account to get started.'}</p>
    ${socialBtns()}<div class="or">or sign up with email</div>
    <div class="field"><label class="label" for="s-name">Full name</label><input class="input input-lg ${icls('name')}" id="s-name" ${errAttrs('s-name', S.ui.errors.name)} data-in="af" data-f="name" value="${esc(f.name)}" autocomplete="name" placeholder="Your name">${fieldErr('s-name', S.ui.errors.name)}</div>
    <div class="field"><label class="label" for="s-email">Work email</label><input class="input input-lg ${icls('email')}" id="s-email" ${errAttrs('s-email', S.ui.errors.email)} type="email" data-in="af" data-f="email" value="${esc(f.email)}" autocomplete="email" placeholder="you@company.com">${fieldErr('s-email', S.ui.errors.email)}</div>
    <div class="field"><label class="label" for="s-pw">Password</label><input class="input input-lg ${icls('pw')}" id="s-pw" ${errAttrs('s-pw', S.ui.errors.pw)} type="password" data-in="pwStrength" value="${esc(S.ui.pwNew || '')}" autocomplete="new-password">${strengthMeter(S.ui.pwNew || '')}${fieldErr('s-pw', S.ui.errors.pw) || '<span class="hint">At least 10 characters with a number or symbol.</span>'}</div>
    <button class="btn btn-primary btn-lg btn-block" data-a="doSignup" id="signup-btn">Create account</button>
    <p class="auth-foot">Already have an account? <button type="button" class="link" data-a="auth" data-v="login">Sign in</button></p></form>`,
      `<button class="btn btn-ghost btn-sm" data-a="auth" data-v="login">Log in</button>`,
    );
  if (s === 'forgot')
    return authShell(`<form class="auth-card${S.ui.fx.auth ? ' fx-auth' : ''}" data-submit="doForgot" novalidate>
    <div style="display:flex;justify-content:center"><span class="ftype" style="--c:var(--accent);width:44px;height:44px;border-radius:0">${ic('key-round', 20)}</span></div><h1>Reset your password</h1><p class="sub">Enter your account email and we'll send you a reset link.</p>
    <div class="field"><label class="label" for="f-email">Email</label><input class="input input-lg ${icls('email')}" id="f-email" ${errAttrs('f-email', S.ui.errors.email)} type="email" data-in="af" data-f="email" value="${esc(f.email)}" autocomplete="email">${fieldErr('f-email', S.ui.errors.email)}</div>
    <button class="btn btn-primary btn-lg btn-block" data-a="doForgot" id="forgot-btn">Send reset link</button>
    <p class="auth-foot"><button type="button" class="link row" style="display:inline-flex;gap:6px" data-a="auth" data-v="login">${ic('arrow-left', 14)}Back to sign in</button></p></form>`);
  if (s === 'forgot-sent')
    return authShell(`<div class="auth-card${S.ui.fx.auth ? ' fx-auth' : ''}"><div style="display:flex;justify-content:center"><span class="ftype" style="--c:var(--green);width:44px;height:44px;border-radius:0">${ic('mail-check', 20)}</span></div><h1>Check your email</h1><p class="sub">If an account exists for <b style="color:var(--text)">${esc(f.email)}</b>, we sent it a reset link. It expires in 30 minutes.</p>${devLink}
    <p class="auth-foot">Didn't get it? <button class="link" data-a="resend" data-v="reset">Resend email</button></p><p class="auth-foot"><button class="link row" style="display:inline-flex;gap:6px" data-a="auth" data-v="login">${ic('arrow-left', 14)}Back to sign in</button></p></div>`);
  if (s === 'reset')
    return authShell(`<form class="auth-card${S.ui.fx.auth ? ' fx-auth' : ''}" data-submit="doReset" novalidate>${lockup(APP_NAME)}<h1>Choose a new password</h1><p class="sub">for ${esc(f.email)}</p>
    <div class="field"><label class="label" for="r-pw">New password</label><input class="input input-lg ${icls('pw')}" id="r-pw" ${errAttrs('r-pw', S.ui.errors.pw)} type="password" data-in="pwStrength" value="${esc(S.ui.pwNew || '')}" autocomplete="new-password">${strengthMeter(S.ui.pwNew || '')}${fieldErr('r-pw', S.ui.errors.pw)}</div>
    <div class="field"><label class="label" for="r-pw2">Confirm password</label><input class="input input-lg ${icls('pw2')}" id="r-pw2" ${errAttrs('r-pw2', S.ui.errors.pw2)} type="password" data-hold autocomplete="new-password">${fieldErr('r-pw2', S.ui.errors.pw2)}</div>
    <button class="btn btn-primary btn-lg btn-block" data-a="doReset" id="reset-btn">Reset password</button></form>`);
  if (s === 'reset-done')
    return authShell(
      `<div class="auth-card${S.ui.fx.auth ? ' fx-auth' : ''}"><div style="display:flex;justify-content:center"><span class="ftype" style="--c:var(--green);width:44px;height:44px;border-radius:0">${ic('circle-check', 20)}</span></div><h1>Password updated</h1><p class="sub">You can now sign in with your new password.</p><button class="btn btn-primary btn-lg btn-block" data-a="auth" data-v="login">Sign in</button></div>`,
    );
  if (s === 'verify')
    return authShell(`<div class="auth-card${S.ui.fx.auth ? ' fx-auth' : ''}"><div style="display:flex;justify-content:center"><span class="ftype" style="--c:var(--accent);width:44px;height:44px;border-radius:0">${ic('mail', 20)}</span></div><h1>Verify your email</h1><p class="sub">We sent a verification link to <b style="color:var(--text)">${esc(f.email)}</b>. Click it to activate your account.</p>
    <div class="panel" style="padding:12px 14px;display:flex;gap:10px;align-items:center"><span class="sk" style="width:8px;height:8px;border-radius:0;animation-duration:1.1s"></span><span class="muted" style="font-size:13px">Waiting for verification…</span></div>${devLink}
    <button class="btn btn-primary btn-lg btn-block" data-a="verified" id="verified-btn">I've verified my email</button>
    <button class="btn btn-secondary btn-lg btn-block" data-a="resend" data-v="verify" id="resend-btn" ${S.ui.resendT > 0 ? 'disabled' : ''}>${S.ui.resendT > 0 ? `Resend email in <span class="num" id="resend-t">${S.ui.resendT}</span>s` : 'Resend email'}</button>
    <p class="auth-foot">Wrong email? <button class="link" data-a="changeEmail">Change it</button></p></div>`);
  return '';
}

/* ---------------- ONBOARDING ---------------- */
export function renderOnboarding() {
  const st = S.ui.onb;
  const o = S.ui.onbData;
  const N = 6;
  const nav = (next = 'Continue', skip = false) =>
    `<div class="row" style="margin-top:6px">${st > 0 && st < 5 ? `<button class="btn btn-ghost" data-a="onbBack">${ic('arrow-left', 14)}Back</button>` : ''}<span class="sp"></span>${skip ? `<button class="btn btn-ghost" data-a="onbNext" data-skip="1">Skip for now</button>` : ''}<button class="btn btn-primary btn-lg" data-a="onbNext" id="onb-next">${next}${ic('arrow-right', 15)}</button></div>`;
  const opt = (k, v, icon, n, s) =>
    `<button class="opt ${o[k] === v ? 'on' : ''}" role="radio" aria-checked="${o[k] === v}" data-a="onbSet" data-k="${k}" data-v="${v}">${ic(icon, 18)}<b>${n}</b>${s ? `<span>${s}</span>` : ''}</button>`;
  let body;
  if (st === 0)
    body = `<h1>What are you working on?</h1><p class="sub">We'll tailor templates and views to fit. You can change this later.</p><div class="opts" role="radiogroup">${[
      ['product', 'target', 'Product', 'Roadmaps & launches'],
      ['design', 'palette', 'Design', 'Reviews & handoff'],
      ['marketing', 'megaphone', 'Marketing', 'Campaigns & content'],
      ['engineering', 'code', 'Engineering', 'Sprints & releases'],
      ['personal', 'user', 'Personal', 'Goals & side projects'],
      ['other', 'sparkles', 'Other', 'Something else'],
    ]
      .map(x => opt('use', ...x))
      .join('')}</div>${nav()}`;
  if (st === 1) {
    const e = S.ui.errors.ws;
    body = `<h1>Name your workspace</h1><p class="sub">This is where your projects, tasks, and files live.</p>
    <div class="field"><label class="label" for="o-ws">Workspace name</label><input class="input input-lg ${e ? 'is-error' : ''}" id="o-ws" ${errAttrs('o-ws', e)} data-in="onbWs" value="${esc(o.ws)}" placeholder="e.g. Sudo Sapient" autofocus>${fieldErr('o-ws', e)}</div>${nav()}`;
  }
  if (st === 2)
    body = `<h1>How does your team work?</h1><p class="sub">We'll set your default project view.</p><div class="opts" role="radiogroup" style="grid-template-columns:repeat(2,minmax(0,1fr))">${[
      ['kanban', 'square-kanban', 'Boards', 'Move cards through stages'],
      ['list', 'list-checks', 'Lists', 'Checklists and priorities'],
      ['timeline', 'chart-gantt', 'Timelines', 'Plan with dates & dependencies'],
      ['table', 'table-2', 'Tables', 'Spreadsheet-style tracking'],
    ]
      .map(x => opt('team', ...x))
      .join('')}</div>
    <div class="field"><span class="label">Team size</span>${seg(
      'Team size',
      ['Just me', '2-10', '11-50', '51-200', '200+'].map(s => ({ on: o.size === s, attrs: `data-a="onbSet" data-k="size" data-v="${s}"`, html: s })),
      { style: 'width:fit-content' },
    )}</div>${nav()}`;
  if (st === 3)
    body = `<h1>Create your first project</h1><p class="sub">Start from a template or a blank project.</p><div class="field"><label class="label" for="o-proj">Project name</label><input class="input input-lg ${icls('proj')}" id="o-proj" ${errAttrs('o-proj', S.ui.errors.proj)} data-in="onbProj" value="${esc(o.proj)}" autofocus>${fieldErr('o-proj', S.ui.errors.proj)}</div><div class="tmpls" role="radiogroup">${TEMPLATES.filter(
      t => t.id !== 'blank',
    )
      .map(t => opt('tmpl', t.id, t.icon, t.name, t.tasks.length + ' starter tasks'))
      .join('')}</div>${nav()}`;
  if (st === 4)
    body = `<h1>Invite your team</h1><p class="sub">${APP_NAME} works best with your teammates. They'll get an email invite.</p><div class="col" style="gap:8px">${[0, 1, 2].map(i => `<input class="input input-lg" id="o-inv-${i}" placeholder="teammate@company.com" type="email" value="${esc((o.invites || '').split(',')[i] || '')}" data-in="onbInv" data-i="${i}" aria-label="Teammate email ${i + 1}">`).join('')}</div><button class="btn btn-ghost btn-sm" style="align-self:flex-start" data-a="copyInviteLink">${ic('link', 13)}Copy invite link instead</button>${nav('Send invites', true)}`;
  if (st === 5) {
    const n = (o.invites || '').split(',').filter(x => x.includes('@')).length;
    body = `<div style="display:flex;justify-content:center"><span class="ftype ready-badge" style="--c:var(--green);width:48px;height:48px;border-radius:0">${ic('circle-check', 22)}</span></div><h1>Your workspace is ready</h1><p class="sub">Here's what we set up for you.</p>
    <div class="panel">${[
      ['building-2', `Workspace “${esc(o.ws || 'My Workspace')}”`, 'Your projects, tasks, and files live here'],
      [
        TEMPLATES.find(t => t.id === o.tmpl)?.icon || 'folder',
        `Project “${esc(o.proj)}”`,
        `${TEMPLATES.find(t => t.id === o.tmpl)?.tasks.length || 0} starter tasks · ${{ kanban: 'Board', list: 'List', timeline: 'Timeline', table: 'Table' }[o.team]} view`,
      ],
      [
        'user-plus',
        n ? `${plural(n, 'invite')} sent` : 'No invites yet',
        n ? "They'll appear in Members once they join" : 'Invite people any time from the sidebar',
      ],
    ]
      .map(
        ([i, t, s]) =>
          `<div class="row ready-row" style="padding:12px 14px;border-top:1px solid var(--divider);gap:12px"><span class="ftype" style="--c:var(--accent)">${ic(i, 14)}</span><div class="grow"><div style="font-weight:500">${t}</div><div class="faint" style="font-size:12px">${s}</div></div><span class="ok" style="color:var(--green);display:inline-flex">${ic('check', 15)}</span></div>`,
      )
      .join('')}</div>
    <button class="btn btn-primary btn-lg btn-block" data-a="onbFinish">Open workspace${ic('arrow-right', 15)}</button>`;
  }
  return authShell(
    `<div class="auth-card onb${S.ui.fx.step ? ' fx-step' : ''}" style="max-width:${st === 5 ? 440 : 560}px">
    <div class="steps" aria-label="Step ${st + 1} of ${N}">${Array.from({ length: N }, (_, i) => `<i class="${i <= st ? 'on' : ''} ${i === st ? 'cur' : ''}"></i>`).join('')}</div>
    <div class="faint" style="text-align:center;font-size:12px">Step ${st + 1} of ${N}</div>
    ${body}</div>`,
    `<button class="btn btn-ghost btn-sm" data-a="onbExit">Exit setup</button>`,
  );
}
