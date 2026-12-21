import {describe, expect, it} from 'vitest';
import {
  buildMonthOptions,
  computeAchievementDigest,
  isRamadanDate,
  resolveRamadanWindow,
} from './monthly-digest';
import {makeEntry} from './log';
import {addDaysKey} from './dates';
import {createSeed, type State} from '../app-state';
import type {MuhasabahLocalData} from '../features/reflection/muhasabah-store';

function emptyMuhasabah(over: Partial<MuhasabahLocalData> = {}): MuhasabahLocalData {
  return {
    checklists: {},
    moodByDate: {},
    moodByTextHash: {},
    pledges: [],
    tracks: [],
    hideHistory: false,
    hidePrivateTracks: false,
    ...over,
  };
}

function emptyState(over: Partial<State> = {}): State {
  return {
    ...createSeed(),
    dayRecords: {},
    reflections: [],
    achievementLog: [],
    ...over,
  };
}

describe('monthly-digest', () => {
  it('builds 6 recent month options with current month flagged first', () => {
    const now = new Date('2026-11-20T12:00:00');
    const opts = buildMonthOptions(now, 6, 'ar');
    expect(opts).toHaveLength(6);
    expect(opts[0].key).toBe('2026-11');
    expect(opts[0].isCurrent).toBe(true);
    expect(opts[0].range).toEqual({start: '2026-11-01', end: '2026-11-30'});
    expect(opts[1].key).toBe('2026-10');
    expect(opts[1].isCurrent).toBe(false);
    expect(opts[5].key).toBe('2026-06');
  });

  it('handles an empty month gracefully with calm guidance', () => {
    const now = new Date('2026-11-20T12:00:00');
    const state = emptyState();
    const digest = computeAchievementDigest({
      state,
      root: null,
      muhasabah: emptyMuhasabah(),
      mode: 'monthly',
      monthKey: '2026-11',
      now,
      locale: 'ar',
    });

    expect(digest.hasAnyActivity).toBe(false);
    expect(digest.activeDays).toBe(0);
    expect(digest.bestStreakDays).toBe(0);
    expect(digest.deltaActiveDays).toBeNull();
    expect(digest.ramadanTens).toBeNull();
    expect(digest.recommendation.target).toBe('mushaf');
    expect(digest.headline).toContain('صفحة هادئة');
  });

  it('aggregates Quran, prayers (excluding missed), wirds, adhkar, tasks, reflections, tracks, heart mood, streak, and month delta', () => {
    const now = new Date('2026-11-25T12:00:00');
    const state = emptyState({
      dayRecords: {
        // Previous month: 2 active days
        '2026-10-05': {
          date: '2026-10-05',
          savedAt: '2026-10-05T20:00:00Z',
          items: [],
          prayers: {الفجر: 'ontime', الظهر: 'ontime', العصر: 'ontime', المغرب: 'ontime', العشاء: 'ontime'},
        },
        '2026-10-06': {
          date: '2026-10-06',
          savedAt: '2026-10-06T20:00:00Z',
          items: [],
          prayers: {الفجر: 'ontime', الظهر: 'late'},
        },
        // Current month: 4 consecutive active days (Nov 10..13) + 1 more (Nov 20)
        '2026-11-10': {
          date: '2026-11-10',
          savedAt: '2026-11-10T21:00:00Z',
          items: [],
          prayers: {الفجر: 'ontime', الظهر: 'ontime', العصر: 'ontime', المغرب: 'ontime', العشاء: 'ontime'},
          review: {gratitude: 'الحمد لله', improvement: 'النوم مبكرًا', savedAt: '2026-11-10T21:00:00Z'},
        },
        '2026-11-11': {
          date: '2026-11-11',
          savedAt: '2026-11-11T21:00:00Z',
          items: [],
          prayers: {الفجر: 'ontime', الظهر: 'late', العصر: 'ontime', المغرب: 'ontime', العشاء: 'ontime'},
        },
        '2026-11-12': {
          date: '2026-11-12',
          savedAt: '2026-11-12T21:00:00Z',
          items: [],
          // 3 performed + 1 missed (missed must NOT be counted as performed!)
          prayers: {الفجر: 'ontime', الظهر: 'ontime', العصر: 'late', المغرب: 'missed'},
        },
        '2026-11-13': {
          date: '2026-11-13',
          savedAt: '2026-11-13T21:00:00Z',
          items: [],
          prayers: {الفجر: 'ontime'},
        },
      },
      achievementLog: [
        makeEntry('quran_page', 'p1', '2026-11-10', 'صفحة 1'),
        makeEntry('quran_page', 'p2', '2026-11-10', 'صفحة 2'),
        makeEntry('quran_page', 'p3', '2026-11-11', 'صفحة 3'),
        makeEntry('quran_page', 'p4', '2026-11-20', 'صفحة 4'),
        makeEntry('wird_complete', 'w1', '2026-11-10', 'الاستغفار'),
        makeEntry('wird_complete', 'w2', '2026-11-10', 'الصلاة على النبي'),
        makeEntry('wird_complete', 'w1', '2026-11-11', 'الاستغفار'),
        makeEntry('adhkar_category', 'morning', '2026-11-10', 'أذكار الصباح'),
        makeEntry('adhkar_category', 'evening', '2026-11-11', 'أذكار المساء'),
        makeEntry('task_complete', 't1', '2026-11-10', 'مهمة 1'),
        makeEntry('task_complete', 't2', '2026-11-12', 'مهمة 2'),
        makeEntry('day_item_complete', 'd1', '2026-11-12', 'عمل يومي'),
      ],
      reflections: [
        {
          id: 'r1',
          date: '2026-11-12',
          text: 'وقفة هادئة ومراجعة سريعة',
        },
      ],
    });

    const muhasabah = emptyMuhasabah({
      moodByDate: {
        '2026-11-10': 'serene',
        '2026-11-11': 'serene',
        '2026-11-12': 'grateful',
      },
      tracks: [
        {
          id: 'tr-qurbah',
          title: 'السنن الرواتب',
          kind: 'qurbah',
          targetDays: 21,
          startDate: '2026-11-01',
          marks: {
            '2026-11-10': 'done',
            '2026-11-11': 'done',
            '2026-11-12': 'done',
          },
        },
        {
          id: 'tr-takhliyah',
          title: 'عادة خاصة جدًا',
          kind: 'takhliyah',
          targetDays: 21,
          startDate: '2026-11-01',
          marks: {
            '2026-11-10': 'done',
            '2026-11-11': 'repented',
          },
        },
      ],
      hidePrivateTracks: true,
    });

    const digest = computeAchievementDigest({
      state,
      root: null,
      muhasabah,
      mode: 'monthly',
      monthKey: '2026-11',
      now,
      locale: 'ar',
    });

    expect(digest.hasAnyActivity).toBe(true);
    expect(digest.activeDays).toBe(5);
    expect(digest.bestStreakDays).toBe(4);
    expect(digest.prevActiveDays).toBe(2);
    expect(digest.deltaActiveDays).toBe(3);

    expect(digest.quranPages).toBe(4);
    expect(digest.prayersLogged).toBe(14); // 5 + 5 + 3 (missed excluded!) + 1
    expect(digest.prayersFullDays).toBe(2);
    expect(digest.wirdsCompleted).toBe(3);
    expect(digest.adhkarCompleted).toBe(2);
    expect(digest.tasksCompleted).toBe(3);
    expect(digest.reflectionsCount).toBe(2); // dayRecord review + state.reflections r1
    expect(digest.tracksDoneMarks).toBe(4);
    expect(digest.tracksRepentedMarks).toBe(1);
    expect(digest.topHeartMood?.option.id).toBe('serene');
    expect(digest.topHeartMood?.count).toBe(2);

    // Privacy masking strictly enforced for takhliyah tracks when hidePrivateTracks === true
    const privateTrack = digest.topTracks.find(t => t.id === 'tr-takhliyah');
    const qurbahTrack = digest.topTracks.find(t => t.id === 'tr-qurbah');
    expect(privateTrack?.masked).toBe(true);
    expect(privateTrack?.displayTitle).not.toContain('عادة خاصة');
    expect(qurbahTrack?.masked).toBe(false);
    expect(qurbahTrack?.displayTitle).toBe('السنن الرواتب');
  });

  it('resolves Umm al-Qura Ramadan window and splits activity across the 3 tens accurately', () => {
    // 2026-03-01 falls inside Ramadan 1447 AH
    const insideRamadan = new Date('2026-03-01T12:00:00');
    expect(isRamadanDate(insideRamadan, 0)).toBe(true);

    const win = resolveRamadanWindow(insideRamadan, 0);
    expect(win.isActiveNow).toBe(true);
    expect(win.range.start <= '2026-03-01' && '2026-03-01' <= win.range.end).toBe(true);

    const dayInFirstTen = addDaysKey(win.range.start, 2);
    const dayInMiddleTen = addDaysKey(win.range.start, 13);
    const dayInLastTen = addDaysKey(win.range.start, 24);

    const state = emptyState({
      dayRecords: {
        [dayInFirstTen]: {
          date: dayInFirstTen,
          savedAt: `${dayInFirstTen}T20:00:00Z`,
          items: [],
          prayers: {الفجر: 'ontime', الظهر: 'ontime', العصر: 'ontime', المغرب: 'ontime', العشاء: 'ontime'},
        },
        [dayInLastTen]: {
          date: dayInLastTen,
          savedAt: `${dayInLastTen}T20:00:00Z`,
          items: [],
          prayers: {الفجر: 'ontime', الظهر: 'ontime', العصر: 'ontime', المغرب: 'ontime', العشاء: 'ontime'},
        },
      },
      achievementLog: [
        makeEntry('quran_page', 'r1', dayInFirstTen),
        makeEntry('wird_complete', 'rw1', dayInFirstTen),
        makeEntry('quran_page', 'r2', dayInMiddleTen),
        makeEntry('quran_page', 'r3', dayInMiddleTen),
        makeEntry('quran_page', 'r4', dayInLastTen),
        makeEntry('quran_page', 'r5', dayInLastTen),
        makeEntry('quran_page', 'r6', dayInLastTen),
        makeEntry('wird_complete', 'rw2', dayInLastTen),
        makeEntry('wird_complete', 'rw3', dayInLastTen),
      ],
    });

    const digest = computeAchievementDigest({
      state,
      root: null,
      muhasabah: emptyMuhasabah(),
      mode: 'ramadan',
      now: insideRamadan,
      locale: 'ar',
    });

    expect(digest.mode).toBe('ramadan');
    expect(digest.isRamadanActiveNow).toBe(true);
    expect(digest.ramadanTens).toHaveLength(3);

    const [first, middle, last] = digest.ramadanTens!;
    expect(first.id).toBe('first');
    expect(first.activeDays).toBe(1);
    expect(first.quranPages).toBe(1);
    expect(first.prayersLogged).toBe(5);
    expect(first.wirdsCompleted).toBe(1);

    expect(middle.id).toBe('middle');
    expect(middle.activeDays).toBe(1);
    expect(middle.quranPages).toBe(2);
    expect(middle.prayersLogged).toBe(0);

    expect(last.id).toBe('last');
    expect(last.activeDays).toBe(1);
    expect(last.quranPages).toBe(3);
    expect(last.prayersLogged).toBe(5);
    expect(last.wirdsCompleted).toBe(2);
  });

  it('produces English digest output cleanly in en locale', () => {
    const now = new Date('2026-11-20T12:00:00');
    const state = emptyState({
      achievementLog: [makeEntry('quran_page', 'p1', '2026-11-18')],
    });

    const digest = computeAchievementDigest({
      state,
      root: null,
      muhasabah: emptyMuhasabah(),
      mode: 'monthly',
      monthKey: '2026-11',
      now,
      locale: 'en',
    });

    expect(digest.locale).toBe('en');
    expect(digest.title).toContain('Monthly Digest');
    expect(digest.quranPages).toBe(1);
    expect(digest.strongestArea?.id).toBe('quran');
  });
});
