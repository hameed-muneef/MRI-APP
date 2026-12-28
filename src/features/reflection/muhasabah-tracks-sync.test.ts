import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  MUHASABAH_STORAGE_KEY,
  type MuhasabahLocalData,
  type MuhasabahTrack,
  computeDayIntensity,
  computePeriodInsights,
  computeTrackStats,
  getActiveTracksForDate,
  getTrackDisplayTitle,
  isValidTrackDuration,
  loadMuhasabahData,
  markMuhasabahTrackDay,
  normalizeTrackDuration,
  saveMuhasabahData,
  shiftDateKey,
  subscribeMuhasabahData,
  toggleMuhasabahTrackDay,
} from './muhasabah-store';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
}

function makeTrack(overrides: Partial<MuhasabahTrack> = {}): MuhasabahTrack {
  return {
    id: overrides.id ?? 'trk-1',
    kind: overrides.kind ?? 'qurbah',
    title: overrides.title ?? 'صلاة الضحى يوميًا',
    targetDays: overrides.targetDays ?? 21,
    startDate: overrides.startDate ?? '2026-04-10',
    marks: overrides.marks ?? {},
    archived: overrides.archived ?? false,
    intention: overrides.intention,
    fallbackPlan: overrides.fallbackPlan,
  };
}

function makeData(overrides: Partial<MuhasabahLocalData> = {}): MuhasabahLocalData {
  return {
    checklists: {},
    moodByDate: {},
    moodByTextHash: {},
    pledges: [],
    tracks: [],
    hideHistory: false,
    hidePrivateTracks: false,
    ...overrides,
  };
}

describe('Muhasabah Growth Tracks sync & multi-level scenarios', () => {
  let storage: MemoryStorage;
  let target: EventTarget;

  beforeEach(() => {
    storage = new MemoryStorage();
    target = new EventTarget();
    vi.stubGlobal('window', {
      localStorage: storage,
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      dispatchEvent: target.dispatchEvent.bind(target),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('Level 1: filters active tracks accurately across empty, active, archived, and future start dates', () => {
    const today = '2026-04-15';
    expect(getActiveTracksForDate(loadMuhasabahData(), today)).toEqual([]);

    const qurbah = makeTrack({id: 'q1', kind: 'qurbah', startDate: '2026-04-10'});
    const takhliyah = makeTrack({id: 't1', kind: 'takhliyah', title: 'ضبط الغضب', startDate: today});
    const archived = makeTrack({id: 'a1', startDate: '2026-04-01', archived: true});
    const future = makeTrack({id: 'f1', startDate: '2026-04-18'});

    const data = makeData({tracks: [qurbah, takhliyah, archived, future]});
    const activeToday = getActiveTracksForDate(data, today);
    expect(activeToday.map(t => t.id)).toEqual(['q1', 't1']);

    // Once the future start date arrives, it automatically becomes active
    const activeLater = getActiveTracksForDate(data, '2026-04-18');
    expect(activeLater.map(t => t.id)).toEqual(['q1', 't1', 'f1']);
  });

  it('Level 2: supports one-tap done, repented, switching, undo, 7-day completion, and Mirror insights sync', () => {
    const start = '2026-04-09';
    const today = '2026-04-15'; // 7th day inclusive
    const marks: Record<string, 'done' | 'repented'> = {};
    for (let i = 0; i < 6; i += 1) {
      marks[shiftDateKey(start, i)] = 'done';
    }
    const track = makeTrack({id: 'q-7d', targetDays: 7, startDate: start, marks});
    saveMuhasabahData(makeData({tracks: [track]}));

    // Toggle today -> done completes the 7-day track
    const r1 = toggleMuhasabahTrackDay('q-7d', today, 'done');
    expect(r1.nextMark).toBe('done');
    expect(r1.track?.marks[today]).toBe('done');
    const statsComplete = computeTrackStats(r1.track!, today);
    expect(statsComplete.doneCount).toBe(7);
    expect(statsComplete.percent).toBe(100);
    expect(statsComplete.currentStreak).toBe(7);
    expect(statsComplete.isCompleted).toBe(true);

    // Mirror insights & day intensity immediately see the external done mark
    const insights = computePeriodInsights(r1.data, new Set(), today, 7, 'ar');
    expect(insights.trackDoneTotal).toBe(7);
    expect(insights.activeDays).toBe(7);
    expect(computeDayIntensity(today, r1.data, new Set())).toBe(1);

    // Switch directly from done -> repented
    const r2 = toggleMuhasabahTrackDay('q-7d', today, 'repented');
    expect(r2.nextMark).toBe('repented');
    expect(r2.track?.marks[today]).toBe('repented');
    const statsAfterRepent = computeTrackStats(r2.track!, today);
    expect(statsAfterRepent.doneCount).toBe(6);
    expect(statsAfterRepent.repentedCount).toBe(1);
    expect(statsAfterRepent.isCompleted).toBe(false);

    // Tap repented again -> undo back to unmarked (null)
    const r3 = toggleMuhasabahTrackDay('q-7d', today, 'repented');
    expect(r3.nextMark).toBeNull();
    expect(r3.track?.marks[today]).toBeUndefined();
  });

  it('Level 3: synchronizes live across multiple subscribers and enforces Takhliyah privacy masking', () => {
    const today = '2026-04-15';
    const qurbah = makeTrack({id: 'q1', kind: 'qurbah', title: 'الوتر قبل النوم', startDate: today});
    const takhliyah = makeTrack({id: 't1', kind: 'takhliyah', title: 'تخفيف تصفح الجوال المفرط', startDate: today});
    saveMuhasabahData(makeData({tracks: [qurbah, takhliyah], hidePrivateTracks: true}));

    // Privacy masking applies to Takhliyah only (in both ar & en), never Qurbah
    expect(getTrackDisplayTitle(takhliyah, true, 'ar')).toBe('مسار تخلّي خاص •••');
    expect(getTrackDisplayTitle(takhliyah, true, 'en')).toBe('Private Takhliyah Track •••');
    expect(getTrackDisplayTitle(qurbah, true, 'ar')).toBe('الوتر قبل النوم');
    expect(getTrackDisplayTitle(takhliyah, false, 'ar')).toBe('تخفيف تصفح الجوال المفرط');

    const homeSpy = vi.fn();
    const agendaSpy = vi.fn();
    const reflectSpy = vi.fn();

    const unsubHome = subscribeMuhasabahData(homeSpy);
    const unsubAgenda = subscribeMuhasabahData(agendaSpy);
    const unsubReflect = subscribeMuhasabahData(reflectSpy);

    // Mark from Home -> Agenda & Reflection receive the updated state immediately
    toggleMuhasabahTrackDay('q1', today, 'done');
    expect(homeSpy).toHaveBeenCalledTimes(1);
    expect(agendaSpy).toHaveBeenCalledTimes(1);
    expect(reflectSpy).toHaveBeenCalledTimes(1);
    expect(reflectSpy.mock.calls[0][0].tracks[0].marks[today]).toBe('done');

    // Unsubscribing stops further notifications
    unsubHome();
    markMuhasabahTrackDay('t1', today, 'repented');
    expect(homeSpy).toHaveBeenCalledTimes(1);
    expect(agendaSpy).toHaveBeenCalledTimes(2);
    expect(reflectSpy).toHaveBeenCalledTimes(2);
    expect(agendaSpy.mock.calls[1][0].tracks[1].marks[today]).toBe('repented');

    // Cross-tab storage event refreshes remaining subscribers
    const storageEvent = new Event('storage') as StorageEvent;
    Object.defineProperty(storageEvent, 'key', {value: MUHASABAH_STORAGE_KEY});
    target.dispatchEvent(storageEvent);
    expect(agendaSpy).toHaveBeenCalledTimes(3);

    unsubAgenda();
    unsubReflect();
  });

  it('Level 2b: supports a custom user-chosen duration (1..365 days), preserves it in storage, and falls back safely for invalid values', () => {
    expect(isValidTrackDuration(1)).toBe(true);
    expect(isValidTrackDuration(30)).toBe(true);
    expect(isValidTrackDuration(365)).toBe(true);
    expect(isValidTrackDuration(0)).toBe(false);
    expect(isValidTrackDuration(366)).toBe(false);
    expect(isValidTrackDuration(7.5)).toBe(false);
    expect(isValidTrackDuration('30')).toBe(false);
    expect(normalizeTrackDuration(30)).toBe(30);
    expect(normalizeTrackDuration(0)).toBe(21);
    expect(normalizeTrackDuration(366)).toBe(21);
    expect(normalizeTrackDuration('abc')).toBe(21);

    const start = '2026-04-01';
    const track = makeTrack({id: 'custom-30', targetDays: 30, startDate: start});
    const stats = computeTrackStats(track, '2026-04-30');
    expect(stats.dayRange).toHaveLength(30);
    expect(stats.elapsedDay).toBe(30);
    expect(stats.remainingDays).toBe(30);
    expect(stats.percent).toBe(0);

    saveMuhasabahData(makeData({tracks: [track]}));
    expect(loadMuhasabahData().tracks[0].targetDays).toBe(30);

    // Invalid stored targetDays falls back to 21 instead of breaking the track.
    storage.setItem(MUHASABAH_STORAGE_KEY, JSON.stringify(makeData({
      tracks: [{...track, targetDays: 999}],
    })));
    expect(loadMuhasabahData().tracks[0].targetDays).toBe(21);
    storage.setItem(MUHASABAH_STORAGE_KEY, JSON.stringify(makeData({
      tracks: [{...track, targetDays: 0}],
    })));
    expect(loadMuhasabahData().tracks[0].targetDays).toBe(21);
  });

  it('Level 4: handles non-existent track IDs, corrupt storage, and multi-track rapid toggles safely', () => {
    const today = '2026-04-15';
    storage.setItem(MUHASABAH_STORAGE_KEY, '{corrupt-json');
    expect(loadMuhasabahData().tracks).toEqual([]);

    const tA = makeTrack({id: 'a', title: 'مسار أ', startDate: today});
    const tB = makeTrack({id: 'b', title: 'مسار ب', startDate: today});
    saveMuhasabahData(makeData({tracks: [tA, tB]}));

    const spy = vi.fn();
    const unsub = subscribeMuhasabahData(spy);

    // Unknown track ID is a safe no-op (does not emit or mutate)
    const noop = toggleMuhasabahTrackDay('missing-id', today, 'done');
    expect(noop.nextMark).toBeNull();
    expect(spy).not.toHaveBeenCalled();

    // Independent rapid toggles on A and B preserve both marks accurately
    toggleMuhasabahTrackDay('a', today, 'done');
    toggleMuhasabahTrackDay('b', today, 'repented');
    const latest = loadMuhasabahData();
    expect(latest.tracks.find(t => t.id === 'a')?.marks[today]).toBe('done');
    expect(latest.tracks.find(t => t.id === 'b')?.marks[today]).toBe('repented');

    unsub();
  });
});
