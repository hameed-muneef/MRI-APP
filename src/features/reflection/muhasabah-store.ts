import {hijriDateWithOffset} from '../../hijri-offset';

export type HeartMoodId = 'serene' | 'grateful' | 'striving' | 'tired' | 'repentant';

export interface HeartMoodOption {
  id: HeartMoodId;
  label: string;
  hint: string;
}

export const HEART_MOODS: readonly HeartMoodOption[] = [
  {id: 'serene', label: 'مطمئن', hint: 'سكينة وحضور قلب'},
  {id: 'grateful', label: 'شاكر', hint: 'امتنان لنعم الله'},
  {id: 'striving', label: 'مجتهد', hint: 'سعي ومجاهدة صادقة'},
  {id: 'tired', label: 'متعب', hint: 'فتور أو إرهاق يحتاج رفقًا'},
  {id: 'repentant', label: 'مقصّر', hint: 'رجوع واستغفار وتجديد'},
] as const;

export const HEART_MOODS_EN: readonly HeartMoodOption[] = [
  {id: 'serene', label: 'Serene', hint: 'Tranquility and presence of heart'},
  {id: 'grateful', label: 'Grateful', hint: 'Gratitude for Allah’s blessings'},
  {id: 'striving', label: 'Striving', hint: 'Sincere effort and perseverance'},
  {id: 'tired', label: 'Weary', hint: 'Low energy needing gentleness'},
  {id: 'repentant', label: 'Repentant', hint: 'Returning to Allah with istighfar'},
] as const;

export function getHeartMoods(locale: 'ar' | 'en' = 'ar'): readonly HeartMoodOption[] {
  return locale === 'en' ? HEART_MOODS_EN : HEART_MOODS;
}

export interface MuhasabahPillar {
  id: string;
  label: string;
}

export const DAILY_PILLARS: readonly MuhasabahPillar[] = [
  {id: 'prayers', label: 'الصلوات في وقتها'},
  {id: 'quran', label: 'ورد القرآن'},
  {id: 'adhkar', label: 'أذكار الصباح والمساء'},
  {id: 'tongue', label: 'حفظ اللسان والغضب'},
  {id: 'witr', label: 'قيام الليل أو الوتر'},
  {id: 'charity', label: 'برّ أو صلة أو إحسان'},
] as const;

export const DAILY_PILLARS_EN: readonly MuhasabahPillar[] = [
  {id: 'prayers', label: 'Prayers on time'},
  {id: 'quran', label: 'Daily Quran Wird'},
  {id: 'adhkar', label: 'Morning & Evening Adhkar'},
  {id: 'tongue', label: 'Guarding tongue & anger'},
  {id: 'witr', label: 'Qiyam al-Layl or Witr'},
  {id: 'charity', label: 'Kindness, family ties & charity'},
] as const;

export function getDailyPillars(locale: 'ar' | 'en' = 'ar'): readonly MuhasabahPillar[] {
  return locale === 'en' ? DAILY_PILLARS_EN : DAILY_PILLARS;
}

export type TrackKind = 'qurbah' | 'takhliyah';
export type TrackDayMark = 'done' | 'repented';
export const TRACK_MIN_DURATION_DAYS = 1;
export const TRACK_MAX_DURATION_DAYS = 365;
export const TRACK_DEFAULT_DURATION_DAYS = 21;
export const TRACK_PRESET_DURATIONS = [7, 21, 40] as const;
/** المدة بالأيام: إما إحدى المدد الجاهزة (7/21/40) أو مدة مخصّصة يختارها المستخدم ضمن 1..365. */
export type TrackDuration = number;

export function isValidTrackDuration(value: unknown): value is TrackDuration {
  return typeof value === 'number'
    && Number.isInteger(value)
    && value >= TRACK_MIN_DURATION_DAYS
    && value <= TRACK_MAX_DURATION_DAYS;
}

export function normalizeTrackDuration(value: unknown): TrackDuration {
  return isValidTrackDuration(value) ? value : TRACK_DEFAULT_DURATION_DAYS;
}

export interface MuhasabahTrack {
  id: string;
  kind: TrackKind;
  title: string;
  targetDays: TrackDuration;
  startDate: string;
  intention?: string;
  fallbackPlan?: string;
  marks: Record<string, TrackDayMark>;
  archived?: boolean;
}

export const QURBAH_PRESETS: readonly string[] = [
  'صلاة الضحى يوميًا',
  'الوتر قبل النوم',
  'قراءة سورة الملك ليلًا',
  'الصدقة اليومية ولو يسيرة',
  'برّ الوالدين وصلة الرحم',
  'أذكار النوم بخشوع',
] as const;

export const QURBAH_PRESETS_EN: readonly string[] = [
  'Daily Duha prayer',
  'Witr prayer before sleep',
  'Recite Surah Al-Mulk nightly',
  'Daily Sadaqah, even a small amount',
  'Honor parents & uphold family ties',
  'Mindful bedtime Adhkar',
] as const;

export const TAKHLIYAH_PRESETS: readonly string[] = [
  'ترك الغيبة والنميمة',
  'ضبط الغضب وسرعة الانفعال',
  'غضّ البصر وحفظ الجوارح',
  'تخفيف تصفح الجوال المفرط',
  'ترك السهر المؤذي لصلاة الفجر',
  'ترك التسويف وإضاعة الوقت',
] as const;

export const TAKHLIYAH_PRESETS_EN: readonly string[] = [
  'Leave backbiting and gossip',
  'Control anger and quick reactions',
  'Lower the gaze and guard the senses',
  'Reduce excessive phone scrolling',
  'Stop staying up late before Fajr',
  'Overcome procrastination and wasted time',
] as const;

export function getQurbahPresets(locale: 'ar' | 'en' = 'ar'): readonly string[] {
  return locale === 'en' ? QURBAH_PRESETS_EN : QURBAH_PRESETS;
}

export function getTakhliyahPresets(locale: 'ar' | 'en' = 'ar'): readonly string[] {
  return locale === 'en' ? TAKHLIYAH_PRESETS_EN : TAKHLIYAH_PRESETS;
}

export interface DailyPledge {
  date: string;
  text: string;
  status: 'pending' | 'kept' | 'renewed';
}

export interface MuhasabahLocalData {
  checklists: Record<string, string[]>;
  moodByDate: Record<string, HeartMoodId>;
  moodByTextHash: Record<string, HeartMoodId>;
  pledges: DailyPledge[];
  tracks: MuhasabahTrack[];
  hideHistory: boolean;
  hidePrivateTracks: boolean;
}

export const MUHASABAH_STORAGE_KEY = 'rabbaniyyun_muhasabah_v1';
export const MUHASABAH_CHANGED_EVENT = 'rabbani:muhasabah-changed';
const STORAGE_KEY = MUHASABAH_STORAGE_KEY;

const EMPTY_DATA: MuhasabahLocalData = {
  checklists: {},
  moodByDate: {},
  moodByTextHash: {},
  pledges: [],
  tracks: [],
  hideHistory: false,
  hidePrivateTracks: false,
};

export function hashEntryKey(date: string, text: string): string {
  return `${date}::${text.trim().slice(0, 80)}`;
}

function sanitizeTracks(raw: unknown): MuhasabahTrack[] {
  if (!Array.isArray(raw)) return [];
  const out: MuhasabahTrack[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id !== 'string' || typeof rec.title !== 'string' || typeof rec.startDate !== 'string') continue;
    const kind: TrackKind = rec.kind === 'takhliyah' ? 'takhliyah' : 'qurbah';
    const targetDays = normalizeTrackDuration(rec.targetDays);
    const rawMarks = rec.marks && typeof rec.marks === 'object' ? (rec.marks as Record<string, unknown>) : {};
    const marks: Record<string, TrackDayMark> = {};
    for (const [k, v] of Object.entries(rawMarks)) {
      if (v === 'done' || v === 'repented') marks[k] = v;
    }
    out.push({
      id: rec.id,
      kind,
      title: rec.title,
      targetDays,
      startDate: rec.startDate,
      intention: typeof rec.intention === 'string' ? rec.intention : undefined,
      fallbackPlan: typeof rec.fallbackPlan === 'string' ? rec.fallbackPlan : undefined,
      marks,
      archived: Boolean(rec.archived),
    });
  }
  return out.slice(0, 40);
}

export function loadMuhasabahData(): MuhasabahLocalData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...EMPTY_DATA};
    const parsed = JSON.parse(raw) as Partial<MuhasabahLocalData> | null;
    if (!parsed || typeof parsed !== 'object') return {...EMPTY_DATA};
    return {
      checklists: parsed.checklists && typeof parsed.checklists === 'object' ? parsed.checklists : {},
      moodByDate: parsed.moodByDate && typeof parsed.moodByDate === 'object' ? parsed.moodByDate : {},
      moodByTextHash: parsed.moodByTextHash && typeof parsed.moodByTextHash === 'object' ? parsed.moodByTextHash : {},
      pledges: Array.isArray(parsed.pledges) ? parsed.pledges.slice(0, 60) : [],
      tracks: sanitizeTracks(parsed.tracks),
      hideHistory: Boolean(parsed.hideHistory),
      hidePrivateTracks: Boolean(parsed.hidePrivateTracks),
    };
  } catch {
    return {...EMPTY_DATA};
  }
}

export function saveMuhasabahData(data: MuhasabahLocalData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode errors gracefully.
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent<MuhasabahLocalData>(MUHASABAH_CHANGED_EVENT, {detail: data}));
    } catch {
      // Ignore environments without CustomEvent support.
    }
  }
}

export function subscribeMuhasabahData(listener: (data: MuhasabahLocalData) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onChanged = (event: Event) => {
    const detail = (event as CustomEvent<MuhasabahLocalData | undefined>).detail;
    listener(detail ?? loadMuhasabahData());
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) {
      listener(loadMuhasabahData());
    }
  };
  window.addEventListener(MUHASABAH_CHANGED_EVENT, onChanged);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(MUHASABAH_CHANGED_EVENT, onChanged);
    window.removeEventListener('storage', onStorage);
  };
}

export function getActiveTracksForDate(data: MuhasabahLocalData, dateKey: string): MuhasabahTrack[] {
  return data.tracks.filter(t => !t.archived && t.startDate <= dateKey);
}

export function getTrackDisplayTitle(
  track: Pick<MuhasabahTrack, 'kind' | 'title'>,
  hidePrivateTracks: boolean,
  locale?: 'ar' | 'en',
): string {
  if (hidePrivateTracks && track.kind === 'takhliyah') {
    const isEn = (locale ?? activeMuhasabahLocale()) === 'en';
    return isEn ? 'Private Takhliyah Track •••' : 'مسار تخلّي خاص •••';
  }
  return track.title;
}

export function markMuhasabahTrackDay(
  trackId: string,
  dateKey: string,
  mark: TrackDayMark | null,
): MuhasabahLocalData {
  const current = loadMuhasabahData();
  let found = false;
  const tracks = current.tracks.map(t => {
    if (t.id !== trackId) return t;
    found = true;
    const marks = {...t.marks};
    if (mark) marks[dateKey] = mark;
    else delete marks[dateKey];
    return {...t, marks};
  });
  if (!found) return current;
  const next: MuhasabahLocalData = {...current, tracks};
  saveMuhasabahData(next);
  return next;
}

export function toggleMuhasabahTrackDay(
  trackId: string,
  dateKey: string,
  mark: TrackDayMark,
): {data: MuhasabahLocalData; nextMark: TrackDayMark | null; track?: MuhasabahTrack} {
  const current = loadMuhasabahData();
  const existing = current.tracks.find(t => t.id === trackId);
  if (!existing) return {data: current, nextMark: null};
  const nextMark: TrackDayMark | null = existing.marks[dateKey] === mark ? null : mark;
  const data = markMuhasabahTrackDay(trackId, dateKey, nextMark);
  const updatedTrack = data.tracks.find(t => t.id === trackId);
  return {data, nextMark, track: updatedTrack};
}

export function shiftDateKey(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setDate(d.getDate() + deltaDays);
  return d.toLocaleDateString('en-CA');
}

export function diffDaysBetween(fromDateStr: string, toDateStr: string): number {
  const from = new Date(`${fromDateStr}T12:00:00`).getTime();
  const to = new Date(`${toDateStr}T12:00:00`).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.round((to - from) / 86400000);
}

function activeMuhasabahLocale(): 'ar' | 'en' {
  if (typeof document !== 'undefined') {
    const lang = document.documentElement?.lang;
    if (lang === 'en') return 'en';
    if (lang === 'ar') return 'ar';
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage?.getItem('rb.locale.v1') === 'en') return 'en';
  } catch { /* ignore */ }
  return 'ar';
}

export function formatReflectionDateAr(dateStr: string, locale?: 'ar' | 'en'): string {
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const loc = locale ?? activeMuhasabahLocale();
  try {
    const intlLocale = loc === 'en' ? 'en-US' : 'ar-EG-u-nu-latn';
    const weekday = new Intl.DateTimeFormat(intlLocale, {weekday: 'long'}).format(d);
    const hijri = hijriDateWithOffset(d, loc);
    const gregorian = new Intl.DateTimeFormat(intlLocale, {day: 'numeric', month: 'short'}).format(d);
    return hijri ? `${weekday} · ${hijri} (${gregorian})` : `${weekday} · ${gregorian}`;
  } catch {
    return dateStr;
  }
}

export function formatShortDayAr(dateStr: string, locale?: 'ar' | 'en'): string {
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const loc = locale ?? activeMuhasabahLocale();
  try {
    return new Intl.DateTimeFormat(loc === 'en' ? 'en-US' : 'ar-EG-u-nu-latn', {day: 'numeric', month: 'short'}).format(d);
  } catch {
    return dateStr;
  }
}

export interface DayCellMeta {
  key: string;
  label: string;
  dayNum: number;
  isToday: boolean;
}

export function buildLastNDays(todayKey: string, count: number, locale?: 'ar' | 'en'): DayCellMeta[] {
  const base = new Date(`${todayKey}T12:00:00`);
  if (Number.isNaN(base.getTime())) return [];
  const loc = locale ?? activeMuhasabahLocale();
  const days: DayCellMeta[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(base);
    d.setDate(base.getDate() - offset);
    const key = d.toLocaleDateString('en-CA');
    let label = '';
    try {
      label = new Intl.DateTimeFormat(loc === 'en' ? 'en-US' : 'ar-EG', {weekday: 'short'}).format(d);
    } catch {
      label = String(d.getDate());
    }
    days.push({key, label, dayNum: d.getDate(), isToday: offset === 0});
  }
  return days;
}

export function buildLastSevenDays(todayKey: string, locale?: 'ar' | 'en'): DayCellMeta[] {
  return buildLastNDays(todayKey, 7, locale);
}

export function buildTrackDayRange(startDate: string, targetDays: number): string[] {
  const days: string[] = [];
  for (let i = 0; i < targetDays; i += 1) {
    days.push(shiftDateKey(startDate, i));
  }
  return days;
}

export function computeTrackStats(track: MuhasabahTrack, todayKey: string) {
  const dayRange = buildTrackDayRange(track.startDate, track.targetDays);
  let doneCount = 0;
  let repentedCount = 0;
  let longestStreak = 0;
  let runningStreak = 0;

  for (const key of dayRange) {
    const mark = track.marks[key];
    if (mark === 'done') {
      doneCount += 1;
      runningStreak += 1;
      if (runningStreak > longestStreak) longestStreak = runningStreak;
    } else {
      if (mark === 'repented') repentedCount += 1;
      runningStreak = 0;
    }
  }

  const loggedDays = doneCount + repentedCount;
  const elapsedRaw = diffDaysBetween(track.startDate, todayKey) + 1;
  const elapsedDay = Math.max(1, Math.min(track.targetDays, elapsedRaw));
  const percent = Math.min(100, Math.round((doneCount / track.targetDays) * 100));
  const elapsedCommitmentRate = Math.min(100, Math.round((doneCount / elapsedDay) * 100));
  const remainingDays = Math.max(0, track.targetDays - doneCount);

  // Consecutive 'done' streak ending today or yesterday
  let currentStreak = 0;
  let cursor = todayKey;
  if (track.marks[cursor] !== 'done') {
    cursor = shiftDateKey(todayKey, -1);
  }
  while (track.marks[cursor] === 'done') {
    currentStreak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  if (currentStreak > longestStreak) longestStreak = currentStreak;

  return {
    dayRange,
    doneCount,
    repentedCount,
    loggedDays,
    elapsedDay,
    remainingDays,
    percent,
    elapsedCommitmentRate,
    currentStreak,
    longestStreak,
    isCompleted: doneCount >= track.targetDays,
  };
}

export function computeDayIntensity(
  dateKey: string,
  data: MuhasabahLocalData,
  reflectionDates: Set<string>,
): 0 | 1 | 2 | 3 {
  const pillarCount = (data.checklists[dateKey] ?? []).length;
  const hasReflection = reflectionDates.has(dateKey);
  const hasMood = Boolean(data.moodByDate[dateKey]);
  const hasTrackDone = data.tracks.some(t => !t.archived && t.marks[dateKey] === 'done');

  let score = 0;
  if (pillarCount >= 1) score += 1;
  if (pillarCount >= 4) score += 1;
  if (hasReflection) score += 1;
  if (hasTrackDone) score += 1;
  if (hasMood && score === 0) score += 1;

  if (score === 0) return 0;
  if (score === 1) return 1;
  if (score === 2) return 2;
  return 3;
}

export function computePeriodInsights(
  data: MuhasabahLocalData,
  reflectionDates: Set<string>,
  todayKey: string,
  days: 7 | 30,
  locale?: 'ar' | 'en',
) {
  const loc = locale ?? activeMuhasabahLocale();
  const pillars = getDailyPillars(loc);
  const moods = getHeartMoods(loc);
  const windowDays = buildLastNDays(todayKey, days, loc);
  const pillarCounts: Record<string, number> = {};
  for (const p of pillars) pillarCounts[p.id] = 0;

  const moodCounts: Partial<Record<HeartMoodId, number>> = {};
  let activeDays = 0;
  let totalPillarsChecked = 0;
  let trackDoneTotal = 0;
  let trackRepentedTotal = 0;

  for (const day of windowDays) {
    const list = data.checklists[day.key] ?? [];
    for (const id of list) {
      if (id in pillarCounts) pillarCounts[id] += 1;
    }
    totalPillarsChecked += list.length;

    const mood = data.moodByDate[day.key];
    if (mood) moodCounts[mood] = (moodCounts[mood] ?? 0) + 1;

    let anyTrack = false;
    for (const t of data.tracks) {
      const m = t.marks[day.key];
      if (m === 'done') { trackDoneTotal += 1; anyTrack = true; }
      else if (m === 'repented') { trackRepentedTotal += 1; anyTrack = true; }
    }

    if (list.length > 0 || reflectionDates.has(day.key) || anyTrack || Boolean(mood)) {
      activeDays += 1;
    }
  }

  const rankedPillars = pillars.map(p => ({...p, count: pillarCounts[p.id] ?? 0}))
    .sort((a, b) => b.count - a.count);

  const strongest = rankedPillars.filter(p => p.count > 0).slice(0, 2);
  const needsCare = totalPillarsChecked > 0 ? rankedPillars[rankedPillars.length - 1] : null;

  let topMood: {option: HeartMoodOption; count: number} | null = null;
  for (const option of moods) {
    const count = moodCounts[option.id] ?? 0;
    if (count > (topMood?.count ?? 0)) topMood = {option, count};
  }

  return {
    windowDays,
    activeDays,
    totalPillarsChecked,
    rankedPillars,
    strongest,
    needsCare,
    topMood,
    trackDoneTotal,
    trackRepentedTotal,
  };
}

export function formatStructuredReflection(
  parts: {
    gratitude: string;
    istighfar: string;
    pledge: string;
    moodLabel?: string;
  },
  locale?: 'ar' | 'en',
): string {
  const isEn = (locale ?? activeMuhasabahLocale()) === 'en';
  const lines: string[] = [];
  if (parts.moodLabel) lines.push(isEn ? `Heart state: ${parts.moodLabel}` : `حالة القلب: ${parts.moodLabel}`);
  if (parts.gratitude.trim()) lines.push(isEn ? `Blessing I thank Allah for: ${parts.gratitude.trim()}` : `نعمة أحمد الله عليها: ${parts.gratitude.trim()}`);
  if (parts.istighfar.trim()) lines.push(isEn ? `Shortcoming I seek forgiveness for: ${parts.istighfar.trim()}` : `تقصير أستغفر الله منه: ${parts.istighfar.trim()}`);
  if (parts.pledge.trim()) lines.push(isEn ? `Tomorrow’s pledge: ${parts.pledge.trim()}` : `عهد الغد: ${parts.pledge.trim()}`);
  return lines.join('\n');
}
