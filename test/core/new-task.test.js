/* A new task with no project to put it in (a workspace with no projects yet, or someone added to
   none) says so and keeps what was typed. It used to throw inside createTask, so New task and Add
   task did nothing at all. Driven through what the New task window and the inline Add task call. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { doc } from './dom-stub.js';

// The Lucide subset is made by a Vite plugin the unit tests don't load; icons aren't checked here.
vi.mock('virtual:icons', () => ({ ICONS: {} }));
import { S } from '../../src/core/store.js';
import { A } from '../../src/actions/actions.js';

/** @type {{ text: string, action: any }[]} */
let toasts;
let composerIn;
beforeEach(() => {
  vi.useFakeTimers();
  toasts = [];
  composerIn = { value: '' };
  const host = { appendChild: el => toasts.push({ text: el.innerHTML, action: el.ta }) };
  doc.querySelector = s => (s === '#toasts' ? host : s === '#composer-in' ? composerIn : null);
  doc.querySelectorAll = () => [];
  /** @type {any} */ (doc).createElement = () => {
    const ta = {};
    return { ta, classList: { add() {} }, setAttribute() {}, innerHTML: '', remove() {}, querySelector: s => (s === '.ta' ? ta : {}) };
  };
  S.data.projects = [];
  S.data.tasks = [];
  S.data.members = [{ id: 'm1', name: 'Ada', role: 'Member' }];
  S.data.me = 'm1';
  S.ui.errors = {};
  S.ui.modals = [];
  S.ui.composer = null;
});
afterEach(() => vi.useRealTimers());

const newTaskWindow = title => {
  S.ui.form = { title, desc: '', project: null, status: 'todo', assignee: 'm1', priority: 'none', due: null, start: null, labels: [], subtasks: [], files: [] };
  S.ui.modals = [{ type: 'task', form: S.ui.form }];
};

describe('a new task with no project to put it in', () => {
  it('New task says to create a project first, keeps the window and what was typed, and adds nothing', () => {
    newTaskWindow('Sketch the mill');
    expect(() => A.submitTask()).not.toThrow();
    expect(S.data.tasks).toEqual([]);
    expect(S.ui.modals).toHaveLength(1);
    expect(S.ui.form.title).toBe('Sketch the mill');
    expect(toasts).toHaveLength(1);
    expect(toasts[0].text).toContain('Create a project first');
    expect(toasts[0].text).toContain('New project');
  });

  it('the inline Add task says so too, and keeps the name in its field', () => {
    S.ui.composer = { ctx: 'mytasks', text: '', gb: {} };
    composerIn.value = 'Cut the teeth';
    expect(() => A.commitComposer()).not.toThrow();
    expect(S.data.tasks).toEqual([]);
    expect(composerIn.value).toBe('Cut the teeth');
    expect(toasts[0].text).toContain('Create a project first');
  });

  it("a Guest, who can't create projects, isn't offered to", () => {
    S.data.members[0].role = 'Guest';
    newTaskWindow('Sketch the mill');
    A.submitTask();
    expect(toasts[0].text).toContain('in any project yet');
    expect(toasts[0].text).not.toContain('New project');
  });
});
