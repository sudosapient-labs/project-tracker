/* Signing in with Clerk: the screen someone signed out sees, and the Frontend API a publishable key
   names (also what the server's CSP allows). */
import { describe, expect, it } from 'vitest';
import { authScreen, clerkFrontendApi, isClerkRoute, signedOutScreen } from '../../src/core/clerk.js';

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
