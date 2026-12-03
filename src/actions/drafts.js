/* ---------- What's typed survives a close nobody chose ----------
   A window that closes without its own buttons (Back on a phone, a link opening over it, going to
   another page) keeps what was typed in it: a new task or
   project, a task, project or team being edited, an invite, a saved view, a rename, the inline
   composer's task name. Opening the same window again (New task, Edit on the same task, Add task in
   the same group) brings it back, as a comment's draft comes back in S.ui.drafts. Its X, Cancel or
   Escape discards it, and saving uses it up. Signing out reloads the page, so nothing is kept for
   the next person. Settings fields that wait for Save (profile, workspace name) are written into
   S.ui before the section is left, so they come back too.
*/
import { S } from '../core/store.js';
import { $, $$, dayKey, uid } from '../core/utils.js';

const kept = () => (S.ui.kept ??= {});
const copy = o => ({
  ...o,
  labels: o.labels && [...o.labels],
  subtasks: o.subtasks?.map(s => ({ ...s })),
  files: o.files && [...o.files],
  members: o.members && [...o.members],
});
// What a window's form holds, without what it notes about where it started.
const SKIP = new Set(['opened', 'descOrig', 'descFrom', 'more', 'files']);
const fields = f => JSON.stringify(Object.fromEntries(Object.entries(f).filter(([k]) => !SKIP.has(k))));

/* Which form a modal edits, and the key its draft is kept under (none: nothing typed to keep). Each
   modal holds its own form (openModal), so a window opened over another of its kind doesn't keep
   the other's under its key. */
export function formOf(m) {
  if (m?.type === 'task') return { f: m.form || S.ui.form, k: `task:${m.edit || ''}`, field: 'form' };
  if (m?.type === 'project') return { f: m.form || S.ui.pform, k: `project:${m.edit || ''}`, field: 'pform' };
  if (m?.type === 'team') return { f: m.form || S.ui.tform, k: `team:${m.edit || ''}`, field: 'tform' };
  if (m?.type === 'invite') return { f: m.form || S.ui.inviteForm, k: 'invite:', field: 'invite' };
  if (m?.type === 'saveView') return { f: m.form || S.ui.svform, k: `saveView:${m.pid || ''}`, field: 'saveView' };
  if (m?.type === 'prompt' && !m.password) return { f: m.form || { value: m.value || '' }, k: `prompt:${m.title}`, field: 'prompt' };
  return null;
}
/* Something was typed: a new window that isn't empty, an edit that changed something, including
   chips and dates with no title yet. */
export function formTyped(f) {
  if (!f) return false;
  if (f.opened) return fields(f) !== fields(f.opened) || (f.files?.length ?? 0) > 0;
  return !!(
    f.title?.trim() ||
    f.name?.trim() ||
    f.desc?.trim() ||
    f.emails?.trim() ||
    f.pendingSub?.trim() ||
    f.value?.trim() ||
    f.subtasks?.length ||
    f.files?.length ||
    f.members?.length
  );
}

function takePendingSub(f, root) {
  const sub = root?.querySelector('#f-sub');
  const v = (sub?.value || f?.pendingSub || '').trim();
  if (sub) sub.value = '';
  if (f) f.pendingSub = '';
  if (!f || !v) return;
  f.subtasks = [...(f.subtasks || []), { id: uid('s'), title: v, done: false }];
}

/* Copy what's on screen into the form, without turning a subtask name that wasn't Entered into a row. */
export function syncModal(m = S.ui.modals[S.ui.modals.length - 1]) {
  const w = formOf(m);
  const el = m === S.ui.modals[S.ui.modals.length - 1] ? $$('.modal').at(-1) : null;
  if (!el) return w?.f ?? null;
  const share = el.querySelector('#share-in');
  if (share) S.ui.shareQ = share.value;
  const confirm = el.querySelector('#confirm-in');
  if (confirm) S.ui.confirmText = confirm.value;
  if (!w?.f) return null;
  const f = w.f;
  if (w.field === 'form') {
    const title = el.querySelector('#f-title'),
      desc = el.querySelector('#f-desc'),
      sub = el.querySelector('#f-sub');
    if (title) f.title = title.value;
    if (desc) f.desc = desc.value;
    // An empty rebuilt field is not a clear: keep pendingSub until they type, or until they
    // empty the live field (it still has focus).
    if (sub && (sub.value || sub === document.activeElement)) f.pendingSub = sub.value;
  } else if (w.field === 'pform') {
    const name = el.querySelector('#p-name'),
      desc = el.querySelector('#p-desc'),
      due = el.querySelector('#p-due');
    if (name) f.name = name.value;
    if (desc) f.desc = desc.value;
    // Same day as f.due (or both empty): keep the stored value, including an unset due. Writing
    // null over undefined would look like a change and overwrite someone else's date. Team and
    // lead live in the form from their change handlers; the first option of an empty select is
    // not a change the person made.
    if (due && due.value !== dayKey(f.due)) f.due = due.value || null;
  } else if (w.field === 'tform') {
    const name = el.querySelector('#tm-name'),
      desc = el.querySelector('#tm-desc');
    if (name) f.name = name.value;
    if (desc) f.desc = desc.value;
  } else if (w.field === 'invite') {
    const emails = el.querySelector('#inv-emails'),
      role = el.querySelector('#inv-role'),
      team = el.querySelector('#inv-team');
    if (emails) f.emails = emails.value;
    if (role) f.role = role.value;
    if (team) f.team = team.value;
  } else if (w.field === 'saveView') {
    const name = el.querySelector('#sv-name'),
      type = el.querySelector('#sv-type');
    if (name) f.name = name.value;
    if (type) f.type = type.value;
  } else if (w.field === 'prompt') {
    const input = el.querySelector('#prompt-in');
    if (input) {
      f.value = input.value;
      m.value = input.value;
    }
  }
  return f;
}
/* Read the topmost window's fields into its form, including a subtask name that wasn't Entered yet. */
export function flushModal(m = S.ui.modals[S.ui.modals.length - 1]) {
  const w = formOf(m);
  const f = syncModal(m);
  if (!f) return null;
  const el = m === S.ui.modals[S.ui.modals.length - 1] ? $$('.modal').at(-1) : null;
  if (w?.field === 'form') takePendingSub(f, el);
  return f;
}

/* Keep what's typed in the topmost window, before it closes. */
export function keepModal(m = S.ui.modals[S.ui.modals.length - 1]) {
  const w = formOf(m);
  if (!w) return;
  flushModal(m);
  if (formTyped(w.f)) kept()[w.k] = copy(w.f);
  else delete kept()[w.k];
}
/* Keep the inline composer's text, before it closes. */
export function keepComposer() {
  const c = S.ui.composer,
    v = $('#composer-in')?.value ?? c?.text;
  if (!c) return;
  const k = `composer:${c.ctx}:${c.group}`;
  if (v?.trim()) kept()[k] = v;
  else delete kept()[k];
}
/* Settings fields that wait for Save: write the last keystroke before the section is left. */
export function keepSettings() {
  const name = $('#pf-name')?.value,
    title = $('#pf-title')?.value;
  if (name != null) S.ui.profileForm = { name, title: title ?? '' };
  const ws = $('#ws-name')?.value;
  if (ws != null) S.ui.wsForm = { name: ws };
  const api = $('#api-name')?.value;
  if (api != null) S.ui.apiName = api;
  const em = $('#em-new')?.value;
  if (em != null) S.ui.emailDraft = em;
  const bot = $('#bot-name')?.value;
  if (bot != null) S.ui.botName = bot;
  const botEdit = $('#bot-edit-name')?.value;
  if (botEdit != null) S.ui.botEditName = botEdit;
  const botKey = $('#bot-key-name')?.value;
  if (botKey != null) S.ui.botKeyName = botKey;
}
/* Keep everything open, before it all closes at once (a link opening). */
export function keepAll() {
  if (S.ui.composer) keepComposer();
  keepSettings();
  // Only the topmost window's fields are on screen; the others' forms are what they hold.
  S.ui.modals.forEach(m => keepModal(m));
}

/* The kept form for a window about to open, taken (a later close keeps it again). */
export function takeForm(type, edit) {
  const k = `${type}:${edit || ''}`,
    f = kept()[k];
  delete kept()[k];
  return f || null;
}
/* Drop the kept form for a window closed on purpose (its X, Cancel, Escape) or saved. */
export function dropForm(m) {
  const w = formOf(m);
  if (w) delete kept()[w.k];
}
/* The composer's kept text for a group, taken. */
export function takeComposer(ctx, group) {
  const k = `composer:${ctx}:${group}`,
    v = kept()[k];
  delete kept()[k];
  return v || '';
}
