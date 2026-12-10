// @ts-check
/* Signing in with Clerk (clerk.com), as the app and the server both see it. The server says whether
   it's on (`clerk: { publishableKey }` in GET /api/auth/session); the app then shows Clerk's sign-in
   and sign-up instead of its own forms (actions/clerk.js), and the server's Content-Security-Policy
   lets Clerk's script talk to its Frontend API (server/app.js). */

/* The Frontend API host a publishable key names: `pk_test_` / `pk_live_` and then base64 of
   "<host>$". Null when the key doesn't name one (it then can't be put in a CSP either). */
export function clerkFrontendApi(publishableKey) {
  const m = /^pk_(?:test|live)_([A-Za-z0-9+/_-]+={0,2})$/.exec(String(publishableKey || ''));
  if (!m) return null;
  let text;
  try {
    text = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    return null;
  }
  if (!text.endsWith('$')) return null;
  const host = text.slice(0, -1).toLowerCase();
  return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\d{1,5})?$/.test(host) ? host : null;
}

/* The app's own signed-out screens, named in the URL hash (#login, #signup, #forgot). */
export const SIGNED_OUT_SCREENS = ['login', 'signup', 'forgot'];

/* The screen to show for one of the app's sign-in screens: with Clerk on, its sign-up for signing up
   and its sign-in for the rest (Clerk's sign-in also resets passwords); otherwise the screen itself. */
export function authScreen(screen, clerk) {
  if (!clerk) return screen;
  if (screen === 'signup') return 'clerk-signup';
  return screen === 'login' || screen === 'forgot' ? 'clerk-signin' : screen;
}
export const isClerkScreen = screen => screen === 'clerk-signin' || screen === 'clerk-signup';

/* What someone signed out sees, from the session state (`workspace`, `clerk`) and the URL hash: the
   screen the hash names, else sign-in once there's a workspace and sign-up before. */
export function signedOutScreen(hash, { workspace, clerk }) {
  return authScreen(SIGNED_OUT_SCREENS.includes(hash) ? hash : workspace ? 'login' : 'signup', clerk);
}

/* Clerk's own routes in the URL hash while its sign-in runs (`#/factor-one`, `#/sso-callback`): not a
   page of the app to return to afterwards. */
export const isClerkRoute = hash => String(hash || '').startsWith('/');
