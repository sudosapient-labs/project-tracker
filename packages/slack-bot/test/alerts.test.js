/* Project alerts (`/sudo alerts on`): a channel linked to a project gets one message per task for
   each new task and change in that project, read from its activity, and nothing from before alerts
   were turned on, from other projects, or after they're turned off. */
import { describe, expect, it } from 'vitest';
import { fakeSlack, harness, tracker } from './helpers.js';
import { projectAlerts } from '../src/alerts.js';
import { directory } from '../src/people.js';
import { moveOldLinks } from '../src/links.js';
import { slackContext } from '../src/slack/context.js';

const run = async (h, text, { user = 'UADA', channel = 'C1' } = {}) => {
  const out = [];
  await h.handlers.onCommand({ command: { text, user_id: user, channel_id: channel, trigger_id: 'trig' }, respond: async m => out.push(m) });
  return out.at(-1)?.text;
};

async function setup(channels = {}) {
  const w = await tracker();
  const slack = fakeSlack({ channels });
  const h = await harness(w, { slack });
  const alerts = projectAlerts({
    api: w.api,
    store: h.store,
    slack,
    dir: directory(w.api, { ttl: 0 }),
    reader: slackContext(slack, { botUserId: 'UBOT', botName: 'Sudo Tracker' }),
    log: { error: e => Promise.reject(e) },
  });
  const posts = () => slack.of('chat.postMessage').filter(m => !m.thread_ts);
  return { w, h, slack, alerts, posts };
}

describe('project alerts', () => {
  it('post each new task and its changes to the linked channel, once, and stop when turned off', async () => {
    const { w, h, alerts, posts } = await setup();
    await w.api.post('/tasks', { project: 'OPS', title: 'Before alerts were on' });
    expect(await run(h, 'alerts on')).toContain('Link this channel to a project first');
    expect(await run(h, 'project ops')).toContain('Linked this channel to *OPS');
    expect(await run(h, 'alerts on')).toContain('Alerts are on');
    expect(await run(h, 'alerts')).toContain('Alerts are on');

    const t = await w.api.post('/tasks', { project: 'OPS', title: 'Write the postmortem', assignee: 'mbea' });
    await w.api.post('/tasks', { project: 'WEB', title: 'Another project' });
    await alerts.tick();
    expect(posts()).toHaveLength(1);
    const created = posts()[0];
    expect(created.channel).toBe('C1');
    expect(created.text).toContain('🆕 New task');
    expect(created.text).toContain(`${t.key} Write the postmortem`);
    expect(created.text).toContain('👤 Bea Member');
    expect(created.text).not.toContain('Before alerts');
    expect(created.text).not.toContain('Another project');

    // Two changes to one task since the last check: one message, in order.
    await w.api.patch(`/tasks/${t.key}`, { status: 'progress' });
    await w.api.patch(`/tasks/${t.key}`, { status: 'done' });
    await alerts.tick();
    expect(posts()).toHaveLength(2);
    const updated = posts()[1].text;
    expect(updated).toContain('✏️ Updated');
    expect(updated).toContain(t.key);
    expect(updated.split('\n').filter(l => l.startsWith('•')).length).toBeGreaterThanOrEqual(2);

    // Nothing new: nothing posted.
    await alerts.tick();
    expect(posts()).toHaveLength(2);

    expect(await run(h, 'alerts off')).toContain('Alerts are off');
    await w.api.patch(`/tasks/${t.key}`, { title: 'Renamed' });
    await alerts.tick();
    expect(posts()).toHaveLength(2);
  });

  it('read little when nothing is new, and everything when a lot is', async () => {
    const { w, h, alerts, posts } = await setup();
    await run(h, 'project ops');
    await run(h, 'alerts on');
    const reads = [];
    const get = w.api.get;
    w.api.get = (path, query) => {
      if (path === '/activity') reads.push(query.limit);
      return get(path, query);
    };
    for (let i = 0; i < 25; i++) await w.api.post('/tasks', { project: 'OPS', title: `Burst ${i};` });
    await alerts.tick();
    // More than the short first page holds: the rest is read too, each posted once. (Not checked in
    // order: tasks made in the same millisecond come in any order. The tests below fix the times.)
    const burst = posts().map(p => Number(/Burst (\d+);/.exec(p.text)[1]));
    expect(burst.sort((x, y) => x - y)).toEqual(Array.from({ length: 25 }, (_, i) => i));
    expect(reads).toEqual([10, 100]);

    reads.length = 0;
    await alerts.tick();
    expect(posts()).toHaveLength(25);
    expect(reads).toEqual([10]);
  });

  /* Activity saved straight to the tracker's database, oldest first: `at` is the author's clock,
     `saved` when the tracker got it (what the list is ordered by). */
  async function withActivity(rows) {
    const s = await setup();
    await run(s.h, 'project ops');
    const { since } = s.h.store.alertsOf('C1');
    s.w.t.db.tx(() =>
      rows.forEach(({ at, saved }, i) => {
        const id = `ax${String(i).padStart(4, '0')}`;
        s.w.t.repo.put('activity', { id, by: s.w.adaId, verb: `did thing ${i};`, task: null, project: 'pops', at: since + at, extra: '' }, 'pops');
        s.w.t.db.run('UPDATE activity SET created_at = ? WHERE id = ?', since + saved, id);
      }),
    );
    await s.alerts.tick();
    await s.alerts.tick();
    const text = s
      .posts()
      .map(p => p.text)
      .join('\n');
    return { text, things: [...text.matchAll(/did thing (\d+);/g)].map(m => +m[1]) };
  }
  const upTo = (n, from = 0) => Array.from({ length: n - from }, (_, i) => from + i);

  it('miss nothing when the newest entry is from a clock running behind', async () => {
    const rows = upTo(14).map(i => ({ at: 1000 + i, saved: 1000 + i }));
    // Saved last, but its author's clock is two minutes slow, so it looks older than the last check.
    const { things } = await withActivity([...rows, { at: -120_000, saved: 2000 }]);
    expect(things).toEqual(upTo(14));
  });

  it('post each entry once when many share a millisecond, and one more than the short page', async () => {
    expect((await withActivity(upTo(11).map(() => ({ at: 1000, saved: 1000 })))).things).toEqual(upTo(11));
  });

  it('post each entry once when the last one saved is not the latest by its author’s clock', async () => {
    const rows = [
      { at: 5000, saved: 1000 },
      { at: 1001, saved: 1001 },
    ];
    expect((await withActivity(rows)).things).toEqual([0, 1]);
  });

  it('say so when there is more than one check reads, keeping the latest', async () => {
    const { text, things } = await withActivity(upTo(600).map(i => ({ at: 1000 + i, saved: 1000 + i })));
    expect(text).toContain('these are the latest 510 changes');
    expect(things).toEqual(upTo(600, 90));
  });

  it('pick up where they left off after a restart, without repeating', async () => {
    const { w, h, slack, posts } = await setup();
    await run(h, 'project ops');
    await run(h, 'alerts on');
    const again = () =>
      projectAlerts({
        api: w.api,
        store: h.store,
        slack,
        dir: directory(w.api, { ttl: 0 }),
        reader: slackContext(slack, { botUserId: 'UBOT', botName: 'Sudo Tracker' }),
      });
    await w.api.post('/tasks', { project: 'OPS', title: 'First' });
    await again().tick();
    await w.api.post('/tasks', { project: 'OPS', title: 'Second' });
    await again().tick();
    expect(posts().map(p => p.text.includes('First'))).toEqual([true, false]);
    expect(posts()[1].text).toContain('Second');
  });

  it('follow the channel’s link, and a private project’s go only to a private channel linked to it', async () => {
    const { w, h, alerts, posts } = await setup({ G1: { name: 'sec-team' } });
    await run(h, 'project ops');
    expect(await run(h, 'project web')).toContain('Linked this channel to *WEB');
    await w.api.post('/tasks', { project: 'OPS', title: 'Ops work' });
    await w.api.post('/tasks', { project: 'WEB', title: 'Web work' });
    await alerts.tick();
    expect(posts()).toHaveLength(1);
    expect(posts()[0].text).toContain('Web work');
    expect(await run(h, 'project none')).toContain('aren’t posted here any more');
    await w.api.post('/tasks', { project: 'WEB', title: 'After unlinking' });
    await alerts.tick();
    expect(posts()).toHaveLength(1);

    // A private project isn't linked to a public channel from Slack.
    expect(await run(h, 'project sec', { channel: 'C2' })).toContain('can only be linked to a private channel');
    expect((await w.api.get('/projects/SEC')).slackChannel).toBeNull();
    expect(await run(h, 'project sec', { channel: 'G1' })).toContain('Linked this channel to *SEC');
    await w.api.post('/tasks', { project: 'SEC', title: 'Secret work' });
    await alerts.tick();
    expect(posts().at(-1)).toMatchObject({ channel: 'G1' });
    expect(posts().at(-1).text).toContain('Secret work');
  });

  it('post to a channel linked in the app, from then, until turned off: new tasks, status, assignment, comments', async () => {
    const { w, h, alerts, posts } = await setup();
    const before = await w.api.post('/tasks', { project: 'WEB', title: 'Before the link' });
    // Linked in the tracker (Project settings, the API, MCP or the CLI), not from Slack.
    await w.api.patch('/projects/WEB', { slackChannel: 'C9' });
    await alerts.tick();
    expect(posts()).toHaveLength(0);
    expect(await run(h, 'alerts', { channel: 'C9' })).toContain('Alerts are on');

    const t = await w.api.post('/tasks', { project: 'WEB', title: 'Fix the login loop' });
    await w.api.patch(`/tasks/${t.key}`, { status: 'progress', assignee: 'mbea' });
    await w.api.post(`/tasks/${t.key}/comments`, { text: 'On it' });
    await alerts.tick();
    const text = posts()
      .map(p => p.text)
      .join('\n');
    expect(posts().every(p => p.channel === 'C9')).toBe(true);
    expect(text).toContain(`🆕 New task in *Project WEB*: *<http://app.test/#task/${t.key}|${t.key} Fix the login loop>*`);
    expect(text).toContain('moved it from To Do to In Progress');
    expect(text).toContain('assigned it to Bea Member');
    expect(text).toContain('commented on it');
    expect(text).not.toContain(before.title);

    const n = posts().length;
    expect(await run(h, 'alerts off', { channel: 'C9' })).toContain('Alerts are off');
    await w.api.patch(`/tasks/${t.key}`, { status: 'done' });
    await alerts.tick();
    expect(posts()).toHaveLength(n);
    // Off stays off: the link is still there, and the next check doesn't turn them back on.
    await alerts.tick();
    expect(await run(h, 'alerts', { channel: 'C9' })).toContain('Alerts are off');
    expect(await run(h, 'alerts on', { channel: 'C9' })).toContain('Alerts are on');
  });

  it('show a changed due time on each reader’s clock, and an all-day one as a plain day', async () => {
    const { w, h, alerts, posts } = await setup();
    await run(h, 'project ops');
    const t = await w.api.post('/tasks', { project: 'OPS', title: 'Restock' });
    const { subtasks } = await w.api.post(`/tasks/${t.key}/subtasks`, { title: 'Count' });
    await alerts.tick();
    // 02:00 on Nov 10 in India, still Nov 9 in UTC.
    const due = '2026-11-09T20:30:00.000Z';
    const token = `<!date^${Date.parse(due) / 1000}^{date_short_pretty} {time}|2026-11-09 8:30 PM UTC>`;
    await w.api.patch(`/tasks/${t.key}`, { due });
    await w.api.patch(`/tasks/${t.key}/subtasks/${subtasks[0].id}`, { due });
    await alerts.tick();
    expect(posts().at(-1).text).toContain(`changed due date of it to ${token}`);
    expect(posts().at(-1).text).toContain(`set a subtask due date on it ${token}`);
    await w.api.patch(`/tasks/${t.key}`, { due: '2026-11-12' });
    await alerts.tick();
    expect(posts().at(-1).text).toMatch(/changed due date of it to Nov 12/);
  });

  it('never post a private project linked to a public channel in the app', async () => {
    const { w, alerts, posts } = await setup();
    // The tracker can't ask Slack whether a channel is private; the bot does, before posting.
    await w.api.patch('/projects/SEC', { slackChannel: 'C7' });
    await alerts.tick();
    await w.api.post('/tasks', { project: 'SEC', title: 'Secret work' });
    await alerts.tick();
    expect(posts()).toHaveLength(0);
  });

  it('treat a channel Slack won’t describe as public, so a private project isn’t posted there', async () => {
    const { w, slack, alerts, posts } = await setup();
    const info = slack.conversations.info;
    slack.conversations.info = args => (args.channel === 'G8' ? Promise.reject(new Error('ratelimited')) : info(args));
    await w.api.patch('/projects/SEC', { slackChannel: 'G8' });
    await alerts.tick();
    await w.api.post('/tasks', { project: 'SEC', title: 'Secret work' });
    await alerts.tick();
    expect(posts()).toHaveLength(0);
  });

  it('keep every old link when several channels shared a project, and offer each to the tracker once', async () => {
    const { w, h, alerts, posts } = await setup();
    h.store.setChannelProject('C1', 'OPS', 'x', 1);
    h.store.setChannelProject('C2', 'OPS', 'x', 2);
    h.store.setAlerts('C2', 'OPS', 'x');
    const warned = [];
    const move = () => moveOldLinks({ api: w.api, dir: directory(w.api, { ttl: 0 }), store: h.store, log: { info() {}, warn: m => warned.push(m) } });
    await move();
    expect((await w.api.get('/projects/OPS')).slackChannel).toBe('C1');
    expect(await run(h, 'project', { channel: 'C2' })).toContain('linked to *OPS*');
    expect(warned).toHaveLength(1);
    await move();
    expect(warned).toHaveLength(1);

    // C2's alerts carry on as they were.
    await w.api.post('/tasks', { project: 'OPS', title: 'Ops work' });
    await alerts.tick();
    expect(posts().map(p => p.channel)).toEqual(['C2']);
  });

  it('move links made with /sudo project before the tracker kept them, keeping their alerts as they were', async () => {
    const { w, h, alerts, posts } = await setup();
    // Two old links: C1 with alerts on, C2 without.
    h.store.setChannelProject('C1', 'OPS', 'x');
    h.store.setAlerts('C1', 'OPS', 'x');
    h.store.setChannelProject('C2', 'WEB', 'x');
    const log = { info() {}, warn: e => Promise.reject(e) };
    await moveOldLinks({ api: w.api, dir: directory(w.api, { ttl: 0 }), store: h.store, log });
    expect((await w.api.get('/projects/OPS')).slackChannel).toBe('C1');
    expect((await w.api.get('/projects/WEB')).slackChannel).toBe('C2');
    expect(h.store.channelLinks()).toEqual([]);

    await w.api.post('/tasks', { project: 'OPS', title: 'Ops work' });
    await w.api.post('/tasks', { project: 'WEB', title: 'Web work' });
    await alerts.tick();
    expect(posts().map(p => [p.channel, p.text.includes('Ops work')])).toEqual([['C1', true]]);
    expect(await run(h, 'alerts', { channel: 'C2' })).toContain('Alerts are off');
  });

  it('keep an old link the tracker won’t take working from the bot', async () => {
    const { w, h } = await setup();
    // The bot can only view SEC, so it can't link it in the tracker.
    h.store.setChannelProject('G5', 'SEC', 'x');
    const p = await w.api.get('/projects/SEC');
    expect((await w.ada.sync([{ c: 'projects', id: p.id, k: 'patch', v: { perms: { ...p.permissions, [w.botId]: 'Can view' } } }])).status).toBe(200);
    await moveOldLinks({ api: w.api, dir: directory(w.api, { ttl: 0 }), store: h.store, log: { info() {}, warn() {} } });
    expect((await w.api.get('/projects/SEC')).slackChannel).toBeNull();
    expect(h.store.channelLinks()).toEqual([{ channel: 'G5', project: 'SEC', kept: 1 }]);
    expect(await run(h, 'project', { channel: 'G5' })).toContain('linked to *SEC*');
  });

  it('Guests can’t turn them on', async () => {
    const { h } = await setup();
    await run(h, 'project ops');
    expect(await run(h, 'alerts on', { user: 'UGUS' })).toContain('Guests can’t');
  });
});
