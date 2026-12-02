/* Project alerts (`/sudo alerts on`): a channel linked to a project gets one message per task for
   each new task and change in that project, read from its activity, and nothing from before alerts
   were turned on, from other projects, or after they're turned off. */
import { describe, expect, it } from 'vitest';
import { fakeSlack, harness, tracker } from './helpers.js';
import { projectAlerts } from '../src/alerts.js';
import { directory } from '../src/people.js';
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
    await run(h, 'alerts on');
    expect(await run(h, 'project web')).toContain('Alerts are now for WEB');
    await w.api.post('/tasks', { project: 'OPS', title: 'Ops work' });
    await w.api.post('/tasks', { project: 'WEB', title: 'Web work' });
    await alerts.tick();
    expect(posts()).toHaveLength(1);
    expect(posts()[0].text).toContain('Web work');
    expect(await run(h, 'project none')).toContain('Its alerts are off too');

    expect(await run(h, 'project sec', { channel: 'C2' })).toContain('Linked this channel to *SEC');
    expect(await run(h, 'alerts on', { channel: 'C2' })).toContain('can only go to a private channel');
    await run(h, 'project sec', { channel: 'G1' });
    expect(await run(h, 'alerts on', { channel: 'G1' })).toContain('Alerts are on');
    await w.api.post('/tasks', { project: 'SEC', title: 'Secret work' });
    await alerts.tick();
    expect(posts().at(-1)).toMatchObject({ channel: 'G1' });
    expect(posts().at(-1).text).toContain('Secret work');
  });

  it('Guests can’t turn them on', async () => {
    const { h } = await setup();
    await run(h, 'project ops');
    expect(await run(h, 'alerts on', { user: 'UGUS' })).toContain('Guests can’t');
  });
});
