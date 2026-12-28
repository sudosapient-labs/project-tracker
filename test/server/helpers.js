/* Test harness: the real app on an in-memory database, plus a tiny cookie-keeping client. */
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../../server/config.js';
import { openDb } from '../../server/db.js';
import { createApp } from '../../server/app.js';
import { totpAt } from '../../server/lib/crypto.js';
import { createClerk } from '../../server/lib/clerk.js';

export function setup(env = {}, deps = {}) {
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-up-'));
  const config = loadConfig({ NODE_ENV: 'test', DISABLE_RATE_LIMIT: 'true', UPLOAD_DIR: uploadDir, APP_URL: 'http://app.test', ...env });
  // `db`: another app's database, to run two apps on one (with and without Clerk).
  const db = deps.db || openDb(':memory:');
  const quiet = { info() {}, error() {} };
  // `clerkUser`: stands in for Clerk's user lookup (the only call to Clerk; tokens are checked for real).
  const clerk = deps.clerkUser ? createClerk(config.clerk, { getUser: deps.clerkUser }) : undefined;
  const ctx = createApp({
    db,
    config,
    log: deps.log || quiet,
    pushSend: deps.pushSend || (async () => {}),
    ...(deps.webhookPost ? { webhookPost: deps.webhookPost } : {}),
    ...(clerk ? { clerk } : {}),
  });
  return {
    ...ctx,
    db,
    config,
    client: (opts = {}) => client(ctx.app, opts),
    lastLink: to => db.get('SELECT link FROM outbox WHERE to_addr = ? ORDER BY id DESC', to)?.link,
  };
}

/* Keeps every cookie the server sets (session and device), like a browser would. */
export function client(app, { ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Chrome/130.0', clientId } = {}) {
  const jar = new Map();
  const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  async function req(method, url, body, headers = {}) {
    const isForm = body instanceof FormData;
    const res = await app.request(url, {
      method,
      headers: {
        ...(isForm ? {} : { 'content-type': 'application/json' }),
        'x-requested-with': 'sudo-sapient',
        'user-agent': ua,
        ...(clientId ? { 'x-client-id': clientId } : {}),
        ...(jar.size ? { cookie: cookieHeader() } : {}),
        ...headers,
      },
      body: body == null ? undefined : isForm ? body : JSON.stringify(body),
    });
    for (const sc of res.headers.getSetCookie()) {
      const [pair] = sc.split(';');
      const [k, v = ''] = pair.split(/=(.*)/s);
      if (/Max-Age=0/i.test(sc) || !v) jar.delete(k);
      else jar.set(k, v);
    }
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : await res.text();
    return { status: res.status, body: data, headers: res.headers };
  }
  return {
    get: (u, h) => req('GET', u, null, h),
    post: (u, b = {}, h) => req('POST', u, b, h),
    put: (u, b = {}, h) => req('PUT', u, b, h),
    patch: (u, b = {}, h) => req('PATCH', u, b, h),
    del: (u, h) => req('DELETE', u, null, h),
    sync: ops => req('POST', '/api/sync', { ops }),
    get cookie() {
      return cookieHeader();
    },
    set cookie(v) {
      jar.clear();
      for (const pair of v.split('; ').filter(Boolean)) {
        const [k, val = ''] = pair.split(/=(.*)/s);
        jar.set(k, val);
      }
    },
    /* Just the session cookie's value ('' when signed out). */
    get session() {
      return jar.get('ss_sid') || '';
    },
  };
}

export const PW = 'correct-horse-9';
/* An authenticator code `steps` time steps from now. Each step's code is accepted once, and the
   server tolerates one step of clock drift, so tests use 0 and then 1. */
export const code = (secret, steps = 0) => totpAt(secret, Date.now() + steps * 30_000);

/* Sign up and verify an account, returning its signed-in client. */
export async function account(t, { name = 'Ada Owner', email = 'ada@example.com', invite } = {}) {
  const c = t.client();
  const r = await c.post('/api/auth/signup', { name, email, password: PW, ...(invite ? { invite } : {}) });
  if (r.status !== 201) throw new Error(`signup failed: ${r.status} ${JSON.stringify(r.body)}`);
  if (!r.body.user.verified) {
    const token = r.body.devLink.split('#verify/')[1];
    const v = await c.post('/api/auth/verify', { token });
    if (v.status !== 200) throw new Error('verify failed');
  }
  return { c, user: r.body.user };
}

/* A personal API key for a signed-in client (Settings → API). */
export async function apiKey(c, { name = 'Test key', scope = 'write', expiresInDays = null } = {}) {
  const r = await c.post('/api/keys', { name, scope, expiresInDays, password: PW });
  if (r.status !== 201) throw new Error(`key failed: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.token;
}

/* A bot member (Settings → API → Bots) made by a signed-in Owner/Admin, and a key for it. */
export async function bot(c, { name = 'Release Bot', role = 'Member', projects = [], key = 'GitHub Actions', scope = 'write', actsForPeople = false } = {}) {
  const r = await c.post('/api/bots', { name, role, projects });
  if (r.status !== 201) throw new Error(`bot failed: ${r.status} ${JSON.stringify(r.body)}`);
  const k = await c.post(`/api/bots/${r.body.id}/keys`, { name: key, scope, expiresInDays: null, password: PW, ...(actsForPeople ? { actsForPeople } : {}) });
  if (k.status !== 201) throw new Error(`bot key failed: ${k.status} ${JSON.stringify(k.body)}`);
  return { id: r.body.id, token: k.body.token, keyId: k.body.key.id };
}

/* Calls /api/v1 with a bearer key, the way scripts do: no cookies, no CSRF header. */
export function keyClient(app, token, { client } = {}) {
  async function req(method, url, body, headers = {}) {
    const res = await app.request('/api/v1' + url, {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(client ? { 'x-sudo-client': client } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body),
    });
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : type.startsWith('text/') ? await res.text() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, body: data, headers: res.headers };
  }
  return {
    get: (u, h) => req('GET', u, undefined, h),
    post: (u, b = {}, h) => req('POST', u, b, h),
    patch: (u, b, h) => req('PATCH', u, b, h),
    put: (u, b = {}, h) => req('PUT', u, b, h),
    del: (u, h) => req('DELETE', u, undefined, h),
    /* Raw bytes as the body (an upload). */
    upload: (u, bytes, type = 'application/octet-stream') => req('POST', u, bytes, { 'content-type': type }),
  };
}
