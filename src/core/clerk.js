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

/* How Clerk's sign-in, sign-up and account screens look: the Sudo Sapient brand, drawn from the
   same tokens as the rest of the app (styles/tokens.css). The values are CSS variables, so Clerk
   follows the theme toggle (Paper and Void) without being told: square corners, Geist, black and
   white with the Sudo Blue accent, no shadows. Clerk's own logo is left out; the sign-in screen
   shows the product lockup above it (pages/auth.js). */
export const clerkAppearance = {
  variables: {
    colorPrimary: 'var(--accent-fill)',
    colorPrimaryForeground: 'var(--on-accent)',
    colorBackground: 'var(--surface-pop)',
    colorForeground: 'var(--text)',
    colorMuted: 'var(--surface-2)',
    colorMutedForeground: 'var(--text-2)',
    colorNeutral: 'var(--text)',
    colorInput: 'var(--field-raised)',
    colorInputForeground: 'var(--text)',
    colorBorder: 'var(--border)',
    colorRing: 'var(--focus)',
    colorShadow: 'transparent',
    colorModalBackdrop: 'var(--overlay)',
    // The brand has no red, green or yellow: errors are ink, success is Sudo Blue.
    colorDanger: 'var(--red)',
    colorSuccess: 'var(--accent)',
    colorWarning: 'var(--text-2)',
    fontFamily: 'var(--font)',
    fontFamilyButtons: 'var(--font)',
    fontSize: 'var(--fs-sm)',
    fontWeight: { normal: 400, medium: 500, semibold: 500, bold: 500 },
    borderRadius: '0px',
  },
  layout: { logoPlacement: 'none', socialButtonsVariant: 'blockButton', animations: true },
  elements: {
    cardBox: { boxShadow: 'none', border: '1px solid var(--border)', borderRadius: 0 },
    card: { boxShadow: 'none', borderRadius: 0 },
    footer: { background: 'var(--surface-pop)', borderTop: '1px solid var(--border)' },
    headerTitle: { fontWeight: 500, letterSpacing: '-0.01em' },
    formButtonPrimary: { boxShadow: 'none', backgroundImage: 'none', textTransform: 'none', '&::after': { display: 'none' } },
    socialButtonsBlockButton: { boxShadow: 'none', border: '1px solid var(--border-strong)' },
    formFieldInput: { boxShadow: 'none', borderBottom: '1px solid var(--border-strong)' },
    formFieldLabel: { fontFamily: 'var(--mono)', textTransform: 'uppercase', fontSize: 'var(--fs-2xs)', letterSpacing: '0.04em' },
    badge: { borderRadius: 0, fontFamily: 'var(--mono)', textTransform: 'uppercase' },
  },
};

/* What Clerk calls the app in its headings (it would otherwise use the name set on the Clerk
   instance). */
export const clerkLocalization = (appName = 'Sudo Tracker') => ({
  // `…Combined`: sign-in that also signs people up (mountSignIn with withSignUp, as the app uses it).
  signIn: {
    start: {
      title: `Sign in to ${appName}`,
      titleCombined: `Continue to ${appName}`,
      subtitle: 'Welcome back. Sign in to continue.',
      subtitleCombined: 'Sign in or create your account to continue.',
    },
  },
  signUp: { start: { title: `Create your ${appName} account`, subtitle: 'Set up your account to get started.' } },
});
