/**
 * One-time idempotent startup migration that removes legacy pre-filled / demo
 * user records from existing installations while strictly preserving:
 * - all real user-created items (tasks, goals, wirds, reflections, tracks, etc.)
 * - all user settings (theme, language, location, Adhan/notifications, billing)
 * - all static Islamic reference data (Quran, Hadith, Azkar, Prayer calc, Mosques)
 *
 * Guarded by `seed_cleanup_v1_done` in localStorage so it executes at most once
 * per installation and never touches items the user creates after updating.
 */

export const SEED_CLEANUP_FLAG_KEY = 'seed_cleanup_v1_done';
export const TRACKS_RESET_V2_FLAG_KEY = 'seed_cleanup_tracks_v2_done';
/**
 * One-time clean-slate reset for THIS release only: clears all legacy tasks,
 * scheduled tasks, day plans, tracks, wirds, goals, reflections, and local
 * reminders from earlier buggy versions, while strictly preserving user settings
 * (theme, language, location, Adhan/notification preferences, billing) and all
 * static Islamic reference data. Runs at most once per device and never again on
 * future launches or future app versions.
 */
export const CLEAN_SLATE_V3_FLAG_KEY = 'clean_slate_v3_done';

export interface SeedCleanupResult {
  ran: boolean;
  cleanedKeys: string[];
  removedCount: number;
}

const KNOWN_SEED_TASK_IDS = new Set([
  'd1',
  'd2',
  'd3',
  'w1',
  'm1',
  'wird-task-z1',
  'wird-task-z2',
]);

const KNOWN_SEED_WIRD_IDS = new Set(['z1', 'z2']);

const KNOWN_SEED_TASK_TITLES = new Set([
  'قراءة ما تيسر من القرآن',
  'أذكار الصباح',
  'وقت للأسرة',
  'قراءة عشر صفحات',
  'قراءة 10 صفحات',
  'قراءة ١٠ صفحات',
  'صلة رحم أو زيارة قريب',
  'مراجعة أهداف الشهر',
  'Recite what is easy from the Quran',
  'Morning Adhkar',
  'Family time',
  'Read 10 pages',
  'Visit or call a relative',
  'Connect with family or visit a relative',
  'Review this month’s goals',
  "Review this month's goals",
  'Review monthly goals',
]);

const KNOWN_SEED_WIRD_TITLES = new Set([
  'الاستغفار',
  'الصلاة على النبي ﷺ',
  'Istighfar',
  'Salawat on the Prophet ﷺ',
]);

const KNOWN_SEED_DAY_PLAN_IDS = new Set([
  'before-0',
  'morning-0',
  'morning-1',
  'sunrise-0',
  'work-0',
  'afternoon-0',
  'afternoon-1',
  'evening-0',
  'evening-1',
  'sunset-0',
  'night-0',
  'night-1',
  'night-2',
  'before-fajr-30-witr',
  'before-fajr-30-istighfar',
  'after-fajr-90-default',
  'after-fajr-duha-default',
]);

const KNOWN_SEED_DAY_PLAN_TITLES = new Set([
  'أذكار الصباح',
  'قراءة ما تيسر من القرآن',
  'أذكار ما بعد الصلاة',
  'أذكار المساء',
  'أذكار المساء في وقتها المناسب',
  'ورد من القرآن',
  'أذكار النوم',
  'صلاة الوتر (إن لم تُصلّها)',
  'استغفار ودعاء قبل الفجر',
  'صلاة الضحى بعد ارتفاع الشمس',
  'قيام وذكر ودعاء بحسب الاستطاعة',
  'قيام الليل وذكر ودعاء بحسب الاستطاعة',
  'إفطار واستعداد لليوم',
  'عمل أو دراسة مع استحضار النية',
  'استكمال العمل أو الدراسة',
  'طعام وراحة بحسب الحاجة',
  'مسؤوليات وأسرة أو رياضة',
  'مسؤوليات الأسرة أو رياضة',
  'قرآن أو تعلم أو وقت للأسرة',
  'قرآن أو تعلم',
  'وقت للأسرة',
  'مراجعة اليوم وإعداد الغد',
  'وقت للأسرة ومراجعة اليوم',
]);

const SAMPLE_DATE_MARKERS = ['12 ديسمبر', '١٢ ديسمبر', 'December 12', '12 Dec'];

function normText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function hasSampleDateMarker(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  return SAMPLE_DATE_MARKERS.some(marker => value.includes(marker));
}

function hasSeedFlag(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const rec = item as Record<string, unknown>;
  return rec.isDefault === true || rec.isSeeded === true || rec.isSample === true || rec.isDemo === true;
}

function isSeededTask(task: unknown): boolean {
  if (!task || typeof task !== 'object') return false;
  const rec = task as Record<string, unknown>;
  if (hasSeedFlag(rec)) return true;
  const id = normText(rec.id);
  const title = normText(rec.title);
  if (KNOWN_SEED_TASK_IDS.has(id)) return true;
  if (KNOWN_SEED_TASK_TITLES.has(title)) return true;
  if (hasSampleDateMarker(title) || hasSampleDateMarker(rec.scheduledDate) || hasSampleDateMarker(rec.doneKey)) {
    return true;
  }
  return false;
}

function isSeededWird(wird: unknown): boolean {
  if (!wird || typeof wird !== 'object') return false;
  const rec = wird as Record<string, unknown>;
  if (hasSeedFlag(rec)) return true;
  const id = normText(rec.id);
  const title = normText(rec.title);
  if (KNOWN_SEED_WIRD_IDS.has(id)) return true;
  if (KNOWN_SEED_WIRD_TITLES.has(title)) return true;
  if (hasSampleDateMarker(title)) return true;
  return false;
}

function isSeededDayActivity(activity: unknown): boolean {
  if (!activity || typeof activity !== 'object') return false;
  const rec = activity as Record<string, unknown>;
  if (hasSeedFlag(rec)) return true;
  const id = normText(rec.id);
  const title = normText(rec.title);
  if (id.endsWith('-default') || KNOWN_SEED_DAY_PLAN_IDS.has(id)) return true;
  if (KNOWN_SEED_DAY_PLAN_TITLES.has(title) && (id.includes('default') || id.startsWith('before-') || id.startsWith('after-') || id.startsWith('time-'))) {
    return true;
  }
  if (hasSampleDateMarker(title)) return true;
  return false;
}

function isSeededGenericRecord(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const rec = item as Record<string, unknown>;
  if (hasSeedFlag(rec)) return true;
  for (const field of ['title', 'text', 'note', 'date', 'createdAt', 'startDate', 'name']) {
    if (hasSampleDateMarker(rec[field])) return true;
  }
  return false;
}

function cleanAppStatePayload(raw: string): {changed: boolean; nextRaw: string; removed: number} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {changed: false, nextRaw: raw, removed: 0};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {changed: false, nextRaw: raw, removed: 0};
  }

  const state = {...(parsed as Record<string, unknown>)};
  let removed = 0;
  const removedIds = new Set<string>();
  const removedTitles = new Set<string>();

  // 1. Tasks (daily / weekly / monthly — including previously checked-off seeded tasks)
  if (Array.isArray(state.tasks)) {
    const kept: unknown[] = [];
    for (const t of state.tasks) {
      if (isSeededTask(t)) {
        removed += 1;
        const rec = t as Record<string, unknown>;
        const id = normText(rec.id);
        const title = normText(rec.title);
        if (id) removedIds.add(id);
        if (title) removedTitles.add(title);
      } else {
        kept.push(t);
      }
    }
    if (kept.length !== state.tasks.length) {
      state.tasks = kept;
    }
  }

  // 2. Wirds (including incremented seeded wirds)
  if (Array.isArray(state.wirds)) {
    const kept: unknown[] = [];
    for (const w of state.wirds) {
      if (isSeededWird(w)) {
        removed += 1;
        const rec = w as Record<string, unknown>;
        const id = normText(rec.id);
        const title = normText(rec.title);
        if (id) {
          removedIds.add(id);
          removedIds.add(`wird-task-${id}`);
          removedIds.add(`wird:${id}`);
        }
        if (title) removedTitles.add(title);
      } else {
        kept.push(w);
      }
    }
    if (kept.length !== state.wirds.length) {
      state.wirds = kept;
    }
  }

  // 3. DayPlan default activities & their completion entries.
  // الخطة صارت لكل يوم على حدة (dayPlans)؛ ننظّف كل خطة، ونُبقي دعم الحقل القديم dayPlan.
  const cleanPlanRecord = (source: Record<string, unknown>) => {
    const dp = {...source};
    let dpChanged = false;
    if (dp.activities && typeof dp.activities === 'object' && !Array.isArray(dp.activities)) {
      const nextActivities: Record<string, unknown[]> = {};
      for (const [slotId, items] of Object.entries(dp.activities as Record<string, unknown>)) {
        if (!Array.isArray(items)) continue;
        const kept: unknown[] = [];
        for (const item of items) {
          if (isSeededDayActivity(item)) {
            removed += 1;
            dpChanged = true;
            const rec = item as Record<string, unknown>;
            const id = normText(rec.id);
            const title = normText(rec.title);
            if (id) {
              removedIds.add(id);
              removedIds.add(`dayplan:${id}`);
              removedIds.add(`plan:${slotId}:${id}`);
            }
            if (title) removedTitles.add(title);
          } else {
            kept.push(item);
          }
        }
        nextActivities[slotId] = kept;
      }
      if (dpChanged) {
        dp.activities = nextActivities;
      }
    }

    if (dp.completed && typeof dp.completed === 'object' && !Array.isArray(dp.completed)) {
      const nextCompleted: Record<string, unknown> = {};
      let compChanged = false;
      for (const [key, val] of Object.entries(dp.completed as Record<string, unknown>)) {
        const isSeedKey =
          removedIds.has(key) ||
          key.endsWith('-default') ||
          KNOWN_SEED_DAY_PLAN_IDS.has(key) ||
          hasSampleDateMarker(val);
        if (isSeedKey) {
          compChanged = true;
          removed += 1;
        } else {
          nextCompleted[key] = val;
        }
      }
      if (compChanged) {
        dp.completed = nextCompleted;
        dpChanged = true;
      }
    }

    return {plan: dp, changed: dpChanged};
  };

  if (state.dayPlan && typeof state.dayPlan === 'object' && !Array.isArray(state.dayPlan)) {
    const cleaned = cleanPlanRecord(state.dayPlan as Record<string, unknown>);
    if (cleaned.changed) state.dayPlan = cleaned.plan;
  }

  if (state.dayPlans && typeof state.dayPlans === 'object' && !Array.isArray(state.dayPlans)) {
    const nextPlans: Record<string, unknown> = {};
    let plansChanged = false;
    for (const [dateKey, plan] of Object.entries(state.dayPlans as Record<string, unknown>)) {
      if (!plan || typeof plan !== 'object' || Array.isArray(plan)) {
        nextPlans[dateKey] = plan;
        continue;
      }
      const cleaned = cleanPlanRecord(plan as Record<string, unknown>);
      nextPlans[dateKey] = cleaned.plan;
      if (cleaned.changed) plansChanged = true;
    }
    if (plansChanged) state.dayPlans = nextPlans;
  }

  // 4. Task schedules linked to removed/seeded tasks or default day-plan activities
  if (state.taskSchedules && typeof state.taskSchedules === 'object' && !Array.isArray(state.taskSchedules)) {
    const nextSchedules: Record<string, unknown> = {};
    let schedChanged = false;
    for (const [key, entry] of Object.entries(state.taskSchedules as Record<string, unknown>)) {
      const rec = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : null;
      const title = normText(rec?.title);
      const isSeedSched =
        removedIds.has(key) ||
        KNOWN_SEED_TASK_IDS.has(key) ||
        key.endsWith('-default') ||
        key === 'dayplan:before-fajr-30-witr' ||
        key === 'dayplan:before-fajr-30-istighfar' ||
        (rec && hasSeedFlag(rec)) ||
        KNOWN_SEED_TASK_TITLES.has(title) ||
        hasSampleDateMarker(title) ||
        hasSampleDateMarker(rec?.confirmedDate) ||
        hasSampleDateMarker(rec?.initialDate);
      if (isSeedSched) {
        schedChanged = true;
        removed += 1;
      } else {
        nextSchedules[key] = entry;
      }
    }
    if (schedChanged) {
      state.taskSchedules = nextSchedules;
    }
  }

  // 5. Goals & reflections with explicit seed/demo markers or sample dates
  if (Array.isArray(state.goals)) {
    const kept = state.goals.filter(g => {
      if (isSeededGenericRecord(g)) {
        removed += 1;
        return false;
      }
      return true;
    });
    if (kept.length !== state.goals.length) {
      state.goals = kept;
    }
  }

  if (Array.isArray(state.reflections)) {
    const kept = state.reflections.filter(r => {
      if (isSeededGenericRecord(r)) {
        removed += 1;
        return false;
      }
      return true;
    });
    if (kept.length !== state.reflections.length) {
      state.reflections = kept;
    }
  }

  // 6. DayRecords: strip seeded task/activity items so counts & progress recompute cleanly
  if (state.dayRecords && typeof state.dayRecords === 'object' && !Array.isArray(state.dayRecords)) {
    const nextRecords: Record<string, unknown> = {};
    let recordsChanged = false;
    for (const [dateKey, record] of Object.entries(state.dayRecords as Record<string, unknown>)) {
      if (hasSampleDateMarker(dateKey)) {
        recordsChanged = true;
        removed += 1;
        continue;
      }
      if (!record || typeof record !== 'object' || Array.isArray(record)) {
        nextRecords[dateKey] = record;
        continue;
      }
      const rec = {...(record as Record<string, unknown>)};
      if (Array.isArray(rec.items)) {
        const keptItems = rec.items.filter(item => {
          if (!item || typeof item !== 'object') return true;
          const itemRec = item as Record<string, unknown>;
          const id = normText(itemRec.id);
          const title = normText(itemRec.title);
          const bareId = id.includes(':') ? id.slice(id.lastIndexOf(':') + 1) : id;
          const isSeedItem =
            hasSeedFlag(itemRec) ||
            removedIds.has(id) ||
            removedIds.has(bareId) ||
            KNOWN_SEED_TASK_IDS.has(bareId) ||
            KNOWN_SEED_DAY_PLAN_IDS.has(bareId) ||
            bareId.endsWith('-default') ||
            removedTitles.has(title) ||
            KNOWN_SEED_TASK_TITLES.has(title) ||
            hasSampleDateMarker(title);
          if (isSeedItem) {
            recordsChanged = true;
            removed += 1;
            return false;
          }
          return true;
        });
        rec.items = keptItems;
      }
      nextRecords[dateKey] = rec;
    }
    if (recordsChanged) {
      state.dayRecords = nextRecords;
    }
  }

  // 7. AchievementLog: strip entries belonging to removed seeded items
  if (Array.isArray(state.achievementLog)) {
    const kept = state.achievementLog.filter(entry => {
      if (!entry || typeof entry !== 'object') return true;
      const rec = entry as Record<string, unknown>;
      const id = normText(rec.id);
      const refId = normText(rec.refId || rec.sourceId);
      const label = normText(rec.label || rec.title);
      const bareRef = refId.includes(':') ? refId.slice(refId.lastIndexOf(':') + 1) : refId;
      const isSeedEntry =
        hasSeedFlag(rec) ||
        removedIds.has(id) ||
        removedIds.has(refId) ||
        removedIds.has(bareRef) ||
        KNOWN_SEED_TASK_IDS.has(refId) ||
        KNOWN_SEED_TASK_IDS.has(bareRef) ||
        KNOWN_SEED_WIRD_IDS.has(refId) ||
        KNOWN_SEED_WIRD_IDS.has(bareRef) ||
        KNOWN_SEED_DAY_PLAN_IDS.has(bareRef) ||
        bareRef.endsWith('-default') ||
        KNOWN_SEED_TASK_TITLES.has(label) ||
        KNOWN_SEED_WIRD_TITLES.has(label) ||
        removedTitles.has(label) ||
        hasSampleDateMarker(label) ||
        hasSampleDateMarker(rec.date);
      if (isSeedEntry) {
        removed += 1;
        return false;
      }
      return true;
    });
    if (kept.length !== state.achievementLog.length) {
      state.achievementLog = kept;
    }
  }

  if (removed === 0) {
    return {changed: false, nextRaw: raw, removed: 0};
  }
  return {changed: true, nextRaw: JSON.stringify(state), removed};
}

function cleanMuhasabahPayload(raw: string): {changed: boolean; nextRaw: string; removed: number} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {changed: false, nextRaw: raw, removed: 0};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {changed: false, nextRaw: raw, removed: 0};
  }
  const data = {...(parsed as Record<string, unknown>)};
  let removed = 0;

  if (Array.isArray(data.tracks)) {
    const kept = data.tracks.filter(t => {
      if (isSeededGenericRecord(t)) {
        removed += 1;
        return false;
      }
      return true;
    });
    if (kept.length !== data.tracks.length) data.tracks = kept;
  }

  if (Array.isArray(data.pledges)) {
    const kept = data.pledges.filter(p => {
      if (isSeededGenericRecord(p)) {
        removed += 1;
        return false;
      }
      return true;
    });
    if (kept.length !== data.pledges.length) data.pledges = kept;
  }

  if (data.checklists && typeof data.checklists === 'object' && !Array.isArray(data.checklists)) {
    const nextChecklists: Record<string, unknown> = {};
    let changed = false;
    for (const [dateKey, val] of Object.entries(data.checklists as Record<string, unknown>)) {
      if (hasSampleDateMarker(dateKey)) {
        changed = true;
        removed += 1;
      } else {
        nextChecklists[dateKey] = val;
      }
    }
    if (changed) data.checklists = nextChecklists;
  }

  if (removed === 0) return {changed: false, nextRaw: raw, removed: 0};
  return {changed: true, nextRaw: JSON.stringify(data), removed};
}

function cleanArrayPayload(raw: string): {changed: boolean; nextRaw: string; removed: number} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {changed: false, nextRaw: raw, removed: 0};
  }
  if (!Array.isArray(parsed)) return {changed: false, nextRaw: raw, removed: 0};
  let removed = 0;
  const kept = parsed.filter(item => {
    if (typeof item === 'string' && hasSampleDateMarker(item)) {
      removed += 1;
      return false;
    }
    if (isSeededGenericRecord(item) || isSeededTask(item)) {
      removed += 1;
      return false;
    }
    return true;
  });
  if (removed === 0) return {changed: false, nextRaw: raw, removed: 0};
  return {changed: true, nextRaw: JSON.stringify(kept), removed};
}

function collectStorageKeys(store: Storage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const k = store.key(i);
    if (k) keys.push(k);
  }
  return keys;
}

function clearAllSavedTracksPayload(raw: string): {changed: boolean; nextRaw: string; removed: number} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {changed: false, nextRaw: raw, removed: 0};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {changed: false, nextRaw: raw, removed: 0};
  }
  const data = {...(parsed as Record<string, unknown>)};
  if (!Array.isArray(data.tracks) || data.tracks.length === 0) {
    return {changed: false, nextRaw: raw, removed: 0};
  }
  const removed = data.tracks.length;
  data.tracks = [];
  return {changed: true, nextRaw: JSON.stringify(data), removed};
}

/**
 * One-time clean-slate reset of legacy user planning/task/track/schedule data
 * for THIS release only (guarded by CLEAN_SLATE_V3_FLAG_KEY).
 * Strictly preserves prayerLocation, prayers, coachSettings, quran settings,
 * and dayPlan workStart/sleep preferences.
 */
function cleanSlateAppStatePayload(raw: string): {changed: boolean; nextRaw: string; removed: number} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {changed: false, nextRaw: raw, removed: 0};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {changed: false, nextRaw: raw, removed: 0};
  }

  const state = {...(parsed as Record<string, unknown>)};
  let removed = 0;

  for (const arrayField of ['tasks', 'wirds', 'goals', 'reflections', 'achievementLog'] as const) {
    if (Array.isArray(state[arrayField]) && (state[arrayField] as unknown[]).length > 0) {
      removed += (state[arrayField] as unknown[]).length;
      state[arrayField] = [];
    }
  }

  for (const mapField of ['taskSchedules', 'dayRecords', 'dayPlans'] as const) {
    const map = state[mapField];
    if (map && typeof map === 'object' && !Array.isArray(map)) {
      const count = Object.keys(map as Record<string, unknown>).length;
      if (count > 0) {
        removed += count;
        state[mapField] = {};
      }
    }
  }

  if (state.dayPlan && typeof state.dayPlan === 'object' && !Array.isArray(state.dayPlan)) {
    const dp = {...(state.dayPlan as Record<string, unknown>)};
    let dpChanged = false;
    if (dp.activities && typeof dp.activities === 'object' && !Array.isArray(dp.activities)) {
      const nextActivities: Record<string, unknown[]> = {};
      for (const [slotId, items] of Object.entries(dp.activities as Record<string, unknown>)) {
        if (Array.isArray(items) && items.length > 0) {
          removed += items.length;
          dpChanged = true;
        }
        nextActivities[slotId] = [];
      }
      if (dpChanged) dp.activities = nextActivities;
    }
    if (dp.completed && typeof dp.completed === 'object' && !Array.isArray(dp.completed)) {
      const compCount = Object.keys(dp.completed as Record<string, unknown>).length;
      if (compCount > 0) {
        removed += compCount;
        dp.completed = {};
        dpChanged = true;
      }
    }
    if (dpChanged) {
      dp.defaultsVersion = 1;
      state.dayPlan = dp;
    }
  }

  if (removed === 0) return {changed: false, nextRaw: raw, removed: 0};
  return {changed: true, nextRaw: JSON.stringify(state), removed};
}

function cleanSlateMuhasabahPayload(raw: string): {changed: boolean; nextRaw: string; removed: number} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {changed: false, nextRaw: raw, removed: 0};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {changed: false, nextRaw: raw, removed: 0};
  }
  const data = {...(parsed as Record<string, unknown>)};
  let removed = 0;

  for (const arrayField of ['tracks', 'pledges'] as const) {
    if (Array.isArray(data[arrayField]) && (data[arrayField] as unknown[]).length > 0) {
      removed += (data[arrayField] as unknown[]).length;
      data[arrayField] = [];
    }
  }
  for (const mapField of ['checklists', 'moodByDate', 'moodByTextHash'] as const) {
    const map = data[mapField];
    if (map && typeof map === 'object' && !Array.isArray(map)) {
      const count = Object.keys(map as Record<string, unknown>).length;
      if (count > 0) {
        removed += count;
        data[mapField] = {};
      }
    }
  }

  if (removed === 0) return {changed: false, nextRaw: raw, removed: 0};
  return {changed: true, nextRaw: JSON.stringify(data), removed};
}

/**
 * Executes one-time cleanup migrations synchronously on app startup.
 * Must be called BEFORE rendering the UI or initializing stores.
 */
export function runSeedCleanupMigration(storage?: Storage): SeedCleanupResult {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) {
    return {ran: false, cleanedKeys: [], removedCount: 0};
  }

  let v1Done = false;
  let v2TracksDone = false;
  let v3CleanSlateDone = false;
  try {
    v1Done = store.getItem(SEED_CLEANUP_FLAG_KEY) === 'true';
    v2TracksDone = store.getItem(TRACKS_RESET_V2_FLAG_KEY) === 'true';
    v3CleanSlateDone = store.getItem(CLEAN_SLATE_V3_FLAG_KEY) === 'true';
  } catch {
    return {ran: false, cleanedKeys: [], removedCount: 0};
  }

  if (v1Done && v2TracksDone && v3CleanSlateDone) {
    return {ran: false, cleanedKeys: [], removedCount: 0};
  }

  const cleanedKeys: string[] = [];
  const markCleaned = (key: string) => {
    if (!cleanedKeys.includes(key)) cleanedKeys.push(key);
  };
  let removedCount = 0;
  const muhasabahKey = 'rabbaniyyun_muhasabah_v1';

  try {
    // One-time v3 clean-slate migration for THIS release ONLY:
    // wipes all old/buggy tasks, scheduled tasks, day plans, tracks, and local
    // scheduled reminders so upgrading users start completely fresh, while
    // preserving all user settings & Islamic reference data. Sets the flag
    // immediately so future launches and future versions NEVER repeat this reset.
    if (!v3CleanSlateDone) {
      const allKeys = collectStorageKeys(store);
      const appStateKeys = allKeys.filter(
        k => k === 'rabbani-v1' || k === 'al-rabbani-general-v2' || k.startsWith('rabbani-v1-user-'),
      );

      for (const key of appStateKeys) {
        const raw = store.getItem(key);
        if (!raw) continue;
        const result = cleanSlateAppStatePayload(raw);
        if (result.changed) {
          store.setItem(key, result.nextRaw);
          markCleaned(key);
          removedCount += result.removed;
        }
      }

      const muhasabahRaw = store.getItem(muhasabahKey);
      if (muhasabahRaw) {
        const result = cleanSlateMuhasabahPayload(muhasabahRaw);
        if (result.changed) {
          store.setItem(muhasabahKey, result.nextRaw);
          markCleaned(muhasabahKey);
          removedCount += result.removed;
        }
      }

      for (const arrayKey of [
        'rabbani-notif-reminders-v1',
        'rabbani-tazkiyah-focus-days-v1',
        'rabbani-local-notifications-v1',
      ]) {
        const raw = store.getItem(arrayKey);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            store.setItem(arrayKey, '[]');
            markCleaned(arrayKey);
            removedCount += parsed.length;
          }
        } catch {
          store.setItem(arrayKey, '[]');
          markCleaned(arrayKey);
        }
      }

      const firedRaw = store.getItem('rabbani-notif-fired-v1');
      if (firedRaw && firedRaw !== '{}') {
        store.setItem('rabbani-notif-fired-v1', '{}');
        markCleaned('rabbani-notif-fired-v1');
      }

      store.setItem(SEED_CLEANUP_FLAG_KEY, 'true');
      store.setItem(TRACKS_RESET_V2_FLAG_KEY, 'true');
      store.setItem(CLEAN_SLATE_V3_FLAG_KEY, 'true');
      return {ran: true, cleanedKeys, removedCount};
    }

    if (!v1Done) {
      const allKeys = collectStorageKeys(store);

      // Main app state keys (default, legacy, and per-user profiles)
      const appStateKeys = allKeys.filter(
        k => k === 'rabbani-v1' || k === 'al-rabbani-general-v2' || k.startsWith('rabbani-v1-user-'),
      );

      for (const key of appStateKeys) {
        const raw = store.getItem(key);
        if (!raw) continue;
        const result = cleanAppStatePayload(raw);
        if (result.changed) {
          store.setItem(key, result.nextRaw);
          markCleaned(key);
          removedCount += result.removed;
        }
      }

      // Muhasabah (Self-accountability) storage
      const muhasabahRaw = store.getItem(muhasabahKey);
      if (muhasabahRaw) {
        const result = cleanMuhasabahPayload(muhasabahRaw);
        if (result.changed) {
          store.setItem(muhasabahKey, result.nextRaw);
          markCleaned(muhasabahKey);
          removedCount += result.removed;
        }
      }

      // Local reminders & Tazkiyah focus logs (strip any sample/demo entries only)
      for (const arrayKey of ['rabbani-notif-reminders-v1', 'rabbani-tazkiyah-focus-days-v1']) {
        const raw = store.getItem(arrayKey);
        if (!raw) continue;
        const result = cleanArrayPayload(raw);
        if (result.changed) {
          store.setItem(arrayKey, result.nextRaw);
          markCleaned(arrayKey);
          removedCount += result.removed;
        }
      }

      store.setItem(SEED_CLEANUP_FLAG_KEY, 'true');
    }

    // One-time v2 tracks reset: clears previously stored tracks on upgrade so
    // the user starts Growth Tracks from scratch and writes whatever they want.
    if (!v2TracksDone) {
      const muhasabahRaw = store.getItem(muhasabahKey);
      if (muhasabahRaw) {
        const result = clearAllSavedTracksPayload(muhasabahRaw);
        if (result.changed) {
          store.setItem(muhasabahKey, result.nextRaw);
          markCleaned(muhasabahKey);
          removedCount += result.removed;
        }
      }
      store.setItem(TRACKS_RESET_V2_FLAG_KEY, 'true');
    }

    return {ran: true, cleanedKeys, removedCount};
  } catch {
    return {ran: false, cleanedKeys, removedCount};
  }
}
