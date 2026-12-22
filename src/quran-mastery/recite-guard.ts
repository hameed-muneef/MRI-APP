// src/quran-mastery/recite-guard.ts
// سياسة خطوة التسميع في وضع مصحف الحفظ (HifzMushafMode): التسميع يبدأ والنص مخفي،
// والنص ما يظهرش غير لما المستخدم يظهره بنفسه. الإظهار يتسجل حدث مساعدة،
// فالمحاولة تتحسب «بدون مساعدة» فقط لو ما اتكشفش نص خالص.
// الوضع المفصّل (MasteryWorkspace) بيعمل كده من الأول؛ الملف ده بيجمّع نفس القاعدة
// في مكان واحد عشان الوضعين ما يفترقوش تاني.
import type {HideMode, RecallHelpEvent, SessionStage} from './types';

/** هل تبدأ المرحلة دي والنص مخفي؟ خطوة التسميع وحدها. */
export function reciteStartsHidden(stage: SessionStage): boolean {
  return stage === 'recite';
}

/**
 * وضع الإخفاء اللي بتتسجل بيه محاولة الاسترجاع:
 * E = اختبار استرجاع كامل (النص كان مخفي)، B = النص كان ظاهر، فالمحاولة مش دليل استرجاع.
 */
export function reciteAttemptHideMode(startedHidden: boolean): HideMode {
  return startedHidden ? 'E' : 'B';
}

/**
 * يتتبّع هل محاولة التسميع الحالية بدأت والنص مخفي.
 * الدخول على التسميع بيثبّتها، وبداية جلسة جديدة (listen) بتصفّرها،
 * والمراحل اللي بعد التسميع (assess) ما بتمسحهاش عشان التقييم يتسجل بالوضع الصح.
 */
export function trackReciteStart(previous: boolean, stage: SessionStage): boolean {
  if (stage === 'recite') return true;
  if (stage === 'listen') return false;
  return previous;
}

/** كشف النص أثناء التسميع = مساعدة مسجّلة. لو النص كان ظاهر أصلاً مافيش حدث. */
export function reciteRevealHelp(hiddenBefore: boolean, surah: number, at: string): RecallHelpEvent | null {
  return hiddenBefore ? {kind: 'reveal_all', surah, at} : null;
}
