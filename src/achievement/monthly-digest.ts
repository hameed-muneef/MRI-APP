import type {State} from '../app-state';
import type {MasteryStateRoot} from '../quran-mastery/types';
import {
  type HeartMoodOption,
  type MuhasabahLocalData,
  computeTrackStats,
  getHeartMoods,
  getTrackDisplayTitle,
} from '../features/reflection/muhasabah-store';
import {clampHijriOffset, hijriDate, hijriParts} from '../hijri';
import {addDaysKey, dayKey, daysBetweenInclusive, inRange} from './dates';
import type {AchievementEntry} from './log';
import {mushafReadingSummary, readingIn} from './selectors';

export type DateRange = {start: string; end: string};
export type DigestMode = 'monthly' | 'ramadan';
export type DigestActionTarget = 'mushaf' | 'wird' | 'reflect' | 'tasks' | 'day';

export interface DigestMonthOption {
  key: string; // YYYY-MM
  year: number;
  month: number; // 1..12
  label: string;
  range: DateRange;
  isCurrent: boolean;
}

export interface RamadanTenSummary {
  id: 'first' | 'middle' | 'last';
  label: string;
  sublabel: string;
  activeDays: number;
  totalDays: number;
  quranPages: number;
  prayersLogged: number;
  wirdsCompleted: number;
}

export interface DigestTrackHighlight {
  id: string;
  kind: 'qurbah' | 'takhliyah';
  displayTitle: string;
  masked: boolean;
  doneInPeriod: number;
  repentedInPeriod: number;
  totalDone: number;
  targetDays: number;
  percent: number;
}

export interface DigestRecommendation {
  title: string;
  body: string;
  ctaLabel: string;
  target: DigestActionTarget;
}

export interface AchievementDigest {
  mode: DigestMode;
  locale: 'ar' | 'en';
  periodKey: string;
  title: string;
  subtitle: string;
  hijriSubtitle?: string;
  range: DateRange;
  elapsedDays: number;
  totalDaysInPeriod: number;
  activeDays: number;
  bestStreakDays: number;
  hasAnyActivity: boolean;
  // Comparison with previous month (monthly mode only)
  prevActiveDays: number | null;
  deltaActiveDays: number | null;
  // Core domain metrics
  quranPages: number;
  quranAyahs: number;
  wirdsCompleted: number;
  adhkarCompleted: number;
  prayersLogged: number;
  prayersFullDays: number;
  tasksCompleted: number;
  reflectionsCount: number;
  // Muhasabah tracks & heart mirror
  tracksDoneMarks: number;
  tracksRepentedMarks: number;
  topTracks: DigestTrackHighlight[];
  topHeartMood: {option: HeartMoodOption; count: number} | null;
  // Ramadan-specific 3-tens breakdown
  ramadanTens: RamadanTenSummary[] | null;
  isRamadanActiveNow: boolean;
  // Narrative & next step
  strongestArea: {id: string; label: string; score: number} | null;
  headline: string;
  recommendation: DigestRecommendation;
}

function toDayKeySafe(raw: string | undefined): string | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return dayKey(parsed);
}

function monthRange(year: number, month: number): DateRange {
  const start = new Date(year, month - 1, 1, 12);
  const end = new Date(year, month, 0, 12);
  return {start: dayKey(start), end: dayKey(end)};
}

export function buildMonthOptions(now = new Date(), count = 6, locale: 'ar' | 'en' = 'ar'): DigestMonthOption[] {
  const fmt = new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'ar-EG-u-nu-latn', {
    month: 'long',
    year: 'numeric',
  });
  const out: DigestMonthOption[] = [];
  for (let i = 0; i < count; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1, 12);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const key = `${year}-${String(month).padStart(2, '0')}`;
    out.push({
      key,
      year,
      month,
      label: fmt.format(d),
      range: monthRange(year, month),
      isCurrent: i === 0,
    });
  }
  return out;
}

export function isRamadanDate(date = new Date(), offsetDays = 0): boolean {
  const parts = hijriParts(date, clampHijriOffset(offsetDays));
  return parts?.month === 9;
}

/**
 * Finds the exact Gregorian date range of the current Ramadan (if inside Ramadan)
 * or the most recent completed Ramadan prior to `now`, using Umm al-Qura Hijri calendar.
 */
export function resolveRamadanWindow(
  now = new Date(),
  offsetDays = 0,
): {range: DateRange; isActiveNow: boolean; hijriLabelAr: string; hijriLabelEn: string} {
  const shift = clampHijriOffset(offsetDays);
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const todayHijri = hijriParts(todayMid, shift);

  const probe = (delta: number) => {
    const d = new Date(todayMid);
    d.setDate(d.getDate() + delta);
    return {date: d, key: dayKey(d), hijri: hijriParts(d, shift)};
  };

  let anchorDelta: number | null = null;
  if (todayHijri?.month === 9) {
    anchorDelta = 0;
  } else {
    // Search backwards up to 370 days to find the most recent Ramadan day
    for (let d = -1; d >= -370; d -= 1) {
      if (probe(d).hijri?.month === 9) {
        anchorDelta = d;
        break;
      }
    }
  }

  if (anchorDelta === null) {
    // Safe fallback if Intl lacks islamic-umalqura on an ancient WebView
    const fallbackEnd = dayKey(todayMid);
    const fallbackStart = addDaysKey(fallbackEnd, -29);
    return {
      range: {start: fallbackStart, end: fallbackEnd},
      isActiveNow: false,
      hijriLabelAr: 'شهر رمضان المبارك',
      hijriLabelEn: 'Month of Ramadan',
    };
  }

  // Expand to exact Ramadan day 1 .. last day of month 9
  let startDelta = anchorDelta;
  while (startDelta > anchorDelta - 35 && probe(startDelta - 1).hijri?.month === 9) {
    startDelta -= 1;
  }
  let endDelta = anchorDelta;
  while (endDelta < anchorDelta + 35 && probe(endDelta + 1).hijri?.month === 9) {
    endDelta += 1;
  }

  const startInfo = probe(startDelta);
  const endInfo = probe(endDelta);
  const gYear = startInfo.date.getFullYear();

  return {
    range: {start: startInfo.key, end: endInfo.key},
    isActiveNow: todayHijri?.month === 9,
    hijriLabelAr: `رمضان المبارك (${gYear})`,
    hijriLabelEn: `Ramadan (${gYear})`,
  };
}

function collectDayActivityInRange(
  state: State,
  root: MasteryStateRoot | null,
  muhasabah: MuhasabahLocalData,
  range: DateRange,
) {
  const log: AchievementEntry[] = state.achievementLog ?? [];
  const activeSet = new Set<string>();
  const quranPagesByDay = new Map<string, number>();
  const prayersByDay = new Map<string, number>();
  const wirdsByDay = new Map<string, number>();

  let wirdsCompleted = 0;
  let adhkarCompleted = 0;
  let tasksCompleted = 0;
  let quranPagesLogged = 0;
  let bilQuranSteps = 0;

  for (const entry of log) {
    if (!inRange(entry.date, range)) continue;
    activeSet.add(entry.date);
    if (entry.kind === 'wird_complete') {
      wirdsCompleted += 1;
      wirdsByDay.set(entry.date, (wirdsByDay.get(entry.date) ?? 0) + 1);
    } else if (entry.kind === 'adhkar_category') {
      adhkarCompleted += 1;
    } else if (entry.kind === 'task_complete' || entry.kind === 'day_item_complete') {
      tasksCompleted += 1;
    } else if (entry.kind === 'quran_page') {
      quranPagesLogged += 1;
      quranPagesByDay.set(entry.date, (quranPagesByDay.get(entry.date) ?? 0) + 1);
    } else if (entry.kind === 'bilquran_step') {
      bilQuranSteps += 1;
    }
  }

  // Prayers, day items & daily review from dayRecords
  let prayersLogged = 0;
  let prayersFullDays = 0;
  const reflectionDateIds = new Set<string>();
  for (const [dateStr, rec] of Object.entries(state.dayRecords ?? {})) {
    if (!inRange(dateStr, range) || !rec) continue;
    const prayerValues = Object.values(rec.prayers ?? {});
    const performedCount = prayerValues.filter(v => v === 'ontime' || v === 'late').length;
    const excusedCount = prayerValues.filter(v => v === 'excused').length;
    if (performedCount > 0) {
      prayersLogged += performedCount;
      prayersByDay.set(dateStr, performedCount);
      activeSet.add(dateStr);
      if (performedCount >= 5 || (performedCount + excusedCount >= 5 && performedCount > 0)) {
        prayersFullDays += 1;
      }
    }
    const itemsDone = Array.isArray(rec.items)
      ? rec.items.filter(it => it && it.status === 'done').length
      : 0;
    if (itemsDone > 0) activeSet.add(dateStr);
    if (rec.review && (rec.review.gratitude?.trim() || rec.review.improvement?.trim())) {
      reflectionDateIds.add(`review:${dateStr}`);
      activeSet.add(dateStr);
    }
  }

  // Quran reading & mastery sessions
  const reading = readingIn(state.quran, range);
  const mushaf = mushafReadingSummary(state.quran, log, range, 0);
  let masteryAyahs = 0;
  if (root) {
    for (const s of root.sessions) {
      if (s.completionReason !== 'completed' || !s.endedAt) continue;
      const d = toDayKeySafe(s.endedAt);
      if (!d || !inRange(d, range)) continue;
      activeSet.add(d);
      const passage = root.passages.find(p => p.id === s.passageId);
      if (passage) {
        const ranges = passage.group && passage.group.length > 0 ? passage.group : [passage.range];
        for (const r of ranges) {
          masteryAyahs += Math.max(0, r.ayahEnd - r.ayahStart + 1);
        }
      }
    }
  }
  for (const h of state.quran?.history ?? []) {
    const d = toDayKeySafe(h.readAt);
    if (d && inRange(d, range)) activeSet.add(d);
  }

  const quranPages = Math.max(mushaf.pagesInPeriod, quranPagesLogged);
  const quranAyahs = reading.verses + masteryAyahs + bilQuranSteps * 5;

  // Reflections
  for (const r of state.reflections ?? []) {
    if (inRange(r.date, range)) {
      reflectionDateIds.add(r.id);
      activeSet.add(r.date);
    }
  }
  for (const entry of log) {
    if (entry.kind === 'reflection_entry' && inRange(entry.date, range)) {
      reflectionDateIds.add(entry.id);
      activeSet.add(entry.date);
    }
  }

  // Muhasabah checklists, moods, & tracks
  for (const [d, list] of Object.entries(muhasabah.checklists ?? {})) {
    if (inRange(d, range) && Array.isArray(list) && list.length > 0) activeSet.add(d);
  }
  const moodCounts = new Map<string, number>();
  for (const [d, mood] of Object.entries(muhasabah.moodByDate ?? {})) {
    if (!inRange(d, range) || !mood) continue;
    activeSet.add(d);
    moodCounts.set(mood, (moodCounts.get(mood) ?? 0) + 1);
  }

  let tracksDoneMarks = 0;
  let tracksRepentedMarks = 0;
  for (const track of muhasabah.tracks ?? []) {
    for (const [d, mark] of Object.entries(track.marks ?? {})) {
      if (!inRange(d, range)) continue;
      if (mark === 'done') {
        tracksDoneMarks += 1;
        activeSet.add(d);
      } else if (mark === 'repented') {
        tracksRepentedMarks += 1;
        activeSet.add(d);
      }
    }
  }

  // Longest consecutive active-day streak within range
  let bestStreakDays = 0;
  let running = 0;
  const allDays = daysBetweenInclusive(range.start, range.end);
  for (const k of allDays) {
    if (activeSet.has(k)) {
      running += 1;
      if (running > bestStreakDays) bestStreakDays = running;
    } else {
      running = 0;
    }
  }

  return {
    activeSet,
    activeDays: activeSet.size,
    bestStreakDays,
    quranPages,
    quranAyahs,
    wirdsCompleted,
    adhkarCompleted,
    prayersLogged,
    prayersFullDays,
    tasksCompleted,
    reflectionsCount: reflectionDateIds.size,
    tracksDoneMarks,
    tracksRepentedMarks,
    moodCounts,
    quranPagesByDay,
    prayersByDay,
    wirdsByDay,
  };
}

export function computeAchievementDigest(params: {
  state: State;
  root: MasteryStateRoot | null;
  muhasabah: MuhasabahLocalData;
  mode: DigestMode;
  monthKey?: string; // YYYY-MM when mode === 'monthly'
  now?: Date;
  locale?: 'ar' | 'en';
  hijriOffsetDays?: number;
}): AchievementDigest {
  const {
    state,
    root,
    muhasabah,
    mode,
    monthKey,
    now = new Date(),
    locale = 'ar',
    hijriOffsetDays = 0,
  } = params;
  const isEn = locale === 'en';
  const todayStr = dayKey(now);
  const ramadanInfo = resolveRamadanWindow(now, hijriOffsetDays);

  let range: DateRange;
  let title: string;
  let subtitle: string;
  let hijriSubtitle: string | undefined;
  let periodKey: string;
  let prevRange: DateRange | null = null;

  if (mode === 'ramadan') {
    range = ramadanInfo.range;
    periodKey = `ramadan:${range.start}`;
    title = isEn ? 'Ramadan Harvest' : 'حصاد رمضان';
    subtitle = isEn ? ramadanInfo.hijriLabelEn : ramadanInfo.hijriLabelAr;
    hijriSubtitle = isEn
      ? `${range.start} → ${range.end}`
      : `${range.start} — ${range.end}`;
  } else {
    const options = buildMonthOptions(now, 12, locale);
    const chosen = options.find(o => o.key === monthKey) ?? options[0];
    range = chosen.range;
    periodKey = chosen.key;
    title = isEn ? `Monthly Digest · ${chosen.label}` : `ملخص شهر ${chosen.label}`;
    subtitle = chosen.isCurrent
      ? (isEn ? 'Your quiet spiritual summary so far this month' : 'قراءة هادئة لحضورك وإنجازك حتى الآن هذا الشهر')
      : (isEn ? 'A quiet look back at your worship & consistency' : 'نظرة هادئة على حضورك وثباتك خلال هذا الشهر');
    const midMonth = new Date(chosen.year, chosen.month - 1, 15, 12);
    const h = hijriDate(midMonth, locale, hijriOffsetDays);
    if (h) hijriSubtitle = h;
    const prevDate = new Date(chosen.year, chosen.month - 2, 1, 12);
    prevRange = monthRange(prevDate.getFullYear(), prevDate.getMonth() + 1);
  }

  const totalDaysInPeriod = daysBetweenInclusive(range.start, range.end).length;
  const effectiveEnd = range.end < todayStr ? range.end : todayStr;
  const elapsedDays = effectiveEnd >= range.start
    ? Math.min(totalDaysInPeriod, daysBetweenInclusive(range.start, effectiveEnd).length)
    : 0;

  const stats = collectDayActivityInRange(state, root, muhasabah, range);
  const prevStats = prevRange ? collectDayActivityInRange(state, root, muhasabah, prevRange) : null;
  const prevActiveDays = prevStats && prevStats.activeDays > 0 ? prevStats.activeDays : null;
  const deltaActiveDays = prevActiveDays !== null ? stats.activeDays - prevActiveDays : null;

  // Top Heart Mood
  const moods = getHeartMoods(locale);
  let topHeartMood: {option: HeartMoodOption; count: number} | null = null;
  for (const option of moods) {
    const count = stats.moodCounts.get(option.id) ?? 0;
    if (count > (topHeartMood?.count ?? 0)) {
      topHeartMood = {option, count};
    }
  }

  // Growth Tracks highlights (strictly respecting privacy masking!)
  const topTracks: DigestTrackHighlight[] = (muhasabah.tracks ?? [])
    .filter(t => !t.archived)
    .map(track => {
      let doneInPeriod = 0;
      let repentedInPeriod = 0;
      for (const [d, m] of Object.entries(track.marks ?? {})) {
        if (!inRange(d, range)) continue;
        if (m === 'done') doneInPeriod += 1;
        else if (m === 'repented') repentedInPeriod += 1;
      }
      const overall = computeTrackStats(track, effectiveEnd >= range.start ? effectiveEnd : todayStr);
      const masked = Boolean(muhasabah.hidePrivateTracks && track.kind === 'takhliyah');
      return {
        id: track.id,
        kind: track.kind,
        displayTitle: getTrackDisplayTitle(track, Boolean(muhasabah.hidePrivateTracks), locale),
        masked,
        doneInPeriod,
        repentedInPeriod,
        totalDone: overall.doneCount,
        targetDays: track.targetDays,
        percent: overall.percent,
      };
    })
    .filter(t => t.doneInPeriod > 0 || t.repentedInPeriod > 0 || t.totalDone > 0)
    .sort((a, b) => (b.doneInPeriod - a.doneInPeriod) || (b.percent - a.percent))
    .slice(0, 4);

  // Ramadan 3-tens breakdown
  let ramadanTens: RamadanTenSummary[] | null = null;
  if (mode === 'ramadan') {
    const totalSpan = Math.min(30, totalDaysInPeriod);
    const definitions: Array<{id: 'first' | 'middle' | 'last'; fromIdx: number; toIdx: number; ar: string; arSub: string; en: string; enSub: string}> = [
      {id: 'first', fromIdx: 0, toIdx: 9, ar: 'العشر الأوائل', arSub: 'أيام الرحمة وبناء الوتيرة', en: 'First 10 Days', enSub: 'Days of mercy & rhythm'},
      {id: 'middle', fromIdx: 10, toIdx: 19, ar: 'العشر الأواسط', arSub: 'أيام المغفرة والثبات', en: 'Middle 10 Days', enSub: 'Days of forgiveness & steadiness'},
      {id: 'last', fromIdx: 20, toIdx: totalSpan - 1, ar: 'العشر الأواخر', arSub: 'الاجتهاد وتحري ليلة القدر', en: 'Last 10 Nights', enSub: 'Devotion & seeking Laylat al-Qadr'},
    ];
    ramadanTens = definitions.map(def => {
      let activeDays = 0;
      let quranPages = 0;
      let prayersLogged = 0;
      let wirdsCompleted = 0;
      const count = Math.max(0, def.toIdx - def.fromIdx + 1);
      for (let i = def.fromIdx; i <= def.toIdx; i += 1) {
        const dKey = addDaysKey(range.start, i);
        if (stats.activeSet.has(dKey)) activeDays += 1;
        quranPages += stats.quranPagesByDay.get(dKey) ?? 0;
        prayersLogged += stats.prayersByDay.get(dKey) ?? 0;
        wirdsCompleted += stats.wirdsByDay.get(dKey) ?? 0;
      }
      return {
        id: def.id,
        label: isEn ? def.en : def.ar,
        sublabel: isEn ? def.enSub : def.arSub,
        activeDays,
        totalDays: count,
        quranPages,
        prayersLogged,
        wirdsCompleted,
      };
    });
  }

  // Strongest Area
  const areaScores: Array<{id: string; label: string; score: number}> = [
    {id: 'quran', label: isEn ? 'Noble Quran' : 'القرآن الكريم', score: stats.quranPages * 2 + Math.ceil(stats.quranAyahs / 5)},
    {id: 'prayers', label: isEn ? 'Daily Prayers' : 'الصلوات', score: stats.prayersLogged},
    {id: 'wirds', label: isEn ? 'Wirds & Adhkar' : 'الأوراد والأذكار', score: (stats.wirdsCompleted + stats.adhkarCompleted) * 2},
    {id: 'tracks', label: isEn ? 'Growth Tracks' : 'مسارات التغيير', score: stats.tracksDoneMarks * 3},
    {id: 'tasks', label: isEn ? 'Daily Agenda' : 'الأجندة والمهام', score: stats.tasksCompleted},
  ].filter(a => a.score > 0).sort((a, b) => b.score - a.score);

  const strongestArea = areaScores[0] ?? null;
  const hasAnyActivity =
    stats.activeDays > 0 ||
    stats.quranPages > 0 ||
    stats.quranAyahs > 0 ||
    stats.prayersLogged > 0 ||
    stats.wirdsCompleted > 0 ||
    stats.adhkarCompleted > 0 ||
    stats.tracksDoneMarks > 0 ||
    stats.tasksCompleted > 0;

  // Human-centered Headline
  let headline: string;
  if (!hasAnyActivity) {
    headline = mode === 'ramadan'
      ? (isEn
        ? 'No acts were logged during this Ramadan window on this device yet — every small step from today counts.'
        : 'لم يُسجَّل نشاط في نافذة رمضان هذه على هذا الجهاز بعد — وكل خطوة يسيرة تبدأ بها اليوم تُكتب لك.')
      : (isEn
        ? 'A quiet canvas for this month — log a prayer, a page of Quran, or a daily track to see your harvest bloom.'
        : 'صفحة هادئة لهذا الشهر — كل صلاة أو صفحة قرآن أو خطوة في مسارك ستصنع هنا حصادًا يسرّ قلبك.');
  } else if (stats.activeDays >= 20) {
    headline = isEn
      ? `Remarkable steadiness: present on ${stats.activeDays} days with a ${stats.bestStreakDays}-day streak — may Allah accept and keep you firm.`
      : `ثباتٌ مبارك بحمد الله: حضرت في ${stats.activeDays} يومًا وبسلسلة متتالية من ${stats.bestStreakDays} يومًا — ثبّتك الله وتقبّل منك.`;
  } else if (stats.activeDays >= 8) {
    headline = isEn
      ? `Consistent footsteps across ${stats.activeDays} active days${strongestArea ? `, led by ${strongestArea.label}` : ''}.`
      : `خطوات صادقة عبر ${stats.activeDays} أيام حضور${strongestArea ? `، وكان أبرز ثباتك في ${strongestArea.label}` : ''}.`;
  } else {
    headline = isEn
      ? `A sincere beginning across ${stats.activeDays} ${stats.activeDays === 1 ? 'day' : 'days'} — small consistent deeds are most beloved to Allah.`
      : `بداية طيبة في ${stats.activeDays} ${stats.activeDays === 1 ? 'يوم' : 'أيام'} — وأحب الأعمال إلى الله أدومها وإن قلّ.`;
  }

  // Gentle Next-Month Focused Recommendation
  let recommendation: DigestRecommendation;
  if (stats.quranPages === 0 && stats.quranAyahs === 0) {
    recommendation = {
      title: isEn ? 'A light Quran anchor for next month' : 'ورد قرآن يسير يثبت عليه الشهر القادم',
      body: isEn
        ? 'Even 1–2 pages right after Fajr or before sleep builds an unbreakable bond with the Mushaf.'
        : 'صفحة أو صفحتان بعد الفجر أو قبل النوم تصنع صلة دائمة بالقرآن دون مشقة.',
      ctaLabel: isEn ? 'Open Noble Mushaf' : 'افتح المصحف الشريف',
      target: 'mushaf',
    };
  } else if (stats.tracksDoneMarks === 0 && stats.reflectionsCount === 0) {
    recommendation = {
      title: isEn ? 'Choose one 21-day Growth Track' : 'اختر مسار تغيير واحدًا لـ ٢١ يومًا',
      body: isEn
        ? 'Focusing on a single Qurbah track inside Self-Reflection turns intention into a steady daily habit.'
        : 'التركيز على قُربة واحدة في «حاسب نفسك» يحوّل النية الصادقة إلى عادة راسخة تظهر معك يوميًا.',
      ctaLabel: isEn ? 'Open Self-Reflection' : 'افتح حاسب نفسك',
      target: 'reflect',
    };
  } else if (stats.wirdsCompleted + stats.adhkarCompleted === 0) {
    recommendation = {
      title: isEn ? 'Anchor your day with Morning & Evening Adhkar' : 'حصّن يومك بأذكار الصباح والمساء والأوراد',
      body: isEn
        ? 'Five calm minutes of daily remembrance guard the heart and bring barakah to your time.'
        : 'دقائق هادئة مع الأذكار والورد اليومي تحفظ القلب وتطرح البركة في سائر يومك.',
      ctaLabel: isEn ? 'Open Daily Wirds' : 'افتح الأوراد اليومية',
      target: 'wird',
    };
  } else {
    recommendation = {
      title: isEn ? 'Protect your consistency gently' : 'حافظ على وتيرتك الهادئة وزدها برفق',
      body: isEn
        ? 'Your rhythm is taking shape — review your upcoming week lightly and keep your strongest pillar steady.'
        : 'وتيرتك تسير بخير بحمد الله — حافظ على أقوى عبادة ثبتَّ عليها ولا تثقل على نفسك بالتشتت.',
      ctaLabel: isEn ? 'Review Today’s Agenda' : 'راجع أجندة اليوم',
      target: 'tasks',
    };
  }

  return {
    mode,
    locale,
    periodKey,
    title,
    subtitle,
    hijriSubtitle,
    range,
    elapsedDays,
    totalDaysInPeriod,
    activeDays: stats.activeDays,
    bestStreakDays: stats.bestStreakDays,
    hasAnyActivity,
    prevActiveDays,
    deltaActiveDays,
    quranPages: stats.quranPages,
    quranAyahs: stats.quranAyahs,
    wirdsCompleted: stats.wirdsCompleted,
    adhkarCompleted: stats.adhkarCompleted,
    prayersLogged: stats.prayersLogged,
    prayersFullDays: stats.prayersFullDays,
    tasksCompleted: stats.tasksCompleted,
    reflectionsCount: stats.reflectionsCount,
    tracksDoneMarks: stats.tracksDoneMarks,
    tracksRepentedMarks: stats.tracksRepentedMarks,
    topTracks,
    topHeartMood,
    ramadanTens,
    isRamadanActiveNow: ramadanInfo.isActiveNow,
    strongestArea,
    headline,
    recommendation,
  };
}
