import {dayKey} from '../achievement/dates';
import type {AzkarCategory} from './types';

export type AzkarLang = 'ar' | 'en' | 'tr';
export type AzkarFontSize = 'md' | 'lg' | 'xl';

export type EssentialAzkarDef = {
  id: number;
  shortAr: string;
  shortEn: string;
  fullAr: string;
  fullEn: string;
  itemCount: number;
  icon: 'sun' | 'prayer' | 'moon' | 'sunrise';
  featured?: boolean;
};

export type SecondaryAzkarDef = {
  id: number;
  labelAr: string;
  labelEn: string;
  itemCount: number;
};

export const ESSENTIAL_AZKAR: EssentialAzkarDef[] = [
  {
    id: 27,
    shortAr: 'الصباح والمساء',
    shortEn: 'Morning & Evening',
    fullAr: 'أذكار الصباح والمساء',
    fullEn: 'Morning & Evening Adhkar',
    itemCount: 24,
    icon: 'sun',
    featured: true,
  },
  {
    id: 25,
    shortAr: 'بعد الصلاة',
    shortEn: 'After Prayer',
    fullAr: 'الأذكار بعد السلام من الصلاة',
    fullEn: 'Adhkar After Prayer',
    itemCount: 8,
    icon: 'prayer',
  },
  {
    id: 28,
    shortAr: 'أذكار النوم',
    shortEn: 'Before Sleep',
    fullAr: 'أذكار النوم',
    fullEn: 'Before Sleep Adhkar',
    itemCount: 13,
    icon: 'moon',
  },
  {
    id: 1,
    shortAr: 'الاستيقاظ',
    shortEn: 'Waking Up',
    fullAr: 'أذكار الاستيقاظ من النوم',
    fullEn: 'Waking Up Adhkar',
    itemCount: 4,
    icon: 'sunrise',
  },
];

export const SECONDARY_AZKAR: SecondaryAzkarDef[] = [
  {id: 15, labelAr: 'أذكار الأذان', labelEn: 'Adhan', itemCount: 5},
  {id: 34, labelAr: 'الهم والحزن', labelEn: 'Worry & Grief', itemCount: 2},
  {id: 35, labelAr: 'دعاء الكرب', labelEn: 'Distress', itemCount: 4},
  {id: 26, labelAr: 'الاستخارة', labelEn: 'Istikharah', itemCount: 1},
];

export const DAILY_COUNTS_KEY = 'azkar-daily-v2';
export const FAVORITES_KEY = 'azkar-favorites-v1';
export const FONT_SIZE_KEY = 'azkar-font-v1';
export const TARGET_CATEGORY_SESSION_KEY = 'rb_azkar_target_cat';
export const AZKAR_CHANGED_EVENT = 'rb:azkar-changed';

export type AzkarDailyState = {
  date: string;
  /** Key format: `${catId}:${itemId}` -> current repetition count for today */
  counts: Record<string, number>;
  /** Key format: `${catId}:${itemId}` -> required target count (for fast summary without fetching JSON) */
  targets: Record<string, number>;
  /** Tracked completed item IDs per category for instant Home badge accuracy */
  completedByCat: Record<string, number[]>;
};

export function makeAzkarItemKey(catId: number, itemId: number): string {
  return `${catId}:${itemId}`;
}

export function createEmptyDailyState(todayKey: string): AzkarDailyState {
  return {
    date: todayKey,
    counts: {},
    targets: {},
    completedByCat: {},
  };
}

export function loadDailyAzkarState(todayKey: string = dayKey(new Date())): AzkarDailyState {
  try {
    const raw = window.localStorage.getItem(DAILY_COUNTS_KEY);
    if (!raw) return createEmptyDailyState(todayKey);
    const parsed = JSON.parse(raw) as Partial<AzkarDailyState>;
    if (!parsed || parsed.date !== todayKey) {
      // Auto-reset on a new day so daily adhkar start fresh!
      return createEmptyDailyState(todayKey);
    }
    return {
      date: todayKey,
      counts: parsed.counts && typeof parsed.counts === 'object' ? parsed.counts : {},
      targets: parsed.targets && typeof parsed.targets === 'object' ? parsed.targets : {},
      completedByCat:
        parsed.completedByCat && typeof parsed.completedByCat === 'object'
          ? parsed.completedByCat
          : {},
    };
  } catch {
    return createEmptyDailyState(todayKey);
  }
}

export function saveDailyAzkarState(state: AzkarDailyState): void {
  try {
    window.localStorage.setItem(DAILY_COUNTS_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(AZKAR_CHANGED_EVENT, {detail: state}));
  } catch {
    /* ignore quota errors */
  }
}

export function subscribeDailyAzkarState(
  todayKey: string,
  listener: (next: AzkarDailyState) => void,
): () => void {
  const onCustom = (event: Event) => {
    const detail = (event as CustomEvent<AzkarDailyState>).detail;
    if (detail && detail.date === todayKey) {
      listener(detail);
    } else {
      listener(loadDailyAzkarState(todayKey));
    }
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === DAILY_COUNTS_KEY) {
      listener(loadDailyAzkarState(todayKey));
    }
  };
  window.addEventListener(AZKAR_CHANGED_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(AZKAR_CHANGED_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function updateAzkarItemCount(
  state: AzkarDailyState,
  catId: number,
  itemId: number,
  targetCount: number,
  nextCount: number,
): AzkarDailyState {
  const safeTarget = Math.max(1, targetCount);
  const clamped = Math.max(0, Math.min(safeTarget, nextCount));
  const key = makeAzkarItemKey(catId, itemId);
  const catKey = String(catId);
  const prevDoneIds = state.completedByCat[catKey] ?? [];
  const isComplete = clamped >= safeTarget;

  let nextDoneIds: number[];
  if (isComplete) {
    nextDoneIds = prevDoneIds.includes(itemId) ? prevDoneIds : [...prevDoneIds, itemId];
  } else {
    nextDoneIds = prevDoneIds.filter(id => id !== itemId);
  }

  return {
    ...state,
    counts: {...state.counts, [key]: clamped},
    targets: {...state.targets, [key]: safeTarget},
    completedByCat: {...state.completedByCat, [catKey]: nextDoneIds},
  };
}

export function resetAzkarCategoryCounts(
  state: AzkarDailyState,
  cat: AzkarCategory,
): AzkarDailyState {
  const nextCounts = {...state.counts};
  for (const item of cat.array) {
    nextCounts[makeAzkarItemKey(cat.id, item.id)] = 0;
  }
  const nextCompletedByCat = {...state.completedByCat};
  nextCompletedByCat[String(cat.id)] = [];
  return {
    ...state,
    counts: nextCounts,
    completedByCat: nextCompletedByCat,
  };
}

export function computeCategoryProgress(
  state: AzkarDailyState,
  cat: AzkarCategory,
): {doneItems: number; totalItems: number; percent: number; isComplete: boolean} {
  const totalItems = cat.array.length;
  if (totalItems === 0) {
    return {doneItems: 0, totalItems: 0, percent: 0, isComplete: false};
  }
  let doneItems = 0;
  for (const item of cat.array) {
    const done = state.counts[makeAzkarItemKey(cat.id, item.id)] ?? 0;
    if (item.count > 0 && done >= item.count) {
      doneItems += 1;
    }
  }
  const percent = Math.round((doneItems / totalItems) * 100);
  return {
    doneItems,
    totalItems,
    percent,
    isComplete: doneItems >= totalItems,
  };
}

export function getEssentialCategoryProgress(
  state: AzkarDailyState,
  catId: number,
  totalItems: number,
): {doneItems: number; totalItems: number; percent: number; isComplete: boolean} {
  const doneIds = state.completedByCat[String(catId)] ?? [];
  const doneItems = Math.min(totalItems, doneIds.length);
  const percent = totalItems > 0 ? Math.round((doneItems / totalItems) * 100) : 0;
  return {
    doneItems,
    totalItems,
    percent,
    isComplete: totalItems > 0 && doneItems >= totalItems,
  };
}

export type AzkarTimeRecommendation = {
  categoryId: number;
  labelAr: string;
  labelEn: string;
  slot: 'morning' | 'midday' | 'evening' | 'night';
};

export function recommendedAzkarForHour(hour: number): AzkarTimeRecommendation {
  if (hour >= 4 && hour < 12) {
    return {
      categoryId: 27,
      labelAr: 'الآن وقت أذكار الصباح',
      labelEn: 'Morning Adhkar time',
      slot: 'morning',
    };
  }
  if (hour >= 15 && hour < 20) {
    return {
      categoryId: 27,
      labelAr: 'الآن وقت أذكار المساء',
      labelEn: 'Evening Adhkar time',
      slot: 'evening',
    };
  }
  if (hour >= 20 || hour < 4) {
    return {
      categoryId: 28,
      labelAr: 'وقت أذكار النوم',
      labelEn: 'Before Sleep Adhkar',
      slot: 'night',
    };
  }
  return {
    categoryId: 25,
    labelAr: 'أذكار بعد الصلاة والذكر المطلق',
    labelEn: 'After Prayer & Daily Remembrance',
    slot: 'midday',
  };
}

export function loadFavoriteAzkarIds(): number[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is number => typeof id === 'number' && Number.isFinite(id));
  } catch {
    return [];
  }
}

export function saveFavoriteAzkarIds(ids: number[]): void {
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    /* ignore */
  }
}

export function loadAzkarFontSize(): AzkarFontSize {
  try {
    const val = window.localStorage.getItem(FONT_SIZE_KEY);
    if (val === 'md' || val === 'lg' || val === 'xl') return val;
    return 'lg';
  } catch {
    return 'lg';
  }
}

export function saveAzkarFontSize(size: AzkarFontSize): void {
  try {
    window.localStorage.setItem(FONT_SIZE_KEY, size);
  } catch {
    /* ignore */
  }
}

export function requestOpenAzkarCategory(categoryId?: number): void {
  try {
    if (typeof categoryId === 'number') {
      window.sessionStorage.setItem(TARGET_CATEGORY_SESSION_KEY, String(categoryId));
    } else {
      window.sessionStorage.removeItem(TARGET_CATEGORY_SESSION_KEY);
    }
  } catch {
    /* ignore */
  }
}

export function consumeRequestedAzkarCategory(): number | null {
  try {
    const raw = window.sessionStorage.getItem(TARGET_CATEGORY_SESSION_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(TARGET_CATEGORY_SESSION_KEY);
    const id = Number(raw);
    return Number.isFinite(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * Formats an adhkar repetition count with accurate Arabic plural grammar:
 * 1 -> مرة واحدة, 2 -> مرتان, 3..10 -> N مرات, 11+ -> N مرة
 */
export function formatAzkarTimes(count: number, isEn: boolean): string {
  const safe = Math.max(1, Math.round(count));
  if (isEn) return safe === 1 ? 'Once' : `${safe} times`;
  if (safe === 1) return 'مرة واحدة';
  if (safe === 2) return 'مرتان';
  if (safe >= 3 && safe <= 10) return `${safe} مرات`;
  return `${safe} مرة`;
}
