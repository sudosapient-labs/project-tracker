/* /api/bots: bot members and their keys (Settings → API → Bots). Owners and Admins only, with a
   signed-in session and its CSRF header, like personal keys; making a key also needs the admin's
   current password. API keys can never manage bots, even alongside a session.

   A bot is workspace-wide by default: a Member, so it reaches every project open to the workspace
   and can create projects, with no list of projects to keep. Settings adds one in a single step
   (`POST /` with `key`): the bot and its first key in one transaction, so a wrong password never
   leaves a bot behind without a key. `role: 'Guest'` and `projects` stay for an API client that
   explicitly wants a restricted bot; Settings never offers them. */
import { Hono } from 'hono';
import { z } from 'zod';
import { GONE, currentAuthSamePassword, requireAuth } from '../auth.js';
import { isAdminRole } from '../../src/core/access.js';
import { parseBody } from '../lib/http.js';
import { confirmIdentity, currentPassword } from './auth.js';
import { MAX_KEYS, createKey, revokeKey } from '../api/keys.js';
import { BOT_ROLES, MAX_BOTS, createBot, getBot, listBots, updateBot } from '../api/bots.js';

const HOUR = 3_600_000;
const KEYS_MESSAGE = 'You’ve created a lot of keys. Try again in an hour.';
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const name = z.string().trim().min(1, 'Name the bot, e.g. “Slack bot”').max(80, 'Keep the name under 80 characters');
const role = z.enum(BOT_ROLES, { error: 'A bot can be a Member or a Guest.' });
const projects = z.array(id).max(1000);
const keyName = z.string().trim().min(1, 'Name the key, e.g. “GitHub Actions”').max(60, 'Keep the name under 60 characters');
const keyFields = {
  name: keyName,
  scope: z.enum(['read', 'write']),
  expiresInDays: z.union([z.literal(30), z.literal(90), z.literal(365)]).nullable(),
  // Lets the key act for people (keys.js actingFor): Owners only.
  actsForPeople: z.boolean().default(false),
};
/* Why a key wasn't made, as the response says it. */
const REFUSED = {
  forbidden: [403, { error: 'Only owners and admins can manage bots.', code: 'forbidden' }],
  owners: [403, { error: 'Only Owners can make a key that acts for people.', code: 'forbidden', field: 'actsForPeople' }],
  gone: [404, { error: 'That bot no longer exists.', code: 'not_found' }],
  full: [400, { error: `A bot can have up to ${MAX_KEYS} keys. Revoke one it no longer uses first.` }],
  bots: [400, { error: `A workspace can have up to ${MAX_BOTS} bots. Remove one you no longer use first.` }],
};
class Refused extends Error {
  constructor(why) {
    super(why);
    this.why = why;
  }
}

export function botRoutes({ limit }) {
  const r = new Hono();

  r.use('*', async (c, next) => {
    if (/^Bearer\s/i.test(c.req.header('authorization') || ''))
      return c.json({ error: 'API keys can’t manage bots. Use Settings → API → Bots.', code: 'forbidden' }, 403);
    return next();
  });
  r.use('*', requireAuth());
  r.use('*', async (c, next) => {
    if (!isAdminRole(c.var.auth.member)) return c.json({ error: 'Only owners and admins can manage bots.', code: 'forbidden' }, 403);
    return next();
  });
  /* The bot named in the path, or a 404 response. */
  const bot = c => {
    const m = c.var.repo.get('members', c.req.param('id'));
    return m?.kind === 'bot' ? m : null;
  };
  const gone = c => c.json({ error: 'That bot no longer exists.', code: 'not_found' }, 404);
  const unknownProject = (repo, ids) => ids.find(p => !repo.get('projects', p));

  r.get('/', c => c.json(listBots(c.var.db, c.var.repo)));

  const KEYS_PER_HOUR = 20;
  const keyLimit = limit('api-key', KEYS_PER_HOUR, HOUR, { keyOf: c => c.var.auth.member.id, message: KEYS_MESSAGE });
  /* The same budget as keyLimit, spent only when a request makes a key: adding a bot without one
     (the API's shape) doesn't use it. Null when there's budget left, else the 429. */
  const keyBudget = c => {
    const key = `api-key:${c.var.auth.member.id}`;
    if (limit.hit(key, KEYS_PER_HOUR, HOUR)) return null;
    c.header('Retry-After', String(limit.blocked(key, KEYS_PER_HOUR)));
    return c.json({ error: KEYS_MESSAGE }, 429);
  };
  /* Make a key for bot `botId`, inside a transaction: the admin's session, password and role, and
     the bot, re-checked as they are now (see routes/keys.js). Throws Refused when it can't. */
  const mintKey = (c, botId, opts) => {
    const { db, repo } = c.var;
    const a = currentAuthSamePassword(db, c.var.auth);
    if (!a) throw new Refused('session');
    if (!isAdminRole(a.member)) throw new Refused('forbidden');
    if (opts.actsForPeople && a.member.role !== 'Owner') throw new Refused('owners');
    if (repo.get('members', botId)?.kind !== 'bot') throw new Refused('gone');
    if (db.get('SELECT COUNT(*) n FROM api_keys WHERE user_id = ?', botId).n >= MAX_KEYS) throw new Refused('full');
    return createKey(db, botId, { ...opts, createdBy: a.member.id });
  };
  /* Run `fn` in a transaction; a Refused rolls it back and becomes its response. */
  const keyTx = (c, fn) => {
    try {
      return { out: c.var.db.tx(fn) };
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      if (e.why === 'session') return { res: c.json(GONE, 401) };
      const [status, body] = REFUSED[e.why];
      return { res: c.json(body, /** @type {400 | 403 | 404} */ (status)) };
    }
  };
  const tooManyBots = db => db.get("SELECT COUNT(*) n FROM users WHERE kind = 'bot'").n >= MAX_BOTS;

  /* Create a bot. With `key` it's the one-step install Settings uses: a workspace-wide bot and its
     first key together, which needs the admin's password (or Clerk's re-verification) as any key
     does, and answers like POST /:id/keys. Without `key`, just the bot. */
  r.post('/', async c => {
    const b = await parseBody(
      c,
      z.object({
        name,
        role: role.default('Member'),
        projects: projects.default([]),
        key: z.object(keyFields).optional(),
        password: z.string().max(200).optional(),
      }),
    );
    if (b.error) return b.error;
    const { db, repo, engine } = c.var;
    const { key, password, ...input } = b.data;
    if (unknownProject(repo, input.projects)) return c.json({ error: 'That project no longer exists.', field: 'projects' }, 400);
    if (tooManyBots(db)) return c.json(REFUSED.bots[1], 400);
    if (!key) {
      const { member, changes } = db.tx(() => createBot(db, repo, input));
      engine.publish(changes);
      return c.json(getBot(db, repo, member.id), 201);
    }
    const spent = keyBudget(c);
    if (spent) return spent;
    if (!c.var.clerk && !password) return c.json({ error: 'Enter your current password', field: 'password' }, 400);
    const wrong = await confirmIdentity(c, limit, password);
    if (wrong) return wrong;
    const { out, res } = keyTx(c, () => {
      if (tooManyBots(db)) throw new Refused('bots');
      const made = createBot(db, repo, input);
      return { ...mintKey(c, made.member.id, key), id: made.member.id, changes: made.changes };
    });
    if (res) return res;
    const { id: botId, changes, ...made } = out;
    engine.publish(changes);
    return c.json({ ...made, bot: getBot(db, repo, botId) }, 201);
  });

  r.patch('/:id', async c => {
    const b = await parseBody(c, z.object({ name: name.optional(), role: role.optional(), projects: projects.optional() }));
    if (b.error) return b.error;
    const { db, repo, engine } = c.var;
    const m = bot(c);
    if (!m) return gone(c);
    if (b.data.projects && unknownProject(repo, b.data.projects)) return c.json({ error: 'That project no longer exists.', field: 'projects' }, 400);
    engine.publish(db.tx(() => updateBot(repo, m, b.data)));
    return c.json(getBot(db, repo, m.id));
  });

  // The same cascade as removing a person; its keys go with its users row (ON DELETE CASCADE).
  r.delete('/:id', c => {
    const { db, repo, engine } = c.var;
    const m = bot(c);
    if (!m) return gone(c);
    engine.removeAccount({ member: m });
    return c.json(listBots(db, repo));
  });

  r.post('/:id/keys', keyLimit, async c => {
    const b = await parseBody(c, z.object({ ...keyFields, password: currentPassword(c) }));
    if (b.error) return b.error;
    const { db, repo } = c.var;
    const m = bot(c);
    if (!m) return gone(c);
    const wrong = await confirmIdentity(c, limit, b.data.password);
    if (wrong) return wrong;
    const { password, ...opts } = b.data;
    const { out, res } = keyTx(c, () => mintKey(c, m.id, opts));
    return res || c.json({ ...out, bot: getBot(db, repo, m.id) }, 201);
  });

  r.delete('/:id/keys/:keyId', c => {
    const { db, repo } = c.var;
    const m = bot(c);
    if (!m) return gone(c);
    if (!revokeKey(db, m.id, c.req.param('keyId'))) return c.json({ error: 'That key no longer exists.', code: 'not_found' }, 404);
    return c.json(getBot(db, repo, m.id));
  });

  return r;
}
