import {ArrowLeft, ArrowRight, BookOpenCheck, Sprout} from 'lucide-react';
import type {QuranAsset, QuranLearningState} from '../../quran/types';
import {journeySummary, type JourneyAction, type JourneySection} from '../../quran/journey';
import {toArabicNumber} from '../../quran/content';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useLocale} from '../../i18n/locale';
import {surahDisplayName} from './i18n-helpers';

type Props = {asset: QuranAsset | null; state: QuranLearningState; onOpen: (section: JourneySection) => void};

const dayLabel = (index: number, isEn: boolean) => {
  if (isEn) return index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : `In ${toLatinDigits(index)} days`;
  return index === 0 ? 'اليوم' : index === 1 ? 'غدًا' : `بعد ${toLatinDigits(index)} أيام`;
};

const STEP_COPY_EN: Record<JourneyAction, {title: string; hint: string}> = {
  create_plan: {title: 'Start Your Hifz Journey', hint: 'Choose a comfortable portion and steady time, and advance with mastery rather than haste.'},
  first_session: {title: 'Start Your First Hifz Session', hint: 'Your plan is ready. Begin with a short, manageable passage.'},
  review_today: {title: 'Start Today’s Revision', hint: 'Reviewing what you memorized before adding new ayahs keeps it firmly anchored.'},
  spread_backlog: {title: 'Start Today’s Revision', hint: 'A few reviews have built up—no worries. We suggest spreading them comfortably over a few days.'},
  continue_hifz: {title: 'Continue Memorizing', hint: 'No revisions due today. Continue to your next passage.'},
};

export default function QuranJourney({asset, state, onOpen}: Props) {
  const isEn = useLocale() === 'en';
  const summary = journeySummary(state, asset ?? undefined);
  const {step} = summary;
  const stepTitle = isEn ? STEP_COPY_EN[step.action].title : step.title;
  const stepHint = isEn ? STEP_COPY_EN[step.action].hint : step.hint;
  const lastActivity = state.revisionEvents[0]?.reviewedAt ?? state.history[0]?.readAt;
  const position = state.readingPosition;

  return <section className="quran-journey" aria-label={isEn ? 'My Quran Journey' : 'رحلتي مع القرآن'}>
    <div className="quran-journey-head">
      <span className="quran-journey-icon"><Sprout size={22}/></span>
      <div><span className="eyebrow">{isEn ? 'My Quran Journey' : 'رحلتي مع القرآن'}</span><h2>{stepTitle}</h2><p>{stepHint}</p></div>
      <button className="quran-journey-cta" onClick={() => onOpen(step.section)}>{stepTitle}{isEn ? <ArrowRight size={18}/> : <ArrowLeft size={18}/>}</button>
    </div>
    <dl className="quran-journey-stats">
      <div><dt>{isEn ? 'Memorized' : 'المحفوظ'}</dt><dd>{isEn ? `${toLatinDigits(summary.memorizedVerses)} ayahs` : `${toLatinDigits(summary.memorizedVerses)} آية`}</dd></div>
      <div><dt>{isEn ? 'Mastered' : 'الراسخ'}</dt><dd>{isEn ? `${toLatinDigits(summary.masteredVerses)} ayahs` : `${toLatinDigits(summary.masteredVerses)} آية`}</dd></div>
      <div><dt>{isEn ? "Today's Reviews" : 'مراجعات اليوم'}</dt><dd>{toLatinDigits(summary.dueCount)}{summary.overdueCount > 0 && <small>{isEn ? ` · ${toLatinDigits(summary.overdueCount)} overdue` : ` · متأخر ${toLatinDigits(summary.overdueCount)}`}</small>}</dd></div>
      <div><dt>{isEn ? 'Needs Reinforcement' : 'يحتاج تثبيتًا'}</dt><dd>{toLatinDigits(summary.weakCount)}</dd></div>
      <div><dt>{isEn ? 'Last Activity' : 'آخر نشاط'}</dt><dd>{lastActivity ? new Intl.DateTimeFormat(isEn ? 'en-US' : 'ar-EG-u-nu-latn', {day: 'numeric', month: 'long'}).format(new Date(lastActivity)) : (isEn ? 'Not started yet' : 'لم يبدأ بعد')}</dd></div>
      {position && asset && <div><dt>{isEn ? 'Last Read' : 'آخر قراءة'}</dt><dd>{surahDisplayName(asset, position.surah, isEn)} · {isEn ? toLatinDigits(position.ayah) : toArabicNumber(position.ayah)}</dd></div>}
    </dl>
    {summary.backlogPlan.length > 0 && <p className="quran-journey-backlog">
      <BookOpenCheck size={16}/> {isEn
        ? `Gentle review catch-up suggestion: ${summary.backlogPlan.map((count, index) => `${dayLabel(index, true)} ${toLatinDigits(count)}`).join(' · ')}. Start with what you can — nothing is lost.`
        : `اقتراح هادئ لتوزيع المراجعات: ${summary.backlogPlan.map((count, index) => `${dayLabel(index, false)} ${toLatinDigits(count)}`).join(' · ')}. ابدأ بما تستطيع، والباقي لا يضيع.`}
    </p>}
  </section>;
}
