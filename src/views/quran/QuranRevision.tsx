import {useMemo,useState} from 'react';
import {CalendarClock, CheckCircle2, RotateCcw, BookOpen, Shield, Target} from 'lucide-react';
import type {QuranAsset, QuranLearningState} from '../../quran/types';
import {applyReview, dateKey, duePassages, memorizationStats} from '../../quran/learning';
import {uid} from '../../id';
import PassagePractice from './PassagePractice';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useLocale} from '../../i18n/locale';
import {localizedRefLabel, weekdayLabel} from './i18n-helpers';

type Props = {
  asset: QuranAsset;
  state: QuranLearningState;
  onState: (next: QuranLearningState) => void;
  notify: (text: string) => void;
  /** يفتح مسار إنشاء خطة الحفظ الحقيقي (شاشة الحفظ ومصحفها) بدل زر ميّت. */
  onCreatePlan: () => void;
};

export default function QuranRevision({asset, state, onState, notify, onCreatePlan}: Props) {
  const isEn = useLocale() === 'en';
  const [selected, setSelected] = useState<string | null>(null);
  const passes = useMemo(() => state.passages.filter(passage => passage.contentType === 'quran' && (passage.reviewCount > 0 || passage.state !== 'new')), [state.passages]);
  const due = duePassages(passes);
  const upcoming = passes.filter(passage => passage.dueDate && passage.dueDate > dateKey())
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '')).slice(0, 20);
  const stats = memorizationStats(passes, state.revisionEvents);
  const active = passes.find(passage => passage.id === selected) ?? due[0];

  const rate = (passageId: string, quality: number) => {
    const target = passes.find(passage => passage.id === passageId);
    if (!target) return;
    const result = applyReview(target, quality);
    onState({
      ...state,
      passages: state.passages.map(passage => passage.id === target.id ? result.passage : passage),
      revisionEvents: [{...result.event, id: uid()}, ...state.revisionEvents].slice(0, 1000),
      updatedAt: new Date().toISOString()
    });
    setSelected(null);
    notify(result.event.outcome === 'failed'
      ? (isEn ? "Passage returned to today's review list." : 'أُعيد المقطع إلى قائمة المراجعة اليوم.')
      : (isEn
        ? `Recall succeeded; next review in ${toLatinDigits(result.passage.intervalDays)} ${result.passage.intervalDays === 1 ? 'day' : 'days'}.`
        : `نجح الاسترجاع؛ المراجعة القادمة بعد ${toLatinDigits(result.passage.intervalDays)} يومًا.`));
  };

  const markAgain = (passageId: string) => {
    onState({
      ...state,
      passages: state.passages.map(passage => passage.id === passageId ? {...passage, state: 'needs_revision', dueDate: dateKey(), updatedAt: new Date().toISOString()} : passage),
      updatedAt: new Date().toISOString()
    });
    notify(isEn ? 'Passage returned to your review list.' : 'أُعيد المقطع إلى قائمة المراجعة.');
  };

  const successRate = stats.totalEvents ? stats.successRate : 0;
  const hasPlans = passes.length > 0;
  const scheduleSteps = isEn ? ['Immediate', '1d', '3d', '7d', '14d', '30d'] : ['فور الحفظ','يوم','3 أيام','7','14','30'];

  return <div className="quran-revision">
    <div className="quran-section-head">
      <div>
        <span className="eyebrow">{isEn ? 'Quran Revision' : 'مراجعة القرآن'}</span>
        <h2>{isEn ? 'Spaced Revision' : 'المراجعة المتباعدة'}</h2>
        <p>{isEn ? 'Immediately after memorizing, then after 1, 3, 7, 14, and 30 days.' : 'فور الحفظ، ثم بعد يوم و3 و7 و14 و30 يومًا.'}</p>
      </div>
    </div>

    <div className="rev-schedule-strip" aria-label={isEn ? 'Revision intervals' : 'جدول المراجعة'}>
      {scheduleSteps.map((step, index, arr) => (
        <div className="rev-schedule-step" key={step}>
          <span className="rev-schedule-dot" aria-hidden="true"/>
          <span className="rev-schedule-label">{step}</span>
          {index < arr.length - 1 && <span className="rev-schedule-line" aria-hidden="true"/>}
        </div>
      ))}
    </div>

    <div className="quran-stat-grid rev-stat-grid">
      <div className="panel rev-stat-card">
        <div className="rev-stat-icon" aria-hidden="true"><CalendarClock size={20}/></div>
        <span className="rev-stat-label">{isEn ? 'Due Today' : 'مستحق اليوم'}</span>
        <strong className="rev-stat-value">{toLatinDigits(due.length)}</strong>
        <small className="rev-stat-caption">{isEn ? 'passages' : 'مقطعًا'}</small>
      </div>
      <div className="panel rev-stat-card">
        <div className="rev-stat-icon" aria-hidden="true"><BookOpen size={20}/></div>
        <span className="rev-stat-label">{isEn ? 'Memorized Ayahs' : 'آيات محفوظة'}</span>
        <strong className="rev-stat-value">{toLatinDigits(stats.memorizedVerses)}</strong>
        <small className="rev-stat-caption">{isEn ? 'ayahs' : 'آية'}</small>
      </div>
      <div className="panel rev-stat-card">
        <div className="rev-stat-icon" aria-hidden="true"><Shield size={20}/></div>
        <span className="rev-stat-label">{isEn ? 'Mastered' : 'راسخ'}</span>
        <strong className="rev-stat-value">{toLatinDigits(stats.masteredVerses)}</strong>
        <small className="rev-stat-caption">{isEn ? 'ayahs' : 'آية'}</small>
        {stats.memorizedVerses > 0 && (
          <div className="rev-progress-bar" aria-hidden="true">
            <div className="rev-progress-fill" style={{width: `${Math.round((stats.masteredVerses / stats.memorizedVerses) * 100)}%`}}/>
          </div>
        )}
      </div>
      <div className="panel rev-stat-card">
        <div className="rev-stat-icon" aria-hidden="true"><Target size={20}/></div>
        <span className="rev-stat-label">{isEn ? 'Review Success Rate' : 'نسبة نجاح المراجعة'}</span>
        <div className="rev-ring-wrap">
          <svg className="rev-ring" viewBox="0 0 64 64" aria-hidden="true">
            <circle className="rev-ring-track" cx="32" cy="32" r="26"/>
            <circle className="rev-ring-fill" cx="32" cy="32" r="26" style={{strokeDasharray: `${2 * Math.PI * 26}`, strokeDashoffset: `${2 * Math.PI * 26 * (1 - successRate / 100)}`}}/>
          </svg>
          <strong className="rev-ring-value">{toLatinDigits(successRate)}%</strong>
        </div>
        <small className="rev-stat-caption">{stats.totalEvents ? (isEn ? `${toLatinDigits(stats.totalEvents)} attempts` : `${toLatinDigits(stats.totalEvents)} محاولة`) : (isEn ? 'No attempts yet' : 'لا توجد محاولات بعد')}</small>
      </div>
    </div>

    <div className="quran-two-col">
      <section className="panel">
        <h3><CalendarClock size={18}/> {isEn ? "Today's Queue" : 'قائمة اليوم'}</h3>
        {due.length === 0 ? (
          <div className="rev-empty-state">
            <div className="rev-empty-icon" aria-hidden="true"><CheckCircle2 size={28}/></div>
            <p>{isEn ? 'No passages due today' : 'لا مقاطع مستحقة اليوم'}</p>
            <small>{isEn ? 'Continue your Hifz plan or preview upcoming reviews below.' : 'تابع خطة الحفظ أو راجع ما هو قادم أدناه.'}</small>
          </div>
        ) : <ul className="quran-passage-list">
          {due.map(passage => <li key={passage.id}>
            <button className={active?.id === passage.id ? 'active' : ''} onClick={() => setSelected(passage.id)}>
              <span>
                <strong>{passage.surah != null && passage.ayahStart != null ? localizedRefLabel(asset, passage.surah, passage.ayahStart, passage.ayahEnd, isEn) : (isEn ? 'Passage' : 'مقطع')}</strong>
                <small>
                  {passage.state === 'needs_revision' ? (isEn ? 'Needs Review' : 'يحتاج مراجعة') : passage.state === 'learning' ? (isEn ? 'First Review' : 'مراجعة أولى') : (isEn ? 'Review' : 'مراجعة')}
                  {' · '}
                  {isEn ? `Reviewed ${toLatinDigits(passage.reviewCount)}× · ${toLatinDigits(passage.lapses)} lapses` : `تكرر ${toLatinDigits(passage.reviewCount)} مرة · تعثر ${toLatinDigits(passage.lapses)}`}
                </small>
              </span>
            </button>
            <div className="rev-row-actions">
              <button className="rev-btn-success" onClick={() => rate(passage.id, 4)}><CheckCircle2 size={15}/> {isEn ? 'Reviewed' : 'راجعته'}</button>
              <button className="rev-btn-fail" onClick={() => markAgain(passage.id)}><RotateCcw size={15}/> {isEn ? 'Repeat' : 'أعد'}</button>
            </div>
          </li>)}
        </ul>}
      </section>

      <section className="panel">
        <h3>{isEn ? 'Upcoming' : 'القادم'}</h3>
        {upcoming.length === 0 ? (
          <div className="rev-empty-state">
            <div className="rev-empty-icon" aria-hidden="true"><CalendarClock size={28}/></div>
            <p>{isEn ? 'No upcoming scheduled reviews' : 'لا مراجعات مجدولة قادمة'}</p>
            <small>{isEn ? 'Scheduled reviews will appear here after you memorize new passages.' : 'ستظهر هنا المراجعات بعد حفظ مقاطع جديدة.'}</small>
          </div>
        ) : <ul className="quran-mini-list">
          {upcoming.map(passage => <li key={passage.id}>
            <span>{passage.surah != null && passage.ayahStart != null ? localizedRefLabel(asset, passage.surah, passage.ayahStart, passage.ayahEnd, isEn) : (isEn ? 'Passage' : 'مقطع')}</span>
            <small>{passage.dueDate} · {weekdayLabel(new Date(`${passage.dueDate}T12:00:00`).getDay(), isEn, true)}</small>
          </li>)}
        </ul>}
      </section>
    </div>

    {!hasPlans && <section className="panel rev-cta-banner">
      <div className="rev-cta-icon" aria-hidden="true"><BookOpen size={22}/></div>
      <div className="rev-cta-text">
        <strong>{isEn ? 'Create a Hifz Plan' : 'أنشئ خطة حفظ'}</strong>
        <p>{isEn ? 'Start memorizing short passages and retain them with spaced revision.' : 'ابدأ بحفظ مقاطع قصيرة وتابعها بنظام المراجعة المتباعدة.'}</p>
      </div>
      <button type="button" className="primary rev-cta-btn" onClick={onCreatePlan}>{isEn ? 'Create Hifz Plan' : 'إنشاء خطة حفظ'}</button>
    </section>}

    {active ? <section className="panel">
      <PassagePractice asset={asset} passage={active} notify={notify} onRate={quality => rate(active.id, quality)}/>
    </section> : <section className="panel quran-revision-empty">
      <CheckCircle2 size={26}/><p>{isEn ? 'Create a Hifz plan and complete a passage for it to appear here when due.' : 'أنشئ خطة حفظ وأتمّ مقطعًا ليظهر هنا في موعده.'}</p>
    </section>}
  </div>;
}
