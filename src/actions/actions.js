/* =====================================================================
   ACTIONS · INPUT HANDLERS · DRAG & DROP · KEYBOARD · INIT
   ===================================================================== */
import {
  $,
  $$,
  addD,
  dayKey,
  dOff,
  esc,
  fmtDateTime,
  fmtTime,
  instant,
  iso,
  nextRepeat,
  parse,
  parseTime,
  plural,
  today,
  uid,
  withDay,
  withTime,
} from '../core/utils.js';
import { PR, PSTAT, ST, tzCity } from '../core/constants.js';
import { whenAct } from '../core/activity.js';
import { projectCopy } from '../core/duplicate.js';
import { D, S, allTasks, canEdit, canManage, canSee, commentsOf, logAct, me, mem, memName, proj, save, task, tasksOf, visibleProjects } from '../core/store.js';
import { descMark, fileType, fsize, richHtml } from '../ui/helpers.js';
import { plainDescText, textToHtml } from '../core/rich-text.js';
import { effectiveDark } from '../core/theme.js';
import { mutate, toast } from '../ui/toast.js';
import { api, post, upload } from '../core/api.js';
import { withClerkToken } from './clerk.js';
import { autosize, focusKey, fxSet, go, render, renderErrors } from '../shell/render.js';
import { applyRemote, commit, onSync, restoreSnapshot, retryNow, takeSnapshot } from '../shell/sync.js';
import { MERGED, mergeField } from '../core/merge.js';
import { dismissPushNudge, enablePush, explainPush, refreshPush, turnOnPushHere } from './push.js';
import { applyView, groupTasks, viewOf } from '../shell/view-engine.js';
import { listedIds, rowPlace } from '../components/task-list.js';
import { closeModal, openModal, popModal } from '../overlays/modals.js';
import { TEMPLATES, starterTasks, templateIcon, templateOf } from '../../packages/client/templates.js';
import { closePop, dateDirty, dpHead, openPop, popGone, popSub, tgt } from '../overlays/popovers.js';
import { strengthMeter } from '../pages/settings.js';
import { flushModal, keepComposer, takeComposer, takeForm } from './drafts.js';
import { projectKey } from '../core/project-key.js';
import { slackChannelOf } from '../../packages/client/values.js';

export const A = {},
  IN = {},
  KEY = {},
  DBL = {},
  BLUR = {};

/* ---------- task mutations ---------- */
/* The next key this tab expects the server to give: one past the project's counter (which only the
   server moves) and every key already in the project. The server keeps it if it's still free. */
export function nextKey(p) {
  const prefix = p.key + '-';
  const top = D().tasks.reduce((n, t) => (t.key?.startsWith(prefix) ? Math.max(n, +t.key.slice(prefix.length) || 0) : n), p.seq || 200);
  return prefix + (top + 1);
}
/* The project a new task goes in: the one asked for, else the first the person can see. There is
   none in a workspace with no projects yet, or for someone added to no project. */
const homeOf = id => proj(id) || visibleProjects().find(canSee);
/* Every task belongs to a project. With none to put it in, say so (the typed task stays) instead of
   failing without a word. Guests can't create projects, so they aren't offered to. */
function needProject() {
  if (me()?.role === 'Guest') toast("You aren't in any project yet, so there's nowhere to add a task.", { kind: 'err' });
  else toast('Create a project first. Every task belongs to one.', { kind: 'err', action: 'New project', onAction: () => A.newProject() });
}
export function createTask(f) {
  const p = homeOf(f.project);
  const maxO = Math.max(0, ...D().tasks.map(t => t.order));
  const t = Object.assign(
    {
      project: p.id,
      title: 'Untitled',
      status: 'todo',
      assignee: null,
      priority: 'none',
      due: null,
      start: null,
      labels: [],
      subtasks: [],
      attachments: [],
      deps: [],
      desc: '',
      estimate: null,
      created: Date.now(),
      updated: Date.now(),
      order: maxO + 1,
      fav: false,
      recur: null,
    },
    f,
    { project: p.id },
  );
  t.id = f.id || uid('t');
  t.key = f.key || nextKey(p);
  D().tasks.push(t);
  fxSet({ added: t.id });
  logAct('created', t);
  return t;
}
export function applyPatch(t, patch) {
  const msgs = [];
  for (const k of Object.keys(patch)) {
    const old = t[k],
      nv = patch[k];
    if (JSON.stringify(old) === JSON.stringify(nv)) continue;
    t[k] = nv;
    if (k === 'status') {
      if (nv === 'done') {
        logAct('completed', t);
        fxSet({ done: t.id });
      } else logAct('moved', t, `from ${ST[old].name} to ${ST[nv].name}`);
      // The rest is the server's (server/sync/task-status.js): when it was finished, and for a
      // repeating task the next occurrence, made once however many tabs finish it, and removed
      // again on reopen if nobody has worked on it. Its answer brings them; meanwhile the task
      // shows as finished now, and the toast says what the server will schedule.
      if (nv === 'done') Object.assign(t, { completedAt: Date.now(), prevStatus: old });
      else if (old === 'done') {
        delete t.completedAt;
        delete t.prevStatus;
      }
      if (nv === 'done' && t.recur && t.due && !(t.nextId && task(t.nextId)))
        msgs.push(`Next “${t.title}” scheduled for ${fmtDateTime(nextRepeat(t.due, t.recur))}`);
    } else if (k === 'assignee') logAct('assigned', t, nv ? `to ${mem(nv)?.name}` : '(unassigned)');
    else if (k === 'priority') logAct('changed priority of', t, `to ${PR[nv].name}`);
    else if (k === 'due' || k === 'start') {
      const verb = `changed ${k} date of`;
      logAct(verb, t, whenAct(verb, nv, fmtDateTime));
    } else if (k === 'project') {
      const p = proj(nv);
      t.key = nextKey(p);
      logAct('moved', t, `to ${p.name}`);
    } else if (k === 'labels') logAct('updated labels on', t);
    else if (k === 'title') logAct('renamed', t, `to “${nv}”`);
    else if (k === 'recur') logAct('set repeat on', t, nv ? nv.toLowerCase() : 'off');
    else if (k === 'estimate') logAct('estimated', t, nv || 'none');
    else if (k === 'deps') logAct('updated dependencies of', t);
    t.updated = Date.now();
  }
  return msgs;
}
/* `done` runs once the change is made (see mutate); returns whether it was. */
export function updateTask(id, patch, done) {
  if (id === '__form') {
    Object.assign(S.ui.form, patch);
    render();
    return true;
  }
  const t = task(id);
  if (!t) return false;
  let msgs = [];
  return mutate(
    () => {
      msgs = applyPatch(t, patch);
    },
    () => {
      msgs.forEach(m => toast(m, { kind: 'info' }));
      done?.();
    },
  );
}
/* Save in an edit window whose record someone deleted (or closed to this person) meanwhile: say so.
   The window stays open, so what was typed can still be copied out of it. */
export const editGone = what => toast(`This ${what} was deleted, or you no longer have access to it. Your changes can't be saved.`, { kind: 'err', ms: 7000 });
export function confirmDlg(o) {
  S.ui.confirmText = '';
  openModal({ type: 'confirm', ...o });
}
/* Undo: snapshot before an action; restore rewinds only the records that action changed. */
export const snapshot = takeSnapshot;
export function restore(snap) {
  restoreSnapshot(snap);
  save();
  render();
}
export async function copy(text, msg = 'Link copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    toast("Copy isn't available here — " + text, { kind: 'info', ms: 6000 });
  }
}
/* Show a button as busy while `fn` (sync or async) runs. */
export async function busy(id, fn) {
  const b = document.getElementById(id);
  b?.classList.add('is-loading');
  b?.setAttribute('aria-busy', 'true');
  try {
    return await fn();
  } finally {
    const n = document.getElementById(id);
    n?.classList.remove('is-loading');
    n?.removeAttribute('aria-busy');
  }
}
export function curProjectId() {
  if (S.ui.route === 'project') return S.ui.params.id;
  return null;
}
export function projectFromKey(key) {
  if (!key) return null;
  if (key.startsWith('p:')) return key.slice(2);
  if (key.startsWith('sv:')) return D().savedViews.find(v => v.id === key.slice(3))?.project;
  return null;
}

/* ---------- navigation ---------- */
A.go = el => {
  const r = el.dataset.r;
  const p = {};
  if (el.dataset.id) p.id = el.dataset.id;
  if (el.dataset.tab) p.tab = el.dataset.tab;
  else if (r === 'project') p.tab = S.prefs.defaultTab || 'board';
  if (el.dataset.sec) p.sec = el.dataset.sec;
  S.ui.palette = null;
  const tabOnly = r === 'project' && S.ui.route === 'project' && S.ui.params.id === p.id;
  go(r, p, { tab: tabOnly });
};
A.back = () => {
  const h = S.ui.history.pop();
  if (h) go(h.route, h.params, { back: true });
  else go('home');
};
A.reload = () => render();
A.openProject = el => go('project', { id: el.dataset.id, tab: S.prefs.defaultTab || 'board' });
A.set = el => {
  const k = el.dataset.k;
  let v = el.dataset.v;
  if (/Tab$|Cat$|Mode$|View$/.test(k)) fxSet({ tabs: true });
  if (k === 'inboxSel' && !v) v = null;
  S.ui[k] = v;
  if (k === 'membersTab' || k === 'searchCat') S.ui.pop = null;
  render();
};
A.toggleSide = () => {
  S.ui.collapsed = !S.ui.collapsed;
  save();
  render();
};
A.openMnav = () => {
  S.ui.mnav = true;
  render();
};
A.closeMnav = () => {
  S.ui.mnav = false;
  render();
};
A.goTasks = el => {
  const f = el.dataset.f;
  const v = viewOf('tasks');
  v.mode = 'list';
  v.filters =
    f === 'open'
      ? [{ f: 'status', op: 'not', v: ['done'] }]
      : f === 'done'
        ? [
            { f: 'status', op: 'is', v: ['done'] },
            { f: 'updated', op: 'is', v: ['7'] },
          ]
        : f === 'overdue'
          ? [{ f: 'due', op: 'is', v: ['overdue'] }]
          : [];
  go('tasks');
};
A.goFilteredList = el => {
  const v = viewOf('p:' + el.dataset.id);
  v.filters = [{ f: 'status', op: 'is', v: [el.dataset.st] }];
  v.group = 'status';
  go('project', { id: el.dataset.id, tab: 'list' }, { tab: true });
};

/* ---------- theme ---------- */
A.setTheme = el => {
  S.prefs.theme = el.dataset.v;
  save();
  render();
};
A.toggleDark = () => {
  S.prefs.theme = effectiveDark() ? 'light' : 'dark';
  save();
  S.ui.palette = null;
  render();
  toast(effectiveDark() ? 'Dark mode on' : 'Light mode on', { kind: 'info', ms: 1800 });
};
A.setPref = el => {
  S.prefs[el.dataset.k] = el.dataset.v;
  save();
  render();
};

/* ---------- popovers ---------- */
A.pop = el => {
  const d = el.dataset;
  const p = S.ui.pop;
  if (p && p.type === d.pop && p.id === d.id && p.key === d.key && p.i == (d.i != null ? +d.i : undefined) && p.sid === d.sid && p.field === d.field) {
    closePop();
    return;
  }
  openPop(el);
};
A.ctxBtn = el => {
  const r = el.getBoundingClientRect();
  const d = el.dataset;
  const p = S.ui.pop;
  if (p && p.type === 'ctx' && p.id === d.id && p.ctx === d.ctx) {
    closePop();
    return;
  }
  S.ui.pop = { type: 'ctx', ctx: d.ctx, id: d.id, key: d.key, vid: d.vid, x: r.left, y: r.bottom + 4, top: r.top, w: r.width, row: rowPlace(el) };
  render();
};
A.popPick = el => {
  const p = S.ui.pop;
  let v = el.dataset.v;
  // Picking a day keeps the drafted time; the value stays all day otherwise.
  if (p.type === 'date') {
    p.m = iso(new Date(parse(v).getFullYear(), parse(v).getMonth(), 1));
    return draftDate(p, withDay(p.draft, v));
  }
  if (p.type === 'subassignee') {
    const t = task(p.id);
    const sb = popSub(p);
    if (!sb) return;
    v = v || null;
    S.ui.pop = null;
    mutate(() => {
      sb.assignee = v;
      logAct('assigned a subtask on', t, v ? `to ${memName(v)}` : '(unassigned)');
    });
    return;
  }
  if (p.type === 'pstatus') {
    const pr = proj(p.id);
    mutate(
      () => {
        pr.status = v;
        D().activity.unshift({
          id: uid('a'),
          by: D().me,
          verb: 'changed status of project',
          task: null,
          project: pr.id,
          at: Date.now(),
          extra: 'to ' + PSTAT[v].name,
        });
      },
      () => toast(`${pr.name} marked ${PSTAT[v].name}`),
    );
    S.ui.pop = null;
    render();
    return;
  }
  if (p.type === 'role') {
    const m = mem(p.id);
    mutate(
      () => {
        m.role = v;
      },
      () => toast(`${m.name} is now ${v === 'Admin' ? 'an' : 'a'} ${v}`),
    );
    S.ui.pop = null;
    render();
    return;
  }
  const field = { status: 'status', priority: 'priority', assignee: 'assignee', project: 'project', recur: 'recur', estimate: 'estimate' }[p.type];
  if (!field) return;
  if (field === 'assignee' && !v) v = null;
  if (field === 'recur' && v === 'Does not repeat') v = null;
  if (field === 'estimate' && !v) v = null;
  S.ui.pop = null;
  updateTask(p.id, { [field]: v });
};
/* Store a start/due/subtask due from the date popover; `keep` leaves the popover open, `done` runs
   once it's stored. */
function setDate(p, v, keep, done) {
  v = v || null;
  if (!keep) S.ui.pop = null;
  if (p.field === 'subdue') {
    const t = task(p.id);
    const sb = popSub(p);
    if (!sb) return;
    mutate(() => {
      sb.due = v;
      logAct('set a subtask due date on', t, whenAct('set a subtask due date on', v, fmtDateTime));
    }, done);
    return;
  }
  const patch = { [p.field]: v };
  const t = tgt(p);
  if (p.field === 'due' && v && p.id !== '__form' && t.start && instant(t.start) > instant(v, true)) patch.start = v;
  updateTask(p.id, patch, done);
}
/* Date popover: edits change p.draft and are written only by Save (or a click outside). The time is
   wall-clock time in the selected zone; an empty time makes the value all day. */
function draftDate(p, v) {
  p.draft = v || null;
  p.timeText = fmtTime(p.draft);
  p.timeBad = p.timeErr = false;
  render();
}
// Typing re-renders only the header and Save button, so the caret stays where it is.
IN.popTime = el => {
  const p = S.ui.pop;
  if (p?.type !== 'date') return;
  p.timeText = el.value;
  const hm = parseTime(el.value);
  p.timeBad = hm === null;
  if (hm !== null) p.draft = hm || p.draft ? withTime(p.draft || dOff(0), hm) : null;
  if (p.timeErr && !p.timeBad) {
    p.timeErr = false;
    el.classList.remove('is-error');
    $('.dp-err')?.remove();
  }
  $('.dp-head').outerHTML = dpHead(p);
  $('[data-a="popDateSave"]').disabled = !dateDirty(p) && !p.timeBad;
};
A.popTimePick = el => {
  const p = S.ui.pop;
  draftDate(p, withTime(p.draft || dOff(0), el.dataset.v));
};
A.popTimeOn = () => {
  S.ui.pop.timeOn = true;
  render();
  setTimeout(() => $('#pop-time')?.focus(), 0);
};
A.popAllDay = () => {
  const p = S.ui.pop;
  p.timeOn = false;
  draftDate(p, p.draft && withTime(p.draft, ''));
};
A.popDateClear = () => {
  const p = S.ui.pop;
  p.timeOn = false;
  draftDate(p, null);
};
A.popDateCancel = () => closePop();
/* Write the draft and confirm it. `dismissing` (a click outside) drops an unreadable time instead of blocking. */
export function saveDatePop(dismissing) {
  const p = S.ui.pop;
  if (p?.type !== 'date') return;
  if (p.timeBad && !dismissing) {
    p.timeErr = true;
    render();
    setTimeout(() => $('#pop-time')?.select(), 0);
    return;
  }
  if (!dateDirty(p) || popGone(p)) return dismissing || closePop();
  const v = p.draft;
  const what = p.field === 'start' ? 'Start date' : 'Due date';
  // When dismissing, the click that dismissed decides what happens to the popover.
  setDate(p, v, dismissing, () => toast(v ? `${what} saved · ${fmtDateTime(v)}` : `${what} cleared`, { ms: 2400 }));
}
A.popDateSave = () => saveDatePop();
A.popToggleLabel = el => {
  const p = S.ui.pop;
  const t = tgt(p);
  const v = el.dataset.v;
  const labels = t.labels.includes(v) ? t.labels.filter(x => x !== v) : [...t.labels, v];
  updateTask(p.id, { labels });
};
A.popToggleDep = el => {
  const p = S.ui.pop;
  const t = task(p.id);
  const v = el.dataset.v;
  updateTask(p.id, { deps: t.deps.includes(v) ? t.deps.filter(x => x !== v) : [...t.deps, v] });
};
A.popMonth = el => {
  const p = S.ui.pop;
  const m = parse(p.m);
  p.m = iso(new Date(m.getFullYear(), m.getMonth() + +el.dataset.d, 1));
  render();
};
IN.popQ = el => {
  if (S.ui.pop) {
    S.ui.pop.q = el.value;
    render();
  }
};
export const ctxTo = type => () => {
  S.ui.pop = { ...S.ui.pop, type, q: '' };
  if (type === 'date') S.ui.pop.m = iso(today());
  render();
};
A.ctxStatus = ctxTo('status');
A.ctxAssign = ctxTo('assignee');
A.ctxPrio = ctxTo('priority');
A.ctxMove = ctxTo('project');
A.ctxRole = ctxTo('role');

/* ---------- tasks ---------- */
A.openTask = el => {
  const id = el.dataset.id;
  if (!task(id)) return;
  if (!canSee(proj(task(id).project))) {
    toast("You don't have access to that task", { kind: 'err' });
    return;
  }
  if (!S.ui.drawer || !document.activeElement?.closest?.('.drawer')) S.ui.drawerOpener = el.isConnected ? focusKey(el) : S.ui.drawerOpener;
  S.ui.drawer = id;
  S.ui.drawerFull = S.prefs.openTasks === 'full' || (S.ui.drawerFull && S.ui.drawer === id);
  S.ui.pop = null;
  S.ui.palette = null;
  S.ui.modals = [];
  S.ui.mention = null;
  S.ui.subOpen = null;
  S.ui.drawerTab = S.ui.drawerTab || 'comments';
  render();
  const dr = $('.drawer');
  if (dr && !dr.contains(document.activeElement)) dr.focus({ preventScroll: true });
};
A.closeDrawer = () => {
  S.ui.drawer = null;
  S.ui.drawerFull = false;
  S.ui.subOpen = null;
  render();
};
A.skipToContent = () => {
  const c = $('#main-content');
  c?.focus();
};
A.projUp = el => A._projMove(el, -1);
A.projDown = el => A._projMove(el, 1);
A._projMove = (el, d) => {
  const vis = visibleProjects().map(p => p.id);
  const i = vis.indexOf(el.dataset.id);
  const j = i + d;
  if (j < 0 || j >= vis.length) return;
  const o = D().projOrder;
  const a = o.indexOf(vis[i]),
    b = o.indexOf(vis[j]);
  [o[a], o[b]] = [o[b], o[a]];
  S.ui.pop = null;
  save();
  render();
  toast(`Moved ${proj(el.dataset.id).name} ${d < 0 ? 'up' : 'down'}`, { ms: 1600 });
};
A.toggleDrawerFull = () => {
  S.ui.drawerFull = !S.ui.drawerFull;
  render();
};
A.toggleDone = el => {
  const t = task(el.dataset.id);
  if (!t) return;
  const wasDone = t.status === 'done';
  S.ui.pop = null;
  updateTask(t.id, { status: wasDone ? (t.prevStatus && t.prevStatus !== 'done' ? t.prevStatus : 'todo') : 'done' });
  if (!wasDone && !S.ui.offline) toast(`Completed “${t.title}”`, { action: 'Undo', onAction: () => updateTask(t.id, { status: t.prevStatus || 'todo' }) });
};
A.toggleFavTask = el => {
  const t = task(el.dataset.id);
  mutate(
    () => {
      t.fav = !t.fav;
    },
    () => toast(t.fav ? 'Added to favorites' : 'Removed from favorites', { ms: 1800 }),
  );
  S.ui.pop = null;
  render();
};
A.toggleFavProj = el => {
  const p = proj(el.dataset.id);
  mutate(
    () => {
      p.fav = !p.fav;
    },
    () => toast(p.fav ? `Added ${p.name} to favorites` : 'Removed from favorites', { ms: 1800 }),
  );
  S.ui.pop = null;
  render();
};
A.copyLink = el => {
  S.ui.pop = null;
  render();
  const d = el.dataset;
  const path =
    d.id && task(d.id)
      ? `task/${task(d.id).key}`
      : d.pid
        ? `project/${proj(d.pid).key.toLowerCase()}`
        : d.fid
          ? `file/${d.fid}`
          : d.id && proj(d.id)
            ? `project/${proj(d.id).key.toLowerCase()}`
            : '';
  copy(`${location.origin}${location.pathname}#${path}`);
};
A.copyText = el => copy(el.dataset.text, 'Copied to clipboard');
A.copyEmail = el => {
  S.ui.pop = null;
  render();
  copy(mem(el.dataset.id).email, 'Email copied');
};
A.dupTask = el => {
  const t = task(el.dataset.id);
  S.ui.pop = null;
  let n;
  mutate(
    () => {
      n = createTask({ ...JSON.parse(JSON.stringify(t)), id: uid('t'), key: undefined, title: t.title + ' (copy)', created: Date.now(), fav: false });
      n.key = nextKey(proj(n.project));
    },
    () => toast('Task duplicated', { action: 'Open', onAction: () => A.openTask({ dataset: { id: n.id } }) }),
  );
};
A.archiveTask = el => {
  const t = task(el.dataset.id);
  let snap;
  S.ui.pop = null;
  mutate(
    () => {
      snap = snapshot();
      if (S.ui.drawer === t.id) S.ui.drawer = null;
      t.archived = true;
      t.archivedAt = Date.now();
      logAct('archived', t);
    },
    () => toast(`Archived “${t.title}”`, { action: 'Undo', onAction: () => restore(snap) }),
  );
};
export function deleteTasks(ids) {
  const set = new Set(ids);
  D().tasks = D().tasks.filter(t => !set.has(t.id));
  D().tasks.forEach(t => (t.deps = t.deps.filter(d => !set.has(d))));
  D().comments = D().comments.filter(c => !set.has(c.task));
  if (set.has(S.ui.drawer)) S.ui.drawer = null;
  ids.forEach(i => S.ui.sel.delete(i));
}
A.delTask = el => {
  const t = task(el.dataset.id);
  S.ui.pop = null;
  if (!t) return;
  const run = () => {
    const snap = snapshot();
    if (mutate(() => deleteTasks([t.id]))) toast(`Deleted “${t.title}”`, { action: 'Undo', onAction: () => restore(snap) });
  };
  if (S.prefs.confirmDel === false) return run();
  confirmDlg({
    title: 'Delete task?',
    body: `<b>${esc(t.title)}</b>${t.subtasks.length ? `, its ${plural(t.subtasks.length, 'subtask')},` : ''} and ${plural(commentsOf(t.id).length, 'comment')} will be permanently deleted.`,
    ok: 'Delete task',
    danger: true,
    run,
  });
};
A.editTask = el => {
  const t = task(el.dataset.id);
  // The E key gets here without a click on an edit control, so it's checked here too.
  if (!t || !canEdit(proj(t.project))) return;
  // A formatted description isn't offered as plain text (the modal links to the drawer editor
  // instead); descOrig is what the textarea starts with, so an untouched one is never rewritten.
  // What was typed here before Back closed it comes back, with where it started (drafts.js).
  const kept = takeForm('task', t.id);
  if (kept) {
    S.ui.form = kept;
    S.ui.errors = {};
    openModal({ type: 'task', edit: t.id });
    return;
  }
  const text = plainDescText(t.desc);
  S.ui.form = {
    title: t.title,
    desc: text ?? '',
    descOrig: text,
    project: t.project,
    status: t.status,
    assignee: t.assignee,
    priority: t.priority,
    due: t.due,
    start: t.start,
    labels: [...t.labels],
    subtasks: t.subtasks.map(s => ({ ...s })),
    files: [],
    pendingSub: '',
    recur: t.recur,
    more: false,
  };
  // What the window opened with: saving sends only what was changed here (see submitTask), and the
  // description it started from, to tell whether someone else changed it meanwhile.
  S.ui.form.opened = JSON.parse(JSON.stringify(S.ui.form));
  S.ui.form.descFrom = t.desc;
  S.ui.errors = {};
  openModal({ type: 'task', edit: t.id });
};
A.newTask = el => {
  const d = el?.dataset || {};
  const pid =
    d.project ||
    curProjectId() ||
    projectFromKey(S.ui.composer?.ctx) ||
    (S.ui.drawer && task(S.ui.drawer)?.project) ||
    visibleProjects().find(p => canSee(p) && p.status !== 'complete')?.id;
  const kept = takeForm('task');
  S.ui.form = kept || {
    title: '',
    desc: '',
    project: canSee(proj(pid)) ? pid : 'p1',
    status: 'todo',
    assignee: d.assignee || D().me,
    priority: 'medium',
    due: d.due || null,
    start: null,
    labels: [],
    subtasks: [],
    files: [],
    pendingSub: '',
    recur: null,
    more: S.ui.form?.more || false,
  };
  if (!kept) S.ui.form.opened = JSON.parse(JSON.stringify(S.ui.form));
  S.ui.errors = {};
  openModal({ type: 'task' });
};
IN.form = el => {
  S.ui.form[el.dataset.f] = el.value;
  if (el.dataset.f === 'title' && S.ui.errors.title && el.value.trim()) {
    S.ui.errors.title = null;
    render();
  }
};
IN.formMore = el => {
  S.ui.form.more = el.checked;
};
IN.formFiles = el => {
  [...el.files].forEach(f => S.ui.form.files.push({ name: f.name, size: fsize(f.size), type: fileType(f.name), file: f }));
  render();
};
KEY.formAddSub = el => {
  const v = el.value.trim();
  if (!v) return;
  S.ui.form.subtasks.push({ id: uid('s'), title: v, done: false });
  S.ui.form.pendingSub = '';
  el.value = '';
  render();
  setTimeout(() => $('#f-sub')?.focus(), 0);
};
A.formRmSub = el => {
  S.ui.form.subtasks.splice(+el.dataset.i, 1);
  render();
};
A.formRmFile = el => {
  S.ui.form.files.splice(+el.dataset.i, 1);
  render();
};
A.submitTask = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const f = flushModal(m) || S.ui.form;
  const title = (f.title || '').trim();
  f.title = title;
  if (!title) {
    S.ui.errors.title = 'Give the task a name';
    render();
    $('#f-title')?.focus();
    return;
  }
  if (m.edit && !task(m.edit)) return editGone('task');
  S.ui.errors = {};
  // Attachments upload once the task exists on the server.
  const files = f.files.map(x => x.file).filter(Boolean);
  const attach = t => files.length && commit().then(errs => !errs.length && handleFiles(files, { project: t.project, task: t.id }));
  let start = f.start;
  if (f.start && f.due && instant(f.start) > instant(f.due, true)) {
    start = f.due;
    toast('Start was after the due date, so it was moved to the due date', { kind: 'info' });
  }
  const base = {
    title,
    project: f.project,
    status: f.status,
    assignee: f.assignee,
    priority: f.priority,
    due: f.due,
    start,
    labels: f.labels,
    recur: f.recur,
    subtasks: f.subtasks,
  };
  if (m.edit) {
    const t = task(m.edit);
    // Only what was changed in this window since it opened: a field someone else changed meanwhile
    // (a due date set in the task view) keeps their value. Labels and subtasks take only the
    // additions, removals and changes made here, onto the task as it is now.
    const patch = {};
    for (const k of Object.keys(base))
      if (JSON.stringify(base[k]) !== JSON.stringify(f.opened[k])) patch[k] = MERGED.tasks.includes(k) ? mergeField(f.opened[k], base[k], t[k]) : base[k];
    // A description someone else saved after the window opened isn't written over: they choose.
    const desc = f.descOrig != null && f.desc !== f.descOrig ? textToHtml(f.desc) : null;
    const clash = desc != null && t.desc !== f.descFrom;
    if (
      !mutate(() => {
        applyPatch(t, patch);
        if (desc != null && !clash) t.desc = desc;
      })
    )
      return;
    attach(t);
    popModal();
    render();
    if (clash) descConflict(t, desc);
    else toast('Changes saved');
    return;
  }
  if (!homeOf(f.project)) return needProject();
  let t;
  if (
    !mutate(() => {
      t = createTask({ ...base, desc: textToHtml(f.desc) });
    })
  )
    return;
  attach(t);
  if (f.more) {
    Object.assign(f, { title: '', desc: '', subtasks: [], files: [], pendingSub: '' });
    render();
    setTimeout(() => $('#f-title')?.focus(), 0);
    toast(`Created ${t.key}`, { ms: 2000 });
    return;
  }
  popModal();
  fxSet({ added: t.id });
  render();
  toast(`Created ${t.key} in ${proj(t.project).name}`, { action: 'Open', onAction: () => A.openTask({ dataset: { id: t.id } }) });
};

/* inline composer */
A.startComposer = el => {
  if (S.ui.composer) keepComposer();
  S.ui.errors.composer = null;
  S.ui.composer = {
    ctx: el.dataset.ctx,
    group: el.dataset.group,
    gb: JSON.parse(el.dataset.gb || '{}'),
    // The name typed before Back closed it, or before Add in another group, comes back (drafts.js).
    text: takeComposer(el.dataset.ctx, el.dataset.group),
  };
  S.ui.pop = null;
  render();
  setTimeout(() => $('#composer-in')?.focus(), 0);
};
A.cancelComposer = () => {
  S.ui.errors.composer = null;
  S.ui.composer = null;
  render();
};
IN.composer = el => {
  if (S.ui.composer) S.ui.composer.text = el.value;
  if (S.ui.errors.composer && el.value.trim()) {
    S.ui.errors.composer = null;
    render();
  }
};
KEY.commitComposer = () => {
  const v = $('#composer-in')?.value?.trim();
  if (!v) {
    A.cancelComposer();
    return;
  }
  A.commitComposer();
};
KEY.popDateSave = () => saveDatePop();
A.commitComposer = () => {
  const c = S.ui.composer;
  const el = $('#composer-in');
  const v = (el?.value ?? c?.text ?? '').trim();
  if (!c) return;
  if (!v) {
    S.ui.errors.composer = 'Give the task a name';
    c.text = el?.value ?? c.text ?? '';
    render();
    $('#composer-in')?.focus();
    return;
  }
  S.ui.errors.composer = null;
  const f = { title: v, ...c.gb };
  f.project = f.project || projectFromKey(c.ctx) || curProjectId() || 'p1';
  if (c.ctx === 'mytasks') f.assignee = D().me;
  if (!homeOf(f.project)) return needProject();
  c.text = '';
  if (!mutate(() => createTask(f))) {
    c.text = v;
    render();
    return;
  }
  setTimeout(() => $('#composer-in')?.focus(), 0);
};
KEY.commitTitle = el => DBL._commitTitle(el);
DBL.editTitle = el => {
  const row = el.closest('[data-task-row]');
  if (!row) return;
  S.ui.drawer = null;
  S.ui.editCell = { id: row.dataset.taskRow, f: 'title' };
  render();
  const i = $('#edit-title');
  if (i) {
    i.focus();
    i.select();
  }
};
DBL._commitTitle = el => {
  const c = S.ui.editCell;
  if (!c) return;
  S.ui.editCell = null;
  const v = el.value.trim();
  if (v && v !== task(c.id).title) updateTask(c.id, { title: v });
  else render();
};
DBL.editCell = el => {
  S.ui.drawer = null;
  S.ui.editCell = { id: el.dataset.id || el.closest('[data-id]').dataset.id, f: el.dataset.f };
  render();
  const i = $('#edit-cell');
  if (i) {
    i.focus();
    i.select();
  }
};
A.editCell = el => DBL.editCell(el);
KEY.commitCell = el => {
  const c = S.ui.editCell;
  if (!c) return;
  S.ui.editCell = null;
  const v = el.value.trim();
  if (c.f === 'title' && !v) {
    render();
    return;
  }
  updateTask(c.id, { [c.f]: v || null });
};
BLUR.commitCell = el => KEY.commitCell(el);
BLUR.commitTitle = el => DBL._commitTitle(el);
BLUR.commitDrawerTitle = el => {
  const t = task(el.dataset.id);
  const v = el.value.trim();
  if (t && v && v !== t.title) updateTask(t.id, { title: v });
};
KEY.blur = el => el.blur();

/* subtasks */
A.toggleSub = el => {
  const t = task(el.dataset.id);
  const s = t.subtasks.find(x => x.id === el.dataset.sid);
  if (!s.done) fxSet({ done: s.id });
  mutate(() => {
    s.done = !s.done;
    logAct(s.done ? 'completed subtask on' : 'reopened subtask on', t, `“${s.title}”`);
  });
};
A.rmSub = el => {
  const t = task(el.dataset.id);
  mutate(() => {
    t.subtasks = t.subtasks.filter(x => x.id !== el.dataset.sid);
  });
};
KEY.addSub = el => {
  const t = task(el.dataset.id);
  const v = el.value.trim();
  if (!t || !v) return;
  // Empty it before mutate re-renders: the old input's blur would otherwise add the same name again.
  el.value = '';
  const nid = uid('s');
  fxSet({ added: nid });
  mutate(() => {
    t.subtasks.push({ id: nid, title: v, done: false });
    logAct('added subtask to', t, `“${v}”`);
  });
  setTimeout(() => $('#d-sub')?.focus(), 0);
};
BLUR.commitAddSub = el => KEY.addSub(el);
A.expandRow = el => {
  S.ui.openTasks[el.dataset.id] = !S.ui.openTasks[el.dataset.id];
  render();
};

/* attachments */
A.rmAttach = el => {
  const t = task(el.dataset.id);
  const f = t.attachments.find(a => a.id === el.dataset.aid);
  mutate(
    () => {
      t.attachments = t.attachments.filter(a => a.id !== el.dataset.aid);
      logAct('removed a file from', t);
    },
    () => toast(`Removed ${f.name}`),
  );
};
A.filePreview = el => {
  const t = task(el.dataset.tid);
  const f = t.attachments.find(a => a.id === el.dataset.aid);
  openModal({ type: 'filePreview', file: f, tid: t.id });
};
A.previewFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  if (f) openModal({ type: 'filePreview', file: f, tid: f.task });
};
export function handleFiles(files, ctx) {
  if (!files || !files.length) return;
  if (S.ui.offline) {
    toast("Upload failed — you're offline.", { kind: 'err', action: 'Try again', onAction: () => handleFiles(files, ctx) });
    return;
  }
  S.ui.uploads = S.ui.uploads || [];
  [...files].forEach(file => {
    const up = { id: uid('u'), name: file.name, size: fsize(file.size), project: ctx.project, task: ctx.task, pct: 0 };
    S.ui.uploads.push(up);
    const q = new URLSearchParams({ project: ctx.project, name: file.name, ...(ctx.task ? { task: ctx.task } : {}) });
    const done = () => (S.ui.uploads = S.ui.uploads.filter(x => x !== up));
    upload(`/api/files?${q}`, file, p => {
      up.pct = Math.min(99, Math.round(p * 100));
      document.getElementById('upbar-' + up.id)?.style.setProperty('--p', up.pct / 100);
      const pc = document.getElementById('upct-' + up.id);
      if (pc) pc.textContent = up.pct + '%';
    })
      .then(r => {
        done();
        applyRemote(
          [
            { c: 'files', id: r.file.id, v: r.file },
            r.task && { c: 'tasks', id: r.task.id, v: r.task },
            r.activity && { c: 'activity', id: r.activity.id, v: r.activity },
          ].filter(Boolean),
        );
        render();
        toast(`Uploaded ${up.name}`);
      })
      .catch(e => {
        done();
        render();
        toast(`Couldn't upload ${up.name}. ${e.message}`, { kind: 'err', action: 'Try again', onAction: () => handleFiles([file], ctx) });
      });
  });
  render();
}
IN.uploadFiles = el => {
  handleFiles(el.files, { project: el.dataset.project, task: el.dataset.task });
  el.value = '';
};

/* comments */
IN.draft = el => {
  const id = el.dataset.id;
  S.ui.drafts[id] = el.value;
  const before = el.value.slice(0, el.selectionStart);
  const m = before.match(/(?:^|\s)@([A-Za-z]*)$/);
  const prev = JSON.stringify(S.ui.mention);
  S.ui.mention = m ? { tid: id, q: m[1], at: before.length } : null;
  if (S.ui.errors.comment && el.value.trim()) {
    S.ui.errors.comment = null;
    render();
  } else if (prev !== JSON.stringify(S.ui.mention)) render();
  if (el.dataset.autosize != null) autosize(el);
};
A.pickMention = el => {
  const id = el.dataset.id;
  const d = S.ui.drafts[id] || '';
  // The name goes where it was being typed, which needn't be the end of the draft.
  const at = S.ui.mention?.at ?? d.length;
  const before = d.slice(0, at).replace(/@([A-Za-z]*)$/, '@' + el.dataset.name + ' ');
  S.ui.drafts[id] = before + d.slice(at).replace(/^ /, '');
  S.ui.mention = null;
  render();
  const ta = $('#d-cmt');
  if (ta) {
    ta.focus();
    ta.setSelectionRange(before.length, before.length);
  }
};
A.insertAt = el => {
  const id = el.dataset.id;
  const d = S.ui.drafts[id] || '';
  S.ui.drafts[id] = d + (d && !d.endsWith(' ') ? ' @' : '@');
  S.ui.mention = { tid: id, q: '', at: S.ui.drafts[id].length };
  render();
  const ta = $('#d-cmt');
  if (ta) {
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }
};
KEY.postComment = el => A.postComment(el);
A.postComment = el => {
  const id = el.dataset.id;
  const txt = (S.ui.drafts[id] || '').trim();
  if (!txt) {
    S.ui.errors.comment = 'Write a comment';
    render();
    $('#d-cmt, #inbox-reply')?.focus();
    return;
  }
  S.ui.errors.comment = null;
  const t = task(id);
  if (
    mutate(() => {
      D().comments.push({ id: uid('c'), task: id, by: D().me, at: Date.now(), text: txt, re: {} });
      logAct('commented on', t);
      S.ui.drafts[id] = '';
      S.ui.mention = null;
      S.ui.drawerTab = 'comments';
    })
  ) {
    if (S.ui.route === 'inbox') toast('Reply posted');
  }
};
A.delComment = el => {
  const c = D().comments.find(x => x.id === el.dataset.id);
  let snap;
  mutate(
    () => {
      snap = snapshot();
      D().comments = D().comments.filter(x => x !== c);
    },
    () => toast('Comment deleted', { action: 'Undo', onAction: () => restore(snap) }),
  );
};
A.react = el => {
  const c = D().comments.find(x => x.id === el.dataset.id);
  const e = el.dataset.e;
  S.ui.pop = null;
  mutate(() => {
    c.re = c.re || {};
    const l = c.re[e] || [];
    c.re[e] = l.includes(D().me) ? l.filter(x => x !== D().me) : [...l, D().me];
  });
};

/* rich text description */
document.addEventListener('mousedown', e => {
  const b = e.target.closest('[data-cmd]');
  if (!b) return;
  e.preventDefault();
  const [cmd, arg] = b.dataset.cmd.split(':');
  if (cmd === 'createLink') {
    const s = String(getSelection());
    if (/^https?:\/\//.test(s)) document.execCommand('createLink', false, s);
    else toast('Select a URL starting with https:// to turn it into a link', { kind: 'info' });
  } else document.execCommand(cmd, false, arg ? `<${arg}>` : null);
  const ed = $('#d-desc');
  if (ed) writeDesc(ed);
});
document.addEventListener('input', e => {
  const ed = e.target.closest?.('[data-rte]');
  if (ed) writeDesc(ed);
});
/* Save the editor's text as the task's description, unless someone else's description arrived
   since the editor last showed or saved one (`data-from`, see drawer.js): it isn't shown while the
   editor has focus, so writing would silently replace it. Then the person chooses instead. */
function writeDesc(ed) {
  const t = task(ed.dataset.rte);
  if (!t) return;
  const html = richHtml(ed.innerHTML);
  if (ed.dataset.from !== descMark(t.desc)) return descConflict(t, html);
  t.desc = html;
  t.updated = Date.now();
  ed.dataset.from = descMark(html);
  save();
}
/* Someone else saved a description of `t` while this person was editing theirs (`mine`, not saved).
   Both are shown; they keep theirs (Cancel) or write `mine` over it, knowingly. One dialog per task:
   a later clash updates it with the newer text. */
export function descConflict(t, mine) {
  const open = S.ui.modals.find(x => x.descConflict === t.id);
  const box = html =>
    `<div class="rte-body" style="margin-top:6px;padding:8px 10px;border:1px solid var(--border);border-radius:0;max-height:160px;overflow:auto">${richHtml(html) || '<i>Empty</i>'}</div>`;
  const body = () =>
    `While you were editing <b>${esc(t.title)}</b>, someone else saved a new description. Yours isn't saved.
    <span style="display:block;margin-top:10px"><b>Theirs</b>${box(t.desc)}</span><span style="display:block;margin-top:10px" tabindex="-1" autofocus><b>Yours</b>${box(mine)}</span>`;
  if (open) {
    Object.assign(open, { body: body(), mine });
    return render();
  }
  // Out of the editor, which shows theirs once re-rendered; the dialog takes focus on its text, not
  // a button, so keys still being typed can't choose for them.
  if (document.activeElement?.closest?.('[data-rte]')) document.activeElement.blur();
  confirmDlg({
    title: 'Someone else changed this description',
    body: body(),
    descConflict: t.id,
    mine,
    icon: 'git-merge',
    ok: 'Use mine',
    cancel: 'Keep theirs',
    run() {
      const x = task(t.id);
      if (!x) return;
      mutate(() => {
        x.desc = this.mine;
        x.updated = Date.now();
      });
    },
  });
}
// The server refused a description written over one that changed meanwhile (a change crossing
// ours in flight): the text is kept and the person chooses, once the server's version is in.
onSync({
  descConflict(op) {
    setTimeout(() => task(op.id) && descConflict(task(op.id), op.v.desc), 0);
    return true;
  },
});
// Pasted HTML is cut down to what the editor itself produces before it reaches the page.
document.addEventListener('paste', e => {
  if (!e.target.closest?.('[data-rte]')) return;
  const html = e.clipboardData?.getData('text/html');
  if (!html) return;
  e.preventDefault();
  document.execCommand('insertHTML', false, richHtml(html));
});

/* selection & bulk */
A.selRow = el => {
  const id = el.dataset.id;
  S.ui.sel.has(id) ? S.ui.sel.delete(id) : S.ui.sel.add(id);
  render();
};
A.selAll = el => {
  const ids = listedIds(el.dataset.key);
  const all = ids.every(i => S.ui.sel.has(i));
  ids.forEach(i => (all ? S.ui.sel.delete(i) : S.ui.sel.add(i)));
  render();
};
A.clearSel = () => {
  S.ui.sel.clear();
  render();
};
/* The selected tasks the bar counts: the ones in the list's groups, not those a filter or search hides. */
const selShown = key =>
  groupTasks(viewTasks(key), viewOf(key).group)
    .flatMap(g => g.tasks)
    .filter(t => S.ui.sel.has(t.id));
A.bulkSet = el => {
  const f = el.dataset.f;
  let v = el.dataset.v || null;
  const ts = selShown(S.ui.pop.key);
  S.ui.pop = null;
  if (mutate(() => ts.forEach(t => applyPatch(t, { [f]: v })))) toast(`Updated ${plural(ts.length, 'task')}`);
};
A.bulkDelete = el => {
  const ids = selShown(el.dataset.key).map(t => t.id);
  confirmDlg({
    title: `Delete ${plural(ids.length, 'task')}?`,
    body: 'The selected tasks, their subtasks, and comments will be permanently deleted.',
    ok: `Delete ${plural(ids.length, 'task')}`,
    danger: true,
    run: () => {
      const snap = snapshot();
      const n = ids.filter(task).length; // someone may have deleted some while the dialog was open
      if (mutate(() => deleteTasks(ids))) toast(`Deleted ${plural(n, 'task')}`, { action: 'Undo', onAction: () => restore(snap) });
    },
  });
};

/* views: sort, group, filters, columns */
A.sortBy = el => {
  const v = viewOf(el.dataset.key);
  const f = el.dataset.f;
  if (S.ui.justResized) return;
  v.sort = v.sort.f === f ? { f, dir: -v.sort.dir } : { f, dir: 1 };
  save();
  render();
};
A.setSort = el => {
  const v = viewOf(el.dataset.key);
  v.sort = { f: el.dataset.v, dir: v.sort.dir || 1 };
  S.ui.pop = null;
  save();
  render();
};
A.setSortDir = el => {
  viewOf(el.dataset.key).sort.dir = +el.dataset.v;
  save();
  render();
};
A.setGroup = el => {
  viewOf(el.dataset.key).group = el.dataset.v;
  S.ui.pop = null;
  save();
  render();
};
A.toggleGroup = el => {
  const gk = el.dataset.gk;
  S.ui.collapsedGroups[gk] = el.getAttribute('aria-expanded') === 'true';
  render();
};
A.setViewMode = el => {
  viewOf(el.dataset.key).mode = el.dataset.v;
  save();
  render();
};
A.toggleCol2 = el => {
  const v = viewOf(el.dataset.key);
  const c = el.dataset.v;
  v.hidden = v.hidden.includes(c) ? v.hidden.filter(x => x !== c) : [...v.hidden, c];
  save();
  render();
};
A.resetCols = el => {
  viewOf(el.dataset.key).colW = {};
  S.ui.pop = null;
  save();
  render();
};
IN.viewQ = el => {
  viewOf(el.dataset.key).q = el.value;
  render();
};
A.addFilter = el => {
  const v = viewOf(el.dataset.key);
  v.filters.push({ f: el.dataset.f, op: 'is', v: [] });
  if (S.ui.pop?.type === 'filter') S.ui.pop.edit = v.filters.length - 1;
  else {
    const r = el.getBoundingClientRect();
    S.ui.pop = { type: 'filter', key: el.dataset.key, x: r.left, y: r.bottom + 4, edit: v.filters.length - 1 };
  }
  save();
  render();
};
A.fEdit = el => {
  const p = S.ui.pop;
  p.edit = p.edit === +el.dataset.i ? null : +el.dataset.i;
  render();
};
A.fToggleVal = el => {
  const f = viewOf(el.dataset.key).filters[+el.dataset.i];
  const x = el.dataset.v;
  f.v = f.v.includes(x) ? f.v.filter(y => y !== x) : [...f.v, x];
  save();
  render();
};
A.rmFilter = el => {
  const v = viewOf(el.dataset.key);
  v.filters.splice(+el.dataset.i, 1);
  if (S.ui.pop && S.ui.pop.type === 'fvals') S.ui.pop = null;
  if (S.ui.pop?.type === 'filter') S.ui.pop.edit = null;
  save();
  render();
};
A.clearFilters = el => {
  const v = viewOf(el.dataset.key);
  v.filters = [];
  v.q = '';
  S.ui.pop = null;
  save();
  render();
};
IN.fField = el => {
  const f = viewOf(el.dataset.key).filters[+el.dataset.i];
  f.f = el.value;
  f.v = [];
  S.ui.pop.edit = +el.dataset.i;
  save();
  render();
};
IN.fOp = el => {
  viewOf(el.dataset.key).filters[+el.dataset.i].op = el.value;
  save();
  render();
};
A.saveView = el => {
  const k = 'p:' + el.dataset.id;
  S.ui.svform = takeForm('saveView', el.dataset.id) || { name: '', type: 'list' };
  S.ui.errors = {};
  openModal({ type: 'saveView', pid: el.dataset.id, nf: viewOf(k).filters.length });
};
IN.svform = el => {
  const f = S.ui.svform || (S.ui.svform = { name: '', type: 'list' });
  f[el.dataset.f] = el.value;
  if (el.dataset.f === 'name' && S.ui.errors.svname && el.value.trim()) {
    S.ui.errors.svname = null;
    render();
  }
};
A.saveViewSubmit = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const f = flushModal(m) || S.ui.svform || {};
  const name = (f.name || '').trim();
  if (!name) {
    S.ui.errors.svname = 'Give the view a name';
    render();
    $('#sv-name')?.focus();
    return;
  }
  S.ui.errors = {};
  const type = f.type || 'list';
  const sv = { id: uid('v'), project: m.pid, name, type, filters: JSON.parse(JSON.stringify(viewOf('p:' + m.pid).filters)) };
  D().savedViews.push(sv);
  save();
  S.ui.modals.pop();
  go('project', { id: m.pid, tab: 'v:' + sv.id }, { tab: true });
  toast(`Saved view “${name}”`);
};
A.renameView = el => {
  const v = D().savedViews.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  const kept = takeForm('prompt', v.id);
  openModal({
    type: 'prompt',
    title: 'Rename view',
    edit: v.id,
    label: 'View name',
    value: kept?.value ?? v.name,
    form: kept || { value: v.name, opened: { value: v.name } },
    run: val => {
      if (val) {
        v.name = val;
        save();
      }
    },
  });
};
A.delView = el => {
  const v = D().savedViews.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  D().savedViews = D().savedViews.filter(x => x !== v);
  save();
  if (S.ui.params.tab === 'v:' + v.id) go('project', { id: v.project, tab: 'list' }, { tab: true });
  else render();
  toast(`Deleted view “${v.name}”`);
};

/* board column menu */
A.toggleCol = el => {
  delete S.ui.collapsedCols[el.dataset.ck];
  render();
};
A.colCollapse = el => {
  S.ui.collapsedCols[S.ui.pop.key + ':' + el.dataset.id] = true;
  S.ui.pop = null;
  render();
};
A.colAdd = el => {
  const key = S.ui.pop.key;
  const pid = projectFromKey(key);
  S.ui.pop = null;
  A.startComposer({ dataset: { ctx: key, group: el.dataset.id, gb: JSON.stringify({ status: el.dataset.id, ...(pid ? { project: pid } : {}) }) } });
};
/* The tasks a view shows (its project, filters and search), whether or not they're drawn yet. */
function viewTasks(key) {
  const pid = projectFromKey(key);
  return applyView(pid ? tasksOf(pid) : allTasks(), viewOf(key));
}
export function colTasks(key, st) {
  return viewTasks(key).filter(t => t.status === st);
}
A.colDoneAll = el => {
  const ts = colTasks(S.ui.pop.key, el.dataset.id);
  S.ui.pop = null;
  if (!ts.length) {
    render();
    return;
  }
  const snap = snapshot();
  if (mutate(() => ts.forEach(t => applyPatch(t, { status: 'done' }))))
    toast(`Marked ${plural(ts.length, 'task')} as done`, { action: 'Undo', onAction: () => restore(snap) });
};
A.colArchive = () => {
  const ts = colTasks(S.ui.pop.key, 'done');
  S.ui.pop = null;
  const snap = snapshot();
  if (
    mutate(() =>
      ts.forEach(t => {
        t.archived = true;
        t.archivedAt = Date.now();
      }),
    )
  )
    toast(`Archived ${ts.length} completed tasks`, { action: 'Undo', onAction: () => restore(snap) });
};
A.colSortPrio = el => {
  const ts = colTasks(S.ui.pop.key, el.dataset.id).sort((a, b) => PR[b.priority].w - PR[a.priority].w || a.order - b.order);
  // The cards trade places among themselves, so tasks the board hides keep theirs. Two that share
  // a place are set just apart.
  const places = ts.map(t => t.order).sort((a, b) => a - b);
  for (let i = 1; i < places.length; i++) places[i] = Math.max(places[i], places[i - 1] + 1e-6);
  S.ui.pop = null;
  mutate(() => ts.forEach((t, i) => (t.order = places[i])));
};

/* calendar & timeline */
A.calNav = el => {
  const d = +el.dataset.d;
  const cur = parse(S.ui.calDate);
  S.ui.calDate = d === 0 ? iso(today()) : S.ui.calMode === 'month' ? iso(new Date(cur.getFullYear(), cur.getMonth() + d, 1)) : iso(addD(cur, d * 7));
  render();
};
A.tlToday = () => {
  const r = $('#tl-right');
  if (r) r.scrollTo({ left: Math.max(0, +$('.tl').dataset.tlToday - 160), behavior: 'smooth' });
};
IN.tlGroup = el => {
  S.ui.tlGroup = el.value;
  render();
};

/* projects */
IN.projQ = el => {
  S.ui.projQ = el.value;
  render();
};
IN.projStatus = el => {
  S.ui.projStatus = el.value;
  render();
};
IN.projSort = el => {
  S.ui.projSort = el.value;
  render();
};
A.clearProjFilters = () => {
  S.ui.projQ = '';
  S.ui.projStatus = 'all';
  render();
};
A.newProject = () => {
  const kept = takeForm('project');
  S.ui.pform = kept || { name: '', desc: '', icon: 'folder', color: 'indigo', team: me().team, lead: D().me, due: dOff(30), tmpl: 'blank' };
  if (!kept) S.ui.pform.opened = { ...S.ui.pform };
  S.ui.errors = {};
  S.ui.pop = null;
  openModal({ type: 'project' });
};
A.editProject = el => {
  const p = proj(el.dataset.id);
  S.ui.pop = null;
  const kept = takeForm('project', p.id);
  S.ui.pform = kept || {
    name: p.name,
    desc: p.desc,
    icon: p.icon,
    color: p.color,
    team: p.team,
    lead: p.lead,
    due: p.due,
    slack: p.slackChannel || '',
    tmpl: 'blank',
  };
  // What the window opened with: saving sends only what was changed here (see submitProject).
  if (!kept) S.ui.pform.opened = { ...S.ui.pform };
  S.ui.errors = {};
  openModal({ type: 'project', edit: p.id });
};
IN.pform = el => {
  const f = S.ui.pform;
  // The date input shows a due's day on this person's clock. The same day again keeps the due as it
  // is (a time it has stays); another day is that day, all day, as a date input gives.
  if (el.dataset.f === 'due' && f.due && el.value === dayKey(f.due)) return;
  // (An emptied date input gives '': no target date is null.)
  f[el.dataset.f] = el.dataset.f === 'due' ? el.value || null : el.value;
  if (el.dataset.f === 'name' && S.ui.errors.pname && el.value.trim()) {
    S.ui.errors.pname = null;
    render();
  }
  if (el.dataset.f === 'slack' && S.ui.errors.pslack) {
    S.ui.errors.pslack = null;
    render();
  }
};
A.pformSet = el => {
  S.ui.pform[el.dataset.f] = el.dataset.v;
  if (el.dataset.f === 'tmpl') {
    if (templateOf(el.dataset.v) && S.ui.pform.icon === 'folder') S.ui.pform.icon = templateIcon(el.dataset.v);
  }
  render();
};
export const makeKey = name => projectKey(name, k => D().projects.some(p => p.key === k));
export function createProject(f, tmplId) {
  const p = {
    id: uid('p'),
    key: makeKey(f.name),
    name: f.name,
    icon: f.icon,
    color: f.color,
    status: 'planning',
    team: f.team,
    lead: f.lead,
    // Cleared in the window (null), it has none; setup doesn't ask for one.
    due: f.due === undefined ? dOff(30) : f.due,
    start: dOff(0),
    fav: false,
    members: [...new Set([D().me, f.lead])],
    desc: f.desc || 'No description yet.',
    milestones: [],
    last: Date.now(),
  };
  D().projects.push(p);
  D().projOrder.unshift(p.id);
  D().activity.unshift({ id: uid('a'), by: D().me, verb: 'created project', task: null, project: p.id, at: Date.now(), extra: '' });
  for (const t of starterTasks(tmplId, D().me, dOff(0))) createTask({ ...t, project: p.id });
  return p;
}
A.submitProject = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const f = flushModal(m) || S.ui.pform;
  f.name = (f.name || '').trim();
  if (!f.name) {
    S.ui.errors.pname = 'Give the project a name';
    render();
    $('#p-name')?.focus();
    return;
  }
  if (m.edit) {
    const p = proj(m.edit);
    if (!p) return editGone('project');
    // Only what was changed in this window since it opened, so someone else's change saved
    // meanwhile keeps their value.
    const patch = {};
    for (const k of ['name', 'desc', 'icon', 'color', 'team', 'lead', 'due']) if (f[k] !== f.opened[k]) patch[k] = f[k];
    if ((f.slack || '') !== (f.opened.slack || '')) {
      const ch = slackChannelOf(f.slack);
      const other = ch && D().projects.find(x => x.id !== p.id && x.slackChannel === ch);
      S.ui.errors.pslack =
        ch === undefined ? 'Paste the channel’s link from Slack, or its id (C0123ABCD).' : other ? `That channel is already linked to ${other.name}.` : null;
      if (S.ui.errors.pslack) {
        render();
        $('#p-slack')?.focus();
        return;
      }
      patch.slackChannel = ch;
    }
    // A new lead joins the project (added to the members as they are now).
    if ('lead' in patch && !p.members.includes(f.lead)) patch.members = [...p.members, f.lead];
    if (mutate(() => Object.assign(p, patch))) {
      popModal();
      render();
      toast('Project updated');
    }
    return;
  }
  let p;
  if (
    !mutate(() => {
      p = createProject(f, f.tmpl);
    })
  )
    return;
  popModal();
  go('project', { id: p.id, tab: f.tmpl === 'blank' ? 'overview' : S.prefs.defaultTab || 'board' });
  toast(`Created ${p.name}${tasksOf(p.id).length ? ` with ${tasksOf(p.id).length} starter tasks` : ''}`);
};
A.dupProject = el => {
  const p = proj(el.dataset.id);
  S.ui.pop = null;
  let n;
  mutate(
    () => {
      const copy = projectCopy(p, tasksOf(p.id), {
        id: uid('p'),
        key: makeKey(p.name + ' copy'),
        me: D().me,
        today: dOff(0),
        now: Date.now(),
        order: Math.max(0, ...D().tasks.map(t => t.order)) + 1,
        newTaskId: () => uid('t'),
        memberOf: mem,
      });
      n = { ...copy.project, last: Date.now() };
      D().projects.push(n);
      D().projOrder.unshift(n.id);
      D().activity.unshift({ id: uid('a'), by: D().me, verb: 'created project', task: null, project: n.id, at: Date.now(), extra: '' });
      copy.tasks.forEach(createTask);
    },
    () => toast(`Duplicated ${p.name}`, { action: 'Open', onAction: () => go('project', { id: n.id }) }),
  );
};
A.archiveProject = el => {
  const p = proj(el.dataset.id);
  S.ui.pop = null;
  confirmDlg({
    title: `Archive ${p.name}?`,
    body: 'The project will be hidden from the sidebar and project lists. Tasks, files, and comments are kept, and you can restore it from Settings → Projects.',
    ok: 'Archive project',
    icon: 'archive',
    run: () => {
      const snap = snapshot();
      if (
        mutate(() => {
          p.archived = true;
          p.archivedAt = Date.now();
        })
      ) {
        if (S.ui.route === 'project' && S.ui.params.id === p.id) go('projects');
        toast(`Archived ${p.name}`, { action: 'Undo', onAction: () => restore(snap) });
      }
    },
  });
};
A.restoreProject = el => {
  const p = proj(el.dataset.id);
  mutate(
    () => {
      p.archived = false;
      p.archivedAt = null;
    },
    () => toast(`Restored ${p.name}`),
  );
};
A.delProject = el => {
  const p = proj(el.dataset.id);
  S.ui.pop = null;
  // Only someone who may delete the project deletes its tasks and files: the server refuses the
  // project but would take each task and file delete on its own.
  if (!p || !canManage(p)) return toast('Only admins and people with full access can delete a project.', { kind: 'err' });
  const n = tasksOf(p.id).length;
  confirmDlg({
    title: `Delete ${p.name}?`,
    body: `This permanently deletes the project and its <b>${plural(n, 'task')}</b>, files, and comments for everyone. This can't be undone.`,
    ok: 'Delete project',
    danger: true,
    typeName: p.name,
    // No Undo: the server keeps no copy of a deleted project or its tasks and files to restore.
    run: () => {
      if (
        mutate(() => {
          const ids = tasksOf(p.id).map(t => t.id);
          D()
            .tasks.filter(t => t.project === p.id)
            .forEach(t => ids.push(t.id));
          deleteTasks(ids);
          D().projects = D().projects.filter(x => x !== p);
          D().projOrder = D().projOrder.filter(x => x !== p.id);
          D().files = D().files.filter(f => f.project !== p.id);
        })
      ) {
        if (S.ui.route === 'project' && S.ui.params.id === p.id) go('projects');
        toast(`Deleted ${p.name}`);
      }
    },
  });
};
A.requestAccess = async el => {
  try {
    const r = await post(`/api/projects/${encodeURIComponent(el.dataset.id)}/request-access`);
    toast(r.already ? 'You already have access.' : `Access requested. ${r.to || 'The project lead'} will get a notification.`);
  } catch (e) {
    toast(e.message, { kind: 'err' });
  }
};

/* sharing & invites */
A.share = el => {
  const id = el.dataset.id || curProjectId();
  S.ui.shareQ = '';
  S.ui.errors.share = null;
  S.ui.pop = null;
  openModal({ type: 'share', id, perm: 'Can edit' });
};
IN.shareQ = el => {
  S.ui.shareQ = el.value;
  if (S.ui.errors.share && el.value.trim()) S.ui.errors.share = null;
  render();
};
// The level for people added next. The dialog keeps it, as typing a name draws it again.
IN.shareLevel = el => {
  S.ui.modals[S.ui.modals.length - 1].perm = el.value;
};
/* List someone on a project with the level chosen in the share dialog (inside a mutate). */
function listOn(p, mid, perm) {
  p.members.push(mid);
  p.perms = p.perms || {};
  p.perms[mid] = perm;
}
A.shareAdd = el => {
  const p = proj(el.dataset.id);
  const m = mem(el.dataset.mid);
  const { perm } = S.ui.modals[S.ui.modals.length - 1];
  mutate(
    () => {
      listOn(p, m.id, perm);
      S.ui.shareQ = '';
    },
    () => toast(`Shared with ${m.name}: ${perm}`),
  );
};
A.shareInvite = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const p = proj(m.id);
  const v = ($('#share-in')?.value || '').trim();
  const { perm } = m;
  if (!v) {
    S.ui.errors.share = 'Enter a name or email';
    render();
    $('#share-in')?.focus();
    return;
  }
  S.ui.errors.share = null;
  const ex = D().members.find(x => (x.email || '').toLowerCase() === v.toLowerCase() || x.name.toLowerCase() === v.toLowerCase());
  if (ex) {
    mutate(
      () => {
        S.ui.shareQ = '';
        if (!p.members.includes(ex.id)) listOn(p, ex.id, perm);
      },
      () => toast(`Shared with ${ex.name}`),
    );
    return;
  }
  if (!/^\S+@\S+\.\S+$/.test(v)) {
    toast('Enter a valid email address, like name@company.com', { kind: 'err' });
    return;
  }
  const nm = v
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
  mutate(
    () => {
      const id = uid('m');
      D().members.push({ id, name: nm, email: v, role: 'Guest', team: p.team, title: 'Guest', c: '#6B7280', status: 'invited', last: null, tz: '—' });
      listOn(p, id, perm);
      S.ui.shareQ = '';
    },
    () => toast(`Invitation sent to ${v}`),
  );
};
IN.sharePerm = el => {
  const p = proj(el.dataset.id);
  const mid = el.dataset.mid;
  const perm = el.value;
  let snap;
  const made =
    perm === '__remove'
      ? mutate(
          () => {
            snap = snapshot();
            p.members = p.members.filter(x => x !== mid);
          },
          () => toast(`Removed ${memName(mid)}`, { action: 'Undo', onAction: () => restore(snap) }),
        )
      : mutate(
          () => {
            p.perms = p.perms || {};
            p.perms[mid] = perm;
          },
          () => toast(`${memName(mid)}: ${perm}`, { ms: 1800 }),
        );
  // Refused: the select goes back to what they have.
  if (!made) render();
};
IN.shareAccess = el => {
  const p = proj(el.dataset.id);
  mutate(() => {
    p.private = el.value === 'private';
    p.access = p.private ? 'private' : 'workspace';
  });
};
A.invite = () => {
  S.ui.inviteForm = takeForm('invite') || { emails: '', role: 'Member', team: me().team };
  S.ui.errors = {};
  S.ui.pop = null;
  openModal({ type: 'invite' });
};
IN.inviteForm = el => {
  const f = S.ui.inviteForm || (S.ui.inviteForm = { emails: '', role: 'Member', team: me().team });
  f[el.dataset.f] = el.value;
  if (el.dataset.f === 'emails' && S.ui.errors.invite && el.value.trim()) {
    S.ui.errors.invite = null;
    render();
  }
};
A.submitInvite = () => {
  const f = flushModal(S.ui.modals[S.ui.modals.length - 1]) || S.ui.inviteForm || {};
  const raw = f.emails || '';
  f.emails = raw;
  const role = f.role || $('#inv-role')?.value || 'Member';
  const team = f.team || $('#inv-team')?.value || me().team;
  const list = raw
    .split(/[\s,;]+/)
    .map(s => s.trim())
    .filter(Boolean);
  const bad = list.filter(e => !/^\S+@\S+\.\S+$/.test(e));
  if (!list.length) {
    S.ui.errors.invite = 'Enter at least one email address';
    renderErrors();
    return;
  }
  if (bad.length) {
    S.ui.errors.invite = `${bad[0]} isn't a valid email address`;
    renderErrors();
    return;
  }
  busy('inv-submit', async () => {
    if (
      !mutate(() =>
        list.forEach(e => {
          if (!D().members.some(m => m.email === e))
            D().members.push({
              id: uid('m'),
              name: e
                .split('@')[0]
                .replace(/[._-]+/g, ' ')
                .replace(/\b\w/g, c => c.toUpperCase()),
              email: e,
              role,
              team,
              title: role,
              c: '#6B7280',
              status: 'invited',
              last: null,
              tz: '—',
            });
        }),
      )
    )
      return;
    const errs = await commit();
    if (errs.length) {
      S.ui.errors.invite = errs[0];
      renderErrors();
      return;
    }
    S.ui.modals.pop();
    S.ui.errors = {};
    render();
    toast(`${plural(list.length, 'invitation')} sent`);
  });
};
/* A reusable link anyone can use to join as a Member. Copying makes a new one and retires the last. */
A.copyInviteLink = async () => {
  try {
    const { link } = await post('/api/workspace/invite-link');
    copy(link, 'Invite link copied. Anyone with it can join as a member.');
  } catch (e) {
    toast(e.message, { kind: 'err' });
  }
};
/* Owner only: turn off someone's two-factor (a lost phone). The server asks for the Owner's password,
   emails the person and signs them out everywhere. */
A.reset2fa = el => {
  const m = mem(el.dataset.id);
  S.ui.pop = null;
  if (!m) return;
  // With Clerk on, Clerk confirms it's the Owner instead of their password (withClerkToken).
  if (S.ui.clerk)
    return confirmDlg({
      title: `Reset two-factor for ${m.name}?`,
      body: `${esc(m.name)} is signed out everywhere and gets an email.`,
      ok: 'Reset two-factor',
      danger: true,
      icon: 'shield-off',
      run: async () => {
        try {
          await withClerkToken(headers => api('POST', `/api/members/${encodeURIComponent(m.id)}/reset-2fa`, {}, { headers }));
          toast(`Two-factor turned off for ${m.name}`);
        } catch (e) {
          toast(e.message, { kind: 'err' });
        }
      },
    });
  openModal({
    type: 'prompt',
    title: `Reset two-factor for ${m.name}`,
    label: 'Your password',
    sub: `${m.name} is signed out everywhere and gets an email. They sign in with their password and can set up two-factor again.`,
    password: true,
    ok: 'Reset two-factor',
    run: async pw => {
      if (!pw) return;
      try {
        await post(`/api/members/${encodeURIComponent(m.id)}/reset-2fa`, { password: pw });
        toast(`Two-factor turned off for ${m.name}`);
      } catch (e) {
        toast(e.message, { kind: 'err' });
      }
    },
  });
};
A.resendInvite = async el => {
  S.ui.pop = null;
  render();
  try {
    await post(`/api/members/${encodeURIComponent(el.dataset.id)}/resend-invite`);
    toast(`Invite resent to ${mem(el.dataset.id).email}`);
  } catch (e) {
    toast(e.message, { kind: 'err' });
  }
};
A.viewProfile = el => go('member', { id: el.dataset.id });
A.assignToMember = el => {
  S.ui.pop = null;
  A.newTask({ dataset: { assignee: el.dataset.id } });
};
A.removeMember = el => {
  const m = mem(el.dataset.id);
  S.ui.pop = null;
  const n = allTasks().filter(t => t.assignee === m.id && t.status !== 'done').length;
  confirmDlg({
    title: `Remove ${m.name}?`,
    body: `${esc(m.name)} will lose access to ${esc(D().ws.name)} immediately.${n ? ` Their <b>${plural(n, 'open task')}</b> will become unassigned.` : ''} This can't be undone: to bring them back, invite them again.`,
    ok: 'Remove member',
    danger: true,
    icon: 'user-minus',
    // No Undo: their account and sessions end on the server, which can't put them back.
    run: () => {
      if (
        mutate(() => {
          D().members = D().members.filter(x => x !== m);
          D().tasks.forEach(t => {
            if (t.assignee === m.id) t.assignee = null;
          });
          D().projects.forEach(p => (p.members = p.members.filter(x => x !== m.id)));
        })
      ) {
        if (S.ui.route === 'member') go('members');
        toast(`Removed ${m.name}`);
      }
    },
  });
};
IN.memQ = el => {
  S.ui.memQ = el.value;
  render();
};
IN.actWho = el => {
  S.ui.actWho = el.value;
  render();
};

/* files */
IN.fileQ = el => {
  S.ui.fileQ = el.value;
  render();
};
IN.fileType = el => {
  S.ui.fileType = el.value;
  render();
};
IN.fileSort = el => {
  S.ui.fileSort = el.value;
  render();
};
A.renameFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  const kept = takeForm('prompt', f.id);
  openModal({
    type: 'prompt',
    title: 'Rename file',
    edit: f.id,
    label: 'File name',
    value: kept?.value ?? f.name,
    form: kept || { value: f.name, opened: { value: f.name } },
    run: v => {
      if (v)
        mutate(() => {
          f.name = v;
          f.type = fileType(v);
        });
    },
  });
};
A.dupFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  mutate(
    () => {
      const i = D().files.indexOf(f);
      D().files.splice(i + 1, 0, { ...f, id: uid('f'), name: f.name.replace(/(\.[^.]+)$/, ' copy$1'), at: Date.now(), by: D().me });
    },
    () => toast('File duplicated'),
  );
};
A.delFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  confirmDlg({
    title: 'Delete file?',
    body: `<b>${esc(f.name)}</b> will be removed from the project${f.task ? ' and its task' : ''}. This can't be undone.`,
    ok: 'Delete file',
    danger: true,
    // No Undo: the server deletes the file's contents, so there is nothing to put back.
    run: () => {
      if (
        mutate(() => {
          D().files = D().files.filter(x => x !== f);
          if (f.task && task(f.task)) task(f.task).attachments = task(f.task).attachments.filter(a => a.id !== f.id);
        })
      )
        toast(`Deleted ${f.name}`);
    },
  });
};

/* inbox & notifications */
A.selNotif = el => {
  const n = D().notifs.find(x => x.id === el.dataset.id);
  n.read = true;
  S.ui.inboxSel = n.id;
  save();
  render();
};
A.toggleRead = el => {
  const n = D().notifs.find(x => x.id === el.dataset.id);
  n.read = !n.read;
  save();
  render();
};
A.markAllRead = () => {
  const n = D().notifs.filter(x => !x.read).length;
  D().notifs.forEach(x => (x.read = true));
  save();
  render();
  if (n) toast("You're all caught up.");
};
A.toggleUnreadOnly = () => {
  S.ui.inboxUnread = !S.ui.inboxUnread;
  render();
};

/* search & palette */
A.openPalette = () => {
  S.ui.palOpener = focusKey(document.activeElement);
  S.ui.palette = { q: '', mode: 'cmd', scope: 'all', hl: 0 };
  S.ui.pop = null;
  render();
};
A.openSearch = () => {
  S.ui.palOpener = focusKey(document.activeElement);
  S.ui.palette = { q: '', mode: 'search', scope: 'all', hl: 0 };
  S.ui.pop = null;
  S.ui.mnav = false;
  render();
};
A.closePalette = () => {
  S.ui.palette = null;
  render();
};
A.palScope = el => {
  S.ui.palette.scope = el.dataset.v;
  S.ui.palette.hl = 0;
  render();
  $('#pal-in')?.focus();
};
IN.palQ = el => {
  S.ui.palette.q = el.value;
  S.ui.palette.hl = 0;
  render();
};
A.palRun = el => {
  const it = S.ui.palette?._flat?.[+el.dataset.i];
  if (!it) return;
  S.ui.palette = null;
  render();
  it.run();
};
IN.searchQ = el => {
  S.ui.searchQ = el.value;
  render();
};
A.setSearch = el => {
  S.ui.searchQ = el.dataset.q;
  render();
  $('#search-page-q')?.focus();
};

/* workspace, account, prototype controls */
A.shortcuts = () => {
  S.ui.pop = null;
  S.ui.palette = null;
  openModal({ type: 'shortcuts' });
};
A.toggleOffline = () => {
  S.ui.offline = !S.ui.offline;
  S.ui.pop = null;
  // Back online: send anything queued while "offline".
  if (!S.ui.offline) retryNow();
  render();
  toast(S.ui.offline ? 'Offline mode on — edits will fail to save' : 'Back online', { kind: S.ui.offline ? 'err' : 'ok' });
};
A.retryOnline = el => {
  el.classList.add('is-loading');
  retryNow();
};
A.demoToast = el => {
  const v = el.dataset.v;
  if (v === 'err') toast("Your changes couldn't be saved.", { kind: 'err', action: 'Try again', onAction: () => toast('Saved') });
  else if (v === 'retry') {
    toast('Retrying…', { kind: 'info', ms: 1200 });
    setTimeout(() => toast('Loaded successfully'), 1300);
  } else toast('Moved “Create homepage wireframes” to Review', { action: 'Undo', onAction: () => toast('Undone', { kind: 'info' }) });
};
/* Samples for the Design system and System states pages. They act on nothing: those pages are in
   every workspace, where the names below mean nobody and no project. */
const DEMO_CONFIRMS = {
  archiveProject: {
    title: 'Archive Marketing Website?',
    body: 'The project will be hidden from the sidebar. You can restore it any time.',
    ok: 'Archive project',
    icon: 'archive',
  },
  delProject: {
    title: 'Delete Marketing Website?',
    body: "This permanently deletes the project and its <b>12 tasks</b>, files, and comments for everyone. This can't be undone.",
    ok: 'Delete project',
    danger: true,
  },
  delTask: { title: 'Delete task?', body: '<b>Create homepage wireframes</b> and 2 comments will be permanently deleted.', ok: 'Delete task', danger: true },
  removeMember: {
    title: 'Remove Sarah Chen?',
    body: "Sarah Chen will lose access to the workspace immediately. This can't be undone: to bring them back, invite them again.",
    ok: 'Remove member',
    danger: true,
    icon: 'user-minus',
  },
};
A.demoConfirm = el =>
  confirmDlg({
    ...DEMO_CONFIRMS[el.dataset.v || 'archiveProject'],
    run: () => toast('This was a preview — nothing was changed', { kind: 'info' }),
  });
A.demoLoad = el => {
  el.classList.add('is-loading');
  setTimeout(() => {
    el.classList.remove('is-loading');
    toast('Loaded');
  }, 1400);
};
A.reloadPage = () => {
  S.ui.loading = true;
  render();
  setTimeout(() => {
    S.ui.loading = false;
    render();
  }, 1400);
};

/* modals */
A.closeModal = () => closeModal();
A.confirmOk = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  if (m.typeName && S.ui.confirmText !== m.typeName) return;
  S.ui.modals.pop();
  S.ui.confirmText = '';
  render();
  m.run && m.run();
};
IN.confirmText = el => {
  S.ui.confirmText = el.value;
  const m = S.ui.modals[S.ui.modals.length - 1];
  const b = $('.modal:last-of-type [data-a="confirmOk"]') || $$('[data-a="confirmOk"]').pop();
  if (b) b.disabled = el.value !== m.typeName;
};
IN.promptIn = el => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  if (m) {
    m.value = el.value;
    if (m.form) m.form.value = el.value;
  }
  if (S.ui.errors.prompt && (m?.password ? el.value : el.value.trim())) {
    S.ui.errors.prompt = null;
    render();
  }
};
A.promptSubmit = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const raw = $('#prompt-in')?.value ?? m.value ?? '';
  const v = m.password ? raw : raw.trim();
  m.value = raw;
  if (!v) {
    S.ui.errors.prompt = m.password ? 'Enter your password' : 'Give it a name';
    render();
    $('#prompt-in')?.focus();
    return;
  }
  S.ui.errors.prompt = null;
  closeModal();
  m.run(v);
};
IN.noop = () => {};

/* settings */
IN.af = el => {
  const f = S.ui.af || (S.ui.af = { email: '', name: '', remember: true });
  f[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
  const k = el.dataset.f;
  if ((k === 'email' || k === 'name') && S.ui.errors[k] && String(el.value).trim()) {
    S.ui.errors[k] = null;
    render();
  }
};
IN.afPw = el => {
  if (S.ui.errors.pw && el.value) {
    S.ui.errors.pw = null;
    render();
  }
};
IN.profileForm = el => {
  const f = S.ui.profileForm || (S.ui.profileForm = { name: S.prefs.name, title: S.prefs.title });
  f[el.dataset.f] = el.value;
  if (el.dataset.f === 'name' && S.ui.errors.pname2 && el.value.trim()) {
    S.ui.errors.pname2 = null;
    render();
  }
};
IN.wsForm = el => {
  S.ui.wsForm = { name: el.value };
  if (S.ui.errors.wsname && el.value.trim()) {
    S.ui.errors.wsname = null;
    render();
  }
};
IN.apiName = el => {
  S.ui.apiName = el.value;
  if (S.ui.errors.apiName && el.value.trim()) {
    S.ui.errors.apiName = null;
    render();
  }
};
IN.botName = el => {
  S.ui.botName = el.value;
  if (S.ui.errors.botName && el.value.trim()) {
    S.ui.errors.botName = null;
    render();
  }
};
IN.botEditName = el => {
  S.ui.botEditName = el.value;
  if (S.ui.errors.botEdit && el.value.trim()) {
    S.ui.errors.botEdit = null;
    render();
  }
};
IN.botKeyName = el => {
  S.ui.botKeyName = el.value;
  if (S.ui.errors.botKey && el.value.trim()) {
    S.ui.errors.botKey = null;
    render();
  }
};
/* Off unless ticked for this bot, and kept through the re-render that shows an error, so a key
   meant to act as the bot alone never becomes one that acts for people. */
IN.botKeyPeople = el => {
  S.ui.botKeyPeople = el.checked ? el.dataset.id : null;
};
IN.emailDraft = el => {
  S.ui.emailDraft = el.value;
};
IN.prefToggle = el => {
  S.prefs[el.dataset.k] = el.checked;
  save();
};
IN.npToggle = el => {
  D().notifPrefs[el.dataset.k] = el.checked;
  save();
  toast('Notification preferences saved', { ms: 1500 });
  // Push toggles deliver through this browser's push subscription, which needs permission.
  if (el.checked && el.dataset.k.startsWith('push_'))
    enablePush({ prompt: true }).then(state => {
      explainPush(state);
      render();
    });
  else render();
};
/* Settings → Notifications → Push: subscribe this device (the tap allows the permission prompt). */
A.pushHere = () => turnOnPushHere();
A.pushRecheck = () => refreshPush();
A.pushNudgeDismiss = () => dismissPushNudge();
IN.prefSel = el => {
  const k = el.dataset.k;
  S.prefs[k] = k === 'weekStart' ? +el.value : el.value;
  save();
  render();
  toast('Preference saved', { ms: 1500 });
};
A.wsColor = el => {
  D().ws.c = el.dataset.v;
  save();
  render();
};
IN.wsTz = el => {
  const tz = el.value || null;
  busy('ws-tz', async () => {
    if (!mutate(() => (D().ws.tz = tz))) return;
    const errs = await commit();
    toast(errs[0] || (tz ? `Workspace time zone set to ${tzCity(tz)}` : 'Workspace time zone unset'), errs.length ? { kind: 'err' } : {});
  });
};
A.saveWorkspace = () => {
  const n = ($('#ws-name')?.value ?? S.ui.wsForm?.name ?? '').trim();
  if (!n) {
    S.ui.errors.wsname = 'Give the workspace a name';
    renderErrors();
    return;
  }
  S.ui.errors.wsname = null;
  S.ui.wsForm = { name: n };
  busy('ws-save', async () => {
    if (!mutate(() => (D().ws.name = n))) return;
    const errs = await commit();
    toast(errs[0] || 'Workspace settings saved', errs.length ? { kind: 'err' } : {});
  });
};
A.avColor = el => {
  me().c = el.dataset.v;
  save();
  render();
};
A.saveProfile = () => {
  const n = ($('#pf-name')?.value ?? S.ui.profileForm?.name ?? '').trim();
  if (!n) {
    S.ui.errors.pname2 = 'Enter your name';
    renderErrors();
    return;
  }
  S.ui.errors.pname2 = null;
  const tt = ($('#pf-title')?.value ?? S.ui.profileForm?.title ?? '').trim();
  S.ui.profileForm = { name: n, title: tt };
  busy('pf-save', async () => {
    if (
      !mutate(() => {
        S.prefs.name = n;
        S.prefs.title = tt;
        me().name = n;
        me().title = tt;
      })
    )
      return;
    const errs = await commit();
    toast(errs[0] || 'Profile updated', errs.length ? { kind: 'err' } : {});
  });
};
IN.pwStrength = el => {
  S.ui.pwNew = el.value;
  if (S.ui.errors.pw && el.value.trim()) {
    S.ui.errors.pw = null;
    render();
    return;
  }
  const m = el.parentElement.querySelector('.row .strength')?.parentElement;
  const tmp = document.createElement('div');
  tmp.innerHTML = strengthMeter(el.value);
  if (m) m.replaceWith(tmp.firstElementChild || document.createTextNode(''));
  else if (tmp.firstElementChild) el.after(tmp.firstElementChild);
};
/* auth */
/* Focus the first field of a sign-in or setup screen just shown, unless another field in it was picked
   first: moving focus then would send what's being typed to the wrong one. */
export const focusAuth = () =>
  setTimeout(() => {
    if (!document.activeElement?.matches('.auth input, .auth textarea')) $('.auth input')?.focus();
  }, 20);
A.auth = el => {
  S.ui.auth = el.dataset.v;
  S.ui.errors = {};
  S.ui.pwNew = '';
  render();
  focusAuth();
};
A.toggleShowPw = () => {
  const v = $('#l-pw')?.value;
  S.ui.showPw = !S.ui.showPw;
  render();
  const i = $('#l-pw');
  if (i) {
    i.value = v;
    i.focus();
  }
};
export const EMAIL_RE = /^\S+@\S+\.\S+$/;

/* onboarding */
A.onbSet = el => {
  S.ui.onbData[el.dataset.k] = el.dataset.v;
  if (el.dataset.k === 'tmpl') {
    const t = templateOf(el.dataset.v);
    if (t && !S.ui.onbData.projTouched) S.ui.onbData.proj = t.name === 'Website' ? 'Website Launch' : t.name;
  }
  render();
};
IN.onbWs = el => {
  const o = S.ui.onbData;
  o.ws = el.value;
  if (S.ui.errors.ws && el.value.trim()) S.ui.errors.ws = null;
  render();
};
IN.onbProj = el => {
  S.ui.onbData.proj = el.value;
  S.ui.onbData.projTouched = true;
  if (S.ui.errors.proj && el.value.trim()) {
    S.ui.errors.proj = null;
    render();
  }
};
IN.onbInv = el => {
  const a = (S.ui.onbData.invites || '').split(',');
  a[+el.dataset.i] = el.value.trim();
  S.ui.onbData.invites = a.join(',');
};
A.onbBack = () => {
  S.ui.onb = Math.max(0, S.ui.onb - 1);
  render();
};
A.onbNext = el => {
  const o = S.ui.onbData;
  if (S.ui.onb === 1 && !o.ws.trim()) {
    S.ui.errors.ws = 'Name your workspace to continue';
    render();
    $('#o-ws')?.focus();
    return;
  }
  if (S.ui.onb === 3 && !o.proj.trim()) {
    S.ui.errors.proj = 'Give the project a name';
    render();
    $('#o-proj')?.focus();
    return;
  }
  if (S.ui.onb === 4 && el.dataset.skip) o.invites = '';
  if (S.ui.onb === 4 && !el.dataset.skip) {
    const bad = (o.invites || '').split(',').filter(x => x && !EMAIL_RE.test(x));
    if (bad.length) {
      toast(`${bad[0]} isn't a valid email address`, { kind: 'err' });
      return;
    }
  }
  S.ui.onb++;
  render();
  focusAuth();
};
A.onbExit = () => {
  S.ui.auth = null;
  render();
};
/* `done` hands over once the workspace is made (session.js). */
A.onbFinish = done => {
  const o = S.ui.onbData;
  let p;
  mutate(
    () => {
      if (o.ws.trim()) {
        D().ws = { name: o.ws.trim(), c: '#5A67D8' };
      }
      S.prefs.defaultTab = { kanban: 'board', list: 'list', timeline: 'timeline', table: 'table' }[o.team] || 'board';
      const tm = templateOf(o.tmpl) || TEMPLATES[2];
      p = createProject(
        {
          name: o.proj.trim() || tm.name,
          icon: templateIcon(tm.id),
          color: 'indigo',
          team: me().team,
          lead: D().me,
          desc: `Created during setup from the ${tm.name} template.`,
        },
        tm.id,
      );
      (o.invites || '')
        .split(',')
        .filter(x => EMAIL_RE.test(x))
        .forEach(e =>
          D().members.push({
            id: uid('m'),
            name: e.split('@')[0].replace(/\b\w/g, c => c.toUpperCase()),
            email: e,
            role: 'Member',
            team: me().team,
            title: 'Member',
            c: '#6B7280',
            status: 'invited',
            last: null,
            tz: '—',
          }),
        );
    },
    () => {
      S.ui.auth = null;
      go('project', { id: p.id, tab: S.prefs.defaultTab });
      toast(`Welcome to ${D().ws.name}`);
      done();
    },
  );
};
