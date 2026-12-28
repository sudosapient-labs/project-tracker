/* Outgoing webhooks (#6): an admin adds an address, and what changes in the app, by the API or by
   the server itself is sent there signed, retried when it fails, and never says more than the
   admin who made it can see. */
import crypto from 'node:crypto';
import http from 'node:http';
import { describe, expect, it } from 'vitest';
import { PW, account, apiKey, keyClient, setup } from './helpers.js';
import { DISABLE_MS, KEEP_MS, RETRY_MS } from '../../server/lib/webhooks.js';
import { badUrl, isPublicIp, postWebhook } from '../../server/lib/webhook-request.js';

const URL_ = 'https://hooks.example.com/sudo';
const put = (c, v) => ({ c, id: v.id, k: 'put', v });
const patch = (c, id, v) => ({ c, id, k: 'patch', v });
const del = (c, id) => ({ c, id, k: 'del' });
const project = (id, key, extra = {}) => ({
  id,
  key,
  name: 'Project ' + key,
  icon: 'globe',
  color: 'indigo',
  status: 'active',
  team: '',
  lead: null,
  due: null,
  start: null,
  members: [],
  desc: '',
  milestones: [],
  ...extra,
});

/* Ada (Owner) and Bob (Admin); open WEB and OPS, and SEC, private to Bob. `sent` is what arrived. */
async function workspace(env) {
  const sent = [];
  const net = { status: 200 };
  const webhookPost = async (url, { body, headers }) => {
    sent.push({ url, headers, raw: body, ...JSON.parse(body) });
    if (net.status instanceof Error) throw net.status;
    return net.status;
  };
  const t = setup(env, { webhookPost });
  const ada = await account(t);
  await ada.c.sync([
    put('members', { id: 'mbob', name: 'Bob Lee', email: 'bob@example.com', role: 'Admin', team: '', title: '', c: '#6B7280', status: 'invited', tz: '' }),
  ]);
  const bob = (await account(t, { name: 'Bob Lee', email: 'bob@example.com', invite: t.lastLink('bob@example.com').split('#invite/')[1] })).c;
  await ada.c.sync([put('projects', project('pweb', 'WEB')), put('projects', project('pops', 'OPS'))]);
  await bob.sync([put('projects', project('psec', 'SEC', { private: true, members: ['mbob'], lead: 'mbob' }))]);
  const hook = async (c, body = {}) => {
    const r = await c.post('/api/webhooks', { url: URL_, events: ['task.created', 'task.updated', 'task.deleted'], password: PW, ...body });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    return r.body;
  };
  const api = keyClient(t.app, await apiKey(ada.c));
  const flush = async now => {
    await t.webhooks.drain(now);
    return sent.splice(0);
  };
  return { t, ada: ada.c, adaId: ada.user.id, bob, api, hook, flush, net };
}
const names = list => list.map(e => e.event);

describe('webhooks', () => {
  it('send signed events for changes made by the API and in the app, in the public API’s shapes', async () => {
    const w = await workspace();
    const { webhook, secret } = await w.hook(w.ada, { name: 'Zapier' });
    expect(webhook).toMatchObject({ name: 'Zapier', url: URL_, project: null, status: 'active', createdBy: w.adaId });

    const made = await w.api.post('/tasks', { project: 'WEB', title: 'Ship it' }, { 'x-sudo-client': 'CLI' });
    expect(made.status).toBe(201);
    const [e, ...rest] = await w.flush();
    expect(rest).toEqual([]); // not the project's task counter, nor the activity line
    expect(e).toMatchObject({
      event: 'task.created',
      by: w.adaId,
      via: 'CLI',
      data: { id: made.body.id, key: made.body.key, title: 'Ship it', status: 'todo' },
    });
    expect(e.data).not.toHaveProperty('favorite');
    expect(e.headers['x-sudo-event']).toBe('task.created');
    const [, ts, mac] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(e.headers['x-sudo-signature']);
    expect(mac).toBe(crypto.createHmac('sha256', secret).update(`${ts}.${e.raw}`).digest('hex'));
    expect(Math.abs(Date.now() / 1000 - ts)).toBeLessThan(60);

    await w.bob.sync([patch('tasks', made.body.id, { status: 'done' })]);
    expect(await w.flush()).toMatchObject([{ event: 'task.updated', by: 'mbob', via: null, data: { status: 'done' } }]);
    await w.bob.sync([del('tasks', made.body.id)]);
    expect(await w.flush()).toMatchObject([{ event: 'task.deleted', data: { id: made.body.id, project: 'pweb' } }]);
    expect((await w.ada.get(`/api/webhooks/${webhook.id}/deliveries`)).body.map(d => [d.event, d.status, d.response])).toEqual([
      ['task.deleted', 'delivered', 200],
      ['task.updated', 'delivered', 200],
      ['task.created', 'delivered', 200],
    ]);
  });

  it('say the next task of a repeating one, a comment, a project and a bot were created', async () => {
    const w = await workspace();
    const task = (await w.api.post('/tasks', { project: 'WEB', title: 'Weekly', due: '2026-12-01', recurrence: 'Weekly' })).body;
    await w.hook(w.ada, { events: ['task.created', 'comment.created', 'project.created', 'project.updated', 'member.created'] });
    await w.api.patch(`/tasks/${task.key}`, { status: 'done' });
    expect(await w.flush()).toMatchObject([{ event: 'task.created', data: { title: 'Weekly', due: '2026-12-08' } }]);
    await w.api.post(`/tasks/${task.key}/comments`, { text: 'Hi' });
    expect(await w.flush()).toMatchObject([{ event: 'comment.created', data: { task: task.id, text: 'Hi' } }]);
    await w.api.post('/projects', { name: 'Launch' });
    expect(await w.flush()).toMatchObject([{ event: 'project.created', data: { name: 'Launch' } }]);
    await w.api.post('/bots', { name: 'CI' });
    expect(await w.flush()).toMatchObject([{ event: 'member.created', data: { name: 'CI', kind: 'bot', email: '' } }]);
  });

  it('never say more than the person who made them can see, and one for a project says only its own', async () => {
    const w = await workspace();
    await w.hook(w.ada, { name: 'all' });
    await w.hook(w.ada, { name: 'ops', project: 'pops', url: 'https://ops.example.com/' });
    const bobKey = keyClient(w.t.app, await apiKey(w.bob));
    const secret = (await bobKey.post('/tasks', { project: 'SEC', title: 'Hush' })).body;
    await bobKey.patch(`/tasks/${secret.key}`, { title: 'Still hush' });
    await w.bob.sync([del('tasks', secret.id)]);
    expect(await w.flush()).toEqual([]);
    // Ada can't point one at a private project she isn't on, nor see Bob's on it.
    expect((await w.ada.post('/api/webhooks', { url: URL_, events: ['task.created'], project: 'psec', password: PW })).body.field).toBe('project');
    const theirs = await w.hook(w.bob, { project: 'psec' });
    expect((await w.ada.get('/api/webhooks')).body.map(x => x.name)).toEqual(['all', 'ops']);
    expect((await w.ada.del(`/api/webhooks/${theirs.webhook.id}`)).status).toBe(404);
    expect((await w.ada.get(`/api/webhooks/${theirs.webhook.id}/deliveries`)).status).toBe(404);

    const web = (await w.api.post('/tasks', { project: 'WEB', title: 'Open' })).body;
    expect((await w.flush()).map(e => e.url)).toEqual([URL_]);
    await w.api.patch(`/tasks/${web.key}`, { project: 'OPS' });
    const moved = await w.flush();
    expect(moved.map(e => [e.url, e.event]).sort()).toEqual([
      [URL_, 'task.updated'],
      ['https://ops.example.com/', 'task.created'],
    ]);
  });

  it('try again with growing waits, then turn off an address that keeps failing', async () => {
    const w = await workspace();
    const { webhook } = await w.hook(w.ada);
    const status = async () => (await w.ada.get('/api/webhooks')).body[0].status;
    w.net.status = 500;
    await w.api.post('/tasks', { project: 'WEB', title: 'One' });
    expect(await w.flush()).toHaveLength(1);
    expect(await status()).toBe('failing');
    const t0 = Date.now();
    expect(await w.flush(t0 + RETRY_MS[0] - 5000)).toHaveLength(0);
    w.net.status = 204;
    const [again] = await w.flush(t0 + RETRY_MS[0] + 5000);
    expect(again.event).toBe('task.created');
    expect(await status()).toBe('active');

    w.net.status = new Error('connect ECONNREFUSED');
    await w.api.post('/tasks', { project: 'WEB', title: 'Two' });
    await w.flush();
    let at = Date.now() + 5000;
    for (const wait of RETRY_MS) expect(await w.flush((at += wait))).toHaveLength(1);
    expect((await w.ada.get(`/api/webhooks/${webhook.id}/deliveries`)).body[0]).toMatchObject({
      status: 'failed',
      attempts: RETRY_MS.length + 1,
      error: 'connect ECONNREFUSED',
    });
    await w.api.post('/tasks', { project: 'WEB', title: 'Three' });
    await w.flush(Date.now() + DISABLE_MS + 60_000);
    // Tried now (the queue is due), days after the first failure.
    expect(await status()).toBe('disabled');
    await w.api.post('/tasks', { project: 'WEB', title: 'Four' });
    expect(await w.flush()).toEqual([]);
    w.net.status = 200;
    expect((await w.ada.patch(`/api/webhooks/${webhook.id}`, { active: true })).body.status).toBe('active');
    const failed = (await w.ada.get(`/api/webhooks/${webhook.id}/deliveries`)).body.find(d => d.status === 'failed');
    expect((await w.ada.post(`/api/webhooks/${webhook.id}/deliveries/${failed.id}/redeliver`)).status).toBe(202);
    expect(names(await w.flush())).toEqual(['task.created']);
    w.t.webhooks.housekeep(Date.now() + KEEP_MS + 60_000);
    expect((await w.ada.get(`/api/webhooks/${webhook.id}/deliveries`)).body).toEqual([]);
  });

  it('stop when paused, when removed, at a 410, and when their maker is no longer an admin', async () => {
    const w = await workspace();
    const { webhook } = await w.hook(w.bob);
    const change = title => w.api.post('/tasks', { project: 'WEB', title });
    await w.bob.post(`/api/webhooks/${webhook.id}/ping`);
    expect(names(await w.flush())).toEqual(['ping']);
    await w.bob.patch(`/api/webhooks/${webhook.id}`, { active: false });
    await change('paused');
    expect(await w.flush()).toEqual([]);
    await w.bob.patch(`/api/webhooks/${webhook.id}`, { active: true });

    await w.ada.sync([patch('members', 'mbob', { role: 'Member' })]);
    await change('demoted');
    expect(await w.flush()).toEqual([]);
    expect((await w.ada.get('/api/webhooks')).body[0].status).toBe('no_access');
    expect((await w.bob.get('/api/webhooks')).status).toBe(403);
    await w.ada.sync([patch('members', 'mbob', { role: 'Admin' })]);

    w.net.status = 410;
    await change('gone');
    await w.flush();
    expect((await w.ada.get('/api/webhooks')).body[0].status).toBe('disabled');
    await w.ada.sync([del('members', 'mbob')]);
    expect((await w.ada.get('/api/webhooks')).body).toEqual([]);
  });

  it('are made only by an admin with their password; a key can list and remove them', async () => {
    const w = await workspace();
    const body = { url: URL_, events: ['task.created'], password: PW };
    expect((await w.ada.post('/api/webhooks', { ...body, password: 'wrong' })).body.field).toBe('password');
    expect((await w.ada.post('/api/webhooks', { ...body, events: [] })).body.field).toBe('events');
    expect((await w.ada.post('/api/webhooks', { ...body, url: 'https://127.0.0.1/' })).body.field).toBe('url');
    const { webhook, secret } = await w.hook(w.ada);
    const r = await w.api.get('/webhooks');
    expect(r.body.data).toMatchObject([{ id: webhook.id, url: URL_ }]);
    expect(JSON.stringify([r.body, (await w.ada.get('/api/webhooks')).body])).not.toContain(secret);
    expect((await w.api.post('/webhooks', body)).status).toBe(404);
    const read = keyClient(w.t.app, await apiKey(w.ada, { scope: 'read' }));
    expect((await read.del(`/webhooks/${webhook.id}`)).status).toBe(403);
    expect((await w.api.del(`/webhooks/${webhook.id}`)).body).toEqual({ deleted: true, id: webhook.id });
    expect((await w.ada.get('/api/webhooks')).body).toEqual([]);
  });

  it('keep the signing secret sealed when SECRET_KEY is set', async () => {
    const w = await workspace({ SECRET_KEY: 'a-long-enough-secret-key-for-tests-0123456789' });
    const { secret } = await w.hook(w.ada);
    expect(w.t.db.get('SELECT secret FROM webhooks').secret).toMatch(/^enc:v1:/);
    await w.api.post('/tasks', { project: 'WEB', title: 'Signed' });
    const [e] = await w.flush();
    const [, ts, mac] = /^t=(\d+),v1=(.*)$/.exec(e.headers['x-sudo-signature']);
    expect(mac).toBe(crypto.createHmac('sha256', secret).update(`${ts}.${e.raw}`).digest('hex'));
  });
});

describe('where webhooks may go', () => {
  it('only public https addresses', () => {
    for (const u of [
      'http://example.com/',
      'https://localhost/',
      'https://db.internal/',
      'https://10.1.2.3/',
      'https://169.254.169.254/',
      'https://2130706433/',
      'https://[::1]/',
      'https://[::ffff:10.0.0.1]/',
      'https://a:b@example.com/',
      'ftp://example.com',
      'nope',
    ])
      expect(badUrl(u), u).toBeTruthy();
    expect(badUrl('https://example.com/x?y=1')).toBeNull();
    for (const ip of ['100.100.1.1', '172.20.0.1', '192.168.1.1', '0.0.0.0', 'fd00::1', 'fe80::1', '64:ff9b::a00:1', '2002:a00:1::'])
      expect(isPublicIp(ip), ip).toBe(false);
    for (const ip of ['1.1.1.1', '2606:4700:4700::1111']) expect(isPublicIp(ip), ip).toBe(true);
  });

  it('a public name that resolves to a private address is refused, and redirects aren’t followed', async () => {
    let hits = 0;
    const s = http.createServer((req, res) => {
      hits++;
      req.resume();
      res.writeHead(302, { location: '/elsewhere' }).end();
    });
    await new Promise(r => s.listen(0, '127.0.0.1', r));
    const { port } = /** @type {any} */ (s.address());
    const lookup = /** @type {any} */ ((_h, _o, cb) => cb(null, [{ address: '127.0.0.1', family: 4 }]));
    try {
      await expect(postWebhook(`https://rebind.example.com:${port}/`, { body: '{}', headers: {}, lookup })).rejects.toThrow(/public internet/);
      expect(hits).toBe(0);
      expect(await postWebhook(`http://rebind.example.com:${port}/`, { body: '{}', headers: {}, lookup, allowPrivate: true })).toBe(302);
      expect(hits).toBe(1);
    } finally {
      s.close();
    }
  });
});
