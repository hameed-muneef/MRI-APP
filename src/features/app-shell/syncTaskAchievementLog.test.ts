import {describe, expect, it} from 'vitest';
import type {Task} from '../../app-state';
import {entryId, makeEntry} from '../../achievement/log';
import {syncTaskAchievementLog} from './ViewRouter';

const task = (done: boolean): Task => ({id: 't1', title: 'مهمة', period: 'monthly', done, optional: false, monthKey: '2000-01', doneKey: '2000-01'});

describe('syncTaskAchievementLog', () => {
  it('removes the completion entry even when it was logged on an earlier day', () => {
    const old = makeEntry('task_complete', 't1', '2000-01-01', 'مهمة', new Date('2000-01-01T10:00:00Z'));
    const other = makeEntry('task_complete', 't2', '2000-01-01', 'غيرها', new Date('2000-01-01T10:00:00Z'));
    const next = syncTaskAchievementLog([task(true)], [task(false)], [old, other]);
    expect((next ?? []).map(e => e.id)).toEqual([other.id]);
  });

  it('falls back to the same-day id when no entry exists', () => {
    const log = [makeEntry('task_complete', 't2', '2000-01-01')];
    expect(syncTaskAchievementLog([task(true)], [task(false)], log)).toBe(log);
    expect(entryId('task_complete', 't1', '2000-01-01')).toBe('task_complete:t1:2000-01-01');
  });
});
