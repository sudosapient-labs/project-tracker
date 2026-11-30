import { beforeEach, describe, expect, it } from 'vitest';
import { doc } from './dom-stub.js';
import { S } from '../../src/core/store.js';
import { dropForm, flushModal, formOf, formTyped, keepModal, syncModal, takeComposer, takeForm, keepComposer, keepSettings } from '../../src/actions/drafts.js';

beforeEach(() => {
  S.ui.kept = {};
  S.ui.modals = [];
  S.ui.form = null;
  S.ui.pform = null;
  S.ui.tform = null;
  S.ui.inviteForm = null;
  S.ui.svform = null;
  S.ui.composer = null;
  S.ui.profileForm = null;
  S.ui.wsForm = null;
  S.ui.botName = '';
  S.ui.botEditName = undefined;
  S.ui.botKeyName = '';
  doc.querySelectorAll = () => [];
  doc.querySelector = () => null;
});

describe('formTyped', () => {
  it('treats a new task with only a due date as typed', () => {
    const opened = { title: '', desc: '', due: null, labels: [], subtasks: [], files: [] };
    expect(formTyped({ ...opened, due: '2026-12-01', opened })).toBe(true);
    expect(formTyped({ ...opened, opened })).toBe(false);
  });
  it('treats a new task with only a title as typed when it has no opened snapshot', () => {
    expect(formTyped({ title: 'Half a gear', desc: '' })).toBe(true);
    expect(formTyped({ title: '  ', desc: '' })).toBe(false);
  });
  it('treats invite emails as typed', () => {
    expect(formTyped({ emails: 'ada@example.com', role: 'Member' })).toBe(true);
    expect(formTyped({ emails: '', role: 'Admin' })).toBe(false);
  });
  it('treats a team with members picked and no name as typed', () => {
    expect(formTyped({ name: '', desc: '', members: ['m1'] })).toBe(true);
    expect(formTyped({ name: '', desc: '', members: [] })).toBe(false);
  });
  it('treats a subtask name that was not Entered yet as typed', () => {
    expect(formTyped({ title: '', desc: '', pendingSub: 'Index the blank', subtasks: [] })).toBe(true);
    expect(formTyped({ title: '', desc: '', pendingSub: '  ', subtasks: [] })).toBe(false);
  });
  it('treats a rename that changed the name as typed', () => {
    expect(formTyped({ value: 'Mill v2', opened: { value: 'Mill' } })).toBe(true);
    expect(formTyped({ value: 'Mill', opened: { value: 'Mill' } })).toBe(false);
  });
});

describe('keepModal / takeForm', () => {
  it('keeps a new task through a close nobody chose, and drops it on purpose', () => {
    S.ui.form = { title: 'Half a gear', desc: 'Teeth still to cut', subtasks: [], files: [], labels: [] };
    S.ui.modals = [{ type: 'task', form: S.ui.form }];
    keepModal();
    expect(takeForm('task').title).toBe('Half a gear');
    expect(takeForm('task')).toBe(null);
    S.ui.form = { title: 'Gone', desc: '', subtasks: [], files: [] };
    S.ui.modals = [{ type: 'task', form: S.ui.form }];
    keepModal();
    dropForm(S.ui.modals[0]);
    expect(takeForm('task')).toBe(null);
  });
  it('keeps a team and an invite under their own keys', () => {
    S.ui.tform = { name: 'Millwrights', desc: '', members: [] };
    S.ui.modals = [{ type: 'team', form: S.ui.tform }];
    keepModal();
    S.ui.inviteForm = { emails: 'grace@example.com', role: 'Member', team: 'tm1' };
    S.ui.modals = [{ type: 'invite', form: S.ui.inviteForm }];
    keepModal();
    expect(takeForm('team').name).toBe('Millwrights');
    expect(takeForm('invite').emails).toBe('grace@example.com');
  });
  it('keys an edit by the record, not as a new window', () => {
    S.ui.form = { title: 'Edited', desc: '', opened: { title: 'Was', desc: '' }, subtasks: [], files: [], labels: [] };
    S.ui.modals = [{ type: 'task', edit: 't1', form: S.ui.form }];
    keepModal();
    expect(takeForm('task')).toBe(null);
    expect(takeForm('task', 't1').title).toBe('Edited');
  });
  it('copies members so a later edit of the open form cannot change what was kept', () => {
    const members = ['m1'];
    S.ui.tform = { name: 'Growth', desc: '', members };
    S.ui.modals = [{ type: 'team', form: S.ui.tform }];
    keepModal();
    members.push('m2');
    expect(takeForm('team').members).toEqual(['m1']);
  });
  it('copies typed fields on a click away without turning a pending subtask into a row', () => {
    const sub = { value: 'Index the blank' };
    const modal = {
      querySelector: sel => (sel === '#f-title' ? { value: 'Cut the teeth' } : sel === '#f-desc' ? { value: 'Notes' } : sel === '#f-sub' ? sub : null),
    };
    doc.querySelectorAll = sel => (sel === '.modal' ? [modal] : []);
    S.ui.form = { title: '', desc: '', pendingSub: '', subtasks: [], files: [], labels: [] };
    S.ui.modals = [{ type: 'task', form: S.ui.form }];
    syncModal();
    expect(S.ui.form.title).toBe('Cut the teeth');
    expect(S.ui.form.desc).toBe('Notes');
    expect(S.ui.form.pendingSub).toBe('Index the blank');
    expect(S.ui.form.subtasks).toEqual([]);
    expect(sub.value).toBe('Index the blank');
  });
  it('commits pendingSub when the input was rebuilt empty', () => {
    const sub = { value: '' };
    const modal = {
      querySelector: sel => (sel === '#f-title' ? { value: 'Cut the teeth' } : sel === '#f-desc' ? { value: '' } : sel === '#f-sub' ? sub : null),
    };
    doc.querySelectorAll = sel => (sel === '.modal' ? [modal] : []);
    S.ui.form = { title: '', desc: '', pendingSub: 'Index the blank', subtasks: [], files: [], labels: [] };
    S.ui.modals = [{ type: 'task', form: S.ui.form }];
    keepModal();
    expect(takeForm('task').subtasks.map(s => s.title)).toEqual(['Index the blank']);
  });
  it('commits a subtask name that was not Entered yet', () => {
    const sub = { value: 'Index the blank' };
    const modal = {
      querySelector: sel => (sel === '#f-title' ? { value: 'Cut the teeth' } : sel === '#f-desc' ? { value: '' } : sel === '#f-sub' ? sub : null),
    };
    doc.querySelectorAll = sel => (sel === '.modal' ? [modal] : []);
    S.ui.form = { title: '', desc: '', subtasks: [], files: [], labels: [] };
    S.ui.modals = [{ type: 'task', form: S.ui.form }];
    keepModal();
    expect(takeForm('task').subtasks.map(s => s.title)).toEqual(['Index the blank']);
    expect(sub.value).toBe('');
  });
  it('keeps a rename through a close nobody chose', () => {
    const form = { value: 'Mill v2', opened: { value: 'Mill' } };
    S.ui.modals = [{ type: 'prompt', title: 'Rename view', value: 'Mill v2', form }];
    keepModal();
    expect(takeForm('prompt', 'Rename view').value).toBe('Mill v2');
  });
  it('does not turn an unset project due into null when the date field is empty', () => {
    const modal = {
      querySelector: sel =>
        ({
          '#p-name': { value: 'Edits EDT 2' },
          '#p-desc': { value: '' },
          '#p-team': { value: '' },
          '#p-lead': { value: '' },
          '#p-due': { value: '' },
        })[sel] || null,
    };
    doc.querySelectorAll = sel => (sel === '.modal' ? [modal] : []);
    S.ui.pform = { name: 'Edits EDT', desc: '', team: '', lead: null, due: undefined };
    S.ui.modals = [{ type: 'project', edit: 'p1', form: S.ui.pform }];
    flushModal();
    expect(S.ui.pform.due).toBeUndefined();
    expect(S.ui.pform.name).toBe('Edits EDT 2');
  });
});

describe('formOf', () => {
  it('names each window that keeps a draft', () => {
    expect(formOf({ type: 'task' }).k).toBe('task:');
    expect(formOf({ type: 'task', edit: 't1' }).k).toBe('task:t1');
    expect(formOf({ type: 'project', edit: 'p1' }).k).toBe('project:p1');
    expect(formOf({ type: 'team' }).k).toBe('team:');
    expect(formOf({ type: 'invite' }).k).toBe('invite:');
    expect(formOf({ type: 'saveView', pid: 'p1' }).k).toBe('saveView:p1');
    expect(formOf({ type: 'prompt', title: 'Rename view' }).k).toBe('prompt:Rename view');
    expect(formOf({ type: 'prompt', title: 'Reset two-factor for Ada', password: true })).toBe(null);
    expect(formOf({ type: 'confirm' })).toBe(null);
  });
});

describe('keepSettings', () => {
  it('writes the last keystroke in profile, workspace and bot fields', () => {
    const fields = {
      '#pf-name': { value: 'Ada King' },
      '#pf-title': { value: 'Countess' },
      '#ws-name': { value: 'Engines Ltd' },
      '#bot-name': { value: 'Release Bot' },
      '#bot-edit-name': { value: 'Nightly Bot' },
      '#bot-key-name': { value: 'GitHub Actions' },
    };
    doc.querySelector = sel => fields[sel] || null;
    keepSettings();
    expect(S.ui.profileForm).toEqual({ name: 'Ada King', title: 'Countess' });
    expect(S.ui.wsForm).toEqual({ name: 'Engines Ltd' });
    expect(S.ui.botName).toBe('Release Bot');
    expect(S.ui.botEditName).toBe('Nightly Bot');
    expect(S.ui.botKeyName).toBe('GitHub Actions');
  });
});

describe('keepComposer', () => {
  it('keeps what was typed in a group and forgets an empty one', () => {
    S.ui.composer = { ctx: 'p:p1', group: 'todo' };
    doc.querySelector = sel => (sel === '#composer-in' ? { value: 'Composer gear' } : null);
    keepComposer();
    expect(takeComposer('p:p1', 'todo')).toBe('Composer gear');
    doc.querySelector = sel => (sel === '#composer-in' ? { value: '  ' } : null);
    S.ui.composer = { ctx: 'p:p1', group: 'todo' };
    keepComposer();
    expect(takeComposer('p:p1', 'todo')).toBe('');
  });
});
