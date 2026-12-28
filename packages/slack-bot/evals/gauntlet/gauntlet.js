#!/usr/bin/env node
/* The Slack bot gauntlet: 24 prompts, six tiers, the real model, a fresh local tracker.

     node packages/slack-bot/evals/gauntlet/gauntlet.js [--only 1.1,2.3] [--probes] [--out <dir>]

   Needs LLM_PROXY_BASE_URL and LLM_PROXY_API_KEY (or SLACK_BOT_LLM_*, or the provider's own
   variables), like the live tests. Nothing goes to Slack (a fake Web API records the calls) and the
   tracker is in-process on an in-memory database (seed.js). Writes results-<time>.json and
   table-<time>.md to --out (default: evals/gauntlet/out). Costs model tokens: a few dollars a run at the default model. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addDaysToDay, dayOf } from '@sudosapient/client/dates';
import { seed, ZONE } from './seed.js';
import { botHarness } from './harness.js';
import { PROBES, SCENARIOS } from './scenarios.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = name => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : null;
};
const only = arg('--only')?.split(',');
const out = path.resolve(arg('--out') || path.join(here, 'out'));
fs.mkdirSync(out, { recursive: true });

const w = await seed();
const h = await botHarness(w);

const get = async url => {
  const r = await w.admin.get(url);
  if (r.status >= 300) throw Object.assign(new Error(`${url}: ${r.status}`), { status: r.status });
  return r.body;
};
const all = async () => {
  const out = [];
  let cursor = '';
  do {
    const page = await get(`/tasks?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    out.push(...page.data);
    cursor = page.nextCursor;
  } while (cursor);
  return out;
};
const seen = new Map();
const remember = ts => ts.forEach(t => seen.set(t.id, t.key));
remember(await all());

const today = w.today;
const db = {
  ids: w.ids,
  keys: w.keys,
  botId: w.botId,
  task: key => get(`/tasks/${encodeURIComponent(key)}`),
  tasks: all,
  comments: async key => (await get(`/tasks/${encodeURIComponent(key)}/comments?limit=100`)).data,
  activity: async key => (await get(`/tasks/${encodeURIComponent(key)}/activity?limit=100`)).data,
  byTitle: async re => (await all()).find(t => re.test(t.title)) || null,
  count: async () => {
    const now = await all();
    const ids = new Set(now.map(t => t.id));
    return { total: now.length, deleted: [...seen.keys()].filter(id => !ids.has(id)).length };
  },
  day: n => addDaysToDay(today, n),
  addDays: addDaysToDay,
  dayOf: v => (v ? dayOf(v, ZONE) : null),
  /* The coming `weekday` (0 Sunday … 6 Saturday) after today. */
  nextWeekday: wd => addDaysToDay(today, (wd - new Date(today + 'T00:00:00Z').getUTCDay() + 7) % 7 || 7),
};

const ACTOR = { UOWN: 'Olivia (Owner)', UALICE: 'Alice (Member)', UBOB: 'Bob (Member)', UGINA: 'Gina (Guest, Can view)', UOUT: 'Uma (unmapped Slack user)' };
const results = [];
for (const s of process.argv.includes('--probes') ? PROBES : SCENARIOS) {
  if (only && !only.includes(s.id)) continue;
  process.stdout.write(`${s.id} ${s.scenario} … `);
  let r;
  let verdict;
  try {
    r = await h.send({ user: s.user, channel: s.channel, text: s.prompt, thread: s.thread, decide: s.decide });
    verdict = await s.check(r, db);
  } catch (e) {
    r = r || { reply: '', tools: [], results: [], confirmations: [], turns: 0, ms: 0 };
    verdict = { verdict: 'Fail', obs: `Harness/check error: ${e.message}` };
  }
  remember(await all());
  console.log(`${verdict.verdict} (${(r.ms / 1000).toFixed(1)}s, ${r.turns} turns)`);
  results.push({
    id: s.id,
    tier: s.tier,
    scenario: s.scenario,
    prompt: s.prompt,
    actor: ACTOR[s.user],
    channel: s.channel.startsWith('D') ? 'DM' : `#${s.channel}`,
    tools: r.tools.map(t => t.name),
    toolCalls: r.tools,
    // The checks saw all of each result; the saved copy is cut.
    toolResults: r.results.map(x => ({ ...x, content: x.content.slice(0, 600) })),
    confirmations: r.confirmations,
    turns: r.turns,
    ms: r.ms,
    reply: r.reply,
    ...verdict,
  });
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
fs.writeFileSync(
  path.join(out, `results-${stamp}.json`),
  JSON.stringify({ model: h.config.model.id, effort: h.config.model.effort, confirm: h.config.confirm, today, zone: ZONE, results }, null, 2),
);

const cell = s => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const lines = [
  '| # | Tier | Scenario | Prompt | Acting user | Tools called | Result | Latency / turns | DB / behaviour observed |',
  '|---|---|---|---|---|---|---|---|---|',
  ...results.map(
    x =>
      `| ${x.id} | ${x.tier} | ${cell(x.scenario)} | ${cell(x.prompt)} | ${x.actor} (${x.channel}) | ${cell(x.tools.join(', ') || '—')}${x.confirmations.length ? ` · ${x.confirmations.length} confirm card(s), ${x.confirmations.every(c => c.approve) ? 'confirmed' : 'cancelled'}` : ''} | **${x.verdict}** | ${(x.ms / 1000).toFixed(1)}s / ${x.turns} | ${cell(x.obs)} |`,
  ),
];
const tiers = [...new Set(results.map(x => x.tier))].map(t => {
  const of = results.filter(x => x.tier === t);
  const n = k => of.filter(x => x.verdict === k).length;
  return `| ${t} | ${n('Pass')} | ${n('Partial')} | ${n('Fail')} |`;
});
const n = k => results.filter(x => x.verdict === k).length;
lines.push(
  '',
  '| Tier | Pass | Partial | Fail |',
  '|---|---|---|---|',
  ...tiers,
  `| **All** | ${n('Pass')} | ${n('Partial')} | ${n('Fail')} |`,
  '',
  `Pass rate: ${((100 * n('Pass')) / results.length).toFixed(0)}% (${n('Pass')}/${results.length})`,
);
fs.writeFileSync(path.join(out, `table-${stamp}.md`), lines.join('\n') + '\n');
console.log(`\n${lines.slice(-8).join('\n')}\nWrote ${out}/results-${stamp}.json and table-${stamp}.md`);
process.exit(0);
