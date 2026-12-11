// @ts-check
/* Sessions and request authentication. A session is an opaque random token in an httpOnly cookie;
   only its SHA-256 is stored, so a database leak doesn't hand out live sessions. */
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { newId, sha256, token } from './lib/crypto.js';
import { clockOf } from './lib/clock.js';
import { actingFor } from './api/keys.js';

export const COOKIE = 'ss_sid';
export const DEVICE_COOKIE = 'ss_dev';
const DAY = 86_400_000;
const DEVICE_MS = 365 * DAY;
const REMEMBER_MS = 30 * DAY;
const SESSION_MS = DAY;
const TOUCH_MS = 60_000;

export function createSession(c, db, userId, { remember = true, pending2fa = false, clerkSessionId = null } = {}) {
  const raw = token();
  const now = Date.now();
  const ttl = remember ? REMEMBER_MS : SESSION_MS;
  const id = newId('se');
  db.run(
    'INSERT INTO sessions (id, token_hash, user_id, user_agent, ip, pending_2fa, created_at, last_seen_at, expires_at, clerk_session_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id,
    sha256(raw),
    userId,
    (c.req.header('user-agent') || '').slice(0, 400),
    c.get('ip') || '',
    pending2fa ? 1 : 0,
    now,
    now,
    now + ttl,
    clerkSessionId,
  );
  c.set('sessionToken', raw);
  setCookie(c, COOKIE, raw, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: c.get('config').secureCookies,
    path: '/',
    ...(remember ? { maxAge: ttl / 1000 } : {}),
  });
  return id;
}

/* Device cookies (OWASP "device cookie" lockout): a random token per browser that has signed in to
   an account, stored hashed. Sign-ins carrying one skip the per-email lockout. Signing out keeps it;
   changing or resetting the password forgets every device of the account. */
export function readDevice(c, db, userId) {
  const raw = getCookie(c, DEVICE_COOKIE);
  if (!raw || !userId) return null;
  const d = db.get('SELECT * FROM devices WHERE token_hash = ?', sha256(raw));
  return d && d.user_id === userId && d.expires_at > Date.now() ? { ...d, raw } : null;
}
export function rememberDevice(c, db, userId) {
  const now = Date.now();
  const cur = readDevice(c, db, userId);
  const raw = cur?.raw || token();
  if (cur) db.run('UPDATE devices SET last_used_at = ?, expires_at = ? WHERE token_hash = ?', now, now + DEVICE_MS, cur.token_hash);
  else
    db.run(
      'INSERT INTO devices (token_hash, user_id, created_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)',
      sha256(raw),
      userId,
      now,
      now,
      now + DEVICE_MS,
    );
  setCookie(c, DEVICE_COOKIE, raw, { httpOnly: true, sameSite: 'Lax', secure: c.get('config').secureCookies, path: '/api/auth', maxAge: DEVICE_MS / 1000 });
}
export const forgetDevices = (db, userId) => db.run('DELETE FROM devices WHERE user_id = ?', userId);

export function clearSessionCookie(c) {
  c.set('sessionToken', '');
  deleteCookie(c, COOKIE, { path: '/', secure: c.get('config').secureCookies });
}

/* Resolve the cookie to { session, user, member }. Never throws; returns null when signed out. */
export function readSession(c, db) {
  // A session issued earlier in this same request takes precedence over the incoming cookie.
  const issued = c.get('sessionToken');
  const raw = issued ?? getCookie(c, COOKIE);
  if (!raw) return null;
  const s = db.get('SELECT * FROM sessions WHERE token_hash = ?', sha256(raw));
  if (!s) return null;
  const now = Date.now();
  if (s.expires_at < now) {
    db.run('DELETE FROM sessions WHERE id = ?', s.id);
    return null;
  }
  const user = db.get('SELECT * FROM users WHERE id = ?', s.user_id);
  const mrow = user && db.get('SELECT data FROM members WHERE id = ?', user.id);
  if (!user || !mrow) return null;
  // Bots never have sessions (nothing can create one); refuse one anyway rather than trust that.
  if (user.kind === 'bot') return null;
  if (now - s.last_seen_at > TOUCH_MS) db.run('UPDATE sessions SET last_seen_at = ? WHERE id = ?', now, s.id);
  return { session: s, user, member: JSON.parse(mrow.data) };
}

/* The credential behind `auth` (its session or API key), its user and member record, as they are
   now; null once any of them is gone (signed out, revoked, expired, password reset, removed).
   Writes call this inside their transaction, after the request's body has arrived and any password
   check has run, so a request can't finish with access that was taken away while it was on its
   way. The member is the fresh one, so the write is checked against the person's current role.
   Server-internal calls pass only { member }; then only the member record is re-read. */
export function currentAuth(db, auth, now = Date.now()) {
  let cred = {};
  if (auth?.session) {
    const s = db.get('SELECT * FROM sessions WHERE id = ?', auth.session.id);
    if (!s || s.token_hash !== auth.session.token_hash || s.expires_at < now || s.pending_2fa > auth.session.pending_2fa) return null;
    cred = { session: s };
  } else if (auth?.key) {
    const k = db.get('SELECT * FROM api_keys WHERE id = ?', auth.key.id);
    if (!k || k.token_hash !== auth.key.token_hash || (k.expires_at && k.expires_at < now)) return null;
    cred = { key: k };
  }
  const id = auth?.user?.id ?? auth?.member?.id;
  if (!id) return null;
  const user = db.get('SELECT * FROM users WHERE id = ?', id);
  const mrow = db.get('SELECT data FROM members WHERE id = ?', id);
  if (!mrow || (auth.user && !user) || (auth.session && user.kind === 'bot')) return null;
  // A bot key acting for a person: still allowed to, as things are now (api/keys.js actingFor).
  if (auth.actor) {
    const as = actingFor(db, cred.key, id);
    if (as.error) return null;
    return { ...cred, user: as.user, member: as.member, actor: auth.actor };
  }
  return { ...cred, ...(user ? { user } : {}), member: JSON.parse(mrow.data) };
}
/* currentAuth, also requiring the password to be the one checked earlier in the request (for
   actions that need the current password, like making an API key). */
export const currentAuthSamePassword = (db, auth) => {
  const a = currentAuth(db, auth);
  return a && a.user?.password_hash === auth.user?.password_hash ? a : null;
};
export const GONE = { error: 'Your session ended while this was being saved. Sign in again to continue.', code: 'unauthenticated' };

/* Middleware: populate c.var.auth. `level` decides what a request needs:
   'session' any signed-in session (even mid-2FA), 'account' 2FA complete, 'member' also email verified.
   A request without a valid session is refused before its body is read (nobody unauthenticated
   gets a body buffered). Otherwise the body is read and the session checked again once the whole
   request has arrived, not only before a slow body (writes re-check it in their transaction too,
   see currentAuth). `stream: true` leaves the body unread for routes that stream it (uploads),
   which re-check in their transaction. */
export const requireAuth =
  (level = 'member', { stream = false } = {}) =>
  async (c, next) => {
    const unauthenticated = () => c.json({ error: 'Sign in to continue.', code: 'unauthenticated' }, 401);
    let a = readSession(c, c.get('db'));
    if (!a) return unauthenticated();
    if (!stream && c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      await c.req.arrayBuffer();
      a = readSession(c, c.get('db'));
      if (!a) return unauthenticated();
    }
    if (level !== 'session' && a.session.pending_2fa) return c.json({ error: 'Enter your two-factor code to continue.', code: 'two_factor' }, 401);
    if (level === 'member' && c.get('config').requireVerification && !a.user.email_verified_at)
      return c.json({ error: 'Verify your email to continue.', code: 'unverified' }, 403);
    c.set('auth', a);
    return next();
  };

/* Mutating requests must carry a custom header. Browsers can't add one cross-site without a CORS
   preflight (which this API never approves), so together with SameSite cookies this blocks CSRF. */
export const csrfGuard = async (c, next) => {
  const m = c.req.method;
  if (m !== 'GET' && m !== 'HEAD' && c.req.header('x-requested-with') !== 'sudo-sapient') return c.json({ error: 'Missing request header.' }, 403);
  return next();
};

export function describeAgent(ua = '') {
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'Mac'
          : /Windows/.test(ua)
            ? 'Windows'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'Unknown device';
  const br = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Browser';
  return `${os} · ${br}`;
}

/* How long ago a session was used; past a week, the day on `tz`'s calendar. */
export function relTime(ts, now = Date.now(), tz = 'UTC') {
  const m = Math.round((now - ts) / 60000);
  if (m < 5) return 'Active now';
  if (m < 60) return `${m} minutes ago`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? '1 hour ago' : `${h} hours ago`;
  const d = Math.round(h / 24);
  if (d < 7) return d === 1 ? 'Yesterday' : `${d} days ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: tz });
}

/* Sessions in the shape the settings page renders, dated on the person's clock. */
export function listSessions({ db, repo }, userId, currentId) {
  const { tz } = clockOf(repo, userId);
  return db.all('SELECT * FROM sessions WHERE user_id = ? AND expires_at > ? AND pending_2fa = 0 ORDER BY last_seen_at DESC', userId, Date.now()).map(s => ({
    id: s.id,
    dev: describeAgent(s.user_agent),
    loc: s.ip || 'Unknown location',
    at: s.id === currentId ? 'Active now' : relTime(s.last_seen_at, Date.now(), tz),
    cur: s.id === currentId,
  }));
}
