import {describe, expect, it} from 'vitest';
import type {MuhasabahTrack} from './muhasabah-store';
import {
  computeTracksDashboardSummary,
  filterActiveTracks,
  getTrackCurrentWeekSlots,
} from './tracks-dashboard-model';

const makeTrack = (overrides: Partial<MuhasabahTrack> = {}): MuhasabahTrack => ({
  id: 't-1',
  kind: 'qurbah',
  title: 'صلاة الضحى',
  targetDays: 21,
  startDate: '2026-04-10',
  marks: {},
  archived: false,
  ...overrides,
});

describe('tracks-dashboard-model', () => {
  it('returns zeroed summary when no active tracks exist', () => {
    const summary = computeTracksDashboardSummary([], '2026-04-16', 'ar');
    expect(summary.totalActive).toBe(0);
    expect(summary.todayDoneCount).toBe(0);
    expect(summary.todayPendingCount).toBe(0);
    expect(summary.todayPercent).toBe(0);
    expect(summary.overallCommitmentPercent).toBe(0);
    expect(summary.bestStreak).toBe(0);
    expect(summary.last7Days).toHaveLength(7);
    expect(summary.last7Days.every(d => d.level === 0 && d.eligibleCount === 0)).toBe(true);
  });

  it('aggregates daily progress, overall commitment, streaks, and 7-day activity levels', () => {
    const t1 = makeTrack({
      id: 'q1',
      kind: 'qurbah',
      targetDays: 7,
      startDate: '2026-04-12',
      marks: {
        '2026-04-12': 'done',
        '2026-04-13': 'done',
        '2026-04-14': 'done',
        '2026-04-15': 'done',
        '2026-04-16': 'done',
      },
    });
    const t2 = makeTrack({
      id: 'k1',
      kind: 'takhliyah',
      title: 'تقليل السهر',
      targetDays: 21,
      startDate: '2026-04-14',
      marks: {
        '2026-04-14': 'done',
        '2026-04-15': 'repented',
      },
    });

    const summary = computeTracksDashboardSummary([t1, t2], '2026-04-16', 'ar');
    expect(summary.totalActive).toBe(2);
    expect(summary.qurbahCount).toBe(1);
    expect(summary.takhliyahCount).toBe(1);
    expect(summary.todayDoneCount).toBe(1);
    expect(summary.todayRepentedCount).toBe(0);
    expect(summary.todayPendingCount).toBe(1);
    expect(summary.todayPercent).toBe(50);
    expect(summary.bestStreak).toBe(5);
    expect(summary.currentBestStreak).toBe(5);
    // t1 = 5/7 = 71%, t2 = 1/21 = 5% -> avg = 38%
    expect(summary.overallCommitmentPercent).toBe(38);

    const day14 = summary.last7Days.find(d => d.dateKey === '2026-04-14');
    const day15 = summary.last7Days.find(d => d.dateKey === '2026-04-15');
    const day16 = summary.last7Days.find(d => d.dateKey === '2026-04-16');

    expect(day14?.eligibleCount).toBe(2);
    expect(day14?.doneCount).toBe(2);
    expect(day14?.level).toBe(3);

    expect(day15?.doneCount).toBe(1);
    expect(day15?.repentedCount).toBe(1);
    expect(day15?.level).toBe(2);

    expect(day16?.isToday).toBe(true);
    expect(day16?.doneCount).toBe(1);
    expect(day16?.level).toBe(2);
  });

  it('filters active tracks by all, pending, qurbah, and takhliyah', () => {
    const t1 = makeTrack({id: 'q1', kind: 'qurbah', marks: {'2026-04-16': 'done'}});
    const t2 = makeTrack({id: 'q2', kind: 'qurbah', marks: {}});
    const t3 = makeTrack({id: 'k1', kind: 'takhliyah', marks: {}});
    const list = [t1, t2, t3];

    expect(filterActiveTracks(list, 'all', '2026-04-16').map(t => t.id)).toEqual(['q1', 'q2', 'k1']);
    expect(filterActiveTracks(list, 'pending', '2026-04-16').map(t => t.id)).toEqual(['q2', 'k1']);
    expect(filterActiveTracks(list, 'qurbah', '2026-04-16').map(t => t.id)).toEqual(['q1', 'q2']);
    expect(filterActiveTracks(list, 'takhliyah', '2026-04-16').map(t => t.id)).toEqual(['k1']);
  });

  it('returns the right 7-day week window for 7-day, 21-day, and 40-day tracks', () => {
    const t7 = makeTrack({targetDays: 7, startDate: '2026-04-10'});
    const w7 = getTrackCurrentWeekSlots(t7, '2026-04-12');
    expect(w7.weekNumber).toBe(1);
    expect(w7.totalWeeks).toBe(1);
    expect(w7.slots).toHaveLength(7);
    expect(w7.slots[2].isToday).toBe(true);
    expect(w7.slots[3].isFuture).toBe(true);

    const t21 = makeTrack({targetDays: 21, startDate: '2026-04-01'});
    const w21 = getTrackCurrentWeekSlots(t21, '2026-04-10'); // Day 10 -> week 2 (days 8..14)
    expect(w21.weekNumber).toBe(2);
    expect(w21.totalWeeks).toBe(3);
    expect(w21.slots.map(s => s.dayIndex)).toEqual([8, 9, 10, 11, 12, 13, 14]);
    expect(w21.slots.find(s => s.isToday)?.dayIndex).toBe(10);

    const t40 = makeTrack({targetDays: 40, startDate: '2026-03-01'});
    const w40Past = getTrackCurrentWeekSlots(t40, '2026-05-01'); // finished -> final 7 days
    expect(w40Past.slots.map(s => s.dayIndex)).toEqual([34, 35, 36, 37, 38, 39, 40]);
  });

  it('returns the right week window for a custom user-chosen duration', () => {
    const t30 = makeTrack({targetDays: 30, startDate: '2026-04-01'});
    expect(computeTracksDashboardSummary([t30], '2026-04-24', 'ar').totalActive).toBe(1);
    const w30 = getTrackCurrentWeekSlots(t30, '2026-04-24'); // Day 24 -> week 4 (days 22..28)
    expect(w30.weekNumber).toBe(4);
    expect(w30.totalWeeks).toBe(5);
    expect(w30.slots.map(s => s.dayIndex)).toEqual([22, 23, 24, 25, 26, 27, 28]);
    expect(w30.slots.find(s => s.isToday)?.dayIndex).toBe(24);
    expect(w30.slots.find(s => s.dayIndex === 25)?.isFuture).toBe(true);

    const t365 = makeTrack({targetDays: 365, startDate: '2026-01-01'});
    const w365 = getTrackCurrentWeekSlots(t365, '2026-12-31');
    expect(w365.totalWeeks).toBe(53);
    expect(w365.weekNumber).toBe(53);
    expect(w365.slots.map(s => s.dayIndex)).toEqual([365]);
  });
});
