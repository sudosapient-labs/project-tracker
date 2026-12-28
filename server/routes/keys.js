/* /api/keys: the signed-in person's personal API keys (Settings → API). Managed with the session
   (and its CSRF header) only; a key can't create or list keys. Creating one needs the current
   password, so a signed-in browser alone can't mint a credential that outlives its session. */
import { Hono } from 'hono';
import { z } from 'zod';
import { GONE, currentAuthSamePassword, requireAuth } from '../auth.js';
import { parseBody } from '../lib/http.js';
import { confirmIdentity, currentPassword } from './auth.js';
import { MAX_KEYS, createKey, keyFields, keyLimit, listKeys, revokeKey, tooManyKeys } from '../api/keys.js';

export function keyRoutes({ limit }) {
  const r = new Hono();
  r.get('/', requireAuth(), c => c.json(listKeys(c.var.db, c.var.auth.member.id)));

  r.post('/', requireAuth(), keyLimit(limit), async c => {
    const b = await parseBody(c, z.object({ ...keyFields, password: currentPassword(c) }));
    if (b.error) return b.error;
    const { db } = c.var;
    const uid = c.var.auth.member.id;
    const wrong = await confirmIdentity(c, limit, b.data.password);
    if (wrong) return wrong;
    const { password, ...opts } = b.data;
    // Made in one transaction with a fresh look at the session and password: either may have
    // changed while the request was on its way (a stolen session, then the owner changed the
    // password), and the key must not outlive that.
    const out = db.tx(() => {
      if (!currentAuthSamePassword(db, c.var.auth)) return GONE;
      if (tooManyKeys(db, uid)) return 'full';
      return createKey(db, uid, opts);
    });
    if (out === GONE) return c.json(GONE, 401);
    if (out === 'full') return c.json({ error: `You can have up to ${MAX_KEYS} keys. Revoke one you no longer use first.` }, 400);
    return c.json(out, 201);
  });

  r.delete('/:id', requireAuth(), c => {
    const { db } = c.var;
    const uid = c.var.auth.member.id;
    if (!revokeKey(db, uid, c.req.param('id'))) return c.json({ error: 'That key no longer exists.' }, 404);
    return c.json(listKeys(db, uid));
  });
  return r;
}
