/* /api/webhooks: outgoing webhooks (Settings → API → Webhooks). Owners and Admins only, with a
   signed-in session. A webhook goes on sending after the session that made it ends, as a key goes on
   working, so making one needs the current password too, and an API key can't make one: /api/v1 only
   lists and removes them. */
import { Hono } from 'hono';
import { z } from 'zod';
import { GONE, currentAuthSamePassword, requireAuth } from '../auth.js';
import { isAdminRole } from '../../src/core/access.js';
import { canSee } from '../sync/rules.js';
import { parseBody } from '../lib/http.js';
import { MAX_WEBHOOKS, WEBHOOK_EVENTS } from '../lib/webhooks.js';
import { badUrl } from '../lib/webhook-request.js';
import { confirmIdentity, currentPassword } from './auth.js';

const HOUR = 3_600_000;
const ADMINS = { error: 'Only owners and admins can manage webhooks.', code: 'forbidden' };

export function webhookRoutes({ limit }) {
  const r = new Hono();
  r.use('*', async (c, next) => {
    if (/^Bearer\s/i.test(c.req.header('authorization') || ''))
      return c.json({ error: 'API keys can’t manage webhooks here. Use Settings → API → Webhooks.', code: 'forbidden' }, 403);
    return next();
  });
  r.use('*', requireAuth());
  r.use('*', async (c, next) => (isAdminRole(c.var.auth.member) ? next() : c.json(ADMINS, 403)));
  const gone = c => c.json({ error: 'That webhook no longer exists.', code: 'not_found' }, 404);
  r.use('/:id/*', async (c, next) => (c.var.webhooks.mayManage(c.req.param('id'), c.var.auth.member) ? next() : gone(c)));
  const perAdmin = { keyOf: c => c.var.auth.member.id, message: 'That’s a lot of webhook requests. Try again in an hour.' };

  r.get('/', c => c.json(c.var.webhooks.list(c.var.auth.member)));

  r.post('/', limit('webhook', 20, HOUR, perAdmin), async c => {
    const b = await parseBody(
      c,
      z.object({
        name: z.string().trim().max(60, 'Keep the name under 60 characters').default(''),
        url: z.string().trim().min(1, 'Enter the address to send to').max(2000),
        events: z
          .array(z.enum(WEBHOOK_EVENTS))
          .min(1, 'Choose at least one event')
          .transform(v => WEBHOOK_EVENTS.filter(e => v.includes(e))),
        project: z.string().max(64).nullable().default(null),
        password: currentPassword(c),
      }),
    );
    if (b.error) return b.error;
    const { db, repo, webhooks, config } = c.var;
    const { password, ...input } = b.data;
    const bad = badUrl(input.url, { allowPrivate: config.webhooksAllowPrivate });
    if (bad) return c.json({ error: bad, field: 'url' }, 400);
    const wrong = await confirmIdentity(c, limit, password);
    if (wrong) return wrong;
    // Who is asking, as they are now: the password check took a moment (see routes/keys.js).
    const out = db.tx(() => {
      const a = currentAuthSamePassword(db, c.var.auth);
      if (!a) return { status: 401, body: GONE };
      if (!isAdminRole(a.member)) return { status: 403, body: ADMINS };
      if (input.project && !canSee(repo.get('projects', input.project), a.member))
        return { status: 400, body: { error: 'That project no longer exists.', field: 'project' } };
      if (db.get('SELECT COUNT(*) n FROM webhooks').n >= MAX_WEBHOOKS)
        return { status: 400, body: { error: `A workspace can have up to ${MAX_WEBHOOKS} webhooks. Remove one first.` } };
      return { status: 201, body: webhooks.create({ ...input, createdBy: a.member.id }) };
    });
    return c.json(out.body, /** @type {any} */ (out.status));
  });

  r.patch('/:id', async c => {
    const b = await parseBody(c, z.object({ active: z.boolean() }));
    if (b.error) return b.error;
    if (!c.var.webhooks.mayManage(c.req.param('id'), c.var.auth.member)) return gone(c);
    return c.json(c.var.webhooks.setActive(c.req.param('id'), b.data.active));
  });
  r.delete('/:id', c => {
    const { webhooks, auth } = c.var;
    if (!webhooks.mayManage(c.req.param('id'), auth.member)) return gone(c);
    webhooks.remove(c.req.param('id'));
    return c.json(webhooks.list(auth.member));
  });
  const sends = limit('webhook-send', 60, HOUR, perAdmin);
  r.post('/:id/ping', sends, c => c.json(c.var.webhooks.ping(c.req.param('id')), 202));
  r.get('/:id/deliveries', c => c.json(c.var.webhooks.deliveries(c.req.param('id'))));
  r.post('/:id/deliveries/:delivery/redeliver', sends, c => {
    const d = c.var.webhooks.redeliver(c.req.param('id'), c.req.param('delivery'));
    return d ? c.json(d, 202) : c.json({ error: 'That delivery is no longer kept.', code: 'not_found' }, 404);
  });
  return r;
}
