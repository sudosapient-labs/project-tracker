// @ts-check
/* Personal API keys. A key is `ssk_` + 32 random bytes; only its SHA-256 is stored (like sessions:
   it's high-entropy, so a fast hash is enough), with a short prefix for the list in Settings → API.
   A key acts as the member it belongs to (a person, or a bot an admin made it for; see bots.js),
   with that member's current role and project access. `created_by` records who made it.

   A bot key an Owner made with `actsForPeople` may also act for a person: a request that names
   them in the Sudo-Acting-For header runs as them (actingFor below), so a bot shared by a team (the
   Slack bot) gets each person's own access on every request, never more. */
import { z } from 'zod';
import { newId, sha256, token } from '../lib/crypto.js';

export const KEY_PREFIX = 'ssk_';
export const MAX_KEYS = 25;
/* What a new key takes, and the budget personal and bot keys share. */
export const keyFields = {
  name: z.string().trim().min(1, 'Name the key, e.g. “Laptop CLI”').max(60, 'Keep the name under 60 characters'),
  scope: z.enum(['read', 'write']),
  expiresInDays: z.union([z.literal(30), z.literal(90), z.literal(365)]).nullable(),
};
export const keyLimit = limit =>
  limit('api-key', 20, HOUR, { keyOf: c => c.var.auth.member.id, message: 'You’ve created a lot of keys. Try again in an hour.' });
export const tooManyKeys = (db, uid) => db.get('SELECT COUNT(*) n FROM api_keys WHERE user_id = ?', uid).n >= MAX_KEYS;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const TOUCH_MS = 60_000;

/* The shape Settings → API renders; never the hash. */
const view = k => ({
  id: k.id,
  name: k.name,
  prefix: k.prefix,
  scope: k.scope,
  createdAt: k.created_at,
  lastUsedAt: k.last_used_at,
  expiresAt: k.expires_at,
  createdBy: k.created_by ?? null,
  actsForPeople: !!k.acts_for_people,
});

export const listKeys = (db, userId) => db.all('SELECT * FROM api_keys WHERE user_id = ? ORDER BY created_at DESC', userId).map(view);

/* Returns { key, token }: the token is shown once and can't be recovered. `createdBy` is the person
   making it: the owner of a personal key, or the Owner/Admin making a key for a bot. */
export function createKey(db, userId, { name, scope, expiresInDays, createdBy = userId, actsForPeople = false }, now = Date.now()) {
  const raw = KEY_PREFIX + token(32);
  const row = {
    id: newId('k'),
    user_id: userId,
    name,
    prefix: raw.slice(0, 12),
    token_hash: sha256(raw),
    scope,
    created_at: now,
    last_used_at: null,
    expires_at: expiresInDays ? now + expiresInDays * DAY : null,
    created_by: createdBy,
    acts_for_people: actsForPeople ? 1 : 0,
  };
  db.run(
    'INSERT INTO api_keys (id, user_id, name, prefix, token_hash, scope, created_at, expires_at, created_by, acts_for_people) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    row.id,
    row.user_id,
    row.name,
    row.prefix,
    row.token_hash,
    row.scope,
    row.created_at,
    row.expires_at,
    row.created_by,
    row.acts_for_people,
  );
  return { key: view(row), token: raw };
}

export const revokeKey = (db, userId, id) => db.run('DELETE FROM api_keys WHERE id = ? AND user_id = ?', id, userId).changes > 0;

/* Resolve a presented key to { key, user, member }, or { error } naming why it can't be used. */
export function readKey(db, raw, now = Date.now()) {
  if (!raw?.startsWith(KEY_PREFIX)) return { error: 'invalid_key' };
  const k = db.get('SELECT * FROM api_keys WHERE token_hash = ?', sha256(raw));
  if (!k) return { error: 'invalid_key' };
  if (k.expires_at && k.expires_at < now) return { error: 'expired_key' };
  const user = db.get('SELECT * FROM users WHERE id = ?', k.user_id);
  const mrow = user && db.get('SELECT data FROM members WHERE id = ?', user.id);
  if (!mrow) return { error: 'invalid_key' };
  if (!k.last_used_at || now - k.last_used_at > TOUCH_MS) db.run('UPDATE api_keys SET last_used_at = ? WHERE id = ?', now, k.id);
  return { key: k, user, member: JSON.parse(mrow.data) };
}

/* Sudo-Acting-For: a request from a bot key acting for the person it names (a member id). */
export const ACTING_FOR_HEADER = 'Sudo-Acting-For';

/* Whether `key` may act for the member `id`, as things are now: { user, member } for that person,
   or { error, message }. The key must be a bot's, made by an Owner with actsForPeople, and that
   Owner must still be an active Owner (a key outlives a demotion until revoked; acting for people
   doesn't). The person must be an active person, not a bot, and verified when the workspace
   requires it, as their own key would need. Checked when the request arrives and again inside the
   transaction of every write (auth.js currentAuth). */
export function actingFor(db, key, id, { requireVerification = false } = {}) {
  const refuse = message => ({ error: 'cannot_act_for', message });
  if (!key?.acts_for_people) return refuse('This key can’t act for people. An Owner can make one that can in Settings → API → Bots.');
  const memberOf = uid => {
    const r = uid && db.get('SELECT data FROM members WHERE id = ?', uid);
    return r ? JSON.parse(r.data) : null;
  };
  const botUser = db.get('SELECT * FROM users WHERE id = ?', key.user_id);
  const maker = memberOf(key.created_by);
  if (botUser?.kind !== 'bot' || !maker || maker.role !== 'Owner' || maker.status !== 'active' || maker.kind === 'bot')
    return refuse('This key can act for people only while the Owner who made it is still an Owner. Ask an Owner to make a new key.');
  const user = db.get('SELECT * FROM users WHERE id = ?', String(id || ''));
  const member = memberOf(user?.id);
  if (!user || !member || user.kind === 'bot' || member.kind === 'bot' || member.status !== 'active')
    return refuse('Sudo-Acting-For must name an active person in this workspace.');
  if (requireVerification && !user.email_verified_at) return { error: 'unverified', message: 'That person hasn’t verified their email yet.' };
  return { user, member };
}
