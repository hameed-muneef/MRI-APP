// تشغيل الترحيل: نسخة من المصادر الثلاثة أولًا، ثم بناء، ثم تحقق، ثم كتابة المخزن الجديد فقط.
// المصادر لا تُكتب ولا تُحذف. لا شيء في الواجهة يقرأ النتيجة في هذه المرحلة.
import {loadActiveBilQuranPlan} from '../quran-mastery/bilquran-plans';
import {loadMasteryState} from '../quran-mastery/storage';
import {buildHifzRoot, mergeHifzRoots, type MigrationInput, type MigrationReport} from './migrate';
import {loadHifzRoot, saveHifzRootPruned} from './storage';
import {HIFZ_V2_STORAGE_KEY, type HifzV2Root} from './types';

export const HIFZ_V2_SNAPSHOT_KEY = `${HIFZ_V2_STORAGE_KEY}:pre-migration`;
const SOURCE_KEYS = ['rabbani-v1', 'rabbani-mastery-v1', 'rabbani-bilquran-plan-v1'] as const;

/**
 * نسخة خام من المصادر الثلاثة قبل أي كتابة، مرة واحدة فقط.
 * الترحيل لا يعدّل المصادر، لكن النسخة تحفظ الحالة كما كانت لو احتجنا المراجعة.
 */
export function snapshotSources(now = new Date()): boolean {
  try {
    if (window.localStorage.getItem(HIFZ_V2_SNAPSHOT_KEY) != null) return false;
    const values: Record<string, string | null> = {};
    for (const key of SOURCE_KEYS) values[key] = window.localStorage.getItem(key);
    window.localStorage.setItem(HIFZ_V2_SNAPSHOT_KEY, JSON.stringify({takenAt: now.toISOString(), values}));
    return true;
  } catch {
    return false;
  }
}

export type MigrationRun = {report: MigrationReport; saved: boolean; root: HifzV2Root};

/** هل يوجد ما يستحق الترحيل؟ يُستخدم لتفادي الكتابة على مخزن فارغ. */
export function hifzMigrationNeeded(input: {quran?: MigrationInput['quran']; bilquranSteps?: MigrationInput['bilquranSteps']} = {}): boolean {
  try {
    if (loadHifzRoot().portions.length > 0) return false;
    const mastery = loadMasteryState();
    const bilquran = loadActiveBilQuranPlan();
    const legacyPassages = (input.quran?.passages ?? []).filter(passage => passage.contentType === 'quran').length;
    const steps = bilquran ? (input.bilquranSteps?.length ?? 0) : 0;
    return legacyPassages + mastery.passages.length + steps > 0;
  } catch {
    return false;
  }
}

export function runHifzMigration(input: Omit<MigrationInput, 'mastery' | 'bilquran'> = {}): MigrationRun {
  snapshotSources(input.now);
  const built = buildHifzRoot({
    ...input,
    mastery: loadMasteryState(input.now),
    bilquran: loadActiveBilQuranPlan(),
  });
  if (!built.report.ok) return {report: built.report, saved: false, root: built.root};
  const merged = mergeHifzRoots(loadHifzRoot(input.now), built.root);
  const saved = saveHifzRootPruned(merged, input.now);
  return {report: built.report, saved: true, root: saved};
}
