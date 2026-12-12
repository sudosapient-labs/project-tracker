/* Deleting and other changes from Slack: a change the person can't make is refused before any
   Confirm card (not after they press it), a delete card names the task and warns that undo only
   lasts 10 minutes, and a search in a channel says when it hid private results instead of
   implying they don't exist. Through the bot's own handlers, with a scripted model. */
import { describe, expect, it } from 'vitest';
import { call, harness, tracker } from './helpers.js';

const cardId = blocks => blocks?.find(b => b.block_id === 'pending')?.elements[0].value;
const mention = (h, { user, channel = 'C1', ts }) =>
  h.handlers.onMention({ event: { type: 'app_mention', user, channel, ts, text: '<@UBOT> do it' } }).then(() => h.handlers.idle());
const toolResults = async (h, channel, ts, user, name) => {
  const st = await h.agent.graph.getState({ configurable: { thread_id: h.store.conversation(`${channel}:${ts}:${user}`).threadId } });
  return st.values.messages.filter(m => m.getType() === 'tool' && m.name === name).map(m => String(m.content));
};
const confirm = (h, id, user) =>
  h.handlers
    .onAction({ action: { action_id: 'pending_confirm', value: id }, body: { user: { id: user }, channel: { id: 'C1' } } })
    .then(() => h.handlers.idle());

describe('changes a person may not make are refused before Confirm', () => {
  it('a Guest who can only comment asking to delete a task: refused, no card, task kept', async () => {
    const w = await tracker();
    const t = await w.api.post('/tasks', { project: 'OPS', title: 'Rotate the on-call pager' });
    const h = await harness(w, { turns: [[call('delete', { kind: 'task', ref: t.key })], []] });
    await mention(h, { user: 'UGUS', ts: '200.1' });

    expect(h.slack.of('chat.update').some(u => cardId(u.blocks))).toBe(false);
    expect(await toolResults(h, 'C1', '200.1', 'UGUS', 'delete')).toEqual([expect.stringMatching(/^Not allowed: Gus Guest can't change/)]);
    expect((await w.api.get(`/tasks/${t.key}`)).title).toBe('Rotate the on-call pager');
  });

  it('a Guest who can only comment editing subtasks: refused, no card', async () => {
    const w = await tracker();
    const t = await w.api.post('/tasks', { project: 'OPS', title: 'Rotate the on-call pager' });
    const h = await harness(w, { turns: [[call('edit_subtasks', { key: t.key, add: ['Update the rota'] })], []] });
    await mention(h, { user: 'UGUS', ts: '201.1' });

    expect(h.slack.of('chat.update').some(u => cardId(u.blocks))).toBe(false);
    expect(await toolResults(h, 'C1', '201.1', 'UGUS', 'edit_subtasks')).toEqual([expect.stringMatching(/^Not allowed/)]);
    expect((await w.api.get(`/tasks/${t.key}`)).subtasks || []).toHaveLength(0);
  });

  it('a Member deleting a project they don’t lead: refused, no card, project kept', async () => {
    const w = await tracker();
    const h = await harness(w, { turns: [[call('delete', { kind: 'project', ref: 'WEB' })], []] });
    await mention(h, { user: 'UBEA', ts: '202.1' });

    expect(h.slack.of('chat.update').some(u => cardId(u.blocks))).toBe(false);
    expect(await toolResults(h, 'C1', '202.1', 'UBEA', 'delete')).toEqual([
      expect.stringMatching(/^Not allowed: Only admins and people with full access to WEB/),
    ]);
    expect((await w.api.get('/projects/WEB')).key).toBe('WEB');
  });
});

describe('changes a person may make still get their card', () => {
  it('a Member who leads a project (full access, not an admin) gets the delete card', async () => {
    const w = await tracker();
    const bea = (await w.api.get('/members', { limit: 100 })).data.find(m => m.email === 'bea@example.com');
    const r = await w.ada.sync([
      {
        c: 'projects',
        id: 'pbea',
        k: 'put',
        v: {
          id: 'pbea',
          key: 'BEA',
          name: 'Bea’s project',
          icon: 'globe',
          color: 'indigo',
          status: 'active',
          team: '',
          lead: bea.id,
          members: [],
          desc: '',
          milestones: [],
        },
      },
    ]);
    expect(r.status).toBe(200);
    const h = await harness(w, { turns: [[call('delete', { kind: 'project', ref: 'BEA' })], []] });
    await mention(h, { user: 'UBEA', ts: '209.1' });
    expect(JSON.stringify(h.slack.of('chat.update').find(u => cardId(u.blocks))?.blocks)).toContain('Delete project BEA');
  });

  it('a Guest who can only comment duplicating a task: refused, no card, no copy', async () => {
    const w = await tracker();
    const t = await w.api.post('/tasks', { project: 'OPS', title: 'Rotate the on-call pager' });
    const h = await harness(w, { confirm: 'all', turns: [[call('duplicate', { kind: 'task', ref: t.key })], []] });
    await mention(h, { user: 'UGUS', ts: '210.1' });
    expect(h.slack.of('chat.update').some(u => cardId(u.blocks))).toBe(false);
    expect(await toolResults(h, 'C1', '210.1', 'UGUS', 'duplicate')).toEqual([expect.stringMatching(/^Not allowed: Gus Guest can't change/)]);
    expect((await w.api.get('/tasks', { project: 'OPS' })).data).toHaveLength(1);
  });
});

describe('delete cards', () => {
  it('an admin deleting a project gets a card that says its tasks go too, for good', async () => {
    const w = await tracker();
    await w.api.post('/tasks', { project: 'WEB', title: 'Old landing page' });
    const h = await harness(w, { turns: [[call('delete', { kind: 'project', ref: 'WEB' })], []] });
    await mention(h, { user: 'UADA', ts: '208.1' });

    const card = h.slack.of('chat.update').find(u => cardId(u.blocks));
    const text = JSON.stringify(card.blocks);
    expect(text).toContain('Delete project WEB');
    expect(text).toContain('Deleting a project also deletes all its tasks, files and events, and can’t be undone.');
    expect(text).not.toContain('restored for 10 minutes');
  });

  it('name each task, warn about the 10-minute undo, and delete on Confirm', async () => {
    const w = await tracker();
    const a = await w.api.post('/tasks', { project: 'WEB', title: 'Old landing page' });
    const b = await w.api.post('/tasks', { project: 'WEB', title: 'Unused pricing banner' });
    const h = await harness(w, {
      turns: [[call('delete', { kind: 'task', ref: a.key }), call('delete', { kind: 'task', ref: b.key })], [], []],
    });
    await mention(h, { user: 'UBEA', ts: '203.1' });

    const card = h.slack.of('chat.update').find(u => cardId(u.blocks));
    const text = JSON.stringify(card.blocks);
    expect(text).toContain(`Delete task ${a.key} _Old landing page_`);
    expect(text).toContain(`Delete task ${b.key} _Unused pricing banner_`);
    expect(text).toContain('This deletes 2 items.');
    expect(text).toContain('restored for 10 minutes');

    await confirm(h, cardId(card.blocks), 'UBEA');
    const left = (await w.api.get('/tasks', { project: 'WEB' })).data.map(t => t.key);
    expect(left).not.toContain(a.key);
    expect(left).not.toContain(b.key);
  });

  it('other changes get no delete warning', async () => {
    const w = await tracker();
    const t = await w.api.post('/tasks', { project: 'WEB', title: 'Fix login loop' });
    const h = await harness(w, { turns: [[call('complete_task', { key: t.key })], []] });
    await mention(h, { user: 'UBEA', ts: '204.1' });
    const card = h.slack.of('chat.update').find(u => cardId(u.blocks));
    expect(JSON.stringify(card.blocks)).not.toContain('This deletes');
  });
});

describe('private results in a channel', () => {
  it('search in a public channel says some results were hidden, without naming them; in a DM it shows them', async () => {
    const w = await tracker();
    await w.api.post('/tasks', { project: 'SEC', title: 'Falcon diligence' });
    const h = await harness(w, { turns: [[call('search', { q: 'Falcon' })], [], [call('search', { q: 'Falcon' })], []] });

    await mention(h, { user: 'UADA', ts: '205.1' });
    const [inChannel] = await toolResults(h, 'C1', '205.1', 'UADA', 'search');
    expect(inChannel).toContain('Some results are in private projects');
    expect(inChannel).not.toContain('Falcon diligence');

    await h.handlers.onDirectMessage({
      event: { type: 'message', channel_type: 'im', user: 'UADA', channel: 'D1', ts: '206.1', thread_ts: '206.1', text: 'falcon?' },
    });
    await h.handlers.idle();
    const [inDm] = await toolResults(h, 'D1', '206.1', 'UADA', 'search');
    expect(inDm).toContain('Falcon diligence');
    expect(inDm).not.toContain('Some results are in private projects');
  });

  it('list_tasks across projects in a public channel says the same', async () => {
    const w = await tracker();
    await w.api.post('/tasks', { project: 'SEC', title: 'Falcon diligence' });
    await w.api.post('/tasks', { project: 'WEB', title: 'Fix login loop' });
    const h = await harness(w, { turns: [[call('list_tasks', {})], []] });
    await mention(h, { user: 'UADA', ts: '207.1' });
    const [out] = await toolResults(h, 'C1', '207.1', 'UADA', 'list_tasks');
    expect(out).toContain('Fix login loop');
    expect(out).toContain('Some results are in private projects');
    expect(out).not.toContain('Falcon');
  });
});
