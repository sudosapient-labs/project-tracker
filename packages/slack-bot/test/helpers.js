/* A real tracker on an in-memory database with a "Sudo Tracker" bot member, a fake Slack Web API
   client that records every call, and the bot's handlers wired to an agent whose model is scripted
   (LangChain's FakeToolCallingModel: one list of tool calls per model turn). */
import { MemorySaver } from '@langchain/langgraph';
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AIMessage } from '@langchain/core/messages';
import { FakeToolCallingModel } from 'langchain';
import { createClient } from '@sudosapient/client';
import { account, apiKey, bot, keyClient, setup } from '../../../test/server/helpers.js';
import { createSudoAgent } from '../src/agent.js';
import { loadConfig } from '../src/config.js';
import { directory, people } from '../src/people.js';
import { openStore } from '../src/store.js';
import { slackContext } from '../src/slack/context.js';
import { createHandlers } from '../src/slack/handlers.js';

export const put = (c, v) => ({ c, id: v.id, k: 'put', v });
export const project = (id, key, extra = {}) => ({
  id,
  key,
  name: 'Project ' + key,
  icon: 'globe',
  color: 'indigo',
  status: 'active',
  team: '',
  lead: null,
  members: [],
  desc: '',
  milestones: [],
  ...extra,
});
const person = (id, name, email, role) => ({ id, name, email, role, team: '', title: '', c: '#6B7280', status: 'invited', tz: '' });

/* Ada (Owner), Bea (Member) and Gus (Guest). WEB is open to the workspace, SEC is private (Ada, who
   made it, and the bot are on it; Bea and Gus aren't), OPS lists Gus (comment). The bot is a Member. */
export async function tracker() {
  const t = setup();
  const ada = await account(t);
  await ada.c.sync([
    put('members', person('mbea', 'Bea Member', 'bea@example.com', 'Member')),
    put('members', person('mgus', 'Gus Guest', 'gus@example.com', 'Guest')),
  ]);
  const bea = await account(t, { name: 'Bea Member', email: 'bea@example.com', invite: t.lastLink('bea@example.com').split('#invite/')[1] });
  const gus = await account(t, { name: 'Gus Guest', email: 'gus@example.com', invite: t.lastLink('gus@example.com').split('#invite/')[1] });
  await ada.c.sync([
    put('projects', project('pweb', 'WEB')),
    put('projects', project('psec', 'SEC', { private: true })),
    put('projects', project('pops', 'OPS', { members: ['mgus'], perms: { mgus: 'Can comment' } })),
  ]);
  const b = await bot(ada.c, { name: 'Sudo Tracker', projects: ['psec'], key: 'Slack', actsForPeople: true });
  const fetch = (url, init) => t.app.request(String(url), init);
  const api = createClient({ url: 'http://app.test', key: b.token, client: 'Slack', fetch });
  return { t, ada: ada.c, bea: bea.c, gus: gus.c, adaId: ada.user.id, botId: b.id, token: b.token, fetch, api };
}

/* `who` ('ada', 'bea', 'gus') saves a time zone of their own (Settings → Date and time); '' clears it. */
export const saveZone = (w, who, tz) => w[who].put('/api/me/state', { prefs: { tz } });
/* The workspace's time zone (Settings → Workspace), set by Ada, the Owner. */
export async function workspaceZone(w, tz) {
  const r = await keyClient(w.t.app, await apiKey(w.ada)).patch('/workspace', { timeZone: tz });
  if (r.status !== 200) throw new Error(`workspace zone: ${r.status}`);
}

/* People of the bot's own Slack workspace (T1, HOME below), and UFOR, someone from another
   organisation in a shared channel whose profile claims Bea's email. */
export const SLACK_USERS = {
  UADA: { team_id: 'T1', real_name: 'Ada Owner', profile: { email: 'ada@example.com' } },
  UBEA: { team_id: 'T1', real_name: 'Bea Member', profile: { email: 'bea@example.com' } },
  UGUS: { team_id: 'T1', real_name: 'Gus Guest', profile: { email: 'gus@example.com' } },
  UOUT: { team_id: 'T1', real_name: 'Out Sider', profile: { email: 'out@elsewhere.com' } },
  UFOR: { team_id: 'T2', real_name: 'Bea Impostor', profile: { email: 'bea@example.com' } },
  UBOT: { team_id: 'T1', real_name: 'Sudo Tracker', is_bot: true, profile: {} },
};
const HOME = { team: 'T1' };

/* The Web API methods the bot calls, recording each one. `thread` messages per "channel:ts". */
export function fakeSlack({ threads = {}, channels = {}, users = SLACK_USERS } = {}) {
  const calls = [];
  let n = 1000;
  const rec = (method, fn) => async args => {
    calls.push({ method, args });
    return fn(args);
  };
  const messages = new Map();
  const slack = {
    calls,
    of: method => calls.filter(c => c.method === method).map(c => c.args),
    message: ts => messages.get(ts),
    users: {
      info: rec('users.info', ({ user }) => (users[user] ? { user: { id: user, ...users[user] } } : Promise.reject(new Error('user_not_found')))),
    },
    conversations: {
      // Like Slack: D… is a DM, G… a private channel, C… a public one, unless `channels` says otherwise.
      info: rec('conversations.info', ({ channel }) => ({
        channel: { id: channel, name: 'general', is_im: channel.startsWith('D'), is_private: /^[DG]/.test(channel), ...channels[channel] },
      })),
      // Like Slack: oldest first, after `oldest`, a page at a time.
      replies: rec('conversations.replies', ({ channel, ts, oldest = '0', limit = 1000, cursor = '0' }) => {
        const all = (threads[`${channel}:${ts}`] || []).filter(m => Number(m.ts) > Number(oldest));
        const end = Number(cursor) + limit;
        const more = end < all.length;
        return { messages: all.slice(Number(cursor), end), has_more: more, response_metadata: { next_cursor: more ? String(end) : '' } };
      }),
    },
    chat: {
      postMessage: rec('chat.postMessage', args => {
        const ts = `${++n}.000100`;
        messages.set(ts, { ...args, ts });
        return { ok: true, ts, channel: args.channel };
      }),
      update: rec('chat.update', args => {
        messages.set(args.ts, { ...messages.get(args.ts), ...args });
        return { ok: true, ts: args.ts };
      }),
      postEphemeral: rec('chat.postEphemeral', () => ({ ok: true })),
      getPermalink: rec('chat.getPermalink', ({ channel, message_ts }) => ({
        permalink: `https://slack.test/archives/${channel}/p${message_ts.replace('.', '')}`,
      })),
      unfurl: rec('chat.unfurl', () => ({ ok: true })),
    },
    views: {
      open: rec('views.open', () => ({ ok: true, view: { id: 'VLOADING' } })),
      update: rec('views.update', ({ view_id }) => ({ ok: true, view: { id: view_id } })),
    },
  };
  return slack;
}

/* The bot, wired to the tracker `w` and a fake Slack. `turns`: the scripted model's tool calls,
   one list per model turn (an empty list ends the run with a text reply). `model`: a real chat
   model instead (the live scenarios). `home`: the bot's own Slack workspace. `store` and `checkpointer`: another harness's, to start the bot
   again on the same saved state (a restart). */
export async function harness(
  w,
  {
    turns = [],
    confirm = 'edits',
    slack = fakeSlack(),
    home = HOME,
    env = {},
    model: real = null,
    store = openStore(':memory:'),
    checkpointer = new MemorySaver(),
  } = {},
) {
  const config = { ...loadConfig({ SLACK_BOT_CONFIRM: confirm, SLACK_BOT_TIMEZONE: 'UTC', ...env }), tracker: { url: 'http://app.test', key: w.token } };
  const model = real || new FakeToolCallingModel({ toolCalls: turns });
  const agent = await createSudoAgent({ config, store, model, checkpointer });
  const dir = directory(w.api, { ttl: 0 });
  const who = people({ slack, store, dir, home, fallbackTz: config.timezone });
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
  return { config, store, checkpointer, agent, handlers, slack };
}

export const call = (name, args, id = `call_${name}_${Math.random().toString(36).slice(2, 8)}`) => ({ name, args, id });

/* Someone @mentions the bot; resolves once it has answered. */
export const mention = (h, { user = 'UADA', channel = 'C1', ts = '100.000001', thread_ts, text = '<@UBOT> do it' } = {}) =>
  h.handlers.onMention({ event: { type: 'app_mention', user, channel, ts, thread_ts, text } }).then(() => h.handlers.idle());
/* The confirmation card's id (its buttons' value) in a message's blocks. */
export const cardId = blocks => blocks?.find(b => b.block_id === 'pending')?.elements[0].value;
/* `user` presses Confirm on card `id`. */
export const confirm = (h, id, user) =>
  h.handlers
    .onAction({ action: { action_id: 'pending_confirm', value: id }, body: { user: { id: user }, channel: { id: 'C1' } }, respond: async () => {} })
    .then(() => h.handlers.idle());

/* A scripted model that answers each person on their own, whatever order runs reach it in (runs at
   the same time): `script(name)` gives the tool calls for the first turn of a request from the person
   named in "Asking: …"; once a tool has answered, it replies "Done." `gate(name)` is awaited before
   each first turn (to hold runs until others catch up). `seen` keeps every request message. */
export class PerPerson extends BaseChatModel {
  constructor(script, { gate } = {}) {
    super({});
    this.script = script;
    this.gate = gate;
    this.seen = [];
  }
  _llmType() {
    return 'per-person';
  }
  bindTools() {
    return this;
  }
  async _generate(messages) {
    const human = [...messages].reverse().find(m => m.getType() === 'human');
    const text = typeof human?.content === 'string' ? human.content : '';
    const name = /^Asking: ([^(]+?) \(/m.exec(text)?.[1] || '';
    const answered = messages.at(-1)?.getType() === 'tool';
    if (!answered) {
      this.seen.push(text);
      await this.gate?.(name);
    }
    const calls = answered ? [] : this.script(name);
    const message = new AIMessage({ content: answered ? 'Done.' : '', tool_calls: calls.map(c => ({ ...c, type: 'tool_call' })) });
    return { generations: [{ text: String(message.content), message }] };
  }
}

/* Every tool result of `h`'s runs from here on, as "name: content". */
export function toolResults(h) {
  const out = [];
  const orig = h.agent.graph.invoke.bind(h.agent.graph);
  h.agent.graph.invoke = async (...a) => {
    const r = await orig(...a);
    out.push(...r.messages.filter(m => m.getType() === 'tool').map(m => `${m.name}: ${m.content}`));
    return r;
  };
  return out;
}
