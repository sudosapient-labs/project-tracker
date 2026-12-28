/* The agent: a LangChain agent (createAgent, a LangGraph graph underneath) with the tracker tools,
   any read-only MCP tools (Sudopedia), and middleware for the per-channel prompt, confirmations,
   retries and a per-run tool budget.

   Conversations are LangGraph threads, one per Slack thread (or per DM per day), checkpointed in
   SQLite, so a follow-up mention in the same thread continues the conversation, and a change
   waiting for Confirm survives a restart: pressing the button resumes the saved graph.

   Confirmations use humanInTheLoopMiddleware in per-call mode. (Batched mode, the default, drops
   the other tool calls of the same model turn when one is rejected, leaving calls with no result;
   per-call resolves each on its own.) A change is held with its dates pinned to the moments they
   stand for when it's asked (tools.js pinDates), and Confirm runs it with those (an "edit" decision
   when they differ from what the model wrote), so "tomorrow" means the day it was asked. */
import {
  createAgent,
  createMiddleware,
  dynamicSystemPromptMiddleware,
  humanInTheLoopMiddleware,
  initChatModel,
  modelRetryMiddleware,
  toolCallLimitMiddleware,
} from 'langchain';
import { Command } from '@langchain/langgraph';
import { SqliteSaver } from '@langchain/langgraph-checkpoint-sqlite';
import { ChatAnthropic } from '@langchain/anthropic';
import { CONFIRM_POLICIES } from './config.js';
import { ADMIN_TOOLS, TRACKER_TOOLS, pinDates, wouldBeAllowed } from './tools.js';
import { isAdmin } from './people.js';
import { basePrompt, loadSkills, systemPrompt } from './prompt.js';

/* The chat model from a "provider:model" id, through the LLM proxy when one is configured.
   Anthropic models get adaptive thinking and an effort level; any other provider LangChain supports
   works through initChatModel (OpenAI-style providers reach the proxy at /v1). */
export async function chatModel({ id, effort, maxTokens, baseUrl, apiKey }) {
  const [provider, ...rest] = id.includes(':') ? id.split(':') : ['anthropic', id];
  const model = rest.join(':');
  if (provider === 'anthropic')
    return new ChatAnthropic({
      model,
      maxTokens,
      thinking: { type: 'adaptive' },
      outputConfig: { effort },
      ...(baseUrl ? { anthropicApiUrl: baseUrl } : {}),
      ...(apiKey ? { apiKey } : {}),
    });
  return initChatModel(model, {
    modelProvider: provider,
    maxTokens,
    ...(apiKey ? { apiKey } : {}),
    ...(baseUrl ? { configuration: { baseURL: `${baseUrl}/v1` } } : {}),
  });
}

const textOf = m => {
  if (!m) return '';
  if (typeof m.content === 'string') return m.content;
  return (m.content || [])
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join('');
};

/* What a run produced: the reply, the writes waiting for Confirm, the tasks it touched, and the card
   (a json-render spec) to show under the reply, if the agent made one. `asked`: changes already
   pinned when they were first held, still waiting now: they keep those dates. */
async function outcome(result, ctx, asked = []) {
  const pinned = new Map(asked.map(p => [p.toolCallId, p.args]));
  const pending = await Promise.all(
    (result.__interrupt__ || [])
      .filter(i => i.value?.type === 'tool_approval')
      .map(async i => ({
        id: i.id,
        name: i.value.name,
        args: pinned.get(i.value.tool_call_id) || (await pinDates(ctx, i.value.args)),
        toolCallId: i.value.tool_call_id,
      })),
  );
  const last = [...(result.messages || [])].reverse().find(m => m.getType?.() === 'ai');
  return { text: pending.length ? '' : textOf(last).trim(), pending, touched: [...new Set(ctx.touched)], card: ctx.card || null };
}

export async function createSudoAgent({ config, store, model, tools = [], checkpointer }) {
  const base = basePrompt({ name: config.name, skills: loadSkills() });
  const confirm = CONFIRM_POLICIES[config.confirm];
  const agent = createAgent({
    model: model || (await chatModel(config.model)),
    tools: [...TRACKER_TOOLS, ...tools],
    checkpointer: checkpointer || SqliteSaver.fromConnString(config.checkpoints),
    middleware: [
      dynamicSystemPromptMiddleware((_state, runtime) =>
        systemPrompt(base, {
          workspace: store.guidance('workspace'),
          channel: runtime.context?.slack?.channel ? store.guidance(runtime.context.slack.channel) : '',
        }),
      ),
      humanInTheLoopMiddleware({
        interruptMode: 'per_call',
        interruptOn: Object.fromEntries(
          confirm.map(name => [
            name,
            { allowedDecisions: ['approve', 'edit', 'reject'], when: req => wouldBeAllowed(req.runtime.context, name, req.toolCall.args) },
          ]),
        ),
        // An edit only pins dates (see above): the result reads as the change the person confirmed.
        editNotice: '',
      }),
      // Admin tools (the workspace, bots) are offered only to Owners and Admins, as MCP does; the
      // tracker refuses them to anyone else in any case.
      createMiddleware({
        name: 'ToolsForRole',
        wrapModelCall: (request, handler) =>
          isAdmin(request.runtime?.context?.requester) ? handler(request) : handler({ ...request, tools: request.tools.filter(t => !ADMIN_TOOLS.has(t.name)) }),
      }),
      toolCallLimitMiddleware({ runLimit: 25 }),
      modelRetryMiddleware({ maxRetries: 2 }),
    ],
  });

  // A run that takes longer than this is cut off; the conversation then starts a fresh round.
  const RUN_TIMEOUT = 180_000;
  const cfg = (threadId, ctx) => ({ configurable: { thread_id: threadId }, context: ctx, recursionLimit: 60, signal: AbortSignal.timeout(RUN_TIMEOUT) });
  const waitingIn = async threadId => {
    const st = await agent.getState({ configurable: { thread_id: threadId } });
    // A change confirmed while others of the same turn still wait keeps its interrupt in the state,
    // next to its result: that one isn't waiting any more.
    return (st.tasks || []).flatMap(t => (t.result === undefined ? t.interrupts || [] : [])).filter(i => i.value?.type === 'tool_approval');
  };

  return {
    /* A new request in a conversation. The caller makes sure the conversation can take one (see
       `ready`): nothing waiting for Confirm, and no tool call left without a result. */
    async run({ threadId, message, ctx }) {
      const result = await agent.invoke({ messages: [{ role: 'user', content: message }] }, cfg(threadId, ctx));
      return outcome(result, ctx);
    },
    /* The person pressed Confirm (approve) or Cancel on a card showing the interrupts `ids`. Acts on
       those only, and only if exactly those and `rest` (the ones the card said are still to come) are
       waiting; otherwise the card is out of date ({ stale: true }). `pending`: all of them as they
       were asked (run's `pending`, saved with the card), whose pinned dates are the ones made. `why`:
       what the model is told of a rejected one. */
    async resume({ threadId, ids, rest = [], approve, ctx, pending = [], why = 'They pressed Cancel.' }) {
      const waiting = await waitingIn(threadId);
      const now = new Set(waiting.map(i => i.id));
      if (!ids.length || ids.length + rest.length !== now.size || ![...ids, ...rest].every(id => now.has(id))) return { stale: true };
      const deciding = waiting.filter(i => ids.includes(i.id));
      const result = await agent.invoke(new Command({ resume: decide(deciding, approve, why, pending) }), cfg(threadId, ctx));
      return outcome(result, ctx, pending);
    },
    /* Interrupts the saved graph is paused on, if any. */
    waiting: waitingIn,
    /* Whether a new message can go into this conversation: nothing waiting for Confirm, and every
       tool call the model made has its result. (A run cut off mid-step, by a timeout or a restart,
       can leave a call without one, which the model API refuses on every later request.) */
    async ready(threadId) {
      const st = await agent.getState({ configurable: { thread_id: threadId } });
      if ((st.tasks || []).some(t => (t.interrupts || []).length) || (st.next || []).length) return false;
      const messages = st.values?.messages || [];
      const answered = new Set(messages.filter(m => m.getType?.() === 'tool').map(m => m.tool_call_id));
      return messages.every(m => m.getType?.() !== 'ai' || (m.tool_calls || []).every(c => answered.has(c.id)));
    },
    graph: agent,
  };
}

/* Each interrupt's answer: Cancel rejects; Confirm runs the change as shown, with its pinned dates
   (an edit) when they differ from the model's words. */
function decide(interrupts, approve, why, pending = []) {
  const shown = new Map(pending.map(p => [p.id, p.args]));
  const answer = i => {
    if (!approve) return { type: 'reject', message: why };
    const args = shown.get(i.id);
    return args && JSON.stringify(args) !== JSON.stringify(i.value.args) ? { type: 'edit', edited_action: { name: i.value.name, args } } : { type: 'approve' };
  };
  return Object.fromEntries(interrupts.map(i => [i.id, answer(i)]));
}
