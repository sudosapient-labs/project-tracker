/* ---------- sidebar ----------
   The rail holds only the places people go all day: Home, Inbox, My Tasks and Projects, with a
   "Jump to…" row (⌘K) on top. It never lists projects: the Projects page lists them all and ⌘K
   opens any of them. Every other workspace page sits one click away under More. */
import { MOD, diffD, esc, parse, today } from '../core/utils.js';
import { ic, wsLogo } from '../core/icons.js';
import { D, S, allTasks } from '../core/store.js';
import { av } from '../ui/helpers.js';

export function sItem(route, label, icon, opt = {}) {
  const on = S.ui.route === route && (!opt.id || S.ui.params.id === opt.id);
  return `<button class="sitem ${on ? 'on' : ''}" data-a="${opt.act || 'go'}" data-r="${route}" ${opt.id ? `data-id="${opt.id}"` : ''} ${S.ui.collapsed ? `data-tip="${esc(label)}" data-tip-pos="right"` : ''} ${on ? 'aria-current="page"' : ''}>${ic(icon, 16)}<span class="trunc">${esc(label)}</span>${opt.ct ? `<span class="ct ${opt.dot ? 'dotc' : ''}">${opt.ct}</span>` : ''}</button>`;
}

export function renderSidebar() {
  const u = S.ui,
    d = D();
  const slim = !!u.collapsed;
  const unreadInbox = d.notifs.filter(n => !n.read).length;
  const myOpen = allTasks().filter(t => t.assignee === d.me && t.status !== 'done' && t.due && diffD(parse(t.due), today()) <= 0).length;
  return `<nav class="side" aria-label="Main">
    <div class="side-top">
      <div class="row" style="gap:2px">
        <button class="ws grow" data-a="go" data-r="settings" data-sec="workspace" aria-label="Workspace settings">
          ${wsLogo(d.ws, 22)}
          <span class="ws-name trunc">${esc(d.ws.name)}</span>
        </button>
        ${slim ? '' : `<button class="ibtn ibtn-sm hide-m" data-a="toggleSide" data-tip="Collapse sidebar  [" aria-label="Collapse sidebar">${ic('panel-left', 15)}</button>`}
      </div>
    </div>
    <div class="side-scroll" data-keep="side">
      ${slim ? `<button class="sitem hide-m" data-a="toggleSide" data-tip="Expand sidebar  [" data-tip-pos="right" aria-label="Expand sidebar">${ic('panel-left', 16)}</button>` : ''}
      <button class="sitem sjump" data-a="openPalette" aria-label="Jump to a project, task or page" ${slim ? `data-tip="Jump to…  ${MOD}K" data-tip-pos="right"` : ''}>${ic('search', 16)}<span>Jump to…</span><span class="ct hide-m"><kbd>${MOD}K</kbd></span></button>
      ${sItem('home', 'Home', 'house')}
      ${sItem('inbox', 'Inbox', 'inbox', { ct: unreadInbox || '', dot: true })}
      ${sItem('mytasks', 'My Tasks', 'circle-check', { ct: myOpen || '' })}
      ${sItem('projects', 'Projects', 'folder-kanban')}
      <button class="sitem ${MORE.some(([r]) => r === u.route) ? 'on' : ''}" data-a="pop" data-pop="more" aria-haspopup="menu" ${slim ? 'data-tip="More" data-tip-pos="right"' : ''}>${ic('ellipsis', 16)}<span>More</span></button>
    </div>
    <div class="side-bot">
      ${sItem('settings', 'Settings', 'settings')}
      <button class="sitem" data-a="pop" data-pop="user" style="height:36px" ${slim ? 'data-tip="Profile" data-tip-pos="right"' : ''}>${av(d.me, 'presence', false)}<span class="trunc" style="color:var(--text);font-weight:500">${esc(S.prefs.name)}</span><span class="ct">${ic('chevrons-up-down', 13)}</span></button>
    </div>
  </nav>`;
}

/* Workspace pages that don't need a row of their own. */
const MORE = [
  ['favorites', 'Favorites', 'star'],
  ['overview', 'Overview', 'layout-dashboard'],
  ['tasks', 'Tasks', 'list-checks'],
  ['calendar', 'Calendar', 'calendar'],
  ['timeline', 'Timeline', 'chart-gantt'],
  ['members', 'Members', 'users'],
  ['teams', 'Teams', 'users-round'],
  ['activity', 'Activity', 'activity'],
  ['archive', 'Archive', 'archive'],
];
export function morePop() {
  const archived = D().tasks.filter(t => t.archived).length + D().projects.filter(p => p.archived).length;
  return `<div class="mh">Workspace</div>${MORE.map(
    ([r, n, i]) =>
      `<button class="mi" data-a="go" data-r="${r}" ${S.ui.route === r ? 'aria-current="page"' : ''}>${ic(i, 15)}${n}${r === 'archive' && archived ? `<span class="r faint">${archived}</span>` : ''}</button>`,
  ).join('')}
  <div class="msep"></div><div class="mh">Help & resources</div><button class="mi" data-a="shortcuts">${ic('keyboard', 15)}Keyboard shortcuts<span class="r"><kbd>?</kbd></span></button><button class="mi" data-a="openPalette">${ic('command', 15)}Command menu<span class="r"><kbd>${MOD}K</kbd></span></button><button class="mi" data-a="go" data-r="system">${ic('component', 15)}Design system</button><button class="mi" data-a="go" data-r="states">${ic('layers', 15)}System states</button>`;
}
