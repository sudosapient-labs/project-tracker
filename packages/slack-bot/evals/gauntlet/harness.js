/* The bot as Slack runs it, minus Slack's network: the real handlers (src/slack/handlers.js), the
   real agent (src/agent.js) on the real model through the LLM proxy, a fake Slack Web API that
   records every call, and the seeded tracker (seed.js). Nothing here posts to Slack or touches a
   deployed tracker.

   send() delivers one Slack event (a DM, or an @mention in a channel), presses Confirm or Cancel on
   any confirmation card the bot shows, and returns what the person saw, which tools the model
   called, the cards it asked to confirm, the model turns and the wall time. */
import { MemorySaver } from '@langchain/langgraph';
import { createSudoAgent, chatModel } from '../../src/agent.js';
import { loadConfig } from '../../src/config.js';
import { directory, people } from '../../src/people.js';
import { openStore } from '../../src/store.js';
import { slackContext } from '../../src/slack/context.js';
import { createHandlers } from '../../src/slack/handlers.js';
import { fakeSlack } from '../../test/helpers.js';
import { SLACK_USERS, ZONE } from './seed.js';

const textOfBlocks = u => {
  if (!u) return '';
  // Every bit of text a person would see: section text, fields, table cells, buttons' labels.
  const SKIP = new Set(['type', 'block_id', 'action_id', 'value', 'style', 'url', 'image_url', 'emoji', 'verbatim']);
  const parts = [];
  const walk = (b, key) => {
    if (typeof b === 'string') return SKIP.has(key) ? undefined : parts.push(b);
    if (Array.isArray(b)) return b.forEach(x => walk(x, key));
    if (b && typeof b === 'object') for (const [k, x] of Object.entries(b)) walk(x, k);
  };
  walk(u.blocks || []);
  return parts.length ? parts.join('\n') : u.text || '';
};

export async function botHarness(w, { confirm = 'edits' } = {}) {
  const slack = fakeSlack({ users: SLACK_USERS });
  const config = {
    ...loadConfig({ ...process.env, SLACK_BOT_CONFIRM: confirm, SLACK_BOT_TIMEZONE: ZONE }),
    tracker: { url: 'http://app.test', key: w.botToken },
  };
  const store = openStore(':memory:');
  const model = await chatModel(config.model);
  const agent = await createSudoAgent({ config, store, model, checkpointer: new MemorySaver() });
  const dir = directory(w.botApi, { ttl: 0 });
  const who = people({ slack, store, dir, home: { team: 'T1' }, fallbackTz: config.timezone });
  const handlers = createHandlers({
    config,
    store,
    agent,
    dir,
    people: who,
    slack,
    reader: slackContext(slack, { botUserId: 'UBOT', botName: config.name, memberOf: async u => (await who.resolve(u)).member || null }),
    fetch: w.fetch,
  });

  let clock = 100;
  const nextTs = () => `${++clock}.000100`;
  const toolCallsOf = async threadId => {
    const st = await agent.graph.getState({ configurable: { thread_id: threadId } });
    return st.values?.messages || [];
  };

  /* One message from Slack user `user`. `channel`: 'D…' for a DM, 'C…'/'G…' for an @mention.
     `thread`: the thread ts to continue (a follow-up), else a new thread is started.
     `decide(pending)`: true to Confirm, false to Cancel (default: Confirm). */
  async function send({ user, channel, text, thread, decide = () => true }) {
    const ts = nextTs();
    const root = thread || ts;
    const before = slack.calls.length;
    const convo = `${channel}:${root}:${user}`;
    const prior = store.conversation(convo).threadId;
    const priorCount = (await toolCallsOf(prior)).length;
    const started = Date.now();
    const event = { user, channel, ts, thread_ts: root, text: channel.startsWith('D') ? text : `<@UBOT> ${text}` };
    if (channel.startsWith('D')) await handlers.onDirectMessage({ event: { ...event, type: 'message', channel_type: 'im' } });
    else await handlers.onMention({ event: { ...event, type: 'app_mention' } });
    await handlers.idle();

    const confirmations = [];
    for (let i = 0; i < 6; i++) {
      const card = [...slack.calls.slice(before)].reverse().find(c => c.method === 'chat.update' && c.args.blocks?.some(b => b.block_id === 'pending'));
      const id = card?.args.blocks.find(b => b.block_id === 'pending').elements[0].value;
      if (!id || confirmations.some(c => c.id === id)) break;
      const held = store.confirmation(String(id));
      const pending = held?.data?.pending || [];
      const approve = !!decide(pending);
      confirmations.push({ id, approve, actions: pending.map(p => ({ name: p.name, args: p.args })) });
      await handlers.onAction({
        action: { action_id: approve ? 'pending_confirm' : 'pending_cancel', value: id },
        body: { user: { id: user }, channel: { id: channel } },
        respond: async () => {},
      });
      await handlers.idle();
    }
    const ms = Date.now() - started;

    const calls = slack.calls.slice(before);
    const updates = calls.filter(c => c.method === 'chat.update' && c.args.channel === channel);
    const told = calls.filter(c => ['chat.postEphemeral', 'chat.postMessage'].includes(c.method) && c.args.channel === channel);
    const last = updates.at(-1)?.args;
    const reply = last ? textOfBlocks(last) : told.map(c => c.args.text).join('\n');

    const threadId = store.conversation(convo).threadId;
    const msgs = threadId === prior ? (await toolCallsOf(threadId)).slice(priorCount) : await toolCallsOf(threadId);
    const ai = msgs.filter(m => m.getType?.() === 'ai');
    const tools = ai.flatMap(m => (m.tool_calls || []).map(c => ({ name: c.name, args: c.args })));
    const results = msgs.filter(m => m.getType?.() === 'tool').map(m => ({ name: m.name, content: String(m.content) }));
    return { ts, thread: root, reply, tools, results, confirmations, turns: ai.length, ms, slackCalls: calls.map(c => c.method) };
  }

  return { send, slack, store, agent, config };
}
