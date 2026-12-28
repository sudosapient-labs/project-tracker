/* Outgoing webhooks: tell other systems when tasks, projects, comments and people change.

   The sync engine hands every committed change to `changed` (sync/engine.js publish), whoever made
   it: the app, an API key, a bot or a job. Each becomes one row per webhook that wants it, sent
   from the queue at once and tried again with growing waits. A webhook carries what the Owner or
   Admin who made it can see, in the public API's shapes, and sends nothing once they aren't one. */
import crypto from 'node:crypto';
import { isAdminRole } from '../../src/core/access.js';
import { WEBHOOK_EVENTS } from '../../packages/client/values.js';
import { canSee } from '../sync/rules.js';
import { newId, seal, token, unseal } from './crypto.js';
import { postWebhook } from './webhook-request.js';

export const MAX_WEBHOOKS = 20;
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/* Waits after each failed try; after the last one the delivery has failed. */
export const RETRY_MS = [MIN, 5 * MIN, 30 * MIN, 2 * HOUR, 6 * HOUR, 12 * HOUR];
/* An address failing for this long without one success is turned off. */
export const DISABLE_MS = 3 * DAY;
export const KEEP_MS = 30 * DAY;
const AT_ONCE = 8;
const LOG_SIZE = 50;

const KIND = { tasks: 'task', projects: 'project', comments: 'comment', members: 'member' };

/* `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">`: the time is signed, so an old delivery
   can't be replayed with a new one. */
export function sign(secret, body, now = Date.now()) {
  const t = Math.floor(now / 1000);
  return `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
}

/* `viewsFor(member)`: the public API's record views (api/v1.js). `post` is injectable for tests. */
export function createWebhooks({ db, repo, config, viewsFor, log = console, post = postWebhook }) {
  const maker = w => {
    const m = repo.get('members', w.created_by);
    return m && m.status === 'active' && isAdminRole(m) ? m : null;
  };
  const statusOf = w => (w.disabled_at ? 'disabled' : !w.active ? 'paused' : !maker(w) ? 'no_access' : w.failing_since ? 'failing' : 'active');
  const view = w => ({
    id: w.id,
    name: w.name,
    url: w.url,
    events: JSON.parse(w.events),
    project: w.project_id ?? null,
    status: statusOf(w),
    createdBy: w.created_by,
    createdAt: w.created_at,
  });
  const row = id => db.get('SELECT * FROM webhooks WHERE id = ?', id);
  const get = id => {
    const w = row(id);
    return w ? view(w) : null;
  };
  /* What `me` may know of: a webhook on a project they can't open isn't theirs to see. */
  const mayManage = (id, me) => {
    const w = row(id);
    return !!w && (!w.project_id || canSee(repo.get('projects', w.project_id), me));
  };
  const list = me =>
    db
      .all('SELECT * FROM webhooks ORDER BY created_at, rowid')
      .filter(w => mayManage(w.id, me))
      .map(view);

  /* Returns { webhook, secret }: the secret is shown once. */
  function create({ name = '', url, events, project = null, createdBy }, now = Date.now()) {
    const id = newId('w');
    const secret = `whsec_${token(32)}`;
    db.run(
      'INSERT INTO webhooks (id, url, name, events, project_id, secret, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      url,
      name,
      JSON.stringify(events),
      project,
      seal(secret, config.secretKey),
      createdBy,
      now,
    );
    return { webhook: get(id), secret };
  }
  /* Pause, or turn on again (which also clears a disabled one's failures). */
  function setActive(id, on) {
    if (on) db.run('UPDATE webhooks SET active = 1, disabled_at = NULL, failing_since = NULL WHERE id = ?', id);
    else {
      db.run('UPDATE webhooks SET active = 0 WHERE id = ?', id);
      drop(id, 'The webhook was paused.');
    }
    return get(id);
  }
  const remove = id => db.run('DELETE FROM webhooks WHERE id = ?', id).changes > 0;
  const drop = (id, why) =>
    db.run(
      "UPDATE webhook_deliveries SET status = 'failed', next_at = NULL, error = ?, finished_at = ? WHERE webhook_id = ? AND status = 'pending'",
      why,
      Date.now(),
      id,
    );

  const deliveryView = d => ({
    id: d.id,
    event: d.event,
    status: d.status,
    attempts: d.attempts,
    response: d.response ?? null,
    error: d.error ?? null,
    createdAt: d.created_at,
    nextAt: d.next_at ?? null,
  });
  const deliveries = id =>
    db.all('SELECT * FROM webhook_deliveries WHERE webhook_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?', id, LOG_SIZE).map(deliveryView);

  function enqueue(w, event, body, now) {
    const id = newId('d');
    db.run(
      "INSERT INTO webhook_deliveries (id, webhook_id, event, body, status, next_at, created_at) VALUES (?, ?, ?, ?, 'pending', ?, ?)",
      id,
      w.id,
      event,
      body,
      now,
      now,
    );
    return id;
  }
  /* Send a past delivery again: the same event (its `id` is unchanged, so a receiver can tell). */
  function redeliver(webhookId, deliveryId, now = Date.now()) {
    const w = row(webhookId);
    const d = db.get('SELECT * FROM webhook_deliveries WHERE id = ? AND webhook_id = ?', deliveryId, webhookId);
    if (!w || !d) return null;
    const id = enqueue(w, d.event, d.body, now);
    void drain();
    return deliveryView(db.get('SELECT * FROM webhook_deliveries WHERE id = ?', id));
  }
  /* A `ping`, to try an address before anything happens. */
  function ping(id, now = Date.now()) {
    const w = row(id);
    if (!w) return null;
    enqueue(w, 'ping', JSON.stringify({ id: newId('e'), event: 'ping', createdAt: now, by: null, via: null, data: { webhook: id } }), now);
    void drain();
    return get(id);
  }

  /* One change per record: a batch can touch one several times. Records it both made and deleted
     never existed for anyone else. `internal` changes (a project's task counter) aren't news. */
  function settle(changes) {
    const out = new Map();
    for (const ch of changes) {
      if (!KIND[ch.c] || ch.onlyUser || ch.internal) continue;
      const k = `${ch.c}:${ch.id}`;
      const prev = out.get(k);
      out.delete(k);
      if (!ch.v && prev?.created) continue;
      out.set(k, { ...ch, created: !!(ch.created || prev?.created), from: ch.from || prev?.from });
    }
    return [...out.values()];
  }

  /* What webhook `w`, made by `m`, says about a change: [event, data], or null for nothing. */
  function describe(w, m, V, ch) {
    const kind = KIND[ch.c];
    const scoped = ch.c !== 'members';
    const pid = ch.c === 'projects' ? ch.id : ch.pid;
    const sees = (id, was) => (!w.project_id || w.project_id === id) && canSee(repo.get('projects', id) || was, m);
    const gone = [`${kind}.deleted`, { id: ch.id, ...(ch.c === 'projects' || !scoped ? {} : { project: ch.from || pid || null }) }];
    if (!scoped && w.project_id) return null;
    if (!ch.v) return !scoped || sees(pid, ch.proj) ? gone : null;
    if (scoped && !sees(pid, ch.c === 'projects' ? ch.v : null))
      // Moved to where this webhook can't follow: gone, as for a person in the app.
      return ch.from && sees(ch.from) ? gone : null;
    const { favorite, access, openTasks, doneTasks, ...data } = V[kind](ch.v);
    return [`${kind}.${ch.created || (ch.from && !sees(ch.from)) ? 'created' : 'updated'}`, data];
  }

  /* Called with every committed batch of changes; `by` and `via` say who made them, when known. */
  function changed(changes, { by = null, via = null } = {}, now = Date.now()) {
    const news = settle(changes);
    if (!news.length) return;
    const hooks = db.all('SELECT * FROM webhooks WHERE active = 1 AND disabled_at IS NULL');
    let queued = 0;
    for (const w of hooks) {
      const m = maker(w);
      if (!m) continue;
      const wants = new Set(JSON.parse(w.events));
      const V = viewsFor(m);
      for (const ch of news) {
        const said = describe(w, m, V, ch);
        if (!said || !wants.has(said[0])) continue;
        enqueue(w, said[0], JSON.stringify({ id: newId('e'), event: said[0], createdAt: now, by, via, data: said[1] }), now);
        queued++;
      }
    }
    if (queued) void drain();
  }

  async function sendOne(d, now) {
    const w = row(d.webhook_id);
    if (!w) return;
    if (!w.active || w.disabled_at) return void drop(w.id, 'The webhook is off.');
    if (!maker(w)) return void drop(w.id, 'The person who made this webhook is no longer an Owner or Admin.');
    const secret = unseal(w.secret, config.secretKey);
    let response = null;
    let error = null;
    try {
      if (!secret) throw new Error('The signing secret can’t be read: SECRET_KEY changed. Make the webhook again.');
      response = await post(w.url, {
        body: d.body,
        allowPrivate: config.webhooksAllowPrivate,
        headers: {
          'content-type': 'application/json',
          'user-agent': 'SudoTracker-Webhooks/1',
          'x-sudo-event': d.event,
          'x-sudo-delivery': d.id,
          'x-sudo-signature': sign(secret, d.body, now),
        },
      });
      if (response < 200 || response > 299) error = `The address answered ${response}.`;
    } catch (e) {
      error = String(e.message || e).slice(0, 300);
    }
    const at = Date.now();
    db.tx(() => {
      const attempts = d.attempts + 1;
      if (!error) {
        db.run(
          "UPDATE webhook_deliveries SET status = 'delivered', attempts = ?, next_at = NULL, response = ?, error = NULL, finished_at = ? WHERE id = ?",
          attempts,
          response,
          at,
          d.id,
        );
        db.run('UPDATE webhooks SET failing_since = NULL WHERE id = ?', w.id);
        return;
      }
      const wait = RETRY_MS[attempts - 1];
      db.run(
        'UPDATE webhook_deliveries SET status = ?, attempts = ?, next_at = ?, response = ?, error = ?, finished_at = ? WHERE id = ?',
        wait ? 'pending' : 'failed',
        attempts,
        wait ? now + wait : null,
        response,
        error,
        wait ? null : at,
        d.id,
      );
      db.run('UPDATE webhooks SET failing_since = COALESCE(failing_since, ?) WHERE id = ?', now, w.id);
      // 410 Gone is how a receiver says to stop.
      if (response === 410 || (w.failing_since && now - w.failing_since >= DISABLE_MS)) {
        db.run('UPDATE webhooks SET disabled_at = ? WHERE id = ?', now, w.id);
        drop(w.id, 'The webhook was turned off because its address kept failing.');
      }
    });
  }

  /* Send everything due, a few at a time. One run at a time; a call during a run makes it go round
     again, and callers get that run's promise. */
  let running = null;
  let again = false;
  let asOf; // a test's clock; the real one when unset
  function drain(now) {
    asOf = now;
    again = true;
    running ||= (async () => {
      // Start after the caller's request has been answered.
      await new Promise(r => setImmediate(r));
      while (again) {
        again = false;
        const at = asOf ?? Date.now();
        const due = db.all("SELECT * FROM webhook_deliveries WHERE status = 'pending' AND next_at <= ? ORDER BY next_at, rowid LIMIT ?", at, AT_ONCE);
        await Promise.all(due.map(d => sendOne(d, at)));
        if (due.length === AT_ONCE) again = true;
      }
    })()
      .catch(e => log.error?.('[webhooks] sending failed', e))
      .finally(() => (running = null));
    return running;
  }

  const housekeep = (now = Date.now()) => db.run("DELETE FROM webhook_deliveries WHERE created_at < ? AND status != 'pending'", now - KEEP_MS);

  return { list, get, mayManage, create, setActive, remove, deliveries, redeliver, ping, changed, drain, housekeep };
}
export { WEBHOOK_EVENTS };
