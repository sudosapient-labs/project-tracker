/* The Slack agent has every tool the MCP server has, and runs each one as the person asking: the
   tracker gets the bot's key with Sudo-Acting-For, so it checks that person's role, projects and share
   level, never the bot's. Same harness as bot.test.js: Ada (Owner), Bea (Member), Gus (Guest; Can
   comment on OPS); WEB open, SEC private (the bot is on it, Bea and Gus aren't). */
import { describe, expect, it } from 'vitest';
import { FakeToolCallingModel } from 'langchain';
import { TOOLS as MCP } from '@sudosapient/mcp/tools';
import { ADMIN_TOOLS, TRACKER_TOOLS } from '../src/tools.js';
import { CONFIRM_POLICIES } from '../src/config.js';
import { call, harness, tracker } from './helpers.js';

/* A DM from `user` (only they see the answers, so private projects may be shown). */
const dm = (h, { user = 'UADA', ts = '500.000001', text = 'do it' } = {}) =>
  h.handlers.onDirectMessage({ event: { channel_type: 'im', user, channel: 'D1', ts, text } }).then(() => h.handlers.idle());
const mention = (h, { user = 'UADA', ts = '600.000001' } = {}) =>
  h.handlers.onMention({ event: { type: 'app_mention', user, channel: 'C1', ts, text: '<@UBOT> do it' } }).then(() => h.handlers.idle());
/* Every tool result of the runs, as "name: content". */
const toolResults = h => {
  const out = [];
  const orig = h.agent.graph.invoke.bind(h.agent.graph);
  h.agent.graph.invoke = async (...a) => {
    const r = await orig(...a);
    out.push(...r.messages.filter(m => m.getType() === 'tool').map(m => `${m.name}: ${String(m.content).replace(/\n/g, ' ')}`));
    return r;
  };
  return out;
};
/* Run `calls` (one model turn) for `user` in a DM with nothing waiting for Confirm; the tool results. */
async function run(w, user, calls, { where = dm, confirm = 'none' } = {}) {
  const h = await harness(w, { confirm, turns: [calls, []] });
  const results = toolResults(h);
  await where(h, { user });
  return { h, out: results.join('\n') };
}

describe('every capability of the API and MCP', () => {
  it('has each MCP tool, plus link_thread and show_card', () => {
    const names = TRACKER_TOOLS.map(t => t.name).sort();
    expect(names).toEqual([...Object.keys(MCP), 'link_thread', 'show_card'].sort());
    expect(new Set(names).size).toBe(names.length);
    // Every write waits for Confirm under `all`, and the admin tools are the MCP server's.
    const writes = Object.keys(MCP).filter(n => !MCP[n].annotations.readOnlyHint);
    expect(new Set(CONFIRM_POLICIES.all)).toEqual(new Set([...writes, 'link_thread']));
    expect([...ADMIN_TOOLS].sort()).toEqual(['list_bots', 'manage_bot', 'update_workspace']);
  });

  it('creates a project from a template with milestones, links its Slack channel, shares and archives it', async () => {
    const w = await tracker();
    const { out } = await run(w, 'UADA', [
      call('create_project', {
        name: 'Launch',
        key: 'LCH',
        template: 'software',
        milestones: [{ name: 'Beta', date: '2026-12-20' }],
        private: true,
      }),
    ]);
    expect(out).toContain('"key":"LCH"');
    const p = await w.api.get('/projects/LCH').catch(() => null);
    // The bot isn't on it: it's Ada's, made by her through Slack.
    expect(p).toBe(null);
    const made = (await w.ada.get('/api/bootstrap')).body.data.projects.find(x => x.key === 'LCH');
    expect(made).toMatchObject({ name: 'Launch', private: true, milestones: [{ name: 'Beta', date: '2026-12-20' }] });

    const second = await run(w, 'UADA', [
      call('update_project', { project: 'LCH', slackChannel: 'C0LAUNCH', status: 'active' }),
      call('share_project', { project: 'LCH', add: [{ who: 'bea@example.com', permission: 'Can comment' }] }),
    ]);
    expect(second.out).not.toContain('refused');
    const after = (await w.ada.get('/api/bootstrap')).body.data.projects.find(x => x.key === 'LCH');
    expect(after.slackChannel).toBe('C0LAUNCH');
    expect(after.members).toContain('mbea');
    expect(after.perms.mbea).toBe('Can comment');

    // Bea can comment on it now, not edit it: the tracker decides, as in the app.
    const t = (await run(w, 'UADA', [call('create_task', { project: 'LCH', title: 'Write the launch post' })])).out;
    const key = /"key":"(LCH-\d+)"/.exec(t)[1];
    const bea = await run(w, 'UBEA', [call('update_task', { key, title: 'Renamed' }), call('comment', { key, text: 'On it' })]);
    expect(bea.out).toMatch(/update_task: Not allowed: Bea Member can't change LCH-\d+/);
    expect(bea.out).toMatch(/comment: .*"task":"LCH-\d+"/);

    await run(w, 'UADA', [call('update_project', { project: 'LCH', archived: true })]);
    expect((await w.ada.get('/api/bootstrap')).body.data.projects.find(x => x.key === 'LCH').archived).toBe(true);
  });

  it('sets and clears every task field: labels, start, estimate, recurrence, dependencies', async () => {
    const w = await tracker();
    const dep = await w.api.post('/tasks', { project: 'WEB', title: 'Design' });
    const t = await w.api.post('/tasks', { project: 'WEB', title: 'Build' });
    await run(w, 'UADA', [
      call('update_task', {
        key: t.key,
        labels: ['bug'],
        start: '2026-12-01',
        due: '2026-12-05 17:00',
        estimate: '3d',
        recurrence: 'Weekly',
        dependsOn: [dep.key],
      }),
    ]);
    let now = await w.api.get(`/tasks/${t.key}`);
    expect(now).toMatchObject({ labels: ['bug'], start: '2026-12-01', estimate: '3d', recurrence: 'Weekly', dependsOn: [dep.id] });
    expect(now.due).toMatch(/^2026-12-05T/);
    await run(w, 'UADA', [call('update_task', { key: t.key, labels: [], start: '', due: '', estimate: '', recurrence: 'none', dependsOn: [] })]);
    now = await w.api.get(`/tasks/${t.key}`);
    expect(now).toMatchObject({ labels: [], start: null, due: null, estimate: null, recurrence: null, dependsOn: [] });
  });

  it('adds subtasks, writes a subtask note, archives, duplicates, deletes and undeletes a task', async () => {
    const w = await tracker();
    const t = await w.api.post('/tasks', { project: 'WEB', title: 'Release' });
    await run(w, 'UADA', [call('edit_subtasks', { key: t.key, add: ['Tag', 'Publish'] })]);
    const [tag] = (await w.api.get(`/tasks/${t.key}`)).subtasks;
    await run(w, 'UADA', [call('edit_subtasks', { key: t.key, update: [{ id: tag.id, done: true, note: 'v1.2.0' }] })]);
    expect((await w.api.get(`/tasks/${t.key}`)).subtasks[0]).toMatchObject({ title: 'Tag', done: true, note: 'v1.2.0' });

    const dup = (await run(w, 'UADA', [call('duplicate', { kind: 'task', ref: t.key })])).out;
    expect(dup).toMatch(/"key":"WEB-\d+"/);
    await run(w, 'UADA', [call('update_task', { key: t.key, archived: true })]);
    expect((await w.api.get(`/tasks/${t.key}`)).archived).toBe(true);
    await run(w, 'UADA', [call('delete', { kind: 'task', ref: t.key })]);
    await expect(w.api.get(`/tasks/${t.key}`)).rejects.toMatchObject({ status: 404 });
    await run(w, 'UADA', [call('undelete', { kind: 'task', id: t.id })]);
    expect((await w.api.get(`/tasks/${t.key}`)).title).toBe('Release');
  });

  it('reads and acts on the person’s own notifications, events, views and settings', async () => {
    const w = await tracker();
    const { out } = await run(w, 'UBEA', [
      call('manage_event', { action: 'create', title: 'Retro', date: '2026-12-12 10:00', project: 'WEB' }),
      call('manage_view', { action: 'create', project: 'WEB', name: 'Bugs', type: 'list' }),
      call('update_settings', { profile: { title: 'Engineer' } }),
      call('list_notifications', {}),
      call('get_settings', {}),
    ]);
    expect(out).not.toMatch(/refused|Not allowed|Wrong arguments/);
    expect(out).toContain('Retro');
    expect(out).toContain('Bugs');
    // The settings are Bea's own, not the bot's.
    expect((await w.bea.get('/api/bootstrap')).body.data.members.find(m => m.id === 'mbea').title).toBe('Engineer');
  });

  it('reaches projects the person is on even when the bot isn’t', async () => {
    const w = await tracker();
    await w.ada.sync([
      {
        c: 'projects',
        id: 'pbea',
        k: 'put',
        v: {
          id: 'pbea',
          key: 'BEA',
          name: 'Bea’s',
          icon: 'globe',
          color: 'indigo',
          status: 'active',
          team: '',
          lead: 'mbea',
          members: ['mbea'],
          desc: '',
          milestones: [],
          private: true,
        },
      },
    ]);
    const made = await run(w, 'UBEA', [call('create_task', { project: 'BEA', title: 'Mine' })]);
    expect(made.out).toMatch(/"key":"BEA-\d+"/);
    const { out } = await run(w, 'UBEA', [call('list_tasks', { project: 'BEA' })]);
    expect(out).toContain('"title":"Mine"');
    // The bot itself still can't open it.
    await expect(w.api.get('/projects/BEA')).rejects.toMatchObject({ status: 404 });
  });
});

describe('access control, enforced by the tracker for the person asking', () => {
  it('refuses Guests and viewers the changes their share level doesn’t allow', async () => {
    const w = await tracker();
    const t = await w.api.post('/tasks', { project: 'OPS', title: 'Rotate keys' });
    const { out } = await run(w, 'UGUS', [
      call('edit_subtasks', { key: t.key, add: ['Sneaky'] }),
      call('delete', { kind: 'task', ref: t.key }),
      call('create_project', { name: 'Guest project' }),
      call('manage_event', { action: 'create', title: 'x', date: '2026-12-12', project: 'OPS' }),
      call('comment', { key: t.key, text: 'Can comment, so this works' }),
    ]);
    const lines = out.split('\n');
    for (const name of ['edit_subtasks', 'delete', 'create_project', 'manage_event'])
      expect(lines.find(l => l.startsWith(`${name}:`))).toMatch(/^[a-z_]+: (Not allowed|The tracker refused this \(403)/);
    expect(lines.find(l => l.startsWith('comment:'))).toContain(`"task":"${t.key}"`);
    const now = await w.api.get(`/tasks/${t.key}`);
    expect(now.subtasks).toEqual([]);
  });

  it('never opens a private project to someone who isn’t on it, though the bot is', async () => {
    const w = await tracker();
    const t = await w.api.post('/tasks', { project: 'SEC', title: 'Rotate root keys' });
    const { out } = await run(w, 'UBEA', [
      call('get_task', { key: t.key }),
      call('edit_subtasks', { key: t.key, add: ['x'] }),
      call('list_activity', { project: 'SEC' }),
      call('list_files', { task: t.key }),
      call('delete', { kind: 'project', ref: 'SEC' }),
    ]);
    expect(out).not.toContain('Rotate root keys');
    expect(out.split('\n').filter(l => /^[a-z_]+: Not allowed: There's no (task|project)/.test(l))).toHaveLength(5);
    expect((await w.api.get(`/tasks/${t.key}`)).subtasks).toEqual([]);
    // Straight to the tracker, past the bot's checks: still refused for Bea.
    const { createClient } = await import('@sudosapient/client');
    const asBea = createClient({ url: 'http://app.test', key: w.token, fetch: w.fetch, actingFor: 'mbea' });
    await expect(asBea.get(`/tasks/${t.key}`)).rejects.toMatchObject({ status: 404 });
    await expect(asBea.del('/projects/SEC')).rejects.toMatchObject({ status: 404 });
  });

  it('refuses admin actions to non-admins, and runs them for Owners', async () => {
    const w = await tracker();
    const bea = await run(w, 'UBEA', [
      call('update_workspace', { name: 'Bea Inc' }),
      call('manage_member', { action: 'update', who: 'gus@example.com', role: 'Admin' }),
      call('manage_member', { action: 'remove', who: 'gus@example.com' }),
      call('manage_bot', { action: 'create', name: 'Bea bot' }),
      call('list_bots', {}),
    ]);
    expect(bea.out.split('\n').filter(l => /: The tracker refused this \(403/.test(l))).toHaveLength(5);
    const ws = await w.api.get('/workspace');
    expect(ws.name).not.toBe('Bea Inc');
    expect((await w.api.get('/members/mgus')).role).toBe('Guest');

    const ada = await run(w, 'UADA', [
      call('manage_member', { action: 'update', who: 'gus@example.com', title: 'Contractor' }),
      call('update_workspace', { name: 'Sudo HQ' }),
    ]);
    expect(ada.out).not.toMatch(/refused|Not allowed/);
    expect((await w.api.get('/members/mgus')).title).toBe('Contractor');
    expect((await w.api.get('/workspace')).name).toBe('Sudo HQ');
  });

  it('offers admin tools only to Owners and Admins', async () => {
    const w = await tracker();
    const seen = [];
    class Capture extends FakeToolCallingModel {
      bindTools(tools) {
        seen.push(tools.map(t => t.name));
        return super.bindTools(tools);
      }
    }
    for (const user of ['UBEA', 'UADA']) {
      const h = await harness(w, { model: new Capture({ toolCalls: [[]] }) });
      await dm(h, { user });
    }
    const [bea, ada] = seen.filter(s => s.length);
    expect(bea).not.toContain('update_workspace');
    expect(bea).not.toContain('manage_bot');
    expect(bea).toContain('create_project');
    expect(ada).toContain('update_workspace');
  });

  it('holds deletes and member changes for Confirm, and asks only when they’d be allowed', async () => {
    const w = await tracker();
    const t = await w.api.post('/tasks', { project: 'WEB', title: 'Old' });
    const h = await harness(w, { turns: [[call('delete', { kind: 'task', ref: t.key })], []] });
    await mention(h, { user: 'UADA' });
    expect(JSON.stringify(h.slack.of('chat.update').at(-1).blocks)).toContain('"block_id":"pending"');
    expect((await w.api.get(`/tasks/${t.key}`)).title).toBe('Old');
    // Bea can't change the workspace: refused at once, nobody asked to confirm it.
    const h2 = await harness(w, { turns: [[call('update_workspace', { name: 'x' })], []] });
    const results = toolResults(h2);
    await mention(h2, { user: 'UBEA', ts: '700.000001' });
    expect(JSON.stringify(h2.slack.of('chat.update'))).not.toContain('"block_id":"pending"');
    expect(results.join('\n')).toContain('update_workspace: The tracker refused this (403');
  });

  it('keeps private work out of channels: cross-project lists need a project there, not in a DM', async () => {
    const w = await tracker();
    await w.api.post('/tasks', { project: 'SEC', title: 'Rotate root keys', assignee: 'ada@example.com' });
    const channel = await run(w, 'UADA', [call('list_my_work', {}), call('list_activity', { project: 'SEC' })], { where: mention });
    expect(channel.out).toContain('list_my_work: Not allowed: Some projects the person asking can open are private');
    expect(channel.out).toMatch(/list_activity: Not allowed: That's in a private project/);
    expect(channel.out).not.toContain('Rotate root keys');
    const direct = await run(w, 'UADA', [call('list_my_work', {})]);
    expect(direct.out).toContain('Rotate root keys');
  });
});
