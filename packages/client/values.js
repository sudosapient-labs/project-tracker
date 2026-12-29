// @ts-check
/* The values a field can hold, defined once for the app, the server, the CLI, the MCP server and
   the Slack bot. What each one looks like on screen (colours, icons) stays in the app
   (src/core/constants.js); which values exist, and their names, are here. */

/** @param {readonly { id: string }[]} list */
export const ids = list => list.map(x => x.id);

/** The product's name wherever it names itself (the app, its emails, the Slack bot). Sudo Sapient is
    the company. */
export const APP_NAME = 'Sudo Tracker';

export const STATUSES = [
  { id: 'backlog', name: 'Backlog' },
  { id: 'todo', name: 'To Do' },
  { id: 'progress', name: 'In Progress' },
  { id: 'review', name: 'Review' },
  { id: 'done', name: 'Done' },
];
/* `w`: weight when sorting by priority, most urgent first. */
export const PRIORITIES = [
  { id: 'urgent', name: 'Urgent', w: 4 },
  { id: 'high', name: 'High', w: 3 },
  { id: 'medium', name: 'Medium', w: 2 },
  { id: 'low', name: 'Low', w: 1 },
  { id: 'none', name: 'No priority', w: 0 },
];
export const LABELS = [
  { id: 'design', name: 'Design' },
  { id: 'frontend', name: 'Frontend' },
  { id: 'backend', name: 'Backend' },
  { id: 'research', name: 'Research' },
  { id: 'content', name: 'Content' },
  { id: 'bug', name: 'Bug' },
  { id: 'qa', name: 'QA' },
  { id: 'growth', name: 'Growth' },
];
export const PROJECT_STATUSES = [
  { id: 'planning', name: 'Planning' },
  { id: 'active', name: 'In Progress' },
  { id: 'risk', name: 'At Risk' },
  { id: 'hold', name: 'On Hold' },
  { id: 'complete', name: 'Completed' },
];
/* A project's colour: name → hex. */
export const PROJECT_COLORS = {
  indigo: '#5A67D8',
  blue: '#3B82C4',
  violet: '#8662C9',
  teal: '#23918A',
  rose: '#C54B78',
  amber: '#C48A1E',
  green: '#3D8E5F',
  slate: '#6B7280',
};
/* A project's icon: Lucide icon names. */
export const PROJECT_ICONS = [
  'globe',
  'smartphone',
  'megaphone',
  'rocket',
  'component',
  'building-2',
  'layout-grid',
  'palette',
  'code',
  'briefcase',
  'target',
  'layers',
  'zap',
  'heart',
  'folder',
  'sparkles',
];
/* How a task repeats; completing a repeating task schedules the next one. */
export const RECUR = ['Daily', 'Weekly', 'Every 2 weeks', 'Monthly'];
/* Comment reactions. */
export const REACTIONS = ['👍', '🎉', '❤️', '👀', '🚀', '✅'];
/* Project permission levels, lowest first (the share dialog's choices). */
export const PERMS = ['Can view', 'Can comment', 'Can edit', 'Full access'];
/* Workspace roles; a bot is only ever a Member or a Guest. */
export const ROLES = ['Owner', 'Admin', 'Member', 'Guest'];
export const BOT_ROLES = ['Member', 'Guest'];
/* Saved views: how they show their tasks, and what a filter can test. */
export const VIEW_TYPES = ['list', 'board', 'table'];
export const FILTER_FIELDS = ['status', 'assignee', 'priority', 'due', 'project', 'labels', 'created', 'updated'];
export const FILTER_OPS = ['is', 'not'];

/* A project's Slack channel: the channel's id, as Slack shows it at the bottom of the channel's
   details or at the end of its link (upper case; a channel's name never is). One channel is
   linked to at most one project. */
export const SLACK_CHANNEL = /^[CG][A-Z0-9]{1,20}$/;
/**
 * The channel id in what someone typed or pasted: the id itself or the channel's link
 * (https://team.slack.com/archives/C0123ABCD, a message link in it too). '' or 'none' is null (no
 * channel); undefined when it's neither.
 * @param {unknown} input
 * @returns {string | null | undefined}
 */
export function slackChannelOf(input) {
  const s = String(input ?? '').trim();
  if (!s || /^none$/i.test(s)) return null;
  // Ids are upper case; a channel's name (#general) isn't one.
  const id = /\/archives\/([A-Z0-9]+)/.exec(s)?.[1] ?? s;
  return SLACK_CHANNEL.test(id) ? id : undefined;
}

/* The name for someone invited by email: the part before @, words capitalised. */
export const nameFromEmail = email =>
  email
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, ch => ch.toUpperCase())
    .trim()
    .slice(0, 80) || email;
