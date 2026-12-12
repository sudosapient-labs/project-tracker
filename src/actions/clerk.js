/* =====================================================================
   ACTIONS · CLERK: signing in and up with Clerk when the server has it on
   (GET /api/auth/session → `clerk: { publishableKey }`). Clerk's script
   loads only then. Once Clerk has a session, its token is exchanged for
   the app's own session (POST /api/auth/clerk) and the app boots as usual.
   ===================================================================== */
import { S } from '../core/store.js';
import { post } from '../core/api.js';
import { authScreen, clerkAppearance, clerkLocalization, isClerkScreen } from '../core/clerk.js';
import { APP_NAME } from '../core/constants.js';
import { render } from '../shell/render.js';

let loading = null;
/* Clerk, loaded once per page (its script, then its UI). */
export function loadClerk() {
  const key = S.ui.clerk?.publishableKey;
  if (!key) return Promise.reject(new Error('Signing in with Clerk isn’t set up on this server.'));
  loading ||= (async () => {
    const [{ Clerk }, { ui }] = await Promise.all([import('@clerk/clerk-js'), import('@clerk/ui')]);
    const clerk = new Clerk(key);
    const here = location.origin + location.pathname + location.search;
    await clerk.load({
      ui,
      telemetry: false,
      appearance: clerkAppearance,
      localization: clerkLocalization(APP_NAME),
      signInUrl: here + '#login',
      signUpUrl: here + '#signup',
      // Clerk's own steps live in the hash (#/factor-one); leaving them goes through here: its
      // "Sign up" / "Sign in" links switch screens, and the redirect after signing in stays put
      // (the session listener below takes over).
      routerPush: leave,
      routerReplace: leave,
    });
    clerk.addListener(({ session }) => {
      if (session?.status === 'active' && isClerkScreen(S.ui.auth)) exchange(clerk);
    });
    return clerk;
  })().catch(e => {
    loading = null;
    throw e;
  });
  return loading;
}

function leave(to) {
  const h = new URL(to, location.href).hash.slice(1);
  if (h === 'login' || h === 'signup') {
    history.replaceState(history.state, '', location.pathname + location.search);
    S.ui.auth = authScreen(h, S.ui.clerk);
    S.ui.errors = {};
    render();
  }
}

/* The element Clerk's component is mounted in. It outlives renders: each render moves it into the
   screen's slot, so what's typed in Clerk's form stays. */
let host = null;
let mounted = null;
/* After each render: put Clerk's sign-in or sign-up in its slot on a Clerk screen. */
export function placeClerk() {
  const slot = document.getElementById('clerk-slot');
  if (!slot) {
    if (mounted && !isClerkScreen(S.ui.auth)) unmount();
    return;
  }
  host ||= Object.assign(document.createElement('div'), { id: 'clerk-host' });
  slot.replaceWith(host);
  const mode = S.ui.auth === 'clerk-signup' ? 'signUp' : 'signIn';
  if (mounted !== mode) mount(mode);
}

let clerkRef = null;
function unmount() {
  if (clerkRef && host && mounted) clerkRef[mounted === 'signUp' ? 'unmountSignUp' : 'unmountSignIn'](host);
  mounted = null;
}

async function mount(mode) {
  if (mounted) unmount();
  mounted = mode;
  try {
    const clerk = (clerkRef = await loadClerk());
    if (mounted !== mode) return;
    // Already signed in to Clerk (back from a social sign-in, or the app's session ended): no form.
    if (clerk.session?.status === 'active') return exchange(clerk);
    rememberPending();
    const email = S.ui.invite?.email || '';
    if (mode === 'signUp') clerk.mountSignUp(host, email ? { initialValues: { emailAddress: email } } : {});
    else clerk.mountSignIn(host, { withSignUp: true });
  } catch (e) {
    mounted = null;
    S.ui.errors = { clerk: `Sign-in couldn’t load. ${e.message || ''}`.trim() };
    render();
  }
}

/* A join link or the setup token outlives the page for this tab: signing in with Google leaves the
   page and comes back, and memory doesn't survive that. Forgotten once the exchange has run. */
const PENDING = 'clerk-pending';
export function rememberPending() {
  try {
    if (S.ui.joinToken || S.ui.setupToken)
      sessionStorage.setItem(PENDING, JSON.stringify({ join: S.ui.joinToken || undefined, setup: S.ui.setupToken || undefined }));
  } catch {
    /* no storage: what's in memory is all there is */
  }
}
export function pendingTokens() {
  let kept = {};
  try {
    kept = JSON.parse(sessionStorage.getItem(PENDING) || '{}') || {};
  } catch {
    /* nothing kept */
  }
  return { join: S.ui.joinToken || kept.join, setup: S.ui.setupToken || kept.setup };
}
function forgetPending() {
  try {
    sessionStorage.removeItem(PENDING);
  } catch {
    /* nothing to forget */
  }
}

/* Clerk has a session: exchange its token for the app's, passing on a join link or the setup token,
   then let the session code route as after any sign-in. A refusal (not invited, address not
   verified) is shown, and Clerk is signed out so another account can be tried. */
/* An account that had the app's own two-factor on is linked to Clerk only with one of its codes
   (401 `two_factor_required`), asked for once, when the account first moves to Clerk. A few tries,
   each with a fresh Clerk token (they last a minute). */
async function exchangeWithCode(clerk, body) {
  for (let tries = 0; ; tries++) {
    try {
      return await post('/api/auth/clerk', body);
    } catch (e) {
      if (e?.code !== 'two_factor_required' || tries >= 3) throw e;
      const msg = tries ? `${e.message}\n\nEnter a code from your authenticator app or a recovery code.` : e.message;
      const code = window.prompt(msg);
      if (!code) throw e;
      body = { ...body, token: await clerk.session.getToken({ skipCache: true }), code };
    }
  }
}
let exchanging = null;
const tried = new Set();
let onSignedIn = async () => {};
export const onClerkSignIn = fn => (onSignedIn = fn);
async function exchange(clerk) {
  const sid = clerk.session?.id;
  if (!sid || exchanging || tried.has(sid)) return;
  tried.add(sid);
  exchanging = (async () => {
    try {
      const token = await clerk.session.getToken();
      const { join, setup } = pendingTokens();
      forgetPending();
      const body = { token, ...(join ? { join } : {}), ...(setup ? { setup } : {}) };
      const s = await exchangeWithCode(clerk, body);
      S.ui.inviteToken = S.ui.joinToken = S.ui.setupToken = S.ui.invite = null;
      if (location.hash.startsWith('#/')) history.replaceState(history.state, '', location.pathname + location.search);
      unmount();
      await onSignedIn(s);
    } catch (e) {
      S.ui.errors = { clerk: e.message };
      await clerk.signOut(() => {}).catch(() => {});
      unmount();
      render();
    } finally {
      exchanging = null;
    }
  })();
  return exchanging;
}

/* Signing out of the app signs out of Clerk too, or the next sign-in screen would sign straight back
   in. Bounded, so signing out never hangs on Clerk. */
export async function clerkSignOut() {
  if (!S.ui.clerk) return;
  try {
    const clerk = await Promise.race([loadClerk(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]);
    await clerk.signOut(() => {});
  } catch {
    /* the app's session has ended anyway */
  }
}

/* What used to ask for the current password (API and bot keys, the Owner's two-factor reset,
   deleting the account) asks the server with a fresh Clerk session token in the `Clerk-Token`
   header. When Clerk last verified the person too long ago (403 `reverify`), Clerk verifies them
   again and the request is sent once more. `send(headers)` makes the request; without Clerk it's
   sent as before, with no header. */
export async function withClerkToken(send) {
  if (!S.ui.clerk) return send({});
  const clerk = await loadClerk();
  // No Clerk session in this browser (signed in before Clerk was turned on): sign in again with Clerk.
  if (!clerk.session) return signInAgain();
  const headers = async () => ({ 'Clerk-Token': await clerk.session.getToken({ skipCache: true }) });
  try {
    return await send(await headers());
  } catch (e) {
    if (e?.code !== 'reverify') throw e;
    await reverify(clerk);
    return send(await headers());
  }
}
const CONFIRM = 'Confirm it’s you to continue.';
/* Clerk's "confirm it's you" (first factor); where the installed Clerk has none, signing out of Clerk
   and back in verifies the person afresh. */
function reverify(clerk) {
  if (typeof clerk.__internal_openReverification !== 'function') return signInAgain();
  return new Promise((resolve, reject) =>
    clerk.__internal_openReverification({
      level: 'first_factor',
      afterVerification: () => resolve(undefined),
      afterVerificationCancelled: () => reject(new Error(CONFIRM)),
    }),
  );
}
let reauth = async () => {};
export const onClerkReauth = fn => (reauth = fn);
async function signInAgain() {
  await reauth('Sign in again to confirm it’s you, then try that again.');
  throw new Error(CONFIRM);
}

/* Settings → Account: Clerk's own account screen (email, password, two-factor, devices). */
export async function openClerkProfile() {
  const clerk = await loadClerk();
  clerk.openUserProfile();
}
