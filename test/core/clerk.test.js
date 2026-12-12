/* Signing in with Clerk: the screen someone signed out sees, and the Frontend API a publishable key
   names (also what the server's CSP allows). */
import { describe, expect, it, vi } from 'vitest';
import './dom-stub.js';
import { authScreen, clerkAppearance, clerkFrontendApi, isClerkRoute, signedOutScreen } from '../../src/core/clerk.js';
import { readFileSync } from 'node:fs';
import { S } from '../../src/core/store.js';
import { ApiError } from '../../src/core/api.js';
import { loadClerk, pendingTokens, rememberPending, withClerkToken } from '../../src/actions/clerk.js';

/* A stand-in for clerk-js: a signed-in session whose tokens count up, and its "confirm it's you". */
const fake = vi.hoisted(() => ({ tokens: 0, reverify: null, loaded: /** @type {any} */ (null) }));
vi.mock('@clerk/ui', () => ({ ui: {} }));
vi.mock('../../src/shell/render.js', () => ({ render() {} }));
globalThis.location ??= /** @type {any} */ ({ origin: 'http://app.test', pathname: '/', search: '', hash: '', href: 'http://app.test/' });
vi.mock('@clerk/clerk-js', () => ({
  Clerk: class {
    session = { id: 'sess_1', status: 'active', getToken: async () => `token-${++fake.tokens}` };
    async load(opts) {
      fake.loaded = opts;
    }
    addListener() {}
    __internal_openReverification(props) {
      fake.reverify = props;
    }
  },
}));
const key = host => 'pk_live_' + Buffer.from(host + '$').toString('base64');
const clerk = { publishableKey: key('clerk.example.com') };

describe('Clerk', () => {
  it('reads the Frontend API host from a publishable key, and nothing else', () => {
    expect(clerkFrontendApi(key('clerk.example.com'))).toBe('clerk.example.com');
    expect(clerkFrontendApi('pk_test_' + Buffer.from('happy-otter-12.clerk.accounts.dev$').toString('base64url'))).toBe('happy-otter-12.clerk.accounts.dev');
    for (const bad of [
      null,
      '',
      'pk_test_local',
      'sk_test_' + key('a.b').slice(8),
      key('no-dot'),
      'pk_live_' + Buffer.from('a.b').toString('base64'),
      key('a.b; script-src *'),
    ])
      expect(clerkFrontendApi(bad)).toBeNull();
  });

  it('shows the app’s own sign-in and sign-up without Clerk, exactly as before', () => {
    expect(signedOutScreen('', { workspace: { name: 'W' }, clerk: null })).toBe('login');
    expect(signedOutScreen('', { workspace: null, clerk: null })).toBe('signup');
    expect(signedOutScreen('forgot', { workspace: { name: 'W' }, clerk: null })).toBe('forgot');
    expect(signedOutScreen('project/web', { workspace: { name: 'W' }, clerk: null })).toBe('login');
    for (const s of ['login', 'signup', 'forgot', 'tfa', 'verify', 'reset']) expect(authScreen(s, null)).toBe(s);
  });

  it('shows Clerk’s sign-in or sign-up with Clerk on', () => {
    expect(signedOutScreen('', { workspace: { name: 'W' }, clerk })).toBe('clerk-signin');
    expect(signedOutScreen('', { workspace: null, clerk })).toBe('clerk-signup');
    expect(signedOutScreen('signup', { workspace: { name: 'W' }, clerk })).toBe('clerk-signup');
    expect(signedOutScreen('forgot', { workspace: { name: 'W' }, clerk })).toBe('clerk-signin');
    // Clerk's own steps in the hash aren't a page to return to.
    expect(signedOutScreen('/factor-one', { workspace: { name: 'W' }, clerk })).toBe('clerk-signin');
    expect(isClerkRoute('/sso-callback')).toBe(true);
    expect(isClerkRoute('project/web')).toBe(false);
  });
});

describe('confirming it’s you with Clerk', () => {
  it('sends as before without Clerk', async () => {
    S.ui.clerk = null;
    const sent = [];
    expect(await withClerkToken(async h => (sent.push(h), 'made'))).toBe('made');
    expect(sent).toEqual([{}]);
  });

  it('sends a fresh Clerk token, and when the server asks, has Clerk verify the person and sends again', async () => {
    S.ui.clerk = { publishableKey: key('clerk.example.com') };
    const sent = [];
    const send = async h => {
      sent.push(h);
      if (sent.length === 1) throw new ApiError(403, { error: 'Confirm it’s you to continue.', code: 'reverify' });
      return 'made';
    };
    const done = withClerkToken(send);
    await vi.waitFor(() => expect(fake.reverify).toBeTruthy());
    expect(fake.reverify.level).toBe('first_factor');
    fake.reverify.afterVerification();
    expect(await done).toBe('made');
    expect(sent).toEqual([{ 'Clerk-Token': 'token-1' }, { 'Clerk-Token': 'token-2' }]);
  });

  it('gives up when the person closes Clerk’s prompt, and passes other errors on', async () => {
    S.ui.clerk = { publishableKey: key('clerk.example.com') };
    fake.reverify = null;
    const done = withClerkToken(async () => {
      throw new ApiError(403, { code: 'reverify' });
    });
    await vi.waitFor(() => expect(fake.reverify).toBeTruthy());
    fake.reverify.afterVerificationCancelled();
    await expect(done).rejects.toThrow(/Confirm it’s you/);
    await expect(withClerkToken(async () => Promise.reject(new ApiError(400, { error: 'Name the key' })))).rejects.toThrow('Name the key');
  });
});

describe('a join link or setup token with Clerk', () => {
  it('survives leaving the page to sign in with Google, in this tab only', () => {
    const store = new Map();
    globalThis.sessionStorage = /** @type {any} */ ({
      getItem: k => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    });
    S.ui.joinToken = 'join-abc';
    S.ui.setupToken = null;
    rememberPending();
    // Back from Google: a fresh page, nothing in memory.
    S.ui.joinToken = null;
    expect(pendingTokens()).toEqual({ join: 'join-abc', setup: undefined });
    store.clear();
    expect(pendingTokens()).toEqual({ join: undefined, setup: undefined });
  });
});

describe('Clerk’s look', () => {
  it('loads Clerk in the brand, named Sudo Tracker', async () => {
    S.ui.clerk = { publishableKey: key('clerk.example.com') };
    await loadClerk();
    expect(fake.loaded.appearance).toBe(clerkAppearance);
    expect(fake.loaded.appearance.variables).toMatchObject({ borderRadius: '0px', colorPrimary: 'var(--accent-fill)', fontFamily: 'var(--font)' });
    expect(fake.loaded.appearance.layout.logoPlacement).toBe('none');
    expect(fake.loaded.localization.signIn.start).toMatchObject({ title: 'Sign in to Sudo Tracker', titleCombined: 'Continue to Sudo Tracker' });
    expect(fake.loaded.localization.signUp.start.title).toBe('Create your Sudo Tracker account');
  });

  it('takes every colour, font and size from a theme token, so it follows Paper and Void', () => {
    const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');
    const used = [...JSON.stringify(clerkAppearance).matchAll(/var\((--[a-z0-9-]+)\)/g)].map(m => m[1]);
    expect(used.length).toBeGreaterThan(10);
    for (const name of used) expect(css, name).toMatch(new RegExp(`${name}\\s*:`));
    for (const [k, v] of Object.entries(clerkAppearance.variables)) if (k.startsWith('color') && v !== 'transparent') expect(v, k).toMatch(/^var\(--/);
  });
});
