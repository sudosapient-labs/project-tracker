// @ts-check
/* Notifications: in-app records (pushed live to the recipient) plus email, both gated by the
   recipient's notification preferences (Settings → Notifications). */
import { newId } from './lib/crypto.js';
import { canSeeProject } from '../src/core/access.js';
import { findMentions } from '../src/core/mentions.js';
import { wantsPush } from '../src/core/push-prefs.js';
import { APP_NAME } from '../packages/client/values.js';

export const DEFAULT_NOTIF_PREFS = {
  email_mention: true,
  email_assign: true,
  email_comment: false,
  email_digest: false,
  push_mention: true,
  push_assign: true,
  push_comment: true,
  push_due: true,
  mention_all: true,
  mention_team: true,
  mention_ws: false,
  assign_self: true,
  assign_status: true,
  assign_over: true,
};
export const notifPrefs = (repo, uid) => ({ ...DEFAULT_NOTIF_PREFS, ...repo.userState(uid).notifPrefs });

/* Which preference allows each kind of notification in the app, and which sends it by email. */
const GATE = {
  mention: 'mention_all',
  team: 'mention_team',
  everyone: 'mention_ws',
  assign: 'assign_self',
  status: 'assign_status',
  overdue: 'assign_over',
  due: 'push_due',
};
const EMAIL = { mention: 'email_mention', team: 'email_mention', everyone: 'email_mention', assign: 'email_assign', comment: 'email_comment' };
// Push → … preferences. Access requests push while any kind of push is on (`true`); status changes
// stay in the inbox.
const PUSH = {
  mention: 'push_mention',
  team: 'push_mention',
  everyone: 'push_mention',
  assign: 'push_assign',
  comment: 'push_comment',
  due: 'push_due',
  overdue: 'push_due',
  access: true,
};

/* One line saying what happened, used as the push title, the email subject and the digest line.
   Key information first, and always a complete phrase: "Ada mentioned you in WEB-12: Fix login",
   "WEB-12 is due tomorrow: Fix login" (from the server itself, `who` is null), "Ada moved WEB-12 to
   Review: Fix login", "Ada requested access to Website". `text` is the notification's verb phrase
   ("mentioned you in", "is overdue", "moved to Review"). `about` says the notification was about
   a task: when `t` is missing then, the task has since been deleted, and the line says so without
   naming it. */
export function notifLine(who, text, t = null, about = !!t) {
  // "moved to Review" names its task between the verb and where it went.
  const moved = /^moved to (.+)$/.exec(text);
  const say = (/** @type {string} */ name) => (moved ? `moved ${name} to ${moved[1]}` : `${text} ${name}`);
  if (t) return who ? `${who} ${say(t.key)}: ${t.title}` : `${t.key} ${text}: ${t.title}`;
  if (about) return who ? `${who} ${say('a task that’s since been deleted')}` : `A task that’s since been deleted ${text}`;
  return [who, text].filter(Boolean).join(' ');
}

/* SQL for the notifications a reader may still see: those about no project, or about one in the JSON
   array of project ids bound to `?` (the projects they can see now). The project is the
   notification's own, else its task's. Someone taken off a private project stops seeing what its
   notifications say. Access requests (`access: true`) stay: the Owner gets those for private
   projects they can't open. Shared by the app's bootstrap, the data export and
   /api/v1/notifications. */
export const NOTIF_VISIBLE = `json_extract(notifications.data, '$.access') = 1 OR COALESCE(
    json_extract(notifications.data, '$.project'),
    (SELECT project_id FROM tasks WHERE tasks.id = json_extract(notifications.data, '$.task')),
    ''
  ) IN (SELECT value FROM json_each(?) UNION ALL SELECT '')`;

/* `reason` picks the preference; `n` is the record the inbox renders ({ type, task, project, text, snippet }).
   Pass the task itself as `task` when it may not be saved yet (e.g. while it's being created).
   Nothing is sent about a project the recipient can't see, except an access request to its lead.
   ctx needs { repo, uid, now, changes } and, for email, { mailer, config }. */
export function notify(ctx, to, reason, n, task = null) {
  if (!to || to === ctx.uid) return null;
  const { repo } = ctx;
  const m = repo.get('members', to);
  // Bots get no notifications, emails or push: nobody reads them.
  if (!m || m.status !== 'active' || m.kind === 'bot') return null;
  const prefs = notifPrefs(repo, to);
  if (GATE[reason] && prefs[GATE[reason]] === false) return null;
  const t = task || (n.task && repo.get('tasks', n.task));
  const pid = t?.project || n.project;
  if (pid && reason !== 'access' && !canSeeProject(repo.get('projects', pid), m)) return null;
  const row = {
    id: newId('n'),
    type: n.type,
    by: ctx.uid || null,
    task: n.task || null,
    project: n.project || null,
    text: n.text,
    snippet: n.snippet || '',
    at: ctx.now,
    read: false,
    ...(reason === 'access' ? { access: true } : {}),
  };
  repo.put('notifs', row, to);
  const who = ctx.uid ? repo.get('members', ctx.uid)?.name || 'Someone' : null;
  const want = PUSH[reason];
  const headline = notifLine(who, n.text, t);
  // Sent by engine.publish once the change is committed. Phones cut titles short, so the title is
  // the whole headline (who, what, which task first) and the body adds the comment or details.
  const push = (want === true ? wantsPush(prefs) : want && prefs[want])
    ? {
        title: headline,
        body: n.snippet && n.snippet !== t?.title ? n.snippet : t ? repo.get('projects', t.project)?.name || '' : '',
        tag: row.id,
        url: t ? `/#task/${t.key}` : '/#inbox',
      }
    : null;
  ctx.changes.push({ c: 'notifs', id: row.id, v: row, uid: to, ...(push ? { push } : {}) });

  if (ctx.mailer && EMAIL[reason] && prefs[EMAIL[reason]]) {
    ctx.mailer.queue({
      to: m.email,
      subject: headline.slice(0, 200),
      intro: n.snippet ? `${headline}\n\n“${n.snippet}”` : headline,
      action: t ? 'Open task' : `Open ${APP_NAME}`,
      link: `${ctx.config.appUrl}/#${t ? `task/${t.key}` : 'inbox'}`,
      outro: 'You can change which emails you get in Settings → Notifications.',
    });
  }
  return row;
}

/* People an @mention in `text` reaches: named members, members of a named team, or everyone. Bots
   can't be mentioned. */
export function mentioned(repo, text) {
  const out = new Map();
  const everyone = repo.all('members');
  const teams = repo.all('teams');
  const named = new Set(findMentions(text, [...everyone, ...teams]).flatMap(x => x.who));
  const members = everyone.filter(m => m.status === 'active' && m.kind !== 'bot');
  for (const m of members) if (named.has(m)) out.set(m.id, 'mention');
  for (const t of teams) if (named.has(t)) for (const m of members) if (m.team === t.id && !out.has(m.id)) out.set(m.id, 'team');
  if (/@(workspace|everyone)\b/i.test(text)) for (const m of members) if (!out.has(m.id)) out.set(m.id, 'everyone');
  return out;
}
