import {useEffect, useMemo, useRef, useState} from 'react';
import type {QuranAsset, QuranLearningState} from '../../quran/types';
import type {MasteryStateRoot, VerseRange} from '../../quran-mastery/types';
import {loadMasteryState, saveMasteryState} from '../../quran-mastery/storage';
import MasteryPlanning from './MasteryPlanning';
import QuranJourney from './QuranJourney';
import {dashboard} from '../../quran-mastery/planning';
import {toArabicNumber} from '../../quran/content';
import {PENDING_RANGE_KEY} from './pending-range-key';
import type {JourneySection} from '../../quran/journey';
import {
  BILQURAN_PLAN_CHANGED_EVENT,
  buildBilQuranDailySteps,
  findBilQuranPlan,
  loadActiveBilQuranPlan,
} from '../../quran-mastery/bilquran-plans';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useLocale} from '../../i18n/locale';
import {
  bilQuranDirectionLabel,
  bilQuranPlanCopy,
  localizedRefLabel,
  localizedStepSummary,
} from './i18n-helpers';

type Props = {asset: QuranAsset; state: QuranLearningState; onState: (next: QuranLearningState) => void; notify: (text: string) => void; onOpen: (section: JourneySection) => void; onOpenHifz: () => void};

// خطتي ومواضعي: الخطة المتفق عليها وموضعي الحالي وجلسات اليوم. الإنجاز والتقدم صارا في شاشة الإنجاز بالرئيسية.
export default function QuranPlansCard({asset, state, notify, onOpen, onOpenHifz}: Props) {
  const isEn = useLocale() === 'en';
  const [root, setRoot] = useState(() => loadMasteryState());
  const [bilQuranPlan, setBilQuranPlan] = useState(() => loadActiveBilQuranPlan());
  const rootRef = useRef(root);

  useEffect(() => {
    const sync = () => setBilQuranPlan(loadActiveBilQuranPlan());
    window.addEventListener(BILQURAN_PLAN_CHANGED_EVENT, sync);
    return () => window.removeEventListener(BILQURAN_PLAN_CHANGED_EVENT, sync);
  }, []);

  const bilQuranSpec = useMemo(() => (bilQuranPlan ? findBilQuranPlan(bilQuranPlan.planId) ?? null : null), [bilQuranPlan]);
  const bilQuranSteps = useMemo(
    () => (bilQuranPlan && bilQuranSpec ? buildBilQuranDailySteps(asset, bilQuranSpec, bilQuranPlan.direction) : []),
    [asset, bilQuranPlan, bilQuranSpec],
  );
  const bilQuranStep = useMemo(
    () => (bilQuranPlan && bilQuranSteps.length ? bilQuranSteps[Math.min(bilQuranPlan.currentIndex, bilQuranSteps.length - 1)] : null),
    [bilQuranPlan, bilQuranSteps],
  );

  const commit = (fn: (r: MasteryStateRoot) => MasteryStateRoot) => {
    const next = fn(rootRef.current);
    try { saveMasteryState(next, rootRef.current); rootRef.current = next; setRoot(next); return true; }
    catch { notify(isEn ? 'Unable to save to device. Change was not recorded.' : 'تعذر الحفظ على الجهاز. لم يُسجّل التغيير.'); return false; }
  };
  const open = (range: VerseRange, passageId?: string) => {
    const group = passageId ? rootRef.current.passages.find(p => p.id === passageId)?.group : undefined;
    try { localStorage.setItem(PENDING_RANGE_KEY, JSON.stringify(group && group.length > 1 ? {...range, group} : range)); } catch { /* ignore */ }
    onOpenHifz();
  };
  const openBilQuranToday = () => {
    if (!bilQuranStep || !bilQuranStep.segments.length) { onOpenHifz(); return; }
    const [first, ...rest] = bilQuranStep.segments;
    const group = bilQuranStep.segments.map(g => ({surah: g.surah, ayahStart: g.from, ayahEnd: g.to}));
    try {
      localStorage.setItem(PENDING_RANGE_KEY, JSON.stringify({
        surah: first.surah,
        ayahStart: first.from,
        ayahEnd: first.to,
        mode: 'new',
        autoStart: true,
        planStepIndex: bilQuranStep.index,
        ...(rest.length ? {group} : {}),
      }));
    } catch { /* ignore */ }
    onOpenHifz();
  };
  let last: {surah: number; from: number; to: number; page: number; mode: string} | null = null;
  try { const raw = localStorage.getItem('rabbani-hifz-mushaf-v1'); if (raw) last = JSON.parse(raw); } catch { /* ignore */ }
  const metrics = dashboard(root);
  const hasRootData = metrics.started > 0;
  const planCopy = bilQuranSpec ? bilQuranPlanCopy(bilQuranSpec, isEn) : null;
  return <section className="qm-workspace quran-plans-card" dir={isEn ? 'ltr' : 'rtl'} aria-label={isEn ? 'My Hifz Plan & Bookmarks' : 'خطتي ومواضعي في الحفظ'}>
    {bilQuranPlan && planCopy && bilQuranStep ? <div className="qm-card">
      <h3>{isEn ? `My Hifz Mushaf Plan: ${planCopy.title}` : `خطتي في مصحف الحفظ والإتقان: ${planCopy.title}`}</h3>
      <p>
        {planCopy.durationLabel} · {bilQuranDirectionLabel(bilQuranPlan.direction, isEn)} · {isEn
          ? `Day ${toLatinDigits(bilQuranStep.dayNumber)} of ${toLatinDigits(bilQuranSteps.length)} (${toLatinDigits(bilQuranPlan.completedIndices.length)} completed)`
          : `اليوم ${toLatinDigits(bilQuranStep.dayNumber)} من ${toLatinDigits(bilQuranSteps.length)} (${toLatinDigits(bilQuranPlan.completedIndices.length)} مكتمل)`}
      </p>
      <p>{isEn ? "Today's portion:" : 'مقرر اليوم:'} <strong>{localizedStepSummary(asset, bilQuranStep, isEn)}</strong></p>
      <button type="button" className="qm-primary" onClick={openBilQuranToday}>{isEn ? "Start Today's Portion in Hifz Mushaf" : 'ابدأ مقرر اليوم في مصحف الحفظ'}</button>
    </div> : <div className="qm-card">
      <h3>{isEn ? 'Memorization & Revision Plans' : 'خطط الحفظ والمراجعة'}</h3>
      <button type="button" className="qm-primary" onClick={onOpenHifz}>{isEn ? 'Choose a Plan in Hifz Mushaf' : 'اختيار خطة في مصحف الحفظ'}</button>
    </div>}
    {last && <div className="qm-card">
      <h3>{isEn ? 'My Current Hifz Position' : 'موضعي الحالي في الحفظ'}</h3>
      <p>
        {localizedRefLabel(asset, last.surah, last.from, last.to, isEn)} · {isEn ? `Passage page ${toLatinDigits(last.page + 1)}` : `صفحة المقطع ${toArabicNumber(last.page + 1)}`}
      </p>
      <button type="button" className="primary" onClick={onOpenHifz}>{isEn ? 'Resume' : 'استئناف'}</button>
    </div>}
    {hasRootData ? <section className="quran-journey" aria-label={isEn ? 'Hifz Progress Summary' : 'ملخص تقدمي في الحفظ'}><dl className="quran-journey-stats">
      <div><dt>{isEn ? 'Started' : 'بدأت حفظه'}</dt><dd>{isEn ? `${toLatinDigits(metrics.started)} ayahs` : `${toLatinDigits(metrics.started)} آية`}</dd></div>
      <div><dt>{isEn ? 'Mastered' : 'الراسخ'}</dt><dd>{isEn ? `${toLatinDigits(metrics.mastered)} ayahs` : `${toLatinDigits(metrics.mastered)} آية`}</dd></div>
      <div><dt>{isEn ? "Today's Reviews" : 'مراجعات اليوم'}</dt><dd>{toLatinDigits(metrics.due)}{metrics.overdue > 0 && <small>{isEn ? ` · ${toLatinDigits(metrics.overdue)} overdue` : ` · متأخر ${toLatinDigits(metrics.overdue)}`}</small>}</dd></div>
      <div><dt>{isEn ? 'Needs Reinforcement' : 'يحتاج تثبيتًا'}</dt><dd>{toLatinDigits(metrics.weak)}</dd></div>
      <div><dt>{isEn ? 'Completed Today' : 'جلسات مكتملة اليوم'}</dt><dd>{toLatinDigits(metrics.completedToday)}</dd></div>
    </dl><p className="qm-muted">
      {isEn
        ? '"Started" does not mean mastered. Mastery is earned only through consistent self-assessed spaced reviews.'
        : '«بدأت حفظه» لا يعني الإتقان. الراسخ لا يُمنح إلا بتقييم ذاتي متتابع على مراجعات متباعدة.'}
    </p></section> : <QuranJourney asset={asset} state={state} onOpen={onOpen}/>}
    <div className="qm-card"><h3>{isEn ? "My Plans, Today's Reviews & Progress" : 'خططي ومراجعات اليوم والتقدم'}</h3><MasteryPlanning asset={asset} root={root} commit={commit} open={open as never}/></div>
  </section>;
}
