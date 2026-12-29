/* Project alerts: a channel linked to a project (links.js) gets a message for each new task and
   each change to one (status, assignee, due, comments, files, …), read from the project's activity
   in the tracker every `every` ms. Linking a channel turns them on, from then; `/sudo alerts off`
   turns them off and `/sudo alerts on` back on. Several changes to one task since the last check are
   one message. The bot reads the activity with its own key, so the project must be one it can open,
   and a private project's alerts go only to a private channel linked to it (shownHere), whoever
   linked it and however. */
import { isTimed } from '@sudosapient/client/dates';
import { shownHere } from './people.js';
import { channelProject } from './links.js';
import { esc, when } from './slack/format.js';

export const ALERT_EVERY = 30_000;
// Most checks find nothing new, so the first page is short; any news on it reads full pages after it.
const FIRST_PAGE = 10;
const PAGE = 100;
// Activity read per check, at most: past this, the oldest are dropped and the message says so.
const MAX_PAGES = 6;
// Posted entries remembered per channel: more than one check reads.
const KEEP_SEEN = 1000;

export function projectAlerts({ api, store, slack, dir, reader, tz = 'UTC', log = console, every = ALERT_EVERY }) {
  /* Entries newer than where the channel's last check got to, oldest first. */
  async function fresh(a) {
    const seen = new Set(a.seen);
    const out = [];
    let cursor;
    let more = false;
    for (let i = 0; i < MAX_PAGES; i++) {
      const r = await api.get('/activity', { project: a.project, limit: i ? PAGE : FIRST_PAGE, ...(cursor ? { cursor } : {}) });
      const page = r.data.filter(e => e.at >= a.since && !seen.has(e.id));
      out.push(...page);
      // Newest first: once a full page reaches back past `since`, there's nothing older to read. The
      // order is when the tracker saved each entry, but `at` is its author's clock, which may be
      // minutes behind, so an old-looking entry on the short page can have new ones below it: that
      // page ends the check only when nothing on it is new.
      if (!r.nextCursor || (i ? page.length < r.data.length : !page.length)) break;
      cursor = r.nextCursor;
      more = i === MAX_PAGES - 1;
    }
    return { entries: out.reverse(), more };
  }

  async function nameOf(id) {
    return (await dir.member(id))?.name || 'Someone';
  }

  /* What an entry says after its verb. A due or start set to a time is worded by the tracker on one
     clock ("to Nov 10, 5:00 PM"); a channel is read on many, so it's shown on each reader's. */
  const words = e => (isTimed(e.when) ? `${e.extra.startsWith('to ') ? 'to ' : ''}${when(e.when, tz)}` : esc(e.extra));

  /* One message per task: what was done to it, in order. Entries without a task (the project
     itself) get one message together. */
  async function messages(project, entries) {
    const groups = new Map();
    for (const e of entries) {
      const k = e.task || '';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(e);
    }
    const out = [];
    for (const [taskId, es] of groups) {
      const lines = [];
      for (const e of es) {
        const it = taskId ? ' it' : '';
        const via = e.via ? ` _(via ${esc(e.via)})_` : '';
        lines.push(`• ${esc(await nameOf(e.by))} ${esc(e.verb)}${it}${e.extra ? ` ${words(e)}` : ''}${via}`);
      }
      let head = `*${esc(project.name)}*`;
      if (taskId) {
        const key = es.find(e => e.taskKey)?.taskKey;
        const t = key ? await api.get(`/tasks/${encodeURIComponent(key)}`).catch(() => null) : null;
        const created = es.some(e => e.verb === 'created');
        const title = t ? `<${t.url}|${esc(t.key)} ${esc(t.title)}>` : esc(key || 'A deleted task');
        head = `${created ? '🆕 New task' : '✏️ Updated'} in *${esc(project.name)}*: *${title}*`;
        // A new task's assignee and due date, so the channel sees who has it without opening it.
        if (created && t) {
          const facts = [t.assignee ? `👤 ${esc(await nameOf(t.assignee))}` : 'Unassigned', t.due ? `📅 ${when(t.due, tz)}` : null].filter(Boolean);
          head += `\n${facts.join('  ·  ')}`;
        }
      }
      out.push(`${head}\n${lines.join('\n')}`);
    }
    return out;
  }

  /* One check of every channel with alerts on. Each channel's place is saved after its messages
     are posted, so a failure part way through tries again next time instead of skipping. */
  async function tick() {
    try {
      await follow();
    } catch (e) {
      log.error('reading channel links failed', e);
      return;
    }
    for (const a of store.alerts()) {
      try {
        const linked = await channelProject(dir, store, a.channel);
        // The channel was unlinked or linked elsewhere: its place goes too, so linking it again
        // starts from then instead of posting everything in between.
        if (linked !== a.project) {
          store.setAlerts(a.channel, null);
          continue;
        }
        const project = await dir.project(a.project);
        // Not while they're off, or if the bot can no longer open the project.
        if (a.off || !project) continue;
        const ch = await reader.channel(a.channel);
        if (!shownHere(project, { dm: ch.dm, private: ch.private, project: linked })) continue;
        const { entries, more } = await fresh(a);
        if (!entries.length) continue;
        const texts = await messages(project, entries);
        if (more) texts.unshift(`_Lots happened in *${esc(project.name)}* at once; these are the latest ${entries.length} changes._`);
        for (const text of texts) await slack.chat.postMessage({ channel: a.channel, text, unfurl_links: false, unfurl_media: false });
        const last = entries.at(-1).at;
        // The last one saved needn't have the latest `at` (see fresh), so the ones past it are remembered
        // too, or the next check would post them again.
        const ids = entries.filter(e => e.at >= last).map(e => e.id);
        store.advanceAlerts(a.channel, last, [...a.seen, ...ids].slice(-KEEP_SEEN));
      } catch (e) {
        log.error(`alerts for ${a.channel} failed`, e);
      }
    }
  }

  /* Alerts for each channel linked in the tracker, from when the link is first seen. */
  async function follow() {
    for (const p of await dir.projects())
      if (p.slackChannel && !p.archived && store.alertsOf(p.slackChannel)?.project !== p.key) store.setAlerts(p.slackChannel, p.key, 'link');
  }

  let timer = null;
  let running = null;
  return {
    tick,
    start() {
      if (timer) return;
      timer = setInterval(() => {
        // A slow check isn't started over by the next one.
        running ??= tick().finally(() => (running = null));
      }, every);
      timer.unref?.();
    },
    async stop() {
      clearInterval(timer);
      timer = null;
      await running;
    },
  };
}
