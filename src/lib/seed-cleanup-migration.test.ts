import {describe, expect, it} from 'vitest';
import {loadFromRaw} from '../app-state';
import {
  CLEAN_SLATE_V3_FLAG_KEY,
  SEED_CLEANUP_FLAG_KEY,
  TRACKS_RESET_V2_FLAG_KEY,
  runSeedCleanupMigration,
} from './seed-cleanup-migration';

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('runSeedCleanupMigration', () => {
  it('fresh install: marks all migration flags done cleanly with zero errors and empty state', () => {
    const store = createMemoryStorage();
    const res = runSeedCleanupMigration(store);
    expect(res.ran).toBe(true);
    expect(res.removedCount).toBe(0);
    expect(res.cleanedKeys).toEqual([]);
    expect(store.getItem(SEED_CLEANUP_FLAG_KEY)).toBe('true');
    expect(store.getItem(TRACKS_RESET_V2_FLAG_KEY)).toBe('true');
    expect(store.getItem(CLEAN_SLATE_V3_FLAG_KEY)).toBe('true');

    const state = loadFromRaw(store.getItem('rabbani-v1'));
    expect(state.tasks).toEqual([]);
    expect(state.wirds).toEqual([]);
    expect(state.goals).toEqual([]);
    expect(state.reflections).toEqual([]);
  });

  it('upgrade path (v3 clean-slate): clears ALL old tasks, scheduled tasks, day plans, tracks, and old reminders once while preserving ALL user settings', () => {
    const legacyState = {
      tasks: [
        {id: 'd1', title: 'قراءة ما تيسر من القرآن', period: 'daily', done: true, optional: false, doneKey: '2026-12-20'},
        {id: 'd2', title: 'أذكار الصباح', period: 'daily', done: true, optional: false, doneKey: '2026-12-20'},
        {id: 'old-buggy-task', title: 'مهمة من النسخة القديمة', period: 'daily', done: false, optional: false},
      ],
      wirds: [
        {id: 'z1', title: 'الاستغفار', target: 100, count: 55, period: 'daily', periodKey: '2026-12-20'},
        {id: 'old-wird', title: 'ورد قديم', target: 1, count: 1, period: 'daily', periodKey: '2026-12-20'},
      ],
      dayPlan: {
        activities: {
          'before-fajr-30': [
            {id: 'before-fajr-30-witr', title: 'صلاة الوتر (إن لم تُصلّها)'},
            {id: 'old-dp-1', title: 'نشاط قديم مجدول'},
          ],
          'after-fajr-0': [
            {id: 'after-fajr-0-default', title: 'أذكار الصباح'},
          ],
        },
        completed: {
          'before-fajr-30-witr': '2026-12-20',
          'old-dp-1': '2026-12-20',
        },
        workStart: '08:00',
        sleep: '23:00',
        defaultsVersion: 1,
      },
      taskSchedules: {
        d1: {title: 'قراءة ما تيسر من القرآن', sourceLabel: 'يومي مع الله', confirmedDate: '2026-12-20', confirmedTime: '06:00'},
        'old-buggy-task': {title: 'مهمة من النسخة القديمة', sourceLabel: 'يومي مع الله', confirmedDate: '2026-12-20', confirmedTime: '17:00'},
      },
      dayRecords: {
        '2026-12-20': {
          date: '2026-12-20',
          savedAt: '2026-12-20T18:00:00.000Z',
          items: [
            {id: 'extra:d1', title: 'قراءة ما تيسر من القرآن', period: 'الفجر', start: '05:30', end: '06:00', startDay: '2026-12-20', endDay: '2026-12-20', duration: 30, status: 'done'},
          ],
        },
      },
      achievementLog: [
        {id: 'ach-old', kind: 'task_complete', date: '2026-12-20', refId: 'd1', label: 'قراءة ما تيسر من القرآن', at: '2026-12-20T06:00:00.000Z'},
      ],
      goals: [
        {id: 'g-old', title: 'هدف من النسخة القديمة', benefit: 'تزكية النفس', createdAt: '2026-12-01', steps: []},
      ],
      reflections: [
        {id: 'r-old', date: '2026-12-20', text: 'تأمل قديم'},
      ],
      prayerLocation: {name: 'الرياض', country: 'السعودية', latitude: 24.7136, longitude: 46.6753, timezone: 'Asia/Riyadh'},
      prayers: {الفجر: '05:13', الظهر: '11:54', العصر: '14:40', المغرب: '16:59', العشاء: '18:22'},
      coachSettings: {globalEnabled: true, hijriOffsetDays: -1},
      lessonStep: 0,
    };

    const store = createMemoryStorage({
      // Even if older v1/v2 flags were already set on an earlier release, v3 runs once!
      [SEED_CLEANUP_FLAG_KEY]: 'true',
      [TRACKS_RESET_V2_FLAG_KEY]: 'true',
      'rabbani-v1': JSON.stringify(legacyState),
      'rabbaniyyun_muhasabah_v1': JSON.stringify({
        checklists: {'2026-12-20': ['fajr']},
        moodByDate: {'2026-12-20': 'grateful'},
        moodByTextHash: {'abc': 'grateful'},
        pledges: [{date: '2026-12-20', text: 'عهد قديم', status: 'pending'}],
        tracks: [
          {id: 't-old', title: 'مسار قديم', kind: 'takhliyah', targetDays: 21, startDate: '2026-12-15', marks: {}},
        ],
        hideHistory: true,
        hidePrivateTracks: true,
      }),
      'rabbani-notif-reminders-v1': JSON.stringify([
        {id: 'rem-old', title: 'تذكير قديم', scheduled_at: '2026-12-20T09:00:00.000Z', recurrence: 'daily', enabled: true},
      ]),
      'rabbani-tazkiyah-focus-days-v1': JSON.stringify(['2026-12-20']),
      'rabbani-local-notifications-v1': JSON.stringify([{id: 'n1', title: 'إشعار قديم'}]),
      'rabbani-theme-v1': 'dark',
      'rb.locale.v1': 'ar',
      'rabbani-notif-prefs-v1': '{"global_enabled":true}',
      'rb.entitlement.v1': '{"premium":true}',
    });

    const res = runSeedCleanupMigration(store);
    expect(res.ran).toBe(true);
    expect(res.removedCount).toBeGreaterThan(10);
    expect(store.getItem(CLEAN_SLATE_V3_FLAG_KEY)).toBe('true');

    // Verify complete clean slate for tasks, schedules, dayPlan, tracks, reminders
    const cleanedRaw = JSON.parse(store.getItem('rabbani-v1')!);
    expect(cleanedRaw.dayPlan?.activities['before-fajr-30']).toEqual([]);
    expect(cleanedRaw.dayPlan?.activities['after-fajr-0']).toEqual([]);
    expect(cleanedRaw.dayPlan?.completed).toEqual({});
    expect(cleanedRaw.dayPlan?.workStart).toBe('08:00');
    expect(cleanedRaw.dayPlan?.sleep).toBe('23:00');

    const cleaned = loadFromRaw(store.getItem('rabbani-v1'));
    expect(cleaned.tasks).toEqual([]);
    expect(cleaned.wirds).toEqual([]);
    expect(cleaned.goals).toEqual([]);
    expect(cleaned.reflections).toEqual([]);
    expect(cleaned.dayPlan).toBeUndefined();
    expect(cleaned.dayPlans ?? {}).toEqual({});
    expect(cleaned.taskSchedules).toEqual({});
    expect(cleaned.dayRecords).toEqual({});
    expect(cleaned.achievementLog).toEqual([]);

    const cleanedMuh = JSON.parse(store.getItem('rabbaniyyun_muhasabah_v1')!);
    expect(cleanedMuh.tracks).toEqual([]);
    expect(cleanedMuh.pledges).toEqual([]);
    expect(cleanedMuh.checklists).toEqual({});
    expect(cleanedMuh.moodByDate).toEqual({});
    expect(cleanedMuh.hideHistory).toBe(true);
    expect(cleanedMuh.hidePrivateTracks).toBe(true);

    expect(JSON.parse(store.getItem('rabbani-notif-reminders-v1')!)).toEqual([]);
    expect(JSON.parse(store.getItem('rabbani-tazkiyah-focus-days-v1')!)).toEqual([]);
    expect(JSON.parse(store.getItem('rabbani-local-notifications-v1')!)).toEqual([]);

    // Verify ALL user settings remained 100% untouched
    expect(store.getItem('rabbani-theme-v1')).toBe('dark');
    expect(store.getItem('rb.locale.v1')).toBe('ar');
    expect(store.getItem('rabbani-notif-prefs-v1')).toBe('{"global_enabled":true}');
    expect(store.getItem('rb.entitlement.v1')).toBe('{"premium":true}');
    expect(cleaned.prayerLocation?.name).toBe('الرياض');
    expect(cleaned.prayers?.['الفجر']).toBe('05:13');
    expect(cleaned.coachSettings?.hijriOffsetDays).toBe(-1);
  });

  it('strict one-time guarantee: never runs again after v3 flag is set and preserves ALL user tasks, schedules, and tracks created afterwards', () => {
    const store = createMemoryStorage();
    expect(runSeedCleanupMigration(store).ran).toBe(true);
    expect(store.getItem(CLEAN_SLATE_V3_FLAG_KEY)).toBe('true');

    // User creates tasks, schedules, reminders, and tracks after updating
    store.setItem(
      'rabbani-v1',
      JSON.stringify({
        tasks: [
          {id: 'user-morning', title: 'أذكار الصباح', period: 'daily', done: false, optional: false},
        ],
        wirds: [
          {id: 'user-istighfar', title: 'الاستغفار', target: 100, count: 0, period: 'daily', periodKey: '2026-12-21'},
        ],
        taskSchedules: {
          'user-morning': {title: 'أذكار الصباح', sourceLabel: 'يومي مع الله', confirmedDate: '2026-12-22', confirmedTime: '06:00'},
        },
        goals: [{id: 'g-new', title: 'حفظ سورة البقرة', benefit: 'قربة', createdAt: '2026-12-22', steps: []}],
        reflections: [],
        lessonStep: 0,
        prayers: {},
      }),
    );
    store.setItem(
      'rabbaniyyun_muhasabah_v1',
      JSON.stringify({
        tracks: [{id: 'new-track', kind: 'qurbah', title: 'مساري الجديد بعد التحديث', targetDays: 21, startDate: '2026-12-22', marks: {}}],
        pledges: [],
        checklists: {},
        moodByDate: {},
        moodByTextHash: {},
      }),
    );

    // Relaunch / future version startup: migration must NOT run again and must preserve 100% of user data
    const secondRun = runSeedCleanupMigration(store);
    expect(secondRun.ran).toBe(false);
    expect(secondRun.removedCount).toBe(0);

    const state = loadFromRaw(store.getItem('rabbani-v1'));
    expect(state.tasks.map(t => t.title)).toEqual(['أذكار الصباح']);
    expect(state.wirds.map(w => w.title)).toEqual(['الاستغفار']);
    expect(Object.keys(state.taskSchedules ?? {})).toEqual(['user-morning']);
    expect(state.goals.map(g => g.id)).toEqual(['g-new']);

    const muh = JSON.parse(store.getItem('rabbaniyyun_muhasabah_v1')!);
    expect(muh.tracks.map((t: {id: string}) => t.id)).toEqual(['new-track']);
  });
});
