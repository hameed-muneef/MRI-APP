import {
  type MuhasabahTrack,
  buildLastSevenDays,
  computeTrackStats,
} from './muhasabah-store';
import type {Locale} from '../../i18n/locale';

export type TrackDashboardFilter = 'all' | 'pending' | 'qurbah' | 'takhliyah';

export interface DashboardDayActivity {
  dateKey: string;
  label: string;
  dayNum: number;
  isToday: boolean;
  doneCount: number;
  repentedCount: number;
  eligibleCount: number;
  ratio: number;
  level: 0 | 1 | 2 | 3;
}

export interface TracksDashboardSummary {
  totalActive: number;
  qurbahCount: number;
  takhliyahCount: number;
  todayDoneCount: number;
  todayRepentedCount: number;
  todayPendingCount: number;
  todayPercent: number;
  overallCommitmentPercent: number;
  bestStreak: number;
  currentBestStreak: number;
  completedTracksCount: number;
  last7Days: DashboardDayActivity[];
}

export interface TrackWeekSlot {
  dateKey: string;
  dayIndex: number; // 1-based index within track
  isToday: boolean;
  isFuture: boolean;
}

export function computeTracksDashboardSummary(
  activeTracks: readonly MuhasabahTrack[],
  todayKey: string,
  locale: Locale = 'ar',
): TracksDashboardSummary {
  const totalActive = activeTracks.length;
  let qurbahCount = 0;
  let takhliyahCount = 0;
  let todayDoneCount = 0;
  let todayRepentedCount = 0;
  let todayPendingCount = 0;
  let percentSum = 0;
  let bestStreak = 0;
  let currentBestStreak = 0;
  let completedTracksCount = 0;

  const trackRanges = activeTracks.map(track => {
    const stats = computeTrackStats(track, todayKey);
    if (track.kind === 'qurbah') qurbahCount += 1;
    else takhliyahCount += 1;

    const todayMark = track.marks[todayKey];
    if (todayMark === 'done') todayDoneCount += 1;
    else if (todayMark === 'repented') todayRepentedCount += 1;
    else todayPendingCount += 1;

    percentSum += stats.percent;
    bestStreak = Math.max(bestStreak, stats.longestStreak, stats.currentStreak);
    currentBestStreak = Math.max(currentBestStreak, stats.currentStreak);
    if (stats.isCompleted) completedTracksCount += 1;

    return {
      track,
      firstDay: stats.dayRange[0] ?? track.startDate,
      lastDay: stats.dayRange[stats.dayRange.length - 1] ?? track.startDate,
    };
  });

  const todayPercent = totalActive > 0 ? Math.round((todayDoneCount / totalActive) * 100) : 0;
  const overallCommitmentPercent = totalActive > 0 ? Math.round(percentSum / totalActive) : 0;

  const last7Days: DashboardDayActivity[] = buildLastSevenDays(todayKey, locale).map(day => {
    let eligibleCount = 0;
    let doneCount = 0;
    let repentedCount = 0;

    for (const item of trackRanges) {
      if (day.key >= item.firstDay && day.key <= item.lastDay) {
        eligibleCount += 1;
        const mark = item.track.marks[day.key];
        if (mark === 'done') doneCount += 1;
        else if (mark === 'repented') repentedCount += 1;
      }
    }

    const ratio = eligibleCount > 0 ? doneCount / eligibleCount : 0;
    let level: 0 | 1 | 2 | 3 = 0;
    if (doneCount > 0) {
      if (ratio >= 1) level = 3;
      else if (ratio >= 0.5) level = 2;
      else level = 1;
    }

    return {
      dateKey: day.key,
      label: day.label,
      dayNum: day.dayNum,
      isToday: day.isToday,
      doneCount,
      repentedCount,
      eligibleCount,
      ratio,
      level,
    };
  });

  return {
    totalActive,
    qurbahCount,
    takhliyahCount,
    todayDoneCount,
    todayRepentedCount,
    todayPendingCount,
    todayPercent,
    overallCommitmentPercent,
    bestStreak,
    currentBestStreak,
    completedTracksCount,
    last7Days,
  };
}

export function filterActiveTracks(
  activeTracks: readonly MuhasabahTrack[],
  filter: TrackDashboardFilter,
  todayKey: string,
): MuhasabahTrack[] {
  switch (filter) {
    case 'pending':
      return activeTracks.filter(t => !t.marks[todayKey]);
    case 'qurbah':
      return activeTracks.filter(t => t.kind === 'qurbah');
    case 'takhliyah':
      return activeTracks.filter(t => t.kind === 'takhliyah');
    case 'all':
    default:
      return [...activeTracks];
  }
}

/**
 * Returns the active 7-day window containing today (or the final 7 days once finished),
 * so every track card shows an immediate, tappable weekly strip without overwhelming the card.
 */
export function getTrackCurrentWeekSlots(
  track: MuhasabahTrack,
  todayKey: string,
): {slots: TrackWeekSlot[]; weekNumber: number; totalWeeks: number} {
  const stats = computeTrackStats(track, todayKey);
  const totalDays = stats.dayRange.length;
  const totalWeeks = Math.max(1, Math.ceil(totalDays / 7));

  if (totalDays <= 7) {
    return {
      weekNumber: 1,
      totalWeeks: 1,
      slots: stats.dayRange.map((dateKey, idx) => ({
        dateKey,
        dayIndex: idx + 1,
        isToday: dateKey === todayKey,
        isFuture: dateKey > todayKey,
      })),
    };
  }

  const todayIdx = stats.dayRange.indexOf(todayKey);
  let startIdx = 0;
  if (todayIdx >= 0) {
    startIdx = Math.floor(todayIdx / 7) * 7;
  } else if (todayKey > (stats.dayRange[totalDays - 1] ?? '')) {
    startIdx = Math.max(0, totalDays - 7);
  }

  const endIdx = Math.min(totalDays, startIdx + 7);
  const weekNumber = Math.min(totalWeeks, Math.floor(startIdx / 7) + 1);
  const slots: TrackWeekSlot[] = [];

  for (let i = startIdx; i < endIdx; i++) {
    const dateKey = stats.dayRange[i];
    slots.push({
      dateKey,
      dayIndex: i + 1,
      isToday: dateKey === todayKey,
      isFuture: dateKey > todayKey,
    });
  }

  return {slots, weekNumber, totalWeeks};
}
