/* ---------- MEMBERS / PROFILE / TEAMS ---------- */
import { ago, esc, plural } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { ROLES } from '../core/constants.js';
import { isAdminRole } from '../core/access.js';
import { tone } from '../core/tone.js';
import { canCreateProjects, canInvite } from '../core/access.js';
import { D, S, TM, allTasks, canSee, isOver, me, mem, progressOf, team, teamsList, visibleProjects } from '../core/store.js';
import { av, avStack, botBadge, empty, emptyLine, pIcon, progBar, pStatus, seg, tabs } from '../ui/helpers.js';
import { sortTasks } from '../shell/view-engine.js';
import { actHtml, miniRow } from '../components/task-list.js';
import { page404 } from './errors.js';

/* Active in the last five minutes; the reader is, by reading this. */
const isOnline = m => m.id === D().me || (m.last != null && Date.now() - m.last < 5 * 6e4);

export function pageMembers() {
  const u = S.ui;
  const q = (u.memQ || '').toLowerCase();
  const role = u.memRole || 'all';
  const ms = D().members.filter(m => (role === 'all' || m.role === role) && (!q || m.name.toLowerCase().includes(q) || (m.email || '').includes(q)));
  const isAdmin = isAdminRole(me());
  const tab = u.membersTab;
  return `<div class="page wide" style="max-width:1200px">
    <div class="ph"><div><h1>Members</h1><p>${plural(D().members.length, 'person', 'people')} in ${esc(D().ws.name)} · ${D().members.filter(m => m.status === 'invited').length} pending</p></div><div class="acts"><button class="btn btn-primary" data-a="invite">${ic('user-plus', 14)}Invite member</button></div></div>
    ${tabs(
      'Members',
      [
        ['members', 'Members'],
        ['teams', 'Teams'],
        ['roles', 'Roles & permissions'],
      ].map(([k, n]) => ({ on: tab === k, attrs: `data-a="set" data-k="membersTab" data-v="${k}"`, html: n })),
      { style: 'margin-bottom:14px' },
    )}
    ${
      tab === 'teams'
        ? `<div class="row" style="margin-bottom:12px"><span class="muted" style="font-size:13px">${plural(teamsList().length, 'team')}</span><span class="sp"></span><button class="btn btn-secondary btn-sm" data-a="newTeam">${ic('plus', 13)}New team</button></div>${teamsGrid()}`
        : tab === 'roles'
          ? permsTable()
          : `
    <div class="row" style="margin-bottom:12px;gap:8px;flex-wrap:wrap"><div class="inwrap">${ic('search', 13)}<input class="input search-sm" id="mem-q" data-in="memQ" placeholder="Search by name or email" value="${esc(u.memQ || '')}" aria-label="Search members"></div>
      ${seg(
        'Role',
        ['all', ...ROLES].map(r => ({ on: role === r, attrs: `data-a="set" data-k="memRole" data-v="${r}"`, html: r === 'all' ? 'All' : r })),
      )}</div>
    <div class="panel dtable-wrap">${
      ms.length
        ? `<table class="dtable"><thead><tr><th>Member</th><th>Role</th><th>Team</th><th class="ctr">Active projects</th><th class="ctr">Tasks</th><th>Last active</th><th>Status</th><th></th></tr></thead><tbody>
    ${ms
      .map(m => {
        const ap = visibleProjects().filter(p => p.members.includes(m.id) && p.status !== 'complete').length;
        const ot = allTasks().filter(t => t.assignee === m.id && t.status !== 'done').length;
        return `<tr data-ctx="member" data-id="${m.id}"><td><button class="row" data-a="go" data-r="member" data-id="${m.id}" style="gap:10px;text-align:left">${av(m.id, 'md', false)}<span class="col"><b style="font-weight:500">${esc(m.name)}${m.id === D().me ? ' <span class="faint" style="font-weight:400">(you)</span>' : ''}${botBadge(m.id)}</b><span class="faint" style="font-size:12px">${m.kind === 'bot' ? 'Acts through API keys' : esc(m.email)}</span></span></button></td>
      <td>${isAdmin && m.role !== 'Owner' && m.kind !== 'bot' ? `<button class="pillbtn bordered" data-a="pop" data-pop="role" data-id="${m.id}">${m.role}${ic('chevron-down', 12)}</button>` : `<span class="pillbtn">${m.role === 'Owner' ? ic('crown', 13) : ''}${m.role}</span>`}</td>
      <td><span class="row">${ic(TM[m.team].icon, 13)}${esc(TM[m.team].name)}</span></td><td class="num ctr">${ap}</td><td class="num ctr">${ot}</td>
      <td class="muted">${isOnline(m) ? '<span style="color:var(--green)">Online</span>' : m.last == null ? '—' : ago(m.last)}</td>
      <td>${m.status === 'invited' ? '<span class="badge amber"><span class="dot"></span>Invited</span>' : m.status === 'deactivated' ? '<span class="badge gray">Deactivated</span>' : '<span class="badge green"><span class="dot"></span>Active</span>'}</td>
      <td><button class="ibtn ibtn-sm" data-a="ctxBtn" data-ctx="member" data-id="${m.id}" aria-label="Member options">${ic('ellipsis', 14)}</button></td></tr>`;
      })
      .join('')}
    </tbody></table>`
        : empty('search-x', 'No results found', 'No members match that search.', '', 'sm')
    }</div>`
    }
  </div>`;
}
export function permsTable() {
  const may = rule => ROLES.map(role => rule(D().ws, { role }));
  const rows = [
    ['View projects & tasks', 1, 1, 1, 1],
    ['Comment on tasks', 1, 1, 1, 1],
    ['Create and edit tasks', 1, 1, 1, 0],
    ['Create projects', ...may(canCreateProjects)],
    ['Invite people', ...may(canInvite)],
    ['Manage roles', 1, 1, 0, 0],
    ['Workspace settings', 1, 1, 0, 0],
  ];
  return `<div class="panel dtable-wrap"><table class="perm-t"><thead><tr><th>Permission</th>${ROLES.map(r => `<th>${r}</th>`).join('')}</tr></thead><tbody>${rows
    .map(
      r =>
        `<tr><td>${r[0]}</td>${r
          .slice(1)
          .map(
            v =>
              `<td>${v ? `<span style="color:var(--green);display:inline-flex" aria-label="Allowed">${ic('check', 15)}</span>` : `<span class="faint" style="display:inline-flex" aria-label="Not allowed">${ic('minus', 15)}</span>`}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('')}</tbody></table></div>`;
}
export function teamsGrid() {
  return `<div class="pgrid">${teamsList()
    .map(t => {
      const ms = D().members.filter(m => m.team === t.id);
      const ps = visibleProjects().filter(p => p.team === t.id);
      return `<div class="pcard" data-a="go" data-r="team" data-id="${t.id}" role="link" tabindex="0"><div class="row"><span class="picon" style="--c:${tone(t.c)}">${ic(t.icon, 15)}</span><b style="font-weight:600;font-size:14px">${esc(t.name)}</b></div><div class="desc">${esc(t.desc)}</div><div class="foot"><span class="row" style="gap:4px">${ic('users', 12)}${plural(ms.length, 'member')}</span><span class="row" style="gap:4px">${ic('folder', 12)}${plural(ps.length, 'project')}</span><span class="sp"></span>${avStack(
        ms.map(m => m.id),
        4,
      )}</div></div>`;
    })
    .join('')}</div>`;
}
export function pageTeams() {
  return `<div class="page"><div class="ph"><div><h1>Teams</h1><p>Groups of people who work on projects together.</p></div><div class="acts"><button class="btn btn-primary" data-a="newTeam">${ic('plus', 14)}New team</button></div></div>${teamsList().length ? teamsGrid() : `<div class="panel">${empty('users', 'No teams yet', 'Create a team to group people and give projects an owner.', `<button class="btn btn-primary btn-sm" data-a="newTeam">${ic('plus', 14)}New team</button>`)}</div>`}</div>`;
}
export function pageTeam() {
  const t = team(S.ui.params.id);
  if (!t) return page404();
  const ms = D().members.filter(m => m.team === t.id);
  const ps = visibleProjects().filter(p => p.team === t.id);
  const ts = allTasks().filter(x => ms.some(m => m.id === x.assignee) && x.status !== 'done');
  return `<div class="page">
    <div class="ph"><div class="row" style="gap:12px"><span class="picon lg" style="--c:${tone(t.c)}">${ic(t.icon, 18)}</span><div><h1>${esc(t.name)}</h1><p style="margin:2px 0 0">${esc(t.desc)}</p></div></div><div class="acts"><button class="btn btn-secondary" data-a="editTeam" data-id="${t.id}">${ic('pencil', 14)}Edit team</button><button class="btn btn-secondary" data-a="invite">${ic('user-plus', 14)}Invite to workspace</button></div></div>
    <div class="grid2"><div class="stack">
      <section class="panel"><div class="panel-h"><h2>Projects</h2><span class="faint">${ps.length}</span></div>${ps.map(p => `<div class="mini" data-a="go" data-r="project" data-id="${p.id}">${pIcon(p, '', 14)}<span class="tt">${esc(p.name)}</span>${pStatus(p.status)}<span class="row" style="width:120px">${progBar(progressOf(p.id))}</span></div>`).join('') || '<div class="panel-b faint">No projects</div>'}</section>
      <section class="panel"><div class="panel-h"><h2>Open tasks</h2><span class="faint">${ts.length}</span></div>${sortTasks(ts, { f: 'due', dir: 1 })
        .slice(0, 8)
        .map(x => miniRow(x))
        .join('')}</section>
    </div>
    <section class="panel" style="align-self:start"><div class="panel-h"><h2>Members</h2><span class="faint">${ms.length}</span></div>${ms.map(m => `<div class="mini" style="min-height:48px" data-a="go" data-r="member" data-id="${m.id}">${av(m.id, 'md', false)}<div class="grow"><div style="font-weight:500">${esc(m.name)}</div><div class="faint" style="font-size:12px">${esc(m.title)}</div></div><span class="badge">${m.role}</span></div>`).join('')}</section></div>
  </div>`;
}
export function pageMember() {
  const m = mem(S.ui.params.id);
  if (!m) return page404();
  const ts = allTasks().filter(t => t.assignee === m.id);
  const open = ts.filter(t => t.status !== 'done');
  const done = ts.filter(t => t.status === 'done');
  const ps = visibleProjects().filter(p => p.members.includes(m.id) && p.status !== 'complete' && canSee(p));
  const acts = D()
    .activity.filter(a => a.by === m.id)
    .slice(0, 8);
  const tab = S.ui.memTab || 'assigned';
  return `<div class="page">
    <div class="row" style="gap:18px;margin-bottom:22px;flex-wrap:wrap;align-items:flex-start">
      ${av(m.id, 'xl ' + (isOnline(m) ? 'presence' : ''), false)}
      <div class="grow" style="min-width:220px"><div class="row" style="gap:10px;flex-wrap:wrap"><h1 style="font-size:var(--fs-2xl);margin:0;font-weight:600;letter-spacing:-.02em">${esc(m.name)}</h1><span class="badge">${m.role === 'Owner' ? ic('crown', 11) : ''}${m.role}</span>${botBadge(m.id)}${m.status === 'invited' ? '<span class="badge amber">Invite pending</span>' : ''}</div>
        <div class="muted" style="margin-top:3px">${esc(m.title)} · ${esc(TM[m.team].name)}</div>
        <div class="row faint" style="margin-top:8px;gap:14px;font-size:12.5px;flex-wrap:wrap">${m.email && m.kind !== 'bot' ? `<span class="row" style="gap:5px">${ic('mail', 13)}<span style="user-select:all">${esc(m.email)}</span></span>` : ''}<span class="row" style="gap:5px">${ic('map-pin', 13)}${esc(m.tz)}</span><span class="row" style="gap:5px">${ic('clock', 13)}${m.kind === 'bot' ? 'Bot · acts through API keys' : isOnline(m) ? 'Online now' : m.last == null ? 'Never signed in' : 'Active ' + ago(m.last)}</span></div></div>
      <div class="row">${m.email && m.kind !== 'bot' ? `<button class="btn btn-secondary" data-a="copyText" data-text="${esc(m.email)}">${ic('copy', 14)}Copy email</button>` : ''}${m.kind === 'bot' ? '' : `<button class="btn btn-primary" data-a="newTask" data-assignee="${m.id}">${ic('plus', 14)}Assign task</button>`}<button class="ibtn" data-a="ctxBtn" data-ctx="member" data-id="${m.id}" aria-label="More">${ic('ellipsis', 16)}</button></div>
    </div>
    <div class="stats" style="margin-bottom:18px">
      <div class="stat"><span class="k">Active projects</span><span class="v">${ps.length}</span></div>
      <div class="stat"><span class="k">Assigned tasks</span><span class="v">${open.length}</span></div>
      <div class="stat"><span class="k">Completed tasks</span><span class="v">${done.length}</span></div>
      <div class="stat"><span class="k">Overdue</span><span class="v" style="${open.filter(isOver).length ? 'color:var(--red)' : ''}">${open.filter(isOver).length}</span></div>
    </div>
    <div class="grid2"><section class="panel">${tabs(
      'Tasks',
      [
        ['assigned', `Assigned · ${open.length}`],
        ['completed', `Completed · ${done.length}`],
      ].map(([k, n]) => ({ on: tab === k, attrs: `data-a="set" data-k="memTab" data-v="${k}"`, html: n })),
      { style: 'padding:0 8px' },
    )}
      ${(tab === 'assigned' ? sortTasks(open, { f: 'due', dir: 1 }) : done).map(t => miniRow(t, { av: false })).join('') || empty('list-checks', 'No tasks here', 'Nothing to show in this list.', '', 'sm')}</section>
      <div class="stack"><section class="panel"><div class="panel-h"><h2>Active projects</h2></div>${ps.map(p => `<div class="mini" data-a="go" data-r="project" data-id="${p.id}">${pIcon(p, '', 14)}<span class="tt">${esc(p.name)}</span><span class="faint" style="font-size:12px">${p.lead === m.id ? 'Lead' : 'Member'}</span></div>`).join('') || '<div class="panel-b faint">No active projects</div>'}</section>
      <section class="panel"><div class="panel-h"><h2>Recent activity</h2></div><div class="panel-b feed">${acts.map(a => actHtml(a)).join('') || emptyLine('No recent activity')}</div></section></div></div>
  </div>`;
}
