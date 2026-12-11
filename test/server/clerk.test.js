import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PW, account, apiKey, code, keyClient, setup } from './helpers.js';
import { loadConfig } from '../../server/config.js';

/* A Clerk instance of our own: its signing key, and session tokens as Clerk's frontend mints them. */
// 3072 bits, as real Clerk instances use (a 2048-bit-only PEM reader once failed every token).
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 3072 });
const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
const b64 = v => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const SESSION = 'cl_B7d4PD111AAA';
const TEMPLATE = 'cl_B7d4PD222AAA';
function clerkToken(claims = {}, key = privateKey, cat = SESSION) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'RS256', typ: 'JWT', kid: 'ins_test', cat })}.${b64({ sub: 'user_ada', sid: 'sess_1', azp: 'http://app.test', iss: 'https://clerk.app.test', iat: now, nbf: now - 5, exp: now + 60, v: 2, sts: 'active', ...claims })}`;
  return `${body}.${crypto.sign('RSA-SHA256', Buffer.from(body), key).toString('base64url')}`;
}
const CLERK_ENV = {
  CLERK_SECRET_KEY: 'sk_test_local',
  // Names its Frontend API, as real keys do: base64 of "<host>$".
  CLERK_PUBLISHABLE_KEY: 'pk_test_' + Buffer.from('clerk.app.test$').toString('base64'),
  CLERK_JWT_KEY: publicKey.export({ type: 'spki', format: 'pem' }),
  CLERK_WEBHOOK_SIGNING_SECRET: 'whsec_' + Buffer.from('a webhook signing key, 32 bytes!').toString('base64'),
};
/* Clerk users by id: { email, verified, first, last }. */
function clerkSetup(users, env = {}) {
  const getUser = async id => {
    const u = users[id];
    if (!u) throw new Error('not found');
    return {
      id,
      firstName: u.first ?? null,
      lastName: u.last ?? null,
      primaryEmailAddressId: 'em_1',
      emailAddresses: [{ id: 'em_1', emailAddress: u.email, verification: { status: u.verified === false ? 'unverified' : 'verified' } }],
    };
  };
  const t = setup({ ...CLERK_ENV, ...env }, { clerkUser: getUser });
  // The same workspace without Clerk: with Clerk on, the app's own sign-up is off (410), so accounts
  // that predate Clerk are made here.
  return Object.assign(t, { plain: setup({}, { db: t.db }) });
}
const exchange = (c, token, extra = {}) => c.post('/api/auth/clerk', { token, ...extra });

describe('signing in with Clerk', () => {
  it('links an existing account by the email Clerk verified, keeping its role and work', async () => {
    const users = { user_ada: { email: 'ADA@example.com', first: 'Ada', last: 'L' } };
    const t = clerkSetup(users);
    const ada = await account(t.plain);
    const c = t.client();
    const r = await exchange(c, clerkToken());
    expect(r.status).toBe(200);
    expect(r.body.user).toMatchObject({ id: ada.user.id, role: 'Owner', twoFactorPending: false });
    expect((await c.get('/api/bootstrap')).status).toBe(200);

    // Linked by the Clerk user from then on, even after the address changes in Clerk.
    users.user_ada.email = 'ada.new@example.com';
    const again = await exchange(t.client(), clerkToken({ sid: 'sess_2' }));
    expect(again.body.user.id).toBe(ada.user.id);
  });

  it('signs out sessions opened with a password once Clerk is turned on, and keeps API keys working', async () => {
    // A workspace from before Clerk: a password session and an API key.
    const before = setup();
    const ada = await account(before);
    const key = await apiKey(ada.c);
    expect((await ada.c.get('/api/bootstrap')).status).toBe(200);

    // The server restarts with Clerk on.
    const t = setup(CLERK_ENV, {
      db: before.db,
      clerkUser: async () => ({
        primaryEmailAddressId: 'em_1',
        emailAddresses: [{ id: 'em_1', emailAddress: 'ada@example.com', verification: { status: 'verified' } }],
      }),
    });
    expect((await ada.c.get('/api/bootstrap')).status).toBe(401);
    // API keys (CLI, MCP, Slack bot) don't depend on how their person signs in.
    expect((await keyClient(t.app, key).get('/me')).status).toBe(200);

    // Signing in through Clerk links the account and gives a session that a later restart keeps.
    const c = t.client();
    expect((await exchange(c, clerkToken())).body.user.id).toBe(ada.user.id);
    setup(CLERK_ENV, { db: before.db });
    expect((await c.get('/api/bootstrap')).status).toBe(200);
  });

  it('links an account with the app’s own two-factor on only with one of its codes', async () => {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com', first: 'Ada' } });
    const ada = await account(t.plain);
    const s = await ada.c.post('/api/auth/2fa/setup', { password: PW });
    expect((await ada.c.post('/api/auth/2fa/enable', { code: code(s.body.secret) })).status).toBe(200);

    // The verified address alone opens nothing and links nothing.
    const c = t.client();
    expect(await exchange(c, clerkToken())).toMatchObject({ status: 401, body: { code: 'two_factor_required' } });
    expect(c.session).toBe('');
    expect((await c.get('/api/bootstrap')).status).toBe(401);
    expect(await exchange(c, clerkToken(), { code: 'not-a-code' })).toMatchObject({ status: 401, body: { code: 'two_factor_required', field: 'code' } });
    expect((await c.get('/api/bootstrap')).status).toBe(401);
    // Still not linked: a later sign-in without a code is asked again.
    expect(await exchange(t.client(), clerkToken({ sid: 'sess_2' }))).toMatchObject({ status: 401, body: { code: 'two_factor_required' } });

    const ok = await exchange(c, clerkToken(), { code: code(s.body.secret, 1) });
    expect(ok.status).toBe(200);
    expect(ok.body.user).toMatchObject({ id: ada.user.id, role: 'Owner', twoFactorPending: false });
    expect((await c.get('/api/bootstrap')).status).toBe(200);
    // Linked now: Clerk does the second factor from here on.
    expect((await exchange(t.client(), clerkToken({ sid: 'sess_3' }))).status).toBe(200);
  });

  it('refuses an address Clerk hasn’t verified, and opens no session', async () => {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com', verified: false } });
    await account(t.plain);
    const c = t.client();
    const r = await exchange(c, clerkToken());
    expect(r).toMatchObject({ status: 403, body: { code: 'unverified' } });
    expect((await c.get('/api/bootstrap')).status).toBe(401);
  });

  it('lets in only invited addresses, join links or open sign-up, as sign-up does', async () => {
    const t = clerkSetup({
      user_eve: { email: 'eve@example.com', first: 'Eve' },
      user_sam: { email: 'sam@example.com' },
      user_joe: { email: 'joe@example.com' },
    });
    const ada = await account(t.plain);
    const stranger = await exchange(t.client(), clerkToken({ sub: 'user_sam' }));
    expect(stranger).toMatchObject({ status: 403, body: { code: 'invite_only' } });

    await ada.c.sync([
      {
        c: 'members',
        id: 'meve',
        k: 'put',
        v: { id: 'meve', name: 'eve', email: 'eve@example.com', role: 'Admin', team: '', title: '', c: '#6B7280', status: 'invited', tz: '' },
      },
    ]);
    const eve = await exchange(t.client(), clerkToken({ sub: 'user_eve' }));
    expect(eve.status).toBe(201);
    expect(eve.body.user).toMatchObject({ id: 'meve', name: 'Eve', role: 'Admin', verified: true });

    const link = (await ada.c.post('/api/workspace/invite-link')).body;
    const join = String(link.link || link.url || '').split('#join/')[1];
    const joe = await exchange(t.client(), clerkToken({ sub: 'user_joe' }), { join });
    expect(joe.status).toBe(201);
    expect(joe.body.user.role).toBe('Member');
  });

  it('needs the setup token for the first account', async () => {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com', first: 'Ada' } }, { SETUP_TOKEN: 'setup-secret-123' });
    expect(await exchange(t.client(), clerkToken())).toMatchObject({ status: 403, body: { code: 'setup_required' } });
    const r = await exchange(t.client(), clerkToken(), { setup: 'setup-secret-123' });
    expect(r.status).toBe(201);
    expect(r.body.user.role).toBe('Owner');
  });

  it('refuses tokens Clerk didn’t sign, JWT-template tokens, other apps’ and expired ones, and sessions not fully signed in', async () => {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com' } });
    await account(t.plain);
    const now = Math.floor(Date.now() / 1000);
    for (const token of [
      clerkToken({}, other),
      clerkToken({}, privateKey, TEMPLATE),
      clerkToken({ azp: 'https://evil.example' }),
      clerkToken({ exp: now - 120, iat: now - 180, nbf: now - 180 }),
      clerkToken({ sid: undefined }),
      clerkToken({ sts: 'pending' }),
      'not-a-token',
    ]) {
      const c = t.client();
      expect(await exchange(c, token)).toMatchObject({ status: 401, body: { code: 'unauthenticated' } });
      expect(c.session).toBe('');
    }
  });

  it('takes an unverified account from whoever signed up with the address before handing it over', async () => {
    const t = clerkSetup({ user_eve: { email: 'eve@example.com', first: 'Eve' } });
    const ada = await account(t.plain);
    const link = (await ada.c.post('/api/workspace/invite-link')).body;
    const join = String(link.link || link.url || '').split('#join/')[1];
    // Before Clerk, someone with the join link signed up as eve@ with a password and never proved the address.
    const squatter = t.plain.client();
    const s = await squatter.post('/api/auth/signup', { name: 'Not Eve', email: 'eve@example.com', password: PW, join });
    expect(s.status).toBe(201);
    expect(s.body.user.verified).toBe(false);

    // Eve signs in through Clerk, which verified the address: the account is hers alone.
    const eve = t.client();
    const r = await exchange(eve, clerkToken({ sub: 'user_eve' }));
    expect(r.status).toBe(200);
    expect(r.body.user).toMatchObject({ id: s.body.user.id, verified: true });
    expect((await squatter.get('/api/bootstrap')).status).toBe(401);
    expect((await t.plain.client().post('/api/auth/login', { email: 'eve@example.com', password: PW })).status).toBe(401);
    expect((await eve.get('/api/bootstrap')).status).toBe(200);
  });

  it('won’t link an account already linked to another Clerk user', async () => {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com' }, user_imp: { email: 'ada@example.com' } });
    await account(t.plain);
    expect((await exchange(t.client(), clerkToken())).status).toBe(200);
    expect(await exchange(t.client(), clerkToken({ sub: 'user_imp' }))).toMatchObject({ status: 409, body: { code: 'clerk_conflict' } });
  });

  it('is off without Clerk keys, and password sign-in is unchanged', async () => {
    const t = setup();
    await account(t);
    expect(await exchange(t.client(), clerkToken())).toMatchObject({ status: 404, body: { code: 'clerk_off' } });
    expect((await t.client().post('/api/auth/login', { email: 'ada@example.com', password: PW })).status).toBe(200);
  });

  it('tells the app to use Clerk, with its publishable key, only when Clerk is on', async () => {
    const on = clerkSetup({ user_ada: { email: 'ada@example.com' } });
    expect((await on.client().get('/api/auth/session')).body.clerk).toEqual({ publishableKey: CLERK_ENV.CLERK_PUBLISHABLE_KEY });
    const ada = on.client();
    await exchange(ada, clerkToken());
    const signedIn = (await ada.get('/api/auth/session')).body;
    expect(signedIn.user.email).toBe('ada@example.com');
    expect(signedIn.clerk).toEqual({ publishableKey: CLERK_ENV.CLERK_PUBLISHABLE_KEY });
    const off = setup();
    expect((await off.client().get('/api/auth/session')).body.clerk).toBeNull();
  });

  it('lets the page load Clerk only when Clerk is on (CSP)', async () => {
    const policy = async t =>
      Object.fromEntries(
        (await t.client().get('/api/auth/session')).headers
          .get('content-security-policy')
          .split(';')
          .map(d => d.trim().split(/\s+/))
          .map(([k, ...v]) => [k, v]),
      );
    const on = await policy(clerkSetup({}));
    expect(on['script-src']).toEqual(["'self'", 'https://clerk.app.test', 'https://challenges.cloudflare.com', 'https://*.protect.clerk.com']);
    expect(on['connect-src']).toEqual(expect.arrayContaining(['https://clerk.app.test', 'https://*.protect.clerk.com', 'https://*.protect.clerk.com:*']));
    expect(on['img-src']).toContain('https://img.clerk.com');
    expect(on['frame-src']).toEqual(['https://challenges.cloudflare.com', 'https://*.protect.clerk.com']);
    expect(on['worker-src']).toEqual(["'self'", 'blob:']);
    expect(on['frame-ancestors']).toEqual(["'none'"]);

    const off = await policy(setup());
    expect(off['script-src']).toEqual(["'self'"]);
    expect(off['connect-src']).not.toContain('https://clerk.app.test');
    expect(off['script-src']).not.toContain('https://*.protect.clerk.com');
    expect(off['img-src']).not.toContain('https://img.clerk.com');
    expect(off['frame-src']).toBeUndefined();
    expect(off['worker-src']).toBeUndefined();
  });

  it('won’t start with only one of the two Clerk keys', () => {
    expect(() => loadConfig({ NODE_ENV: 'test', CLERK_SECRET_KEY: 'sk_test_x' })).toThrow(/CLERK_PUBLISHABLE_KEY/);
    expect(() => loadConfig({ NODE_ENV: 'test', CLERK_PUBLISHABLE_KEY: 'pk_test_x' })).toThrow(/CLERK_SECRET_KEY/);
    // A publishable key that names no Frontend API (it couldn't be put in the CSP either).
    expect(() => loadConfig({ NODE_ENV: 'test', CLERK_SECRET_KEY: 'sk_test_x', CLERK_PUBLISHABLE_KEY: 'pk_test_local' })).toThrow(/CLERK_PUBLISHABLE_KEY/);
    const injected = 'pk_test_' + Buffer.from("evil.test; script-src * 'unsafe-inline'$").toString('base64');
    expect(() => loadConfig({ NODE_ENV: 'test', CLERK_SECRET_KEY: 'sk_test_x', CLERK_PUBLISHABLE_KEY: injected })).toThrow(/CLERK_PUBLISHABLE_KEY/);
    expect(loadConfig({ NODE_ENV: 'test', ...CLERK_ENV, APP_URL: 'https://tracker.example/' }).clerk.authorizedParties).toEqual(['https://tracker.example']);
  });

  it('won’t start Clerk in production or staging without the webhook signing secret', () => {
    const { CLERK_WEBHOOK_SIGNING_SECRET: secret, ...noWebhook } = CLERK_ENV;
    for (const NODE_ENV of ['production', 'staging']) {
      expect(() => loadConfig({ NODE_ENV, ...noWebhook }), NODE_ENV).toThrow(/CLERK_WEBHOOK_SIGNING_SECRET/);
      expect(() => loadConfig({ NODE_ENV, ...noWebhook, CLERK_WEBHOOK_SIGNING_SECRET: '  ' }), NODE_ENV).toThrow(/CLERK_WEBHOOK_SIGNING_SECRET/);
      expect(() => loadConfig({ NODE_ENV, ...noWebhook, CLERK_WEBHOOK_SIGNING_SECRET: 'not-a-secret' }), NODE_ENV).toThrow(/CLERK_WEBHOOK_SIGNING_SECRET/);
      expect(loadConfig({ NODE_ENV, ...CLERK_ENV }).clerk.webhookSecret).toBe(secret);
      // Without Clerk nothing changes.
      expect(loadConfig({ NODE_ENV }).clerk).toBeNull();
    }
    // Local development and tests may run Clerk without a webhook.
    for (const NODE_ENV of ['development', 'test']) expect(loadConfig({ NODE_ENV, ...noWebhook }).clerk.webhookSecret).toBe('');
  });
});

/* A webhook as Clerk sends it (Svix / Standard Webhooks signature over id, timestamp and body). */
function webhook(t, event, { secret = CLERK_ENV.CLERK_WEBHOOK_SIGNING_SECRET, at = Math.floor(Date.now() / 1000) } = {}) {
  const id = 'msg_' + crypto.randomUUID();
  const body = JSON.stringify({ object: 'event', ...event });
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const sig = crypto.createHmac('sha256', key).update(`${id}.${at}.${body}`).digest('base64');
  return t.app.request('/api/auth/clerk/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'svix-id': id, 'svix-timestamp': String(at), 'svix-signature': `v1,${sig}` },
    body,
  });
}

describe('Clerk webhooks', () => {
  it('ending a Clerk session ends the app session opened from it, and only that one', async () => {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com' } });
    await account(t.plain);
    const a = t.client();
    const b = t.client();
    await exchange(a, clerkToken({ sid: 'sess_a' }));
    await exchange(b, clerkToken({ sid: 'sess_b' }));
    const closed = [];
    const realDisconnect = t.engine.disconnectSession;
    t.engine.disconnectSession = id => (closed.push(id), realDisconnect(id));

    expect((await webhook(t, { type: 'session.revoked', data: { id: 'sess_a', user_id: 'user_ada' } })).status).toBe(200);
    expect((await a.get('/api/bootstrap')).status).toBe(401);
    expect((await b.get('/api/bootstrap')).status).toBe(200);
    expect(closed).toHaveLength(1);
  });

  it('a deleted Clerk account is signed out everywhere and loses its API keys', async () => {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com' } });
    const ada = await account(t.plain);
    const token = await apiKey(ada.c);
    const c = t.client();
    await exchange(c, clerkToken());
    expect((await keyClient(t.app, token).get('/me')).status).toBe(200);

    expect((await webhook(t, { type: 'user.deleted', data: { id: 'user_ada', deleted: true } })).status).toBe(200);
    expect((await c.get('/api/bootstrap')).status).toBe(401);
    expect((await ada.c.get('/api/bootstrap')).status).toBe(401);
    expect((await keyClient(t.app, token).get('/me')).status).toBe(401);
  });

  it('refuses unsigned, wrongly signed and stale webhooks, which change nothing', async () => {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com' } });
    await account(t.plain);
    const c = t.client();
    await exchange(c, clerkToken());
    const ev = { type: 'session.ended', data: { id: 'sess_1' } };
    expect((await webhook(t, ev, { secret: 'whsec_' + Buffer.from('someone else’s signing key......').toString('base64') })).status).toBe(400);
    expect((await webhook(t, ev, { at: Math.floor(Date.now() / 1000) - 3600 })).status).toBe(400);
    const unsigned = await t.app.request('/api/auth/clerk/webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(ev),
    });
    expect(unsigned.status).toBe(400);
    expect((await c.get('/api/bootstrap')).status).toBe(200);
  });
});

/* Every endpoint of the app's own passwords, two-factor, email and sessions, with a body it accepts. */
const CREDENTIAL_ENDPOINTS = [
  ['post', '/api/auth/signup', { name: 'Sam', email: 'sam@example.com', password: PW }],
  ['post', '/api/auth/login', { email: 'ada@example.com', password: PW }],
  ['post', '/api/auth/2fa/verify', { code: '123456' }],
  ['post', '/api/auth/forgot', { email: 'ada@example.com' }],
  ['post', '/api/auth/reset', { token: 'x', password: PW }],
  ['post', '/api/auth/verify', { token: 'x' }],
  ['post', '/api/auth/verify/resend', {}],
  ['post', '/api/auth/password', { current: PW, password: PW + '!' }],
  ['post', '/api/auth/email', { email: 'ada.new@example.com', password: PW }],
  ['post', '/api/auth/email/confirm', { token: 'x' }],
  ['post', '/api/auth/2fa/setup', { password: PW }],
  ['post', '/api/auth/2fa/enable', { code: '123456' }],
  ['post', '/api/auth/2fa/disable', { password: PW }],
  ['del', '/api/auth/sessions/some-session'],
  ['post', '/api/auth/sessions/revoke-others', {}],
];
const call = (c, [method, url, body]) => (method === 'del' ? c.del(url) : c.post(url, body));

describe('Clerk mode', () => {
  it('turns the app’s own password, two-factor, email and session endpoints off (410), keeping session and sign-out', async () => {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com' } });
    await account(t.plain);
    const c = t.client();
    expect((await exchange(c, clerkToken())).status).toBe(200);
    for (const ep of CREDENTIAL_ENDPOINTS) {
      expect(await call(c, ep), ep[1]).toMatchObject({ status: 410, body: { code: 'clerk_mode' } });
      expect(await call(t.client(), ep), ep[1]).toMatchObject({ status: 410, body: { code: 'clerk_mode' } });
    }
    expect((await c.get('/api/auth/session')).body.user.email).toBe('ada@example.com');
    expect((await c.get('/api/auth/sessions')).status).toBe(200);
    expect((await c.post('/api/auth/logout')).status).toBe(200);
    expect((await c.get('/api/bootstrap')).status).toBe(401);
  });

  it('leaves them on without Clerk', async () => {
    const t = setup();
    const ada = await account(t);
    for (const ep of CREDENTIAL_ENDPOINTS) {
      expect((await call(ada.c, ep)).status, ep[1]).not.toBe(410);
      expect((await call(t.client(), ep)).status, ep[1]).not.toBe(410);
    }
  });

  /* A Clerk-linked Owner (ada) and Member (joe), signed in with Clerk. */
  async function clerkWorkspace() {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com', first: 'Ada' }, user_joe: { email: 'joe@example.com' } });
    const ada = t.client();
    expect((await exchange(ada, clerkToken())).body.user.role).toBe('Owner');
    const link = (await ada.post('/api/workspace/invite-link')).body;
    const join = String(link.link || link.url || '').split('#join/')[1];
    const joe = t.client();
    const j = await exchange(joe, clerkToken({ sub: 'user_joe', sid: 'sess_joe' }), { join });
    expect(j.body.user.role).toBe('Member');
    return { t, ada, joe, joeId: j.body.user.id };
  }
  const fresh = (claims = {}) => ({ 'clerk-token': clerkToken({ fva: [2, -1], ...claims }) });
  const KEY = { name: 'Laptop', scope: 'read', expiresInDays: null };
  const reverify = { status: 403, body: { code: 'reverify' } };

  it('makes API keys only with a recent Clerk verification of the same person', async () => {
    const { ada } = await clerkWorkspace();
    expect(await ada.post('/api/keys', KEY)).toMatchObject(reverify);
    // A password is no stand-in.
    expect(await ada.post('/api/keys', { ...KEY, password: PW })).toMatchObject(reverify);
    // First factor verified too long ago, never, or the token doesn't say.
    expect(await ada.post('/api/keys', KEY, fresh({ fva: [11, -1] }))).toMatchObject(reverify);
    expect(await ada.post('/api/keys', KEY, fresh({ fva: [-1, 0] }))).toMatchObject(reverify);
    expect(await ada.post('/api/keys', KEY, fresh({ fva: undefined }))).toMatchObject(reverify);
    // Someone else's fresh Clerk token, or one Clerk didn't sign.
    expect(await ada.post('/api/keys', KEY, fresh({ sub: 'user_joe', sid: 'sess_joe' }))).toMatchObject(reverify);
    expect(await ada.post('/api/keys', KEY, { 'clerk-token': clerkToken({ fva: [2, -1] }, other) })).toMatchObject(reverify);
    expect((await ada.get('/api/keys')).body).toHaveLength(0);

    const ok = await ada.post('/api/keys', KEY, fresh({ fva: [10, 3] }));
    expect(ok.status).toBe(201);
    expect(ok.body.token).toMatch(/\S/);
  });

  it('asks the same of bot keys, the Owner’s two-factor reset and deleting an account', async () => {
    const { ada, joe, joeId } = await clerkWorkspace();
    const b = await ada.post('/api/bots', { name: 'Release Bot', role: 'Member', projects: [] });
    expect(b.status).toBe(201);
    expect(await ada.post(`/api/bots/${b.body.id}/keys`, KEY)).toMatchObject(reverify);
    expect((await ada.post(`/api/bots/${b.body.id}/keys`, KEY, fresh())).status).toBe(201);

    expect(await ada.post(`/api/members/${joeId}/reset-2fa`, {})).toMatchObject(reverify);
    // Past the check: joe has no app two-factor to reset.
    expect((await ada.post(`/api/members/${joeId}/reset-2fa`, {}, fresh())).status).toBe(400);

    // Ada's fresh token doesn't confirm joe.
    expect(await joe.post('/api/auth/account/delete', {}, fresh())).toMatchObject(reverify);
    expect(await joe.post('/api/auth/account/delete', {})).toMatchObject(reverify);
    expect((await joe.get('/api/bootstrap')).status).toBe(200);
    expect((await joe.post('/api/auth/account/delete', {}, fresh({ sub: 'user_joe', sid: 'sess_joe' }))).status).toBe(200);
    expect((await joe.get('/api/bootstrap')).status).toBe(401);
  });

  it('still takes the password for them without Clerk', async () => {
    const t = setup();
    const ada = await account(t);
    expect(await ada.c.post('/api/keys', KEY)).toMatchObject({ status: 400, body: { field: 'password' } });
    expect((await ada.c.post('/api/keys', KEY, fresh())).status).toBe(400);
    expect((await ada.c.post('/api/keys', { ...KEY, password: PW })).status).toBe(201);
  });
});
