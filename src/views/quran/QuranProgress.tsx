import {useMemo} from 'react';
import {dashboard} from '../../quran-mastery/planning';
import {loadMasteryState} from '../../quran-mastery/storage';
import {BookOpen, Brain, Clock3, Sparkles, Trash2, TrendingUp} from 'lucide-react';
import type {QuranAsset, QuranLearningState} from '../../quran/types';
import {
  consistency, masteredJuzCount, memorizationStats, planProgress, readingStats, dateKey
} from '../../quran/learning';
import {EmptyNote, ProgressBar} from './ui';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useLocale} from '../../i18n/locale';
import {localizedRefLabel, routineKindLabel} from './i18n-helpers';

type Props = {
  rootMemorization?: {memorizedVerses: number; masteredVerses: number};
  asset: QuranAsset;
  state: QuranLearningState;
  onState: (next: QuranLearningState) => void;
  notify: (text: string) => void;
};

export default function QuranProgress({asset, state, onState, notify, rootMemorization}: Props) {
  const isEn = useLocale() === 'en';
  const surahCounts = useMemo(() => new Map(asset.surahs.map(surah => [surah.n, surah.ayahs])), [asset]);
  const reading = readingStats(state.history);
  const rootMetrics = useMemo(() => { try { const m = dashboard(loadMasteryState()); return {memorizedVerses: m.started, masteredVerses: m.mastered}; } catch { return undefined; } }, []);
  rootMemorization = rootMemorization ?? rootMetrics;
  const legacyMemorization = memorizationStats(state.passages, state.revisionEvents, surahCounts);
  // الجلسات الجديدة محفوظة في مخزن الإتقان؛ يُعرض الأكبر من المصدرين دون جمعهما لتفادي العدّ المزدوج.
  const memorization = rootMemorization ? {...legacyMemorization, memorizedVerses: Math.max(legacyMemorization.memorizedVerses, rootMemorization.memorizedVerses), masteredVerses: Math.max(legacyMemorization.masteredVerses, rootMemorization.masteredVerses)} : legacyMemorization;
  const juz = masteredJuzCount(asset, state.passages);
  const streak = consistency(state.activityLog);
  const plans = state.plans.filter(plan => plan.contentType === 'quran');
  const recentLog = [...state.activityLog].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
  const recentEvents = [...state.revisionEvents].sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt)).slice(0, 12);

  const patch = (partial: Partial<QuranLearningState>) =>
    onState({...state, ...partial, updatedAt: new Date().toISOString()});

  return <div className="quran-progress-view">
    <div className="quran-section-head">
      <div><span className="eyebrow">{isEn ? 'Achievement Log' : 'سجل الإنجاز'}</span><h2>{isEn ? 'Your Quran & Sunnah Progress' : 'تقدمك في القرآن والسنة'}</h2></div>
    </div>

    <div className="quran-stat-grid">
      <div className="panel"><BookOpen size={20}/><span>{isEn ? 'Reading Sessions' : 'جلسات القراءة'}</span><strong>{toLatinDigits(reading.sessions)}</strong><small>{isEn ? `${toLatinDigits(reading.surahs)} surahs · ${toLatinDigits(reading.verses)} ayahs read` : `${toLatinDigits(reading.surahs)} سورة · ${toLatinDigits(reading.verses)} آية مقروءة`}</small></div>
      <div className="panel"><Brain size={20}/><span>{isEn ? 'Ayahs in Hifz' : 'آيات قيد الحفظ'}</span><strong>{toLatinDigits(memorization.memorizedVerses)}</strong><small>{isEn ? `${toLatinDigits(memorization.masteredVerses)} mastered` : `${toLatinDigits(memorization.masteredVerses)} راسخة`}</small></div>
      <div className="panel"><TrendingUp size={20}/><span>{isEn ? 'Mastered Juz' : 'الأجزاء المكتملة إتقانًا'}</span><strong>{toLatinDigits(juz)}</strong><small>{isEn ? `of ${toLatinDigits(30)} Juz` : `من ${toLatinDigits(30)} جزءًا`}</small></div>
      <div className="panel"><Clock3 size={20}/><span>{isEn ? 'Consistency' : 'الانتظام'}</span><strong>{toLatinDigits(streak.last7)}/{toLatinDigits(7)}</strong><small>{isEn ? `Last 30 days: ${toLatinDigits(streak.last30)} days` : `آخر 30 يومًا: ${toLatinDigits(streak.last30)} يومًا`}</small></div>
    </div>

    <section className="panel quran-separation">
      <div><h3>{isEn ? 'Reading vs. Mastery' : 'الفرق بين القراءة والإتقان'}</h3><p>{isEn ? '"Mastered" = successful spaced reviews after 1, 3, 7, 14, and 30 days.' : '«الراسخ» = نجاح المراجعة بعد 1 و3 و7 و14 و30 يومًا.'}</p></div>
      <div className="quran-separation-columns">
        <div><strong>{isEn ? 'Reading' : 'قراءة'}</strong><span>{isEn ? `${toLatinDigits(reading.verses)} ayahs` : `${toLatinDigits(reading.verses)} آية`}</span><small>{isEn ? 'Personal reading log' : 'سجل قراءة شخصي'}</small></div>
        <div><strong>{isEn ? 'Hifz' : 'حفظ'}</strong><span>{isEn ? `${toLatinDigits(memorization.memorizedVerses)} ayahs` : `${toLatinDigits(memorization.memorizedVerses)} آية`}</span><small>{isEn ? 'Passages started' : 'مقاطع بدأت حفظها'}</small></div>
        <div><strong>{isEn ? 'Mastery' : 'إتقان'}</strong><span>{isEn ? `${toLatinDigits(memorization.masteredVerses)} ayahs` : `${toLatinDigits(memorization.masteredVerses)} آية`}</span><small>{isEn ? 'Consistent successful reviews' : 'مراجعة ناجحة متتابعة'}</small></div>
      </div>
    </section>

    <div className="quran-two-col">
      <section className="panel">
        <h3>{isEn ? 'Hifz Plans' : 'خطط الحفظ'}</h3>
        {plans.length === 0 ? <EmptyNote>{isEn ? 'No Hifz plans yet.' : 'لا خطط حفظ بعد.'}</EmptyNote> : <ul className="quran-plan-progress">
          {plans.map(plan => {
            const progress = planProgress(plan, state.passages);
            return <li key={plan.id}>
              <div><strong>{plan.title}</strong><small>{plan.status === 'active' ? (isEn ? 'Active' : 'نشطة') : plan.status === 'paused' ? (isEn ? 'Paused' : 'موقوفة') : (isEn ? 'Completed' : 'مكتملة')} · {isEn ? `${toLatinDigits(progress.mastered)}/${toLatinDigits(progress.total)} mastered passages` : `${toLatinDigits(progress.mastered)}/${toLatinDigits(progress.total)} مقطعًا راسخًا`}</small></div>
              <ProgressBar value={progress.ratio} label={isEn ? `${plan.title} mastery` : `إتقان ${plan.title}`}/>
            </li>;
          })}
        </ul>}
      </section>

      <section className="panel">
        <h3>{isEn ? 'Review History' : 'سجل المراجعة'}</h3>
        {recentEvents.length === 0 ? <EmptyNote>{isEn ? 'No reviews recorded yet.' : 'لا مراجعات مسجلة بعد.'}</EmptyNote> : <ul className="quran-mini-list">
          {recentEvents.map(event => {
            const passage = state.passages.find(item => item.id === event.passageId);
            return <li key={event.id}>
              <span>{passage?.surah != null && passage.ayahStart != null ? localizedRefLabel(asset, passage.surah, passage.ayahStart, passage.ayahEnd, isEn) : (isEn ? 'Passage' : 'مقطع')}</span>
              <small className={event.outcome}>
                {event.outcome === 'passed' ? (isEn ? 'Passed' : 'ناجحة') : (isEn ? 'Needs Review' : 'متعثرة')} · {dateKey(new Date(event.reviewedAt))} · {isEn ? `Next in ${toLatinDigits(event.intervalDays)}d` : `التالي بعد ${toLatinDigits(event.intervalDays)} يومًا`}
              </small>
            </li>;
          })}
        </ul>}
      </section>
    </div>

    <div className="quran-two-col">
      <section className="panel">
        <h3><Sparkles size={18}/> {isEn ? 'My Private Reflections' : 'تأملاتي الخاصة'}</h3>
        <p className="muted small">{isEn ? 'Personal reflections kept private on your device — not official Tafsir.' : 'تأملات شخصية لا تُعرض على أحد، وليست تفسيرًا معتمدًا.'}</p>
        {state.reflections.length === 0 ? <EmptyNote>{isEn ? 'No saved reflections yet.' : 'لا تأملات محفوظة.'}</EmptyNote> : <ul className="quran-reflection-list">
          {state.reflections.map(reflection => <li key={reflection.id}>
            <header>
              <strong>{reflection.sourceType === 'quran' && reflection.surah != null && reflection.ayahStart != null
                ? localizedRefLabel(asset, reflection.surah, reflection.ayahStart, reflection.ayahEnd, isEn)
                : reflection.collectionKey === 'bukhari'
                  ? (isEn ? `Sahih al-Bukhari · Hadith ${reflection.hadithNumber ?? ''}` : `صحيح البخاري · حديث ${reflection.hadithNumber ?? ''}`)
                  : (isEn ? `Sahih Muslim · Hadith ${reflection.hadithNumber ?? ''}` : `صحيح مسلم · حديث ${reflection.hadithNumber ?? ''}`)}</strong>
              <span className="quran-private">{isEn ? 'Private' : 'خاص'}</span>
            </header>
            {reflection.learned && <p><b>{isEn ? 'Learned:' : 'تعلمت:'}</b> {reflection.learned}</p>}
            {reflection.meaning && <p><b>{isEn ? 'Meaning:' : 'المعنى:'}</b> {reflection.meaning}</p>}
            {reflection.action && <p><b>{isEn ? 'Action:' : 'العمل:'}</b> {reflection.action}</p>}
            {reflection.trait && <p><b>{isEn ? 'Character:' : 'الخلق:'}</b> {reflection.trait}</p>}
            {reflection.intention && <p><b>{isEn ? 'Intention:' : 'النية:'}</b> {reflection.intention}</p>}
            <button className="icon-btn" aria-label={isEn ? 'Delete reflection' : 'حذف التأمل'} onClick={() => { patch({reflections: state.reflections.filter(item => item.id !== reflection.id)}); notify(isEn ? 'Reflection deleted.' : 'حُذف التأمل.'); }}><Trash2 size={14}/></button>
          </li>)}
        </ul>}
      </section>

      <section className="panel">
        <h3>{isEn ? 'Wird Log' : 'سجل الورد'}</h3>
        {recentLog.length === 0 ? <EmptyNote>{isEn ? 'No completed Wird entries yet.' : 'لا إنجازات ورد مسجلة بعد.'}</EmptyNote> : <ul className="quran-mini-list">
          {recentLog.map(entry => <li key={`${entry.activityId}:${entry.date}`}>
            <span>{routineKindLabel(entry.kind, isEn)}</span>
            <small>{entry.date}</small>
          </li>)}
        </ul>}
      </section>
    </div>

    {state.hadithBookmarks.length > 0 && <section className="panel">
      <h3>{isEn ? 'Hadith Bookmarks' : 'علامات الحديث'}</h3>
      <ul className="quran-mini-list">{state.hadithBookmarks.map(bookmark => <li key={bookmark.id}>
        <span>{bookmark.collectionKey === 'bukhari' ? (isEn ? 'Sahih al-Bukhari' : 'صحيح البخاري') : (isEn ? 'Sahih Muslim' : 'صحيح مسلم')} · {isEn ? `Hadith ${toLatinDigits(bookmark.hadithNumber)}` : `حديث ${toLatinDigits(bookmark.hadithNumber)}`}</span>
        <button className="icon-btn" aria-label={isEn ? 'Delete Hadith bookmark' : 'حذف علامة الحديث'} onClick={() => patch({hadithBookmarks: state.hadithBookmarks.filter(item => item.id !== bookmark.id)})}><Trash2 size={14}/></button>
      </li>)}</ul>
    </section>}
  </div>;
}
