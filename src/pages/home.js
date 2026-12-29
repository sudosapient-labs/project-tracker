/* ---------- HOME ---------- */
import { DAY, compareDue, esc, MONL, plural, relDate, timeOf, today, WDL } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { D, S, allTasks, canSee, isOver, pColor, progressOf, proj, visibleProjects } from '../core/store.js';
import { dueHtml, empty, emptyLine, pIcon, pStatus, progBar, tabs } from '../ui/helpers.js';
import { sortTasks } from '../shell/view-engine.js';
import { actHtml, miniRow } from '../components/task-list.js';
import { upNext } from '../core/next.js';

// What "My tasks" says when a tab is empty: [icon, title, text].
const HOME_EMPTY = {
  upcoming: ['list-checks', 'Nothing coming up', 'Open tasks assigned to you that aren’t overdue show up here.'],
  overdue: ['circle-check', 'Nothing overdue', 'Every task assigned to you is on schedule.'],
  completed: ['circle-check', 'Nothing completed yet', 'Tasks assigned to you that are done show up here.'],
};

export function pageHome() {
  const now = today();
  const h = +timeOf(new Date().toISOString()).slice(0, 2);
  const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const all = allTasks();
  const mineAll = all.filter(t => t.assignee === D().me);
  const activeP = visibleProjects().filter(p => canSee(p) && p.status !== 'complete');
  const open = all.filter(t => t.status !== 'done');
  const doneWk = all.filter(t => t.status === 'done' && t.completedAt && Date.now() - t.completedAt < 7 * DAY);
  const over = all.filter(isOver);
  const tab = S.ui.homeTab;
  const lists = {
    upcoming: sortTasks(
      mineAll.filter(t => t.status !== 'done' && !isOver(t)),
      { f: 'due', dir: 1 },
    ),
    overdue: mineAll.filter(isOver),
    completed: sortTasks(
      mineAll.filter(t => t.status === 'done'),
      { f: 'updated', dir: 1 },
    ),
  };
  const cur = lists[tab].slice(0, 7);
  return `<div class="page">
    <div class="ph"><div><h1>${greet}, ${esc(S.prefs.name.split(' ')[0])}</h1><p><span class="num">${WDL[now.getDay()]}, ${MONL[now.getMonth()]} ${now.getDate()}</span> · Here's what's happening across your workspace.</p></div>
      <div class="acts"><button class="btn btn-secondary hide-m" data-a="invite">${ic('user-plus', 14)}Invite member</button><button class="btn btn-secondary hide-m" data-a="newProject">${ic('folder-plus', 14)}New project</button><button class="btn btn-primary" data-a="newTask">${ic('plus', 14)}New task</button></div></div>
    <div class="stats" style="margin-bottom:16px">
      <button class="stat" data-a="go" data-r="projects"><span class="k">${ic('folder-kanban', 14)}Active projects</span><span class="v">${activeP.length}</span><span class="d">${activeP.filter(p => p.status === 'risk').length} at risk</span></button>
      <button class="stat" data-a="goTasks" data-f="open"><span class="k">${ic('circle-dashed', 14)}Open tasks</span><span class="v">${open.length}</span><span class="d">${open.filter(t => t.assignee === D().me).length} assigned to you</span></button>
      <button class="stat" data-a="goTasks" data-f="done"><span class="k">${ic('circle-check', 14)}Completed</span><span class="v">${doneWk.length}</span><span class="d up">this week</span></button>
      <button class="stat" data-a="goTasks" data-f="overdue"><span class="k">${ic('clock-alert', 14)}Overdue</span><span class="v" style="${over.length ? 'color:var(--red)' : ''}">${over.length}</span><span class="d ${over.length ? 'bad' : ''}">${over.length ? 'need attention' : 'all on track'}</span></button>
    </div>
    <div class="grid2">
      <div class="stack">
        ${upNextPanel(all, over)}
        <section class="panel" aria-labelledby="h-mytasks">
          <div class="panel-h"><h2 id="h-mytasks">My tasks</h2>
            <div class="acts">${tabs(
              'My tasks',
              [
                ['upcoming', 'Upcoming'],
                ['overdue', 'Overdue'],
                ['completed', 'Completed'],
              ].map(([k, n]) => ({
                on: tab === k,
                attrs: `data-a="set" data-k="homeTab" data-v="${k}"`,
                html: `${n} <span class="faint">${lists[k].length}</span>`,
              })),
              { cls: 'seg', tab: '' },
            )}
            <button class="ibtn ibtn-sm" data-a="go" data-r="mytasks" data-tip="Open My Tasks" aria-label="Open My Tasks">${ic('arrow-up-right', 15)}</button></div></div>
          ${cur.length ? cur.map(t => miniRow(t, { av: false })).join('') : empty(...HOME_EMPTY[tab], '', 'sm')}
          ${lists[tab].length > 7 ? `<button class="addrow" style="padding-left:14px;border-top:1px solid var(--divider);border-bottom:0" data-a="go" data-r="mytasks">View all ${plural(lists[tab].length, 'task')} ${ic('arrow-right', 13)}</button>` : ''}
        </section>
      </div>
      <div class="stack">
        ${projectsPanel(activeP)}
        <section class="panel">
          <div class="panel-h"><h2>Recent activity</h2><div class="acts"><button class="btn btn-sm btn-ghost" data-a="go" data-r="activity">View all</button></div></div>
          <div class="panel-b feed lined">${
            D()
              .activity.slice(0, 7)
              .map(a => actHtml(a, { proj: true }))
              .join('') || emptyLine('No activity yet')
          }</div>
        </section>
      </div>
    </div>
  </div>`;
}

/* Up next: what the reader should do now, most pressing first, each with why (core/next.js). The
   rest of the workspace speaks up only when it needs them: unread Inbox, projects at risk. */
const NEXT_SHOWN = 5;
function upNextPanel(all, over) {
  const list = upNext(all, D().me);
  const unread = D().notifs.filter(n => !n.read).length;
  const risk = visibleProjects().filter(p => canSee(p) && p.status === 'risk' && p.members.includes(D().me));
  const othersOver = over.filter(t => t.assignee !== D().me).length;
  const nudge = (icon, html, attrs) =>
    `<button class="nx nx-nudge" ${attrs}><span class="nx-ic">${ic(icon, 15)}</span><span class="nx-t">${html}</span>${ic('chevron-right', 15)}</button>`;
  const nudges = [
    unread ? nudge('inbox', `<b>${plural(unread, 'unread update')}</b> in your Inbox`, 'data-a="go" data-r="inbox"') : '',
    ...risk
      .slice(0, 2)
      .map(p => nudge('triangle-alert', `<b>${esc(p.name)}</b> is at risk`, `data-a="go" data-r="project" data-id="${p.id}" data-tab="overview"`)),
    othersOver ? nudge('clock-alert', `<b>${plural(othersOver, 'task')}</b> overdue across the team`, 'data-a="goTasks" data-f="overdue"') : '',
  ].join('');
  const rows = list
    .slice(0, NEXT_SHOWN)
    .map(({ t, why }, i) => {
      const p = proj(t.project);
      return `<div class="nx${i === 0 ? ' first' : ''}" data-why="${why.key}" data-a="openTask" data-id="${t.id}" role="button" tabindex="0">
        <span class="nx-ic">${ic(why.icon, 15)}</span>
        <span class="nx-t"><span class="tt">${esc(t.title)}</span><span class="nx-m"><span class="nx-why">${why.label}</span><span class="pdot" style="--c:${pColor(p)}"></span><span class="trunc">${esc(p?.name || '')}</span></span></span>
        ${t.due ? dueHtml(t, false) : ''}
      </div>`;
    })
    .join('');
  const more =
    list.length > NEXT_SHOWN
      ? `<button class="addrow nx-more" data-a="go" data-r="mytasks">${plural(list.length - NEXT_SHOWN, 'more task')} in My Tasks ${ic('arrow-right', 13)}</button>`
      : '';
  const clear = `<div class="nx-clear"><span class="nx-ic">${ic('circle-check', 16)}</span><div><b>You’re all caught up</b><p>Nothing is assigned to you. Plan what’s next, or pick up open work.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn btn-sm btn-primary" data-a="newTask">${ic('plus', 13)}New task</button><button class="btn btn-sm btn-secondary" data-a="goTasks" data-f="open">${ic('list-checks', 13)}Open tasks</button></div></div></div>`;
  return `<section class="panel upnext" aria-labelledby="h-next">
    <div class="panel-h"><h2 id="h-next">Up next</h2><div class="acts"><button class="btn btn-sm btn-ghost" data-a="go" data-r="mytasks">My Tasks</button></div></div>
    ${rows || clear}${more}${nudges ? `<div class="nx-nudges">${nudges}</div>` : ''}
  </section>`;
}

/* Projects that need a look first: at risk, then the nearest due, then the least done. A few, not
   every project: All projects has the rest. */
const PROJ_SHOWN = 5;
function projectsPanel(activeP) {
  const ps = activeP.map(p => ({ p, pr: progressOf(p.id) }));
  ps.sort((a, b) => (b.p.status === 'risk') - (a.p.status === 'risk') || compareDue(a.p.due, b.p.due) || a.pr - b.pr);
  const rows = ps
    .slice(0, PROJ_SHOWN)
    .map(
      ({ p, pr }) => `<div class="prow" data-a="go" data-r="project" data-id="${p.id}" data-tab="overview" role="button" tabindex="0">
        ${pIcon(p, '', 14)}
        <span class="prow-t"><b class="trunc">${esc(p.name)}</b><span class="prow-m">${pStatus(p.status)}</span></span>
        <span class="prow-p"><span class="prow-bar">${progBar(pr, p.status === 'risk' ? 'red' : '')}<span class="num">${pr}%</span></span>${p.due ? `<span class="prow-due num">Due ${relDate(p.due)}</span>` : ''}</span>
      </div>`,
    )
    .join('');
  return `<section class="panel" aria-labelledby="h-prog">
    <div class="panel-h"><h2 id="h-prog">Projects</h2><div class="acts"><button class="btn btn-sm btn-ghost" data-a="go" data-r="projects">All projects${ps.length > PROJ_SHOWN ? ` <span class="faint">${ps.length}</span>` : ''}</button></div></div>
    ${rows || `<div class="panel-b">${emptyLine('No active projects')}</div>`}
  </section>`;
}
