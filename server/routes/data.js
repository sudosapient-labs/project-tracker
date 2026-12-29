/* /api: bootstrap, sync, per-person state, data export, Web Push and the live event stream. */
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { z } from 'zod';
import { GONE, requireAuth } from '../auth.js';
import { parseBody } from '../lib/http.js';
import { tzCity, validTz } from '../../src/core/constants.js';
import { bootstrap } from '../sync/bootstrap.js';
import { canSee, projectFor } from '../sync/rules.js';
import { NOTIF_VISIBLE } from '../notify.js';
import { newId } from '../lib/crypto.js';
import { pushEndpointAllowed } from '../lib/push.js';
import { clockOf } from '../lib/clock.js';
import { dayOf } from '../../packages/client/dates.js';

const MAX_OPS = 500;
const PING_MS = 25_000;
/* Sync requests per person a minute (all their tabs and devices together). The app sends one
   request at a time, at most one per 150 ms pause in typing, so this is several times what anyone
   produces; it bounds how much work (each request may spend up to 500 ms sanitising) one session
   can ask for. */
export const SYNCS_PER_MINUTE = 600;

/* Save a person's display preferences, view settings and sidebar state (each optional). Shared with
   the public API's PATCH /me/preferences. `prefs` are merged key by key and `views` view by view
   into what's saved: each client sends only what it changed, so a tab left open can't put back a
   setting (a time zone, a sort) changed since elsewhere (the CLI, MCP, the API, another device). */
export function saveState({ repo, engine }, uid, { prefs, views, collapsed }) {
  const patch = {};
  if (prefs) {
    // Name and title live on the member record; prefs only mirrors them.
    const { name, title, ...rest } = prefs;
    // A zone as the zone database spells it ('asia/kolkata' → 'Asia/Kolkata').
    if (validTz(rest.tz)) rest.tz = validTz(rest.tz);
    patch.prefs = { ...repo.userState(uid).prefs, ...rest };
  }
  if (views) patch.views = { ...repo.userState(uid).views, ...views };
  if (collapsed != null) patch.collapsed = collapsed;
  repo.saveUserState(uid, patch);
  // Show the person's local city on their profile, from their time-zone preference.
  const tz = validTz(prefs?.tz);
  const city = tz && tzCity(tz);
  const m = repo.get('members', uid);
  if (city && m && m.tz !== city) {
    m.tz = city;
    repo.put('members', m);
    engine.publish([{ c: 'members', id: m.id, v: m }]);
  }
}

/* The app says whose changes these are: a tab still showing someone who has since been replaced by
   another sign-in in this browser mustn't save its queue or settings as the new person. */
const OTHER_USER = { error: 'Someone else is signed in now.', code: 'other_user' };
function otherUser(c) {
  const expected = c.req.header('x-sudo-user');
  return !!expected && expected !== c.var.auth.user?.id;
}

export function dataRoutes({ limit }) {
  const r = new Hono();

  r.get('/bootstrap', requireAuth(), c => c.json(bootstrap(c.var, c.var.auth)));

  r.post(
    '/sync',
    requireAuth(),
    limit('sync', SYNCS_PER_MINUTE, 60_000, { keyOf: c => c.var.auth.member.id, message: 'You’re saving changes very fast. Wait a moment.' }),
    async c => {
      if (otherUser(c)) return c.json(OTHER_USER, 409);
      const b = await parseBody(c, z.object({ ops: z.array(z.looseObject({ c: z.string(), k: z.string() })).max(MAX_OPS) }));
      if (b.error) return b.error;
      const { results, links, changes, gone } = c.var.engine.apply(c.var.auth, b.data.ops, c.req.header('x-client-id'));
      if (gone) return c.json(GONE, 401);
      return c.json({ results, ...(changes.length ? { changes } : {}), ...(c.var.config.exposeEmailLinks && links.length ? { links } : {}) });
    },
  );

  r.put('/me/state', requireAuth(), async c => {
    if (otherUser(c)) return c.json(OTHER_USER, 409);
    const b = await parseBody(c, z.object({ prefs: z.looseObject({}).optional(), views: z.looseObject({}).optional(), collapsed: z.boolean().optional() }));
    if (b.error) return b.error;
    const { prefs, views, collapsed } = b.data;
    const allViews = views && { ...c.var.repo.userState(c.var.auth.member.id).views, ...views };
    if (JSON.stringify(prefs || {}).length > 32_000 || JSON.stringify(allViews || {}).length > 512_000)
      return c.json({ error: 'Settings are too large to save.' }, 413);
    saveState(c.var, c.var.auth.member.id, { prefs, views, collapsed });
    return c.json({ ok: true });
  });

  /* Download your data: profile, preferences, your notifications, tasks assigned to you and your
     comments, in projects you can see. The Owner also gets the workspace: people, teams and every
     project's settings, but the work (tasks, comments, files, …) only of projects they can open,
     like everywhere else. Never secrets. Each workspace export is logged and shows in Activity. */
  r.get('/me/export', requireAuth(), c => {
    const { db, repo, engine } = c.var;
    const { member, user } = c.var.auth;
    const vis = new Set(
      repo
        .all('projects')
        .filter(p => canSee(p, member))
        .map(p => p.id),
    );
    const mine = (coll, field) =>
      repo.all(coll, `WHERE json_extract(data, '$.${field}') = ? ORDER BY created_at, rowid`, member.id).filter(x => vis.has(x.project));
    const { prefs, views, projOrder, recentSearches, notifPrefs } = repo.userState(member.id);
    const out = {
      exportedAt: new Date().toISOString(),
      profile: { ...member, email: user.email, createdAt: user.created_at, twoFactor: !!user.totp_enabled },
      preferences: { prefs, views, projOrder, recentSearches, notifPrefs },
      notifications: db
        .all(`SELECT data FROM notifications WHERE user_id = ? AND (${NOTIF_VISIBLE}) ORDER BY created_at`, member.id, JSON.stringify([...vis]))
        .map(r => JSON.parse(r.data)),
      tasks: mine('tasks', 'assignee'),
      comments: mine('comments', 'by'),
    };
    if (member.role === 'Owner') {
      const { onboarded, ...ws } = repo.workspace() || {};
      const ids = JSON.stringify([...vis]);
      const IN = 'project_id IN (SELECT value FROM json_each(?))';
      out.workspace = {
        ws,
        members: repo.all('members', 'ORDER BY created_at, rowid'),
        teams: repo.all('teams', 'ORDER BY created_at, rowid'),
        projects: repo
          .all('projects', 'ORDER BY created_at, rowid')
          .map(p => projectFor(p, member))
          .filter(Boolean),
      };
      for (const coll of ['tasks', 'comments', 'savedViews']) out.workspace[coll] = repo.all(coll, `WHERE ${IN} ORDER BY created_at, rowid`, ids);
      for (const coll of ['activity', 'files', 'events'])
        out.workspace[coll] = repo.all(coll, `WHERE project_id IS NULL OR ${IN} ORDER BY created_at, rowid`, ids);
      const a = { id: newId('a'), by: member.id, verb: 'exported the workspace data', task: null, project: null, at: Date.now(), extra: '' };
      repo.put('activity', a, null);
      engine.publish([{ c: 'activity', id: a.id, v: a, pid: null }]);
      c.var.log.info?.(
        `[export] ${member.name} <${user.email}> (${member.id}) exported the workspace: ${vis.size} of ${out.workspace.projects.length} projects in full`,
      );
    }
    c.header('Content-Disposition', `attachment; filename="sudo-sapient-export-${dayOf(Date.now(), clockOf(repo, member.id).tz)}.json"`);
    c.header('Cache-Control', 'no-store');
    return c.json(out);
  });

  /* ---------- Web Push ---------- */
  r.get('/push/key', requireAuth(), c => c.json({ publicKey: c.var.pusher.publicKey }));
  const pushSub = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) });
  r.post('/push/subscriptions', requireAuth(), async c => {
    const b = await parseBody(c, pushSub);
    if (b.error) return b.error;
    if (!pushEndpointAllowed(b.data.endpoint)) return c.json({ error: 'That isn’t a push service this server can send to.' }, 400);
    c.var.pusher.subscribe(c.var.auth.member.id, b.data, c.req.header('user-agent') || '', c.var.auth.session.id);
    return c.json({ ok: true }, 201);
  });
  r.post('/push/unsubscribe', requireAuth('session'), async c => {
    const b = await parseBody(c, z.object({ endpoint: z.string().max(1000) }));
    if (b.error) return b.error;
    c.var.pusher.unsubscribe(c.var.auth.member.id, b.data.endpoint);
    return c.json({ ok: true });
  });

  /* Live updates. The client reconnects (and re-bootstraps) whenever the stream drops. */
  r.get('/events', requireAuth(), c => {
    const { db, engine, config } = c.var;
    const { member, session } = c.var.auth;
    return streamSSE(c, async stream => {
      let open = true;
      const conn = engine.connect(
        { uid: member.id, sessionId: session.id, clientId: c.req.query('client') || null },
        (event, data) => stream.writeSSE({ event, data: JSON.stringify(data) }).catch(() => {}),
        () => {
          open = false;
          stream.abort();
        },
      );
      stream.onAbort(() => {
        open = false;
        engine.disconnect(conn);
      });
      await stream.writeSSE({ event: 'hello', data: '{}' });
      while (open) {
        await stream.sleep(config.ssePingMs ?? PING_MS);
        // The stream ends with its session (signed out elsewhere, revoked or expired).
        const s = db.get('SELECT expires_at FROM sessions WHERE id = ?', session.id);
        if (!s || s.expires_at < Date.now()) break;
        if (open) await stream.writeSSE({ event: 'ping', data: '' }).catch(() => (open = false));
      }
      engine.disconnect(conn);
    });
  });

  return r;
}
