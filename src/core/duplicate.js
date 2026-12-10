// @ts-check
/* What Duplicate makes of a project, for the app (actions.js dupProject) and the API
   (POST /projects/{ref}/duplicate) alike, so a copy is the same whoever makes it:

   - It keeps the original's privacy: a copy of a private project is private, so copying never opens
     its work to the whole workspace.
   - It lists the person copying and the lead, nobody else.
   - Its tasks are the original's live ones (not archived), as To Do, without attachments (files
     belong to the original), with dependencies pointing at the copies.
   - Work assigned to someone who couldn't open the copy is left unassigned, since the server would
     refuse it (sync/rules.js), and the task would be lost from the copy. */
import { canSeeProject } from './access.js';

/**
 * @param {any} src the project copied
 * @param {any[]} tasks its tasks
 * @param {{ id: string, key: string, me: string, today: string, now: number, order: number,
 *   newTaskId: () => string, memberOf: (id: string) => any }} o
 *   `order`: the first copy's place in the manual order (the rest follow it, in the original's order);
 *   `memberOf`: a member record by id.
 */
export function projectCopy(src, tasks, { id, key, me, today, now, order, newTaskId, memberOf }) {
  const project = {
    id,
    key,
    name: `${src.name} copy`.slice(0, 120),
    icon: src.icon,
    color: src.color,
    status: 'planning',
    team: src.team || '',
    lead: src.lead ?? null,
    due: src.due ?? null,
    start: today,
    members: [...new Set([me, src.lead].filter(Boolean))],
    desc: src.desc || '',
    milestones: [],
    private: !!src.private,
    access: src.private ? 'private' : 'workspace',
    last: 0,
  };
  const canOpen = (/** @type {string | null | undefined} */ who) => who == null || canSeeProject(project, memberOf(who));
  const live = tasks.filter(t => !t.archived);
  const ids = new Map(live.map(t => [t.id, newTaskId()]));
  return {
    project,
    tasks: live.map((t, i) => ({
      id: ids.get(t.id),
      project: id,
      title: t.title,
      status: 'todo',
      assignee: canOpen(t.assignee) ? (t.assignee ?? null) : null,
      priority: t.priority || 'none',
      due: t.due ?? null,
      start: t.start ?? null,
      labels: t.labels || [],
      subtasks: (t.subtasks || []).map((/** @type {any} */ s) => (canOpen(s.assignee) ? s : { ...s, assignee: null })),
      attachments: [],
      deps: (t.deps || []).map((/** @type {string} */ d) => ids.get(d)).filter(Boolean),
      desc: t.desc || '',
      estimate: t.estimate ?? null,
      created: now,
      updated: now,
      order: order + i,
      recur: t.recur ?? null,
    })),
  };
}
