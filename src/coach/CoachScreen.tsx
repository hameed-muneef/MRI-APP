import {useEffect, useMemo, useState} from 'react';
import {ArrowRight, CalendarCheck, Check, Sparkles, TrendingUp, X} from 'lucide-react';
import type {Task, TaskSchedule, Wird} from '../app-state';
import type {Goal} from '../goal-plan';
import type {CourseCoach} from './course';
import type {CoachSettings} from './types';
import type {DayPlan} from '../DayPlanner';
import type {DayRecords} from '../day-tracking';
import type {AchievementEntry} from '../achievement/log';
import type {MemorizationPassage} from '../quran/types';
import type {MasteryStateRoot} from '../quran-mastery/types';
import {buildSmartTodayPlan, buildWeeklyReport, type SmartCoachInput, type SmartTodayItem} from './smart';
import {localDateKey} from '../day-tracking';
import {useLocale} from '../i18n/locale';
import {ENCOURAGEMENT_OPEN_KEY, ayahLabel, pickEntry, resolveEncouragement} from './encouragement';
import {loadQuran} from '../quran/content';
import type {QuranAsset} from '../quran/types';

type Props = {
  goals: Goal[];
  tasks: Task[];
  wirds: Wird[];
  coach?: CourseCoach;
  coachSettings?: CoachSettings;
  prayers: Record<string, string>;
  dayPlan?: DayPlan;
  dayRecords?: DayRecords;
  taskSchedules: Record<string, TaskSchedule>;
  achievementLog?: AchievementEntry[];
  quranPassages?: MemorizationPassage[];
  masteryRoot?: MasteryStateRoot | null;
  onScheduleSmartItem?: (item: SmartTodayItem) => void;
  onOpenPlanTask?: (task: Task) => void;
  onBack: () => void;
};

const KEPT_KEY = 'rabbani-coach-kept-v1';
const SEEN_KEY = 'rabbani-coach-screen-seen-v1';

function readKept(): string {
  try { return localStorage.getItem(KEPT_KEY) ?? ''; } catch { return ''; }
}
function writeKept(dateKey: string) {
  try { localStorage.setItem(KEPT_KEY, dateKey); } catch {/* تخزين محلي غير متاح */}
}
function readSeen(): boolean {
  try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return true; }
}
function writeSeen() {
  try { localStorage.setItem(SEEN_KEY, '1'); } catch {/* تخزين محلي غير متاح */}
}
function bumpOpenCount(): number {
  try {
    const next = Number(localStorage.getItem(ENCOURAGEMENT_OPEN_KEY) ?? '0') + 1;
    localStorage.setItem(ENCOURAGEMENT_OPEN_KEY, String(next));
    return next;
  } catch { return 0; }
}

const reasonAr: Record<string, string> = {behind: 'متأخر عنها', deadline: 'موعدها قريب', due: 'مستحقة'};
const reasonEn: Record<string, string> = {behind: 'Behind schedule', deadline: 'Deadline soon', due: 'Due'};

export default function CoachScreen({
  goals, tasks, wirds, coach, coachSettings, prayers, dayPlan, dayRecords,
  taskSchedules, achievementLog, quranPassages = [], masteryRoot, onScheduleSmartItem, onBack,
}: Props) {
  const isEn = useLocale() === 'en';
  const now = useMemo(() => new Date(), []);
  const todayKey = localDateKey(now);
  const [kept, setKept] = useState(() => readKept() === todayKey);
  const [seen, setSeen] = useState(() => readSeen());

  const input: SmartCoachInput = {
    goals, tasks, wirds, courseCoach: coach, coachSettings, prayers, dayPlan, dayRecords,
    taskSchedules, achievementLog, quranPassages, masteryRoot, now,
  };

  const plan = useMemo(() => buildSmartTodayPlan(input), [goals, tasks, wirds, coach, coachSettings, taskSchedules, dayPlan, dayRecords, achievementLog]);
  const week = useMemo(() => buildWeeklyReport(input), [goals, tasks, wirds, coach, coachSettings, taskSchedules, dayPlan, dayRecords, achievementLog]);
  const lastWeek = useMemo(() => buildWeeklyReport({...input, now: new Date(now.getTime() - 7 * 24 * 3600_000)}), [goals, tasks, wirds, coach, coachSettings, taskSchedules, dayPlan, dayRecords, achievementLog]);

  const twoWeekDone = week.overallDone + lastWeek.overallDone;
  const twoWeekExpected = week.overallExpected + lastWeek.overallExpected;
  const adherence = twoWeekExpected > 0 ? Math.round((twoWeekDone / twoWeekExpected) * 100) : null;

  const suggestion = plan.recommended[0] ?? null;
  const lines = week.recommendations.slice(0, 3);

  const behindDays = plan.recovery.active ? Math.max(3, plan.recovery.gapDays) : 0;
  const overloaded = plan.workload.exceedsCapacity;
  const [openCount] = useState(() => bumpOpenCount());
  const [quranAsset, setQuranAsset] = useState<QuranAsset | null>(null);
  useEffect(() => {
    let alive = true;
    loadQuran().then(asset => { if (alive) setQuranAsset(asset); }).catch(() => {/* بدون بيانات قرآن تختفي البطاقة */});
    return () => { alive = false; };
  }, []);
  const encouragement = useMemo(() => {
    if (!quranAsset) return null;
    return resolveEncouragement(pickEntry({behindDays, overloaded, openCount}), quranAsset);
  }, [quranAsset, behindDays, overloaded, openCount]);

  const keepAsIs = () => { writeKept(todayKey); setKept(true); };
  const accept = () => { if (suggestion && onScheduleSmartItem) onScheduleSmartItem(suggestion); };
  const dismissIntro = () => { writeSeen(); setSeen(true); };

  return (
    <section className="coach-screen" aria-label={isEn ? 'Coach' : 'المدرّب'}>
      <header className="coach-screen-head">
        <button type="button" className="icon-btn" onClick={onBack} aria-label={isEn ? 'Back' : 'رجوع'}>
          <ArrowRight size={20} aria-hidden="true"/>
        </button>
        <div>
          <span className="eyebrow"><Sparkles size={14} aria-hidden="true"/> {isEn ? 'Coach' : 'المدرّب'}</span>
          <h2>{isEn ? 'Your coach for today' : 'مدرّبك لليوم'}</h2>
        </div>
      </header>

      {!seen && (
        <div className="coach-screen-intro" role="note">
          <button type="button" className="icon-btn" onClick={dismissIntro} aria-label={isEn ? 'Close' : 'إغلاق'}><X size={16} aria-hidden="true"/></button>
          <strong>{isEn ? 'How the coach works' : 'إزاي المدرّب بيشتغل'}</strong>
          <p>{isEn
            ? 'It reads your goals, wirds and plan tasks and proposes one realistic step inside your free time between prayers. Nothing changes unless you accept it.'
            : 'بيقرأ أهدافك وأورادك ومهام خطتك، ويقترح خطوة واحدة واقعية في وقت فراغك بين الصلوات. مفيش حاجة بتتغير غير لما توافق.'}</p>
          <button type="button" className="primary" onClick={dismissIntro}>{isEn ? 'Got it' : 'تمام'}</button>
        </div>
      )}

      {encouragement && (
        <section className="coach-screen-card coach-screen-encouragement" aria-label={isEn ? 'Encouragement' : 'تشجيع'}>
          {encouragement.text && (
            <>
              <blockquote className="coach-screen-encouragement-verse">{encouragement.text}</blockquote>
              <p className="coach-screen-encouragement-ref">
                {isEn
                  ? `${encouragement.surahNameEn} · ${ayahLabel(encouragement.ayahs ?? [], true)}`
                  : `سورة ${encouragement.surahNameAr} · ${ayahLabel(encouragement.ayahs ?? [], false)}`}
              </p>
            </>
          )}
          <p className="coach-screen-encouragement-line">{isEn ? encouragement.lineEn : encouragement.lineAr}</p>
          {encouragement.authorAr && <p className="coach-screen-encouragement-author">{encouragement.authorAr}</p>}
        </section>
      )}

      <section className="coach-screen-card" aria-label={isEn ? 'Today’s suggestion' : 'اقتراح اليوم'}>
        <h3><CalendarCheck size={17} aria-hidden="true"/> {isEn ? 'Today’s suggestion' : 'اقتراح اليوم'}</h3>
        {suggestion ? (
          kept ? (
            <p className="muted">{isEn ? 'Kept your plan as it is for today.' : 'سِبت خطتك زي ما هي النهارده.'}</p>
          ) : (
            <>
              <strong className="coach-screen-title">{suggestion.title}</strong>
              <p className="muted small">
                {(isEn ? reasonEn : reasonAr)[suggestion.reason] ?? ''}
                {suggestion.suggestedSlot ? ` · ${suggestion.suggestedSlot.label}` : ''}
                {suggestion.estimatedMinutes ? ` · ${suggestion.estimatedMinutes} ${isEn ? 'min' : 'دقيقة'}` : ''}
              </p>
              <div className="coach-screen-actions">
                <button type="button" className="primary" onClick={accept} disabled={!onScheduleSmartItem}>
                  <Check size={16} aria-hidden="true"/> {isEn ? 'Accept' : 'نفّذ الاقتراح'}
                </button>
                <button type="button" className="soft-btn" onClick={keepAsIs}>
                  {isEn ? 'Keep as is' : 'خليه كما هو'}
                </button>
              </div>
            </>
          )
        ) : (
          <p className="muted">{isEn ? 'Nothing to suggest today. Everything is on track.' : 'مفيش اقتراح النهارده، كل حاجة في مسارها.'}</p>
        )}
      </section>

      <section className="coach-screen-card" aria-label={isEn ? 'Your adherence' : 'التزامك'}>
        <h3><TrendingUp size={17} aria-hidden="true"/> {isEn ? 'Your last two weeks' : 'التزامك آخر أسبوعين'}</h3>
        {adherence === null ? (
          <p className="muted">{isEn ? 'Not enough history yet. Keep going a few days and this fills in.' : 'لسه مفيش تاريخ كافٍ. كمّل كام يوم وهيتعبّى هنا.'}</p>
        ) : (
          <>
            <div className="coach-screen-meter" role="img" aria-label={`${adherence}%`}>
              <span style={{width: `${Math.max(2, Math.min(100, adherence))}%`}}/>
            </div>
            <p className="coach-screen-meter-text">
              <strong>{adherence}%</strong>{' '}
              <span className="muted small">
                {isEn ? `${twoWeekDone} of ${twoWeekExpected} steps` : `${twoWeekDone} من ${twoWeekExpected} خطوة`}
              </span>
            </p>
          </>
        )}
      </section>

      <section className="coach-screen-card" aria-label={isEn ? 'Weekly report' : 'تقرير الأسبوع'}>
        <h3><Sparkles size={17} aria-hidden="true"/> {isEn ? 'This week' : 'تقرير الأسبوع'}</h3>
        {lines.length === 0 ? (
          <p className="muted">{isEn ? 'No notes this week.' : 'مفيش ملاحظات الأسبوع ده.'}</p>
        ) : (
          <ul className="coach-screen-lines">
            {lines.map(line => (
              <li key={line.id}>
                <strong>{line.title}</strong>
                <span>{line.body}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
