/* The project a channel is linked to (in the app's Project settings, the API or `/sudo project`)
   reaches every way of asking the bot in that channel: mentions at the top level and in threads,
   the Create task shortcut and `/sudo new`. A DM or an unlinked channel has none. */
import { describe, expect, it } from 'vitest';
import { PerPerson, harness, tracker } from './helpers.js';

const mention = (h, { channel = 'C1', ts, thread_ts, text = 'file this' }) =>
  h.handlers.onMention({ event: { type: 'app_mention', user: 'UBEA', channel, ts, thread_ts, text: `<@UBOT> ${text}` } }).then(() => h.handlers.idle());

describe('a channel’s project', () => {
  it('reaches the agent for mentions in a channel linked in the app, at the top level and in threads', async () => {
    const w = await tracker();
    await w.api.patch('/projects/WEB', { slackChannel: 'C1' });
    const model = new PerPerson(() => []);
    const h = await harness(w, { model });

    await mention(h, { ts: '1.1' });
    await mention(h, { ts: '2.2', thread_ts: '2.1' });
    await mention(h, { channel: 'C2', ts: '3.1' });
    await h.handlers.onDirectMessage({ event: { channel_type: 'im', user: 'UBEA', channel: 'D1', ts: '4.1', text: 'file this' } });
    await h.handlers.idle();

    const where = model.seen.map(m => /^Where: .*$/m.exec(m)?.[0]);
    expect(where[0]).toMatch(/, linked to project WEB\.$/);
    expect(where[1]).toMatch(/, linked to project WEB\.$/);
    expect(where[2]).not.toContain('linked');
    expect(where[3]).toBe('Where: a direct message with you.');
  });

  it('is the default in the Create task shortcut and /sudo new', async () => {
    const w = await tracker();
    await w.api.patch('/projects/OPS', { slackChannel: 'C1' });
    const h = await harness(w);
    const shownProject = () =>
      h.slack
        .of('views.update')
        .at(-1)
        .view.blocks.find(b => b.block_id === 'project').element.initial_option?.value;

    await h.handlers.onMessageShortcut({
      shortcut: { trigger_id: 't1', user: { id: 'UBEA' }, channel: { id: 'C1' }, message: { ts: '5.1', text: 'The export hangs' } },
    });
    expect(shownProject()).toBe('OPS');

    await h.handlers.onCommand({ command: { text: 'new Write the post', user_id: 'UBEA', channel_id: 'C1', trigger_id: 't2' }, respond: async () => {} });
    expect(shownProject()).toBe('OPS');

    await h.handlers.onCommand({ command: { text: 'new Write the post', user_id: 'UBEA', channel_id: 'C2', trigger_id: 't3' }, respond: async () => {} });
    expect(shownProject()).toBeUndefined();
  });
});
