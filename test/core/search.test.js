/* The app's search (the Search page and the command palette) looks in what a description says. */
import { describe, expect, it, vi } from 'vitest';
import './dom-stub.js';

vi.mock('virtual:icons', () => ({ ICONS: {} }));
import { S } from '../../src/core/store.js';
import { searchAll } from '../../src/pages/search.js';

describe('searching descriptions', () => {
  it('finds text with & or < in it, and not the markup', () => {
    S.data.me = 'm1';
    S.data.members = [{ id: 'm1', name: 'Ada', role: 'Owner' }];
    S.data.projects = [{ id: 'p1', key: 'WEB', name: 'Web', desc: '', members: [], status: 'active' }];
    S.data.tasks = [{ id: 't1', key: 'WEB-1', project: 'p1', title: 'Release', desc: '<p>Tea &amp; <strong>cake</strong></p>' }];
    expect(searchAll('tea & cake').tasks.map(t => t.id)).toEqual(['t1']);
    expect(searchAll('amp;').tasks).toEqual([]);
    expect(searchAll('strong').tasks).toEqual([]);
  });
});
