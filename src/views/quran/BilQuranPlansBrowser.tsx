import {useMemo, useState} from 'react';
import {ArrowLeftRight, BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight} from 'lucide-react';
import {toArabicNumber} from '../../quran/content';
import type {QuranAsset} from '../../quran/types';
import {
  BILQURAN_DIRECTIONS,
  BILQURAN_PLANS,
  BILQURAN_TRACKS,
  buildBilQuranDailySteps,
  findBilQuranPlan,
  type ActiveBilQuranPlanState,
  type BilQuranDailyStep,
  type BilQuranDirection,
  type BilQuranPlanSpec,
  type BilQuranTrack,
} from '../../quran-mastery/bilquran-plans';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useLocale} from '../../i18n/locale';
import {
  bilQuranDirectionHint,
  bilQuranDirectionLabel,
  bilQuranPlanCopy,
  bilQuranTrackLabel,
  localizedStepSummary,
} from './i18n-helpers';

type Props = {
  asset: QuranAsset;
  activePlan: ActiveBilQuranPlanState | null;
  onActivatePlan: (plan: BilQuranPlanSpec, direction: BilQuranDirection, startIndex?: number) => void;
};

export default function BilQuranPlansBrowser({asset, activePlan, onActivatePlan}: Props) {
  const isEn = useLocale() === 'en';
  const initialPlan = activePlan ? findBilQuranPlan(activePlan.planId) : undefined;
  const [track, setTrack] = useState<BilQuranTrack>(initialPlan?.track ?? 'beginner');
  const [direction, setDirection] = useState<BilQuranDirection>(activePlan?.direction ?? 'baqarah');
  const [previewPlanId, setPreviewPlanId] = useState<string | null>(null);
  const [previewLimit, setPreviewLimit] = useState(14);

  const visiblePlans = useMemo(
    () => (track === 'all' ? BILQURAN_PLANS : BILQURAN_PLANS.filter(p => p.track === track)),
    [track],
  );

  const previewPlan = useMemo(
    () => (previewPlanId ? BILQURAN_PLANS.find(p => p.id === previewPlanId) ?? null : null),
    [previewPlanId],
  );

  const planSamples = useMemo(() => {
    const map = new Map<string, {totalDays: number; firstStep: BilQuranDailyStep | undefined}>();
    for (const plan of visiblePlans) {
      const steps = buildBilQuranDailySteps(asset, plan, direction);
      map.set(plan.id, {totalDays: steps.length, firstStep: steps[0]});
    }
    return map;
  }, [asset, visiblePlans, direction]);

  const previewSteps = useMemo(
    () => (previewPlan ? buildBilQuranDailySteps(asset, previewPlan, direction) : []),
    [asset, previewPlan, direction],
  );

  const handleTrackChange = (nextTrack: BilQuranTrack) => {
    setTrack(nextTrack);
    if (nextTrack === 'baqarah') setDirection('baqarah');
    else if (nextTrack === 'nas') setDirection('nas');
  };

  if (previewPlan) {
    const shown = previewSteps.slice(0, previewLimit);
    const copy = bilQuranPlanCopy(previewPlan, isEn);
    return (
      <div className="hf-plans-wrap" aria-label={isEn ? `${copy.title} schedule` : `جدول ${copy.title}`}>
        <div className="hf-plan-preview-head">
          <button type="button" className="hf-ghost hf-plan-back" onClick={() => { setPreviewPlanId(null); setPreviewLimit(14); }}>
            {isEn ? 'Back to Plans' : 'العودة إلى الخطط'}
          </button>
          <div className="hf-plan-preview-title">
            <span className="hf-plan-kicker">
              {bilQuranTrackLabel(previewPlan.track, isEn)} · {copy.durationLabel} · {copy.dailyPaceLabel}
            </span>
            <h2>{copy.title}</h2>
            <p>{copy.methodologyNote}</p>
          </div>
          <div className="hf-dir-bar" role="group" aria-label={isEn ? 'Memorization direction' : 'اتجاه الحفظ'}>
            <span className="hf-dir-label"><ArrowLeftRight size={16} aria-hidden="true"/> {isEn ? 'Start direction:' : 'اتجاه البدء:'}</span>
            <div className="hf-seg">
              {BILQURAN_DIRECTIONS.map(d => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={direction === d.id}
                  className={direction === d.id ? 'on' : ''}
                  onClick={() => setDirection(d.id)}
                >
                  {bilQuranDirectionLabel(d.id, isEn)}
                </button>
              ))}
            </div>
          </div>
          <div className="hf-plan-preview-actions">
            <button type="button" className="hf-ok" onClick={() => onActivatePlan(previewPlan, direction, 0)}>
              {isEn
                ? `Start Plan from Day 1 (${toLatinDigits(previewSteps.length)} days)`
                : `اعتماد الخطة والبدء من اليوم 1 (${toLatinDigits(previewSteps.length)} يومًا)`}
            </button>
          </div>
        </div>

        <div className="hf-schedule-list" aria-label={isEn ? 'Daily plan portions' : 'المقررات اليومية للخطة'}>
          {shown.map(step => (
            <div key={step.index} className={`hf-schedule-row${step.isWeeklyMilestone ? ' is-milestone' : ''}`}>
              <div className="hf-schedule-meta">
                <strong>{isEn ? `Day ${toLatinDigits(step.dayNumber)}` : `اليوم ${toLatinDigits(step.dayNumber)}`}</strong>
                <span>{localizedStepSummary(asset, step, isEn)}</span>
                <small>
                  {isEn
                    ? `Page ${step.pageStart === step.pageEnd ? toLatinDigits(step.pageStart) : `${toLatinDigits(step.pageStart)}–${toLatinDigits(step.pageEnd)}`} · ${toLatinDigits(step.verseCount)} ayahs${step.isWeeklyMilestone ? ' · Weekly review & consolidation milestone' : ''}`
                    : `صفحة ${step.pageStart === step.pageEnd ? toArabicNumber(step.pageStart) : `${toArabicNumber(step.pageStart)}–${toArabicNumber(step.pageEnd)}`} · ${toLatinDigits(step.verseCount)} آية${step.isWeeklyMilestone ? ' · يُستحسن بعده يوم الهمة للمراجعة والربط الأسبوعي' : ''}`}
                </small>
              </div>
              <button
                type="button"
                className="hf-chip"
                onClick={() => onActivatePlan(previewPlan, direction, step.index)}
              >
                {isEn ? 'Start Here' : 'ابدأ من هنا'}
              </button>
            </div>
          ))}
        </div>

        {previewSteps.length > previewLimit && (
          <button
            type="button"
            className="hf-ghost"
            onClick={() => setPreviewLimit(n => n + 30)}
          >
            {isEn
              ? `Show More (${toLatinDigits(previewSteps.length - previewLimit)} days remaining)`
              : `عرض المزيد (${toLatinDigits(previewSteps.length - previewLimit)} يومًا متبقيًا)`}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="hf-plans-wrap" aria-label={isEn ? 'Memorization & Revision Plans' : 'خطط الحفظ والمراجعة'}>
      <div className="hf-plans-hero">
        <span className="hf-plan-kicker">{isEn ? 'Memorization & Revision Plans' : 'خطط الحفظ والمراجعة'}</span>
        <h2>{isEn ? 'Choose a plan that fits your schedule' : 'اختر الخطة التي تناسب وقتك'}</h2>
      </div>

      <div className="hf-dir-box" role="group" aria-label={isEn ? 'Choose starting direction' : 'اختر اتجاه البداية'}>
        <div className="hf-dir-head">
          <ArrowLeftRight size={17} aria-hidden="true"/>
          <strong>{isEn ? 'Mushaf Starting Direction' : 'اتجاه البداية في المصحف'}</strong>
        </div>
        <div className="hf-seg">
          {BILQURAN_DIRECTIONS.map(d => (
            <button
              key={d.id}
              type="button"
              aria-pressed={direction === d.id}
              className={direction === d.id ? 'on' : ''}
              onClick={() => setDirection(d.id)}
            >
              {bilQuranDirectionLabel(d.id, isEn)}
            </button>
          ))}
        </div>
        <small className="hf-hint">{bilQuranDirectionHint(direction, isEn)}</small>
      </div>

      <div className="hf-track-tabs" role="tablist" aria-label={isEn ? 'Filter tracks' : 'تصفية المسارات'}>
        {BILQURAN_TRACKS.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={track === t.id}
            className={track === t.id ? 'on' : ''}
            onClick={() => handleTrackChange(t.id)}
          >
            {bilQuranTrackLabel(t.id, isEn)}
          </button>
        ))}
      </div>

      <div className="hf-plans-grid">
        {visiblePlans.map(plan => {
          const copy = bilQuranPlanCopy(plan, isEn);
          const sample = planSamples.get(plan.id);
          const isCurrent = activePlan?.planId === plan.id && activePlan?.direction === direction;
          const isSamePlanOtherDir = activePlan?.planId === plan.id && activePlan?.direction !== direction;
          return (
            <article key={plan.id} className={`hf-plan-card${isCurrent ? ' is-active' : ''}`}>
              <div className="hf-plan-card-top">
                <span className="hf-plan-kicker">
                  {bilQuranTrackLabel(plan.track, isEn)} · {copy.dailyPaceLabel}
                </span>
                <div className="hf-plan-duration">{copy.durationLabel}</div>
                <h3>{copy.title}</h3>
                <p className="hf-plan-sub">{copy.subtitle}</p>
              </div>

              <div className="hf-plan-preview-line">
                <CalendarDays size={15} aria-hidden="true"/>
                <span>
                  {sample?.firstStep
                    ? (isEn ? `Day 1: ${localizedStepSummary(asset, sample.firstStep, true)}` : `اليوم 1: ${localizedStepSummary(asset, sample.firstStep, false)}`)
                    : (isEn ? `Duration: ${copy.durationLabel}` : `المدة: ${copy.durationLabel}`)}
                  {sample?.totalDays ? (isEn ? ` · ${toLatinDigits(sample.totalDays)} portions` : ` · ${toLatinDigits(sample.totalDays)} مقررًا`) : ''}
                </span>
              </div>

              <div className="hf-plan-card-actions">
                <button
                  type="button"
                  className="hf-ghost"
                  onClick={() => { setPreviewPlanId(plan.id); setPreviewLimit(14); }}
                >
                  <BookOpen size={16} aria-hidden="true"/> {isEn ? 'Preview Schedule' : 'معاينة الجدول'}
                </button>
                <button
                  type="button"
                  className="hf-ok"
                  onClick={() => onActivatePlan(plan, direction, isCurrent ? activePlan.currentIndex : 0)}
                >
                  {isCurrent
                    ? <><Check size={16} aria-hidden="true"/> {isEn ? 'Continue Plan' : 'متابعة الخطة'}</>
                    : isSamePlanOtherDir
                      ? (isEn ? 'Switch Direction' : 'تبديل للاتجاه المختار')
                      : <>{isEn ? 'Select & Start' : 'اعتماد والبدء'} {isEn ? <ChevronRight size={16} aria-hidden="true"/> : <ChevronLeft size={16} aria-hidden="true"/>}</>}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
