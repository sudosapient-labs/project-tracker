/* ---------- what to do next (Home → Up next) ----------
   The reader's own open tasks, most pressing first: overdue, due today, already started, due
   within the week, urgent or high with no due, then the rest by due. Each comes with the reason it
   is where it is, so the list says why as well as what. */
import { compareDue, diffD, parse, today } from './utils.js';
import { PR } from './constants.js';
import { isOver } from './store.js';

/** Ranks, in the order they're shown. `key` is for styling and tests. */
export const NEXT_WHY = [
  { key: 'overdue', icon: 'clock-alert', label: 'Overdue' },
  { key: 'today', icon: 'sun', label: 'Due today' },
  { key: 'started', icon: 'circle-play', label: 'In progress' },
  { key: 'week', icon: 'calendar-days', label: 'This week' },
  { key: 'priority', icon: 'flag', label: 'High priority' },
  { key: 'later', icon: 'circle-dashed', label: 'Later' },
];

const dueIn = t => (t.due ? diffD(parse(t.due), today()) : null);

/** Where a task stands in Up next: an index into NEXT_WHY. */
export function nextRank(t) {
  if (isOver(t)) return 0;
  const d = dueIn(t);
  if (d === 0) return 1;
  if (t.status === 'progress' || t.status === 'review') return 2;
  if (d !== null && d <= 7) return 3;
  if (d === null && (PR[t.priority]?.w || 0) >= 3) return 4;
  return 5;
}

/**
 * The reader's open tasks in Up next order.
 * @param {any[]} tasks  tasks the reader can see
 * @param {string} me    the reader's member id
 */
export function upNext(tasks, me) {
  const by = (a, b) =>
    a.rank - b.rank ||
    // Within a rank: the earliest due first (tasks with none last), then the most urgent.
    compareDue(a.t.due, b.t.due) ||
    (PR[b.t.priority]?.w || 0) - (PR[a.t.priority]?.w || 0);
  return tasks
    .filter(t => t.assignee === me && t.status !== 'done')
    .map(t => ({ t, rank: nextRank(t) }))
    .sort(by)
    .map(({ t, rank }) => ({ t, why: NEXT_WHY[rank] }));
}
