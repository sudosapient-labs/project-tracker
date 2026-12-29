/* Finishing a repeating task says when the next one is due: the day the server will schedule
   (nextRepeat in packages/client/dates.js; task-status.test.js checks the server's side). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import './dom-stub.js';

vi.mock('virtual:icons', () => ({ ICONS: {} }));
import { S } from '../../src/core/store.js';
import { setTimeZone } from '../../src/core/utils.js';
import { applyPatch } from '../../src/actions/actions.js';

afterEach(() => {
  vi.useRealTimers();
  setTimeZone('UTC');
});

describe('the toast for the next occurrence', () => {
  it('gives the same day next month for Monthly, on the reader’s clock', () => {
    vi.useFakeTimers({ now: Date.parse('2026-01-20T12:00:00Z') });
    S.data.members = [{ id: 'm1', name: 'Ada', role: 'Owner' }];
    S.data.me = 'm1';
    const said = (recur, due) => applyPatch({ id: 't1', project: 'p1', title: 'Rent', status: 'todo', recur, due }, { status: 'done' });
    expect(said('Monthly', '2026-01-01')).toEqual(['Next “Rent” scheduled for Feb 1']);
    expect(said('Weekly', '2026-01-01')).toEqual(['Next “Rent” scheduled for Jan 8']);
    setTimeZone('Asia/Kolkata');
    expect(said('Monthly', '2026-01-30T20:30:00.000Z')).toEqual(['Next “Rent” scheduled for Feb 28, 2:00 AM']);
  });
});
