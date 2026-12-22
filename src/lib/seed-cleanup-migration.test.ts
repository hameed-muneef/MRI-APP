import {describe, expect, it} from 'vitest';
import {loadFromRaw, today} from '../app-state';
import {SEED_CLEANUP_FLAG_KEY, runSeedCleanupMigration} from './seed-cleanup-migration';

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
  it('fresh install: marks migration done cleanly with zero errors and empty state', () => {
    const store = createMemoryStorage();
    const res = runSeedCleanupMigration(store);
    expect(res.ran).toBe(true);
    expect(res.removedCount).toBe(0);
    expect(res.cleanedKeys).toEqual([]);
    expect(store.getItem(SEED_CLEANUP_FLAG_KEY)).toBe('true');

    const state = loadFromRaw(store.getItem('rabbani-v1'));
    expect(state.tasks).toEqual([]);
    expect(state.wirds).toEqual([]);
    expect(state.goals).toEqual([]);
    expect(state.reflections).toEqual([]);
  });

  it('upgrade path: removes all seeded/demo items (even completed ones) while preserving custom user data and all settings', () => {
    const legacyState = {
      tasks: [
        {id: 'd1', title: 'قراءة ما تيسر من القرآن', period: 'daily', done: true, optional: false, doneKey: '2026-12-20'},
        {id: 'd2', title: 'أذكار الصباح', period: 'daily', done: true, optional: false, doneKey: '2026-12-20'},
        {id: 'd3', title: 'وقت للأسرة', period: 'daily', done: true, optional: false, doneKey: '2026-12-20'},
        {id: 'custom-demo-pages', title: 'قراءة عشر صفحات', period: 'daily', done: false, optional: true},
        {id: 'sample-date-task', title: 'مراجعة 12 ديسمبر', period: 'daily', done: false, optional: true},
        {id: 'w1', title: 'صلة رحم أو زيارة قريب', period: 'weekly', done: false, optional: true},
        {id: 'm1', title: 'مراجعة أهداف الشهر', period: 'monthly', done: true, optional: true},
        {id: 'flagged-1', title: 'مهمة تجريبية', period: 'daily', done: false, optional: true, isDefault: true},
        {id: 'user-task-1', title: 'مراجعة درس الفقه', period: 'daily', done: false, optional: false},
      ],
      wirds: [
        {id: 'z1', title: 'الاستغفار', target: 100, count: 55, period: 'daily', periodKey: '2026-12-20'},
        {id: 'z2', title: 'الصلاة على النبي ﷺ', target: 100, count: 100, period: 'daily', periodKey: '2026-12-20'},
        {id: 'user-wird-1', title: 'سورة الملك قبل النوم', target: 1, count: 1, period: 'daily', periodKey: '2026-12-20'},
      ],
      dayPlan: {
        activities: {
          'before-fajr-30': [
            {id: 'before-fajr-30-witr', title: 'صلاة الوتر (إن لم تُصلّها)'},
            {id: 'before-fajr-30-istighfar', title: 'استغفار ودعاء قبل الفجر'},
            {id: 'user-dp-1', title: 'مراجعة حفظ سورة يس'},
          ],
          'after-fajr-0': [
            {id: 'after-fajr-0-default', title: 'أذكار الصباح'},
          ],
        },
        completed: {
          'before-fajr-30-witr': '2026-12-20',
          'after-fajr-0-default': '2026-12-20',
          'user-dp-1': '2026-12-20',
        },
        workStart: '08:00',
        sleep: '23:00',
        defaultsVersion: 1,
      },
      taskSchedules: {
        d1: {title: 'قراءة ما تيسر من القرآن', sourceLabel: 'يومي مع الله', confirmedDate: '2026-12-20', confirmedTime: '06:00'},
        'dayplan:before-fajr-30-witr': {title: 'صلاة الوتر (إن لم تُصلّها)', sourceLabel: 'يومي مع الله'},
        'user-task-1': {title: 'مراجعة درس الفقه', sourceLabel: 'يومي مع الله', confirmedDate: '2026-12-20', confirmedTime: '17:00'},
      },
      dayRecords: {
        '2026-12-20': {
          date: '2026-12-20',
          savedAt: '2026-12-20T18:00:00.000Z',
          items: [
            {id: 'extra:d1', title: 'قراءة ما تيسر من القرآن', period: 'الفجر', start: '05:30', end: '06:00', startDay: '2026-12-20', endDay: '2026-12-20', duration: 30, status: 'done'},
            {id: 'user-dp-1', title: 'مراجعة حفظ سورة يس', period: 'قبل الفجر', start: '04:45', end: '05:10', startDay: '2026-12-20', endDay: '2026-12-20', duration: 25, status: 'done'},
          ],
        },
      },
      achievementLog: [
        {id: 'ach-seed', kind: 'task_complete', date: '2026-12-20', refId: 'd1', label: 'قراءة ما تيسر من القرآن', at: '2026-12-20T06:00:00.000Z'},
        {id: 'ach-user', kind: 'task_complete', date: '2026-12-20', refId: 'user-task-1', label: 'مراجعة درس الفقه', at: '2026-12-20T17:00:00.000Z'},
      ],
      goals: [
        {id: 'g-demo', title: 'خطة 12 ديسمبر', benefit: 'تجريبي', createdAt: '2026-12-12', steps: []},
        {id: 'g-user', title: 'إتمام كتاب رياض الصالحين', benefit: 'تزكية النفس', createdAt: '2026-12-01', steps: []},
      ],
      reflections: [
        {id: 'r-demo', date: '12 ديسمبر', text: 'نموذج'},
        {id: 'r-user', date: '2026-12-20', text: 'الحمد لله على التوفيق'},
      ],
      prayerLocation: {name: 'الرياض', country: 'السعودية', latitude: 24.7136, longitude: 46.6753, timezone: 'Asia/Riyadh'},
      prayers: {الفجر: '05:13', الظهر: '11:54', العصر: '14:40', المغرب: '16:59', العشاء: '18:22'},
      lessonStep: 0,
    };

    const store = createMemoryStorage({
      'rabbani-v1': JSON.stringify(legacyState),
      'rabbaniyyun_muhasabah_v1': JSON.stringify({
        checklists: {'12 ديسمبر': ['fajr'], '2026-12-20': ['fajr']},
        moodByDate: {'2026-12-20': 'grateful'},
        moodByTextHash: {},
        pledges: [{id: 'p1', text: 'عهد حقيقي', isDefault: false}, {id: 'p-demo', text: 'تجريبي', isDefault: true}],
        tracks: [
          {id: 't-demo', title: 'مسار تجريبي', isSeeded: true},
          {id: 't-user', title: 'ترك السهر', kind: 'takhliyah', duration: 21, startDate: '2026-12-15', marks: {}},
        ],
      }),
      'rabbani-theme-v1': 'dark',
      'rb.locale.v1': 'ar',
      'rabbani-notif-prefs-v1': '{"adhanEnabled":true}',
      'rb.entitlement.v1': '{"premium":true}',
    });

    const res = runSeedCleanupMigration(store);
    expect(res.ran).toBe(true);
    expect(res.removedCount).toBeGreaterThan(10);
    expect(store.getItem(SEED_CLEANUP_FLAG_KEY)).toBe('true');

    // Verify all seeded items are removed and ONLY custom user records remain
    const cleaned = loadFromRaw(store.getItem('rabbani-v1'));
    expect(cleaned.tasks.map(t => t.id)).toEqual(['user-task-1']);
    expect(cleaned.wirds.map(w => w.id)).toEqual(['user-wird-1']);
    expect(cleaned.goals.map(g => g.id)).toEqual(['g-user']);
    expect(cleaned.reflections.map(r => r.id)).toEqual(['r-user']);
    // الخطة الواحدة القديمة صارت خطة اليوم بعد الترحيل (day-plan-store)
    expect(cleaned.dayPlan).toBeUndefined();
    const migratedPlan = cleaned.dayPlans?.[today()];
    expect(migratedPlan?.activities['before-fajr-30']?.map(a => a.id)).toEqual(['user-dp-1']);
    expect(migratedPlan?.activities['after-fajr-0']).toEqual([]);
    expect(Object.keys(migratedPlan?.completed ?? {})).toEqual(['user-dp-1']);
    expect(Object.keys(cleaned.taskSchedules ?? {})).toEqual(['user-task-1']);
    expect(cleaned.dayRecords?.['2026-12-20']?.items?.map(i => i.id)).toEqual(['user-dp-1']);
    expect(cleaned.achievementLog?.map(a => a.id)).toEqual(['ach-user']);

    // Verify Muhasabah cleanup kept real user data
    const cleanedMuh = JSON.parse(store.getItem('rabbaniyyun_muhasabah_v1')!);
    expect(cleanedMuh.tracks.map((t: {id: string}) => t.id)).toEqual(['t-user']);
    expect(cleanedMuh.pledges.map((p: {id: string}) => p.id)).toEqual(['p1']);
    expect(Object.keys(cleanedMuh.checklists)).toEqual(['2026-12-20']);

    // Verify ALL user settings remained completely untouched
    expect(store.getItem('rabbani-theme-v1')).toBe('dark');
    expect(store.getItem('rb.locale.v1')).toBe('ar');
    expect(store.getItem('rabbani-notif-prefs-v1')).toBe('{"adhanEnabled":true}');
    expect(store.getItem('rb.entitlement.v1')).toBe('{"premium":true}');
    expect(cleaned.prayerLocation?.name).toBe('الرياض');
  });

  it('idempotency: never runs again after flag is set and preserves user-created tasks with identical legacy titles', () => {
    const store = createMemoryStorage();
    expect(runSeedCleanupMigration(store).ran).toBe(true);
    expect(store.getItem(SEED_CLEANUP_FLAG_KEY)).toBe('true');

    // User manually creates tasks/wirds after updating whose titles match old defaults
    store.setItem(
      'rabbani-v1',
      JSON.stringify({
        tasks: [
          {id: 'user-morning', title: 'أذكار الصباح', period: 'daily', done: false, optional: false},
        ],
        wirds: [
          {id: 'user-istighfar', title: 'الاستغفار', target: 100, count: 0, period: 'daily', periodKey: '2026-12-21'},
        ],
        goals: [],
        reflections: [],
        lessonStep: 0,
        prayers: {},
      }),
    );

    // Relaunch: migration must NOT run again, and loadFromRaw must NOT drop user items
    const secondRun = runSeedCleanupMigration(store);
    expect(secondRun.ran).toBe(false);
    expect(secondRun.removedCount).toBe(0);

    const state = loadFromRaw(store.getItem('rabbani-v1'));
    expect(state.tasks.map(t => t.title)).toEqual(['أذكار الصباح']);
    expect(state.wirds.map(w => w.title)).toEqual(['الاستغفار']);
  });
});
