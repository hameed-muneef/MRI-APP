import {afterEach, describe, expect, it, vi} from 'vitest';
import {appendEntry, makeEntry, mergeLogs, removeEntry, ACHIEVEMENT_LOG_LIMIT} from './log';
import {lastNDays, periodRange} from './dates';
import {
  attendanceStripFor,
  buildActivityFeed,
  domainActiveDays,
  goalStats,
  historicalTaskStats,
  insufficientRecords,
  mushafReadingSummary,
  planWindow,
  prayerStats,
  readingIn,
  reflectionStats,
  toneOf,
  verseCoverage,
} from './selectors';
import {createEmptyMasteryState} from '../quran-mastery/storage';
import {parseStoredState} from '../state-schema';
import {exportLocalBackup, importLocalBackup} from '../local-backup';
import type {MasteryStateRoot} from '../quran-mastery/types';

const NOW = new Date('2026-11-25T12:00:00'); // الأربعاء
const plan = (over: object = {}) => ({id: 'p1', title: 'خطة', range: {surah: 2, ayahStart: 1, ayahEnd: 286}, weekdays: [0, 1, 2, 3, 4], timezone: 'Africa/Cairo', dailyTargetVerses: 5, repeatPreset: 3, status: 'active', schemaVersion: 1, createdAt: '2026-11-01T08:00:00+02:00', updatedAt: '2026-11-01T08:00:00+02:00', ...over}) as never;
function root(sessions: {day: string; from: number; to: number; reason?: string}[], extra: Partial<MasteryStateRoot> = {}): MasteryStateRoot {
  const base = createEmptyMasteryState(NOW);
  return {...base, plans: [plan()], passages: [{id: 'ps1', planId: 'p1', range: {surah: 2, ayahStart: 1, ayahEnd: 50}, order: 0, schemaVersion: 1, createdAt: '', updatedAt: ''}],
    sessions: sessions.map((s, i) => ({id: `s${i}`, purpose: 'new', passageId: 'ps1', range: {surah: 2, ayahStart: s.from, ayahEnd: s.to}, stage: 'assess', stages: [], startedAt: `${s.day}T09:00:00+02:00`, updatedAt: '', endedAt: `${s.day}T09:30:00+02:00`, completionReason: s.reason ?? 'completed'})) as never, ...extra};
}

describe('achievement log', () => {
  it('dedups by id and keeps the earliest record on merge', () => {
    const a = makeEntry('adhkar_category', '1', '2026-11-25', 'x', new Date('2026-11-25T08:00:00Z'));
    const b = {...a, at: '2026-11-25T09:00:00Z'};
    expect(appendEntry([a], b)).toHaveLength(1);
    expect(mergeLogs([b], [a])[0].at).toBe(a.at);
    expect(mergeLogs([a], [makeEntry('adhkar_category', '2', '2026-11-25')])).toHaveLength(2);
    expect(removeEntry([a], a.id)).toHaveLength(0);
  });
  it('trims to the newest dates when over the limit', () => {
    const many = Array.from({length: ACHIEVEMENT_LOG_LIMIT + 5}, (_, i) => makeEntry('wird_complete', String(i), `2026-01-${String((i % 28) + 1).padStart(2, '0')}`));
    expect(mergeLogs(many, []).length).toBe(ACHIEVEMENT_LOG_LIMIT);
  });
});

describe('periods and tones', () => {
  it('today returns single-day range and week starts Saturday and spans 7 days', () => {
    expect(periodRange('today', NOW)).toEqual({start: '2026-11-25', end: '2026-11-25', today: '2026-11-25'});
    expect(periodRange('week', NOW)).toEqual({start: '2026-11-21', end: '2026-11-27', today: '2026-11-25'});
    expect(lastNDays(7, NOW)).toEqual(['2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25']);
  });
  it('tone follows achievement vs plan; nothing planned is neutral, not failure', () => {
    expect(toneOf(5, 5)).toBe('good'); expect(toneOf(8, 10)).toBe('steady'); expect(toneOf(7, 10)).toBe('behind'); expect(toneOf(1, 5)).toBe('behind'); expect(toneOf(12, 10)).toBe('good'); expect(toneOf(0, 0)).toBe('none');
  });
});

describe('quran plan window', () => {
  it('excludes unassigned weekdays, treats today as pending and pre-plan days as unknown', () => {
    const r = root([{day: '2026-11-23', from: 1, to: 5}, {day: '2026-11-24', from: 6, to: 8}]);
    const w = planWindow(r, plan(), 'week', NOW);
    const kinds = Object.fromEntries(w.days.map(d => [d.date, d.kind]));
    expect(kinds['2026-11-21']).toBe('off');      // السبت غير مقرر
    expect(kinds['2026-11-22']).toBe('missed');   // الأحد بلا سجل
    expect(kinds['2026-11-23']).toBe('done');     // الإثنين ٥ آيات
    expect(kinds['2026-11-24']).toBe('partial');  // الثلاثاء ٣ آيات
    expect(kinds['2026-11-25']).toBe('pending');  // اليوم لا يُحسب فائتًا
    expect(kinds['2026-11-27']).toBe('future');
    expect(w.assigned).toBe(3); expect(w.full).toBe(1);
    expect(w.plannedVerses).toBe(15); expect(w.doneVerses).toBe(8);
  });
  it('marks days before the plan existed as unknown and Friday/Saturday off', () => {
    const w = planWindow(root([]), plan({createdAt: '2026-11-25T08:00:00+02:00', weekdays: [0, 1, 2, 3, 4]}), 'week', NOW);
    expect(w.days.find(d => d.date === '2026-11-23')?.kind).toBe('unknown');
    expect(w.assigned).toBe(0);
  });
  it('ignores abandoned sessions and other plans', () => {
    const r = root([{day: '2026-11-23', from: 1, to: 5, reason: 'abandoned'}]);
    expect(planWindow(r, plan(), 'week', NOW).days.find(d => d.date === '2026-11-23')?.kind).toBe('missed');
  });
});

describe('verse coverage across both stores', () => {
  const legacy = (state: string, at: string | undefined, a = 1, b = 10) => ({id: 'l' + state, contentType: 'quran', surah: 2, ayahStart: a, ayahEnd: b, state, lastReviewedAt: at}) as never;
  it('counts each verse once when stores overlap', () => {
    const r = root([{day: '2026-11-23', from: 1, to: 5}]);
    const c = verseCoverage(r, {passages: [legacy('good', '2026-10-01T00:00:00Z', 1, 10)]});
    expect(c.started).toBe(50); // اتحاد ١-٥٠ من الجديد و١-١٠ من القديم دون جمع
  });
  it('newest evidence wins so a newer weak review overrides an older mastered one', () => {
    const r = root([{day: '2026-11-23', from: 1, to: 5}]);
    const c = verseCoverage(r, {passages: [legacy('mastered', '2020-01-01T00:00:00Z', 1, 10)]});
    // المخزن الجديد بلا إسقاط مؤرّخ: غير المؤرّخ أدنى أولوية من المؤرّخ القديم، فتبقى راسخة
    expect(c.mastered).toBe(10);
    const weakNew = verseCoverage({...r, projections: [{passageId: 'ps1', state: 'needs_reinforcement', evidence: [], policyVersion: '1', updatedAt: '2026-11-20T00:00:00Z'}]}, {passages: [legacy('mastered', '2020-01-01T00:00:00Z', 1, 10)]});
    expect(weakNew.mastered).toBe(0); expect(weakNew.weak).toBe(50);
  });
  it('legacy-only without dates is reported as undated, never invented', () => {
    const c = verseCoverage(null, {passages: [legacy('mastered', undefined, 1, 3)]});
    expect(c).toEqual({started: 3, mastered: 3, weak: 0, undated: 3});
  });
});

describe('reading, goals and prayers', () => {
  it('flags truncated reading history', () => {
    const history = Array.from({length: 500}, (_, i) => ({id: String(i), surah: 1, ayahStart: 1, ayahEnd: 7, readAt: `2026-11-${String(25 - (i % 3)).padStart(2, '0')}T08:00:00Z`}));
    expect(readingIn({history}, {start: '2026-11-01', end: '2026-11-30'}).truncated).toBe(true);
    expect(readingIn({history: history.slice(0, 3)}, {start: '2026-11-23', end: '2026-11-29'})).toMatchObject({sessions: 3, verses: 7, truncated: false});
  });
  it('summarizes Mushaf pages read and Khatmah progress accurately', () => {
    const logs = [
      makeEntry('quran_page', '12', '2026-11-25', 'صفحة 12'),
      makeEntry('quran_page', '13', '2026-11-25', 'صفحة 13'),
      makeEntry('quran_page', '10', '2026-11-24', 'صفحة 10'),
    ];
    const summary = mushafReadingSummary(
      {readingPosition: {surah: 2, ayah: 80, page: 13, updatedAt: '2026-11-25T10:00:00Z'}, history: []},
      logs,
      {start: '2026-11-23', end: '2026-11-29'},
      40,
    );
    expect(summary).toMatchObject({pagesInPeriod: 3, activeDays: 2, currentPage: 13, khatmahPage: 40});
    expect(summary.khatmahRatio).toBeCloseTo(40 / 604);
  });
  it('goal steps only count inside the goal range up to today', () => {
    const goals = [{id: 'g', title: 't', benefit: '', createdAt: '2026-11-24', steps: [{id: 's', title: 'x', period: 'daily', done: {'2026-11-24': true}}]}] as never;
    expect(goalStats(goals, 'week', NOW)).toEqual({planned: 2, done: 1});
  });
  it('monthly and yearly goal completions appear on the current day or at period end in activity and feed', () => {
    const goals = [{
      id: 'g', title: 'هدف متابعة', benefit: '', createdAt: '2026-01-01',
      steps: [
        {id: 'm', title: 'خطوة شهرية', period: 'monthly', done: {'2026-11': true, '2026-10': true, '2026-12': true}},
        {id: 'y', title: 'خطوة سنوية', period: 'yearly', done: {'2026': true}},
        {id: 'd', title: 'خطوة يومية', period: 'daily', done: {'2026-11-24': true}},
      ],
    }] as never;
    const mockState = {
      tasks: [], goals, wirds: [], reflections: [], lessonStep: 0, prayers: {}, dayRecords: {}, achievementLog: [],
      quran: {passages: [], plans: [], history: [], revisionEvents: [], activityLog: [], bookmarks: [], notes: [], reflections: [], routine: [], hadithBookmarks: []},
    } as never;
    const active = domainActiveDays(mockState, null, NOW).goals;
    expect(active.has('2026-11-25')).toBe(true); // current month/year completion counts for today
    expect(active.has('2026-10-31')).toBe(true); // past month lands on its last day
    expect(active.has('2026-11-24')).toBe(true);
    expect([...active].some(d => d.startsWith('2026-12'))).toBe(false); // future period not counted yet
    const feed = buildActivityFeed(mockState, null, periodRange('year', NOW), NOW);
    const monthly = feed.filter(i => i.id.endsWith(':m:2026-11'));
    const pastMonthly = feed.filter(i => i.id.endsWith(':m:2026-10'));
    const yearly = feed.filter(i => i.id.endsWith(':y:2026'));
    expect(monthly.map(i => i.date)).toEqual(['2026-11-25']);
    expect(pastMonthly.map(i => i.date)).toEqual(['2026-10-31']);
    expect(yearly.map(i => i.date)).toEqual(['2026-11-25']);
    expect(feed.some(i => i.id.endsWith(':m:2026-12'))).toBe(false);
    expect(feed.filter(i => i.domain === 'goals').every(i => i.title.startsWith('أنجزت خطوة:'))).toBe(true);
  });
  it('unrecorded prayers are unknown, not missed', () => {
    const p = prayerStats({'2026-11-25': {date: '2026-11-25', savedAt: '', items: [], prayers: {الفجر: 'ontime', الظهر: 'late'}}}, 'week', NOW);
    expect(p).toMatchObject({ontime: 1, late: 1, missed: 0, recorded: 2, expected: 25, unknown: 23});
  });
  it('aggregates historical tasks, standalone day items, reflections, attendance, and feed without double counting', () => {
    const tasks = [
      {id: 't1', title: 'قراءة كتاب', period: 'daily', done: true, doneKey: '2026-11-25', optional: false},
      {id: 't2', title: 'مراسلة الأهل', period: 'daily', done: false, optional: false},
    ] as never;
    const wirds = [{id: 'w1', title: 'استغفار', target: 100, count: 100, period: 'daily', periodKey: '2026-11-25'}] as never;
    const log = [
      makeEntry('task_complete', 't1', '2026-11-25', 'قراءة كتاب', NOW),
      makeEntry('task_complete', 't-prev', '2026-11-24', 'مهمة أمس', NOW),
      makeEntry('adhkar_category', '1', '2026-11-25', 'أذكار الصباح', NOW),
      makeEntry('quran_page', '5', '2026-11-25', 'صفحة 5', NOW),
    ];
    const dayRecords = {
      '2026-11-25': {
        date: '2026-11-25',
        savedAt: '2026-11-25T11:00:00Z',
        items: [
          {id: 'd1', title: 'مشي صباحي', period: 'الفجر', start: '06:00', end: '06:30', startDay: '2026-11-25', endDay: '2026-11-25', duration: 30, status: 'done' as const},
          {id: 'extra:t1', title: 'قراءة كتاب', period: 'الضحى', start: '09:00', end: '09:30', startDay: '2026-11-25', endDay: '2026-11-25', duration: 30, status: 'done' as const},
        ],
        prayers: {الفجر: 'ontime' as const, الظهر: 'ontime' as const},
        review: {gratitude: 'الحمد لله على التوفيق', improvement: 'النوم مبكرًا', savedAt: '2026-11-25T21:00:00Z'},
      },
    };
    const hist = historicalTaskStats(tasks, wirds, log, dayRecords, 'week', NOW);
    expect(hist.historicalTasksDone).toBe(2); // t1 today (not double counted) + t-prev yesterday
    expect(hist.dayItemsDone).toBe(1); // d1 only (extra:t1 excluded)
    expect(hist.historicalWirdsDone).toBe(1); // live completed wird counted once
    expect(hist.totalCompleted).toBe(4);

    const refl = reflectionStats([{id: 'r1', date: '2026-11-24', text: 'مراجعة الأمس'}], dayRecords, log, 'week', NOW);
    expect(refl.count).toBe(2);
    expect(refl.days.size).toBe(2);

    const mockState = {
      tasks,
      goals: [],
      wirds,
      reflections: [{id: 'r1', date: '2026-11-24', text: 'مراجعة الأمس'}],
      lessonStep: 0,
      prayers: {},
      dayRecords,
      achievementLog: log,
      quran: {passages: [], plans: [], history: [], revisionEvents: [], activityLog: [], bookmarks: [], notes: [], reflections: [], routine: [], hadithBookmarks: []},
    } as never;

    const active = domainActiveDays(mockState, null, NOW);
    expect(active.prayer.has('2026-11-25')).toBe(true);
    expect(active.adhkar.has('2026-11-25')).toBe(true);
    expect(active.quran.has('2026-11-25')).toBe(true);
    expect(active.tasks.has('2026-11-24')).toBe(true);

    const strip = attendanceStripFor(active.tasks, 'today', NOW);
    expect(strip.cells).toHaveLength(7);
    expect(strip.activeCount).toBe(2);

    const feed = buildActivityFeed(mockState, null, periodRange('week', NOW), NOW);
    expect(feed.some(i => i.domain === 'prayer')).toBe(true);
    expect(feed.some(i => i.domain === 'adhkar' && i.title.includes('أذكار الصباح'))).toBe(true);
    expect(feed.some(i => i.domain === 'quran' && i.title.includes('صفحة 5'))).toBe(true);
    expect(feed.some(i => i.domain === 'reflect')).toBe(true);
    expect(feed.some(i => i.domain === 'tasks' && i.title.includes('استغفار'))).toBe(true);
  });

  it('does not credit stale daily wirds from yesterday or Monday weekly tasks to today', () => {
    const tasks = [
      {id: 'tw', title: 'مهمة أسبوعية', period: 'weekly', weekStart: '2026-11-23', done: true, doneKey: '2026-11-23', optional: false},
      {id: 'td', title: 'مهمة يومية', period: 'daily', done: false, optional: false},
    ] as never;
    const staleWirds = [
      {id: 'w1', title: 'ورد الأمس', target: 100, count: 100, period: 'daily', periodKey: '2026-11-24'},
    ] as never;
    const todayStats = historicalTaskStats(tasks, staleWirds, [], {}, 'today', NOW);
    expect(todayStats.todayTotal).toBe(1);
    expect(todayStats.todayDone).toBe(0);
    expect(todayStats.dailyWirdsTotal).toBe(1);
    expect(todayStats.dailyWirdsComplete).toBe(0);
    expect(todayStats.historicalTasksDone).toBe(0);
    expect(todayStats.historicalWirdsDone).toBe(0);
    expect(todayStats.totalCompleted).toBe(0);

    const mockState = {
      tasks,
      goals: [],
      wirds: staleWirds,
      reflections: [],
      lessonStep: 0,
      prayers: {},
      dayRecords: {},
      achievementLog: [],
      quran: {passages: [], plans: [], history: [], revisionEvents: [], activityLog: [], bookmarks: [], notes: [], reflections: [], routine: [], hadithBookmarks: []},
    } as never;
    expect(domainActiveDays(mockState, null, NOW).tasks.has('2026-11-25')).toBe(false);
    expect(buildActivityFeed(mockState, null, periodRange('today', NOW), NOW)).toHaveLength(0);

    // أما إذا أُنجزت المهمة الأسبوعية اليوم وسُجّلت بتاريخ اليوم فتُحتسب لإنجاز اليوم
    const loggedToday = [makeEntry('task_complete', 'tw', '2026-11-25', 'مهمة أسبوعية', NOW)];
    const withBonusToday = historicalTaskStats(tasks, staleWirds, loggedToday, {}, 'today', NOW);
    expect(withBonusToday.historicalTasksDone).toBe(1);
    expect(withBonusToday.totalCompleted).toBe(1);
  });

  it('does not let Monday task log hide an unlogged completion of the same daily task today', () => {
    const tasks = [{id: 't1', title: 'قراءة', period: 'daily', done: true, doneKey: '2026-11-25', optional: false}] as never;
    const mondayLog = [makeEntry('task_complete', 't1', '2026-11-23', 'قراءة', new Date('2026-11-23T12:00:00'))];
    const weekStats = historicalTaskStats(tasks, [], mondayLog, {}, 'week', NOW);
    expect(weekStats.historicalTasksDone).toBe(2);
  });

  it('excludes excused prayers from accountable ratio so valid excuses are never penalized', () => {
    const mixed = prayerStats(
      {'2026-11-25': {date: '2026-11-25', savedAt: '', items: [], prayers: {الفجر: 'ontime', الظهر: 'ontime', العصر: 'excused', المغرب: 'excused', العشاء: 'excused'}}},
      'today',
      NOW,
    );
    expect(mixed).toMatchObject({ontime: 2, excused: 3, accountable: 2, recorded: 5, expected: 5, unknown: 0});

    const excusedOnly = prayerStats(
      {'2026-11-25': {date: '2026-11-25', savedAt: '', items: [], prayers: {الفجر: 'excused', الظهر: 'excused'}}},
      'today',
      NOW,
    );
    expect(excusedOnly).toMatchObject({ontime: 0, excused: 2, accountable: 0, recorded: 2});
  });

  it('ignores default Mushaf page 1 when no real reading progress exists', () => {
    const emptySummary = mushafReadingSummary(
      {readingPosition: {surah: 1, ayah: 1, page: 1, updatedAt: '2026-11-25T10:00:00Z'}, history: []},
      [],
      periodRange('today', NOW),
      1,
    );
    expect(emptySummary).toMatchObject({pagesInPeriod: 0, activeDays: 0, currentPage: 0, khatmahPage: 0, khatmahRatio: undefined});

    const mockState = {
      tasks: [],
      goals: [],
      wirds: [],
      reflections: [],
      lessonStep: 0,
      prayers: {},
      dayRecords: {},
      achievementLog: [],
      quran: {
        readingPosition: {surah: 1, ayah: 1, page: 1, updatedAt: '2026-11-25T10:00:00Z'},
        passages: [], plans: [], history: [], revisionEvents: [], activityLog: [], bookmarks: [], notes: [], reflections: [], routine: [], hadithBookmarks: [],
      },
    } as never;
    expect(domainActiveDays(mockState, null, NOW).quran.has('2026-11-25')).toBe(false);
  });
});

describe('persistence boundaries', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('schema keeps achievementLog including new kinds instead of stripping it', () => {
    const entries = [
      makeEntry('bilquran_step', 'plan', '2026-11-25', '3'),
      makeEntry('task_complete', 't1', '2026-11-25', 'قراءة'),
      makeEntry('quran_page', '12', '2026-11-25', 'صفحة 12'),
      makeEntry('reflection_entry', 'r1', '2026-11-25', 'مراجعة'),
    ];
    expect(parseStoredState(JSON.stringify({tasks: [], achievementLog: entries})).achievementLog).toEqual(entries);
  });
  it('log survives a local backup export and import via rabbani-v1', () => {
    const store = new Map<string, string>();
    const ls = {get length() { return store.size; }, key: (i: number) => Array.from(store.keys())[i] ?? null, getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, String(v)); }, removeItem: (k: string) => { store.delete(k); }, clear: () => store.clear()};
    vi.stubGlobal('window', {localStorage: ls, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, matchMedia: () => ({matches: false, addEventListener() {}, removeEventListener() {}})});
    vi.stubGlobal('document', {documentElement: {dataset: {}, style: {colorScheme: ''}, setAttribute() {}}, querySelector: () => null});
    const e = makeEntry('adhkar_category', '1', '2026-11-25', 'x');
    store.set('rabbani-v1', JSON.stringify({tasks: [], achievementLog: [e]}));
    const payload = exportLocalBackup();
    store.clear();
    const restored = importLocalBackup(JSON.stringify(payload));
    expect(restored?.achievementLog).toEqual([e]);
  });

  it('days with no record make the verdict "insufficient records", never failure, unless the target is met', () => {
    // الأربعاء 25: السبت عطلة، الإثنين مكتمل، والأحد والثلاثاء بلا سجل، واليوم قيد الانتظار
    const w = planWindow(root([{day: '2026-11-23', from: 1, to: 5}]), plan(), 'week', NOW);
    expect(w.noRecord).toBe(2);
    expect(insufficientRecords(w)).toBe(true);
    const met = planWindow(root([{day: '2026-11-22', from: 11, to: 15}, {day: '2026-11-23', from: 1, to: 5}, {day: '2026-11-24', from: 6, to: 10}]), plan(), 'week', NOW);
    expect(met.noRecord).toBe(0);
    expect(insufficientRecords(met)).toBe(false);
    expect(met.full).toBe(met.assigned);
  });
});
