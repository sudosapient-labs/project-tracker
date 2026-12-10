import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PW, account, apiKey, keyClient, setup } from './helpers.js';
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
  return setup({ ...CLERK_ENV, ...env }, { clerkUser: getUser });
}
const exchange = (c, token, extra = {}) => c.post('/api/auth/clerk', { token, ...extra });

describe('signing in with Clerk', () => {
  it('links an existing account by the email Clerk verified, keeping its role and work', async () => {
    const users = { user_ada: { email: 'ADA@example.com', first: 'Ada', last: 'L' } };
    const t = clerkSetup(users);
    const ada = await account(t);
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

  it('refuses an address Clerk hasn’t verified, and opens no session', async () => {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com', verified: false } });
    await account(t);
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
    const ada = await account(t);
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
    await account(t);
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
    const ada = await account(t);
    const link = (await ada.c.post('/api/workspace/invite-link')).body;
    const join = String(link.link || link.url || '').split('#join/')[1];
    // Someone with the join link signs up as eve@ with a password and never proves the address.
    const squatter = t.client();
    const s = await squatter.post('/api/auth/signup', { name: 'Not Eve', email: 'eve@example.com', password: PW, join });
    expect(s.status).toBe(201);
    expect(s.body.user.verified).toBe(false);

    // Eve signs in through Clerk, which verified the address: the account is hers alone.
    const eve = t.client();
    const r = await exchange(eve, clerkToken({ sub: 'user_eve' }));
    expect(r.status).toBe(200);
    expect(r.body.user).toMatchObject({ id: s.body.user.id, verified: true });
    expect((await squatter.get('/api/bootstrap')).status).toBe(401);
    expect((await t.client().post('/api/auth/login', { email: 'eve@example.com', password: PW })).status).toBe(401);
    expect((await eve.get('/api/bootstrap')).status).toBe(200);
  });

  it('won’t link an account already linked to another Clerk user', async () => {
    const t = clerkSetup({ user_ada: { email: 'ada@example.com' }, user_imp: { email: 'ada@example.com' } });
    await account(t);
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
    const on = clerkSetup({});
    expect((await on.client().get('/api/auth/session')).body.clerk).toEqual({ publishableKey: CLERK_ENV.CLERK_PUBLISHABLE_KEY });
    const ada = await account(on);
    expect((await ada.c.get('/api/auth/session')).body.clerk).toEqual({ publishableKey: CLERK_ENV.CLERK_PUBLISHABLE_KEY });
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
    expect(on['script-src']).toEqual(["'self'", 'https://clerk.app.test', 'https://challenges.cloudflare.com']);
    expect(on['connect-src']).toContain('https://clerk.app.test');
    expect(on['img-src']).toContain('https://img.clerk.com');
    expect(on['frame-src']).toEqual(['https://challenges.cloudflare.com']);
    expect(on['worker-src']).toEqual(["'self'", 'blob:']);
    expect(on['frame-ancestors']).toEqual(["'none'"]);

    const off = await policy(setup());
    expect(off['script-src']).toEqual(["'self'"]);
    expect(off['connect-src']).not.toContain('https://clerk.app.test');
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
    await account(t);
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
    const ada = await account(t);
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
    await account(t);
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
