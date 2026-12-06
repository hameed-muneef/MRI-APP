import {referenceLabel, surahInfo} from '../../quran/content';
import type {QuranAsset, RoutineKind, RoutineSlot} from '../../quran/types';
import {ROUTINE_KINDS, ROUTINE_SLOTS, WEEK_DAYS} from '../../quran/learning';
import {
  ASSESSMENT_LABELS,
  HIDE_MODES,
  MASTERY_STATES,
  type AssessmentLabel,
  type HideMode,
  type MasteryState,
  type SessionStage,
} from '../../quran-mastery/types';
import {STAGE_LABELS} from '../../quran-mastery/engine';
import {
  BILQURAN_DIRECTIONS,
  formatStepSummary,
  trackLabel,
  type BilQuranDailyStep,
  type BilQuranDirection,
  type BilQuranPlanSpec,
  type BilQuranTrack,
} from '../../quran-mastery/bilquran-plans';
import {toLatinDigits} from '../../lib/ui-numbers';

const ASSESSMENT_EN: Record<AssessmentLabel, string> = {
  not_mastered: 'Not Yet Mastered',
  needs_reinforcement: 'Needs Reinforcement',
  good: 'Good',
  mastered: 'Mastered',
};

const MASTERY_STATE_EN: Record<MasteryState, string> = {
  in_progress: 'In Progress',
  needs_reinforcement: 'Needs Reinforcement',
  mastered: 'Mastered',
};

const STAGE_EN: Record<SessionStage, string> = {
  listen: 'Listen',
  understand: 'Tafsir & Meaning',
  memorize: 'Memorize & Repeat',
  connect: 'Link Ayahs',
  recite: 'Recite from Memory',
  assess: 'Self-Assessment',
};

const HIDE_EN: Record<HideMode, {label: string; hint: string}> = {
  A: {label: 'Hide All', hint: 'All ayahs are hidden, with single-ayah and show-all reveal always available.'},
  B: {label: 'Hide Individually', hint: 'Ayahs start visible; hide whichever ayahs you choose one by one.'},
  D: {label: 'Progressive Hide', hint: 'Ayahs start visible, then hide step by step in sequence.'},
  E: {label: 'Full Recall Test', hint: 'All text is hidden for recall; revealing any ayah is logged as assistance.'},
};

const TRACK_EN: Record<BilQuranTrack, string> = {
  all: 'All',
  beginner: 'Beginners',
  baqarah: 'From Al-Baqarah',
  nas: 'From An-Nas',
};

const DIRECTION_EN: Record<BilQuranDirection, {label: string; hint: string}> = {
  baqarah: {
    label: 'Al-Baqarah → An-Nas',
    hint: 'Start from the beginning of Surah Al-Baqarah forward to Surah An-Nas.',
  },
  nas: {
    label: 'An-Nas → Al-Baqarah',
    hint: 'Start from the short surahs (Surah An-Nas) working back toward Surah Al-Baqarah.',
  },
};

const PLAN_COPY_EN: Record<string, {title: string; durationLabel: string; subtitle: string; dailyPaceLabel: string; methodologyNote: string}> = {
  'beginner-10m': {
    title: 'Beginner Plan 3',
    durationLabel: '10 Months',
    subtitle: 'Beginners — Fastest Pace',
    dailyPaceLabel: '2 pages daily (gradual ramp-up)',
    methodologyNote: 'Starts gradually and settles at two pages per day with cumulative linking and a weekly review day.',
  },
  'beginner-14m': {
    title: 'Beginner Plan 2',
    durationLabel: '14 Months',
    subtitle: 'Beginners — Balanced',
    dailyPaceLabel: '1.5 pages daily',
    methodologyNote: 'Ideal alongside work or study; a steady daily portion with cumulative linking and weekly review.',
  },
  'beginner-26m': {
    title: 'Beginner Plan 1',
    durationLabel: '26 Months',
    subtitle: 'Beginners — Gentle Pace',
    dailyPaceLabel: '~3/4 page daily',
    methodologyNote: 'Most popular beginner plan; a manageable daily load to build a consistent, lasting Hifz habit.',
  },
  'beginner-48m': {
    title: 'Extended Beginner Plan',
    durationLabel: '48 Months',
    subtitle: 'Longest Duration & Lightest Load',
    dailyPaceLabel: '~5–7 lines (0.4 page) daily',
    methodologyNote: 'Built for busy schedules; a few steady ayahs every day with cumulative linking for strong retention.',
  },
  'baqarah-5m': {
    title: 'Intensive Khatmah Plan (5 Pages)',
    durationLabel: '5 Months',
    subtitle: 'From Al-Baqarah — Intensive',
    dailyPaceLabel: '5 pages daily',
    methodologyNote: 'For dedicated full-time learners; five pages per day paired with weekly cumulative review.',
  },
  'baqarah-10m': {
    title: '2 Pages Daily Plan',
    durationLabel: '10 Months',
    subtitle: 'From Al-Baqarah — 2 Pages/Day',
    dailyPaceLabel: '2 pages daily',
    methodologyNote: 'Complete the entire Quran in about ten months at a steady pace of two pages per day.',
  },
  'baqarah-14m': {
    title: '1.5 Pages Daily Plan',
    durationLabel: '14 Months',
    subtitle: 'From Al-Baqarah — 1.5 Pages/Day',
    dailyPaceLabel: '1.5 pages daily',
    methodologyNote: 'A balanced path between steady progress and thorough mastery and revision.',
  },
  'baqarah-19m': {
    title: '1 Page Daily Plan',
    durationLabel: '19 Months',
    subtitle: 'From Al-Baqarah — 1 Page/Day',
    dailyPaceLabel: '1 page daily',
    methodologyNote: 'One well-memorized page per day linked with prior pages plus a weekly consolidation day.',
  },
  'baqarah-24m': {
    title: 'Interactive Half-Page Plan',
    durationLabel: '20–27 Months',
    subtitle: 'From Al-Baqarah — Half Page/Day',
    dailyPaceLabel: 'Half a page daily',
    methodologyNote: 'Half a page daily for deep retention and comfortable revision without overloading your schedule.',
  },
  'nas-6m': {
    title: '6-Month Plan from An-Nas',
    durationLabel: '6 Months',
    subtitle: 'From An-Nas — 3.25 Pages/Day',
    dailyPaceLabel: '3.25 pages daily',
    methodologyNote: 'A brisk journey starting from the short surahs and progressing upward to Al-Baqarah in six months.',
  },
  'nas-10m': {
    title: '10-Month Plan from An-Nas',
    durationLabel: '10 Months',
    subtitle: 'From An-Nas — 2 Pages/Day',
    dailyPaceLabel: '2 pages daily',
    methodologyNote: 'Begin with familiar surahs recited in Salah and advance steadily at two pages per day.',
  },
  'nas-19m': {
    title: '19-Month Plan from An-Nas',
    durationLabel: '19 Months',
    subtitle: 'From An-Nas — 1 Page/Day',
    dailyPaceLabel: '1 page daily',
    methodologyNote: 'One page daily from Surah An-Nas upward to Surah Al-Baqarah with careful precision.',
  },
};

const WEEK_DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK_DAYS_FULL_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const ROUTINE_KIND_EN: Record<RoutineKind, string> = {
  quran_reading: 'Quran Recitation (Wird)',
  quran_memorization: 'Quran Memorization (Hifz)',
  quran_revision: 'Quran Revision',
  hadith_reading: 'Hadith Reading',
  hadith_memorization: 'Hadith Memorization',
  reflection: 'Quran Reflection (Tadabbur)',
};

const ROUTINE_SLOT_EN: Record<RoutineSlot, string> = {
  fajr: 'After Fajr',
  duha: 'Duha / Morning',
  dhuhr: 'After Dhuhr',
  asr: 'After Asr',
  maghrib: 'After Maghrib',
  isha: 'After Isha',
  any: 'Anytime',
};

export function assessmentLabel(value: AssessmentLabel, isEn: boolean): string {
  if (isEn) return ASSESSMENT_EN[value] ?? value;
  return ASSESSMENT_LABELS.find(x => x.value === value)?.label ?? value;
}

export function masteryStateLabel(value: MasteryState | undefined, isEn: boolean): string {
  const safe: MasteryState = value ?? 'in_progress';
  if (isEn) return MASTERY_STATE_EN[safe];
  return MASTERY_STATES.find(x => x.value === safe)?.label ?? 'قيد الحفظ';
}

export function stageLabel(stage: SessionStage, isEn: boolean): string {
  return isEn ? STAGE_EN[stage] : STAGE_LABELS[stage];
}

export function hideModeLabel(mode: HideMode, isEn: boolean): string {
  if (isEn) return HIDE_EN[mode].label;
  return HIDE_MODES.find(m => m.value === mode)?.label ?? mode;
}

export function hideModeHint(mode: HideMode, isEn: boolean): string {
  if (isEn) return HIDE_EN[mode].hint;
  return HIDE_MODES.find(m => m.value === mode)?.hint ?? '';
}

export function bilQuranTrackLabel(track: BilQuranTrack, isEn: boolean): string {
  if (isEn) return TRACK_EN[track];
  if (track === 'all') return 'الكل';
  return trackLabel(track);
}

export function bilQuranDirectionLabel(dir: BilQuranDirection, isEn: boolean): string {
  if (isEn) return DIRECTION_EN[dir].label;
  return BILQURAN_DIRECTIONS.find(d => d.id === dir)?.label ?? dir;
}

export function bilQuranDirectionHint(dir: BilQuranDirection, isEn: boolean): string {
  if (isEn) return DIRECTION_EN[dir].hint;
  return BILQURAN_DIRECTIONS.find(d => d.id === dir)?.hint ?? '';
}

export function bilQuranPlanCopy(plan: BilQuranPlanSpec, isEn: boolean) {
  if (!isEn) return plan;
  const en = PLAN_COPY_EN[plan.id];
  return en ? {...plan, ...en} : plan;
}

export function surahDisplayName(asset: QuranAsset, surahNum: number, isEn: boolean): string {
  const info = surahInfo(asset, surahNum);
  if (!info) return isEn ? `Surah ${surahNum}` : `سورة ${surahNum}`;
  return isEn ? (info.ename || info.name) : info.name;
}

export function localizedRefLabel(asset: QuranAsset, surah: number, ayahStart: number, ayahEnd?: number, isEn = false): string {
  if (!isEn) return referenceLabel(asset, surah, ayahStart, ayahEnd);
  const name = surahDisplayName(asset, surah, true);
  if (ayahEnd != null && ayahEnd !== ayahStart) return `${name} ${toLatinDigits(ayahStart)}–${toLatinDigits(ayahEnd)}`;
  return `${name} ${toLatinDigits(ayahStart)}`;
}

export function localizedStepSummary(asset: QuranAsset, step: BilQuranDailyStep, isEn: boolean): string {
  if (!isEn) return formatStepSummary(asset, step);
  if (step.segments.length === 0) return '';
  if (step.segments.length === 1) {
    const g = step.segments[0];
    return localizedRefLabel(asset, g.surah, g.from, g.to, true);
  }
  const first = step.segments[0];
  const last = step.segments[step.segments.length - 1];
  return `${surahDisplayName(asset, first.surah, true)} ${first.from} → ${surahDisplayName(asset, last.surah, true)} ${last.to}`;
}

export function weekdayLabel(index: number, isEn: boolean, full = false): string {
  if (isEn) return (full ? WEEK_DAYS_FULL_EN : WEEK_DAYS_EN)[index] ?? '';
  return WEEK_DAYS[index] ?? '';
}

export function routineKindLabel(kind: RoutineKind, isEn: boolean): string {
  if (isEn) return ROUTINE_KIND_EN[kind] ?? kind;
  return ROUTINE_KINDS.find(k => k.value === kind)?.label ?? kind;
}

export function routineSlotLabel(slot: RoutineSlot, isEn: boolean): string {
  if (isEn) return ROUTINE_SLOT_EN[slot] ?? slot;
  return ROUTINE_SLOTS.find(s => s.value === slot)?.label ?? slot;
}
