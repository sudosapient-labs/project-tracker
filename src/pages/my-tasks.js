/* ---------- MY TASKS ---------- */
import { dOff, diffD, parse, today } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { D, S, allTasks, isOver } from '../core/store.js';
import { applyView, viewOf, viewToolbar } from '../shell/view-engine.js';
import { listHtml } from '../components/task-list.js';
import { calendarHtml } from '../views/calendar.js';
import { tabs } from '../ui/helpers.js';

export function pageMyTasks() {
  const key = 'mytasks';
  const v = viewOf(key);
  const mine = applyView(
    allTasks().filter(t => t.assignee === D().me),
    v.sort.f === 'manual' ? { ...v, sort: { f: 'due', dir: 1 } } : v,
  );
  const groups = [
    { key: 'overdue', name: 'Overdue', html: `<span style="color:var(--red)">${ic('clock-alert', 14)}</span>`, tasks: mine.filter(isOver), set: {} },
    {
      key: 'today',
      name: 'Today',
      html: ic('sun', 14),
      tasks: mine.filter(t => t.status !== 'done' && t.due && !isOver(t) && diffD(parse(t.due), today()) === 0),
      set: { due: dOff(0) },
    },
    {
      key: 'upcoming',
      name: 'Upcoming',
      html: ic('calendar-days', 14),
      tasks: mine.filter(t => t.status !== 'done' && (!t.due || diffD(parse(t.due), today()) > 0)),
      set: { due: dOff(3) },
    },
    {
      key: 'completed',
      name: 'Completed',
      html: `<span style="color:var(--green)">${ic('circle-check', 14)}</span>`,
      tasks: mine.filter(t => t.status === 'done'),
      set: { status: 'done' },
      collapsed: true,
    },
  ];
  const mode = S.ui.myView;
  // Empty Overdue and Today groups say nothing: they're left out. Upcoming stays as the place to add a
  // task. With nothing open at all, one line says so instead of three empty groups.
  // A group whose Add task is open keeps its place, so a half-typed task isn't lost.
  const open = groups[0].tasks.length + groups[1].tasks.length + groups[2].tasks.length;
  const typing = g => S.ui.composer?.ctx === key && S.ui.composer.group === g.key;
  const shown = groups.filter(g => g.tasks.length || g.key === 'upcoming' || g.key === 'completed' || typing(g));
  const clear = open
    ? ''
    : `<div class="mt-clear"><span class="nx-ic">${ic('circle-check', 16)}</span><div><b>You’re all caught up</b><p>Nothing open is assigned to you${v.filters.length || v.q ? ' that matches these filters' : ''}.</p></div></div>`;
  return `<div class="page flush">
    <div class="ph"><div><h1>My Tasks</h1><p>${groups[1].tasks.length} due today · ${groups[0].tasks.length} overdue · ${groups[2].tasks.length} upcoming</p></div>
      <div class="acts">${tabs(
        'View',
        [
          ['list', 'List', 'list'],
          ['calendar', 'Calendar', 'calendar'],
        ].map(([k, n, i]) => ({ on: mode === k, attrs: `data-a="set" data-k="myView" data-v="${k}"`, html: `${ic(i, 13)}${n}` })),
        { cls: 'seg', tab: '' },
      )}
      <button class="btn btn-primary" data-a="newTask" data-assignee="${D().me}">${ic('plus', 14)}New task</button></div></div>
    ${viewToolbar(key, { group: false })}
    ${mode === 'calendar' ? calendarHtml(mine, { key: 'my' }) : `<div class="list-wrap">${clear}${listHtml(open ? shown : shown.filter(g => g.key === 'completed' || typing(g)), key, { cols: ['project', 'status', 'priority', 'due'], complete: true, drag: false, keepEmpty: true })}</div>`}
  </div>`;
}
