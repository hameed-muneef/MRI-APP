import {useMemo,useState} from 'react';
import {BookOpen,CalendarPlus,CheckCircle2,Clock3,Flame,Sparkles,TrendingUp} from 'lucide-react';
import type {AchievementEntry} from '../achievement/log';
import type {Task,TaskSchedule,Wird} from '../app-state';
import type {DayPlan} from '../DayPlanner';
import {timeLabel} from '../day-timing';
import type {DayRecords} from '../day-tracking';
import {localGoalDate,type Goal} from '../goal-plan';
import {loadMasteryState} from '../quran-mastery/storage';
import type {MasteryStateRoot} from '../quran-mastery/types';
import type {MemorizationPassage} from '../quran/types';
import {
  courseCoachOn,
  courseDaysDone,
  courseSuggestions,
  dismissCourse,
  setCourseCoach,
  type CourseCoach,
} from './course';
import {applyStepPeriod,coachEntitled,dismissSuggestion} from './engine';
import {applyHabitTarget,dismissHabit,type WirdWithCoach} from './habit';
import {
  buildSmartTodayPlan,
  buildWeeklyReport,
  type SmartTodayItem,
  type WeeklyRecommendation,
} from './smart';
import {COACH_MESSAGES as M} from './messages';
import type {CoachSettings} from './types';
import {useLocale} from '../i18n/locale';
import {translateUiPhrase} from '../i18n/phrase-map';

type Props={
  goals:Goal[];
  tasks:Task[];
  wirds?:Wird[];
  coach?:CourseCoach;
  coachSettings?:CoachSettings;
  prayers?:Record<string,string>;
  dayPlan?:DayPlan;
  dayRecords?:DayRecords;
  taskSchedules?:Record<string,TaskSchedule>;
  achievementLog?:AchievementEntry[];
  quranPassages?:MemorizationPassage[];
  masteryRoot?:MasteryStateRoot|null;
  onCoach:(coach:CourseCoach)=>void;
  onCoachSettings?:(settings:CoachSettings)=>void;
  onCompleteGoalStep?:(goalId:string,stepId:string)=>void;
  onCompleteCourseTask?:(taskId:string)=>void;
  onCompleteWird?:(wirdId:string)=>void;
  onScheduleSmartItem?:(item:SmartTodayItem)=>void;
  onUpdateGoal?:(goal:Goal)=>void;
  onUpdateWird?:(wird:WirdWithCoach)=>void;
  onOpenPlanTask?:(task:Task)=>void;
  onOpenHifzTask?:(hifz:NonNullable<Task['hifz']>)=>void;
  onOpenQuran?:()=>void;
  onOpenWirds?:()=>void;
};

const reasonAr={behind:'تأخّرت عنها',deadline:'موعدها قريب',due:'مستحقة'} as const;
const reasonEn={behind:'Behind schedule',deadline:'Deadline soon',due:'Due'} as const;
const periodAr={daily:'يومي',weekly:'أسبوعي',monthly:'شهري'} as const;
const periodEn={daily:'Daily',weekly:'Weekly',monthly:'Monthly'} as const;

const HOWTO_KEY='rabbani-coach-howto-v2';

/** Static note about the suggestions. Shown once, then reachable from a small link. No questions, no steps to activate. */
export function CoachAboutNote({variant='inline'}:{variant?:'inline'|'pill'}={}){
  const isEn=useLocale()==='en';
  const [open,setOpen]=useState(()=>{if(variant==='pill')return false;try{return localStorage.getItem(HOWTO_KEY)!=='1'}catch{return false}});
  const aboutNote=[
    {title:M.howtoAboutTitle.text({}),text:M.howtoAboutBody.text({})},
    {title:M.howtoPlanTitle.text({}),text:M.howtoPlanBody.text({})},
    {title:M.howtoRecoveryTitle.text({}),text:M.howtoRecoveryBody.text({})},
    {title:M.howtoAboutTitle.text({}),text:M.howtoTurnOff.text({})},
  ];
  const close=()=>{try{localStorage.setItem(HOWTO_KEY,'1')}catch{/* ignore */}setOpen(false)};
  if(!open)return variant==='pill'
    ? <button type="button" className="home-coach-entry" onClick={()=>setOpen(true)} aria-label={aboutNote[0].title}><Sparkles size={18} aria-hidden="true"/><strong>{isEn?'Coach':'المدرّب'}</strong></button>
    : <button type="button" className="soft-btn coach-howto-trigger" onClick={()=>setOpen(true)}>{aboutNote[0].title}</button>;
  const card = <div className="goal-coach-card" role="note" aria-label={aboutNote[0].title}>
    <button type="button" className="icon-btn" aria-label={isEn?'Close':'إغلاق'} onClick={close} style={{float:isEn?'right':'left'}}>✕</button>
    <strong>{aboutNote[0].title}</strong>
    <p>{aboutNote[0].text}</p>
    <p>{aboutNote[1].text}</p>
    <p>{aboutNote[2].text}</p>
    <p className="muted small">{aboutNote[3].text}</p>
    <div className="counter-actions"><button type="button" className="primary" onClick={close}>{isEn?'Done':'تم'}</button></div>
  </div>;
  return variant==='pill'
    ? <div className="coach-howto-modal" role="dialog" aria-modal="true" aria-label={aboutNote[0].title}>{card}</div>
    : card;
}

export default function CoachToday({
  goals,
  tasks,
  wirds=[],
  coach,
  coachSettings,
  prayers={},
  dayPlan,
  dayRecords,
  taskSchedules={},
  achievementLog,
  quranPassages=[],
  masteryRoot,
  onCoach,
  onCoachSettings,
  onCompleteGoalStep,
  onCompleteCourseTask,
  onCompleteWird,
  onScheduleSmartItem,
  onUpdateGoal,
  onUpdateWird,
  onOpenPlanTask,
  onOpenHifzTask,
  onOpenQuran,
  onOpenWirds,
}:Props){
  const locale=useLocale();
  const isEn=locale==='en';
  const [tab,setTab]=useState<'today'|'weekly'>('today');
  const [showDeferred,setShowDeferred]=useState(false);

  const resolvedMastery=useMemo(()=>{
    if(masteryRoot!==undefined)return masteryRoot;
    try{return loadMasteryState()}catch{return null}
  },[masteryRoot,tasks,quranPassages]);

  if(!coachEntitled())return null;

  const n=(v:number)=>v.toLocaleString(isEn?'en-US':'ar-EG-u-nu-latn');
  const pctSuffix=isEn?'%':'٪';
  const tr=(s:string)=>isEn?(translateUiPhrase(s)??s):s;
  const reason=isEn?reasonEn:reasonAr;
  const period=isEn?periodEn:periodAr;

  const now=new Date();
  const todayKey=localGoalDate(now);
  const globalOn=Boolean(coachSettings?.globalEnabled);
  const courseOn=courseCoachOn(coach,coachSettings);

  const smartInput={
    goals,
    tasks,
    wirds,
    courseCoach:coach,
    coachSettings,
    prayers,
    dayPlan,
    dayRecords,
    taskSchedules,
    achievementLog,
    quranPassages,
    masteryRoot:resolvedMastery,
    now,
  };

  const plan=buildSmartTodayPlan(smartInput);
  const report=tab==='weekly'?buildWeeklyReport(smartInput):null;
  const warnings=courseSuggestions(coach,now,coachSettings);
  const topQuranTask=plan.quran.topDueTaskId?tasks.find(t=>t.id===plan.quran.topDueTaskId):undefined;

  const toggleCourse=(checked:boolean)=>{
    if(globalOn)onCoach(setCourseCoach(coach,checked,now,checked?'inherit':'off'));
    else onCoach(setCourseCoach(coach,checked,now));
  };

  const dismissRecoveryToday=()=>{
    if(!onCoachSettings)return;
    onCoachSettings({
      ...(coachSettings??{globalEnabled:globalOn,enabledAt:todayKey}),
      recovery:{
        startedAt:coachSettings?.recovery?.startedAt??todayKey,
        dismissedUntil:todayKey,
      },
    });
  };

  const dismissWeeklyRec=(id:string)=>{
    if(!onCoachSettings)return;
    const prev=coachSettings?.dismissedWeekly??[];
    onCoachSettings({
      ...(coachSettings??{globalEnabled:globalOn,enabledAt:todayKey}),
      dismissedWeekly:[...prev.filter(x=>x!==id),id].slice(-60),
    });
  };

  const acceptWeeklyRec=(rec:WeeklyRecommendation)=>{
    if(rec.kind==='goal-suggestion'&&rec.goal&&rec.suggestion?.stepId&&rec.suggestion.to&&onUpdateGoal){
      onUpdateGoal(dismissSuggestion(applyStepPeriod(rec.goal,rec.suggestion.stepId,rec.suggestion.to),rec.suggestion.id));
    }else if(rec.kind==='habit-suggestion'&&rec.wird&&rec.habitSuggestion?.target!==undefined&&onUpdateWird){
      onUpdateWird(dismissHabit(applyHabitTarget(rec.wird,rec.habitSuggestion.target),rec.habitSuggestion.id));
    }
    dismissWeeklyRec(rec.id);
  };

  const dismissWeeklyAction=(rec:WeeklyRecommendation)=>{
    if(rec.kind==='goal-suggestion'&&rec.goal&&rec.suggestion&&onUpdateGoal){
      onUpdateGoal(dismissSuggestion(rec.goal,rec.suggestion.id));
    }else if(rec.kind==='habit-suggestion'&&rec.wird&&rec.habitSuggestion&&onUpdateWird){
      onUpdateWird(dismissHabit(rec.wird,rec.habitSuggestion.id));
    }else if(rec.kind==='course-warning'&&coach){
      onCoach(dismissCourse(coach,rec.id));
    }
    dismissWeeklyRec(rec.id);
  };

  const renderItem=(item:SmartTodayItem)=>{
    const matchingTask=item.source==='course'?tasks.find(t=>t.id===item.stepId):undefined;
    const matchingWird=item.source==='habit'?wirds.find(w=>w.id===item.stepId):undefined;
    return <li key={`${item.source}-${item.stepId}`} className="coach-today-item">
      <div className="coach-item-main">
        <div className="coach-item-copy">
          <strong>{tr(item.title)}</strong>
          <span className="muted small"> · {M.minutesEstimate.text({minutes:item.estimatedMinutes})}</span>
          <span className="muted small"> · {tr(item.goalTitle)} · {period[item.period]} · {reason[item.reason]}</span>
          {item.scheduledTimeToday?(
            <div className="coach-item-slot is-scheduled">
              <Clock3 size={13} aria-hidden="true"/>
              <span>{isEn?`Scheduled today at ${timeLabel(item.scheduledTimeToday,locale)}`:`مجدولة اليوم الساعة ${timeLabel(item.scheduledTimeToday,locale)}`}</span>
            </div>
          ):item.scheduledDate?(
            <div className="coach-item-slot is-scheduled">
              <Clock3 size={13} aria-hidden="true"/>
              <span>{isEn?`Scheduled on ${item.scheduledDate}`:`مجدولة بتاريخ ${item.scheduledDate}`}</span>
            </div>
          ):item.suggestedSlot?(
            <div className="coach-item-slot">
              <Clock3 size={13} aria-hidden="true"/>
              <span>
                {isEn
                  ?`Suggested: ${tr(item.suggestedSlot.label)} (${timeLabel(item.suggestedSlot.startTime,locale)} · ${n(item.suggestedSlot.freeMinutes)} min)`
                  :`المقترح: ${item.suggestedSlot.label} (${timeLabel(item.suggestedSlot.startTime,locale)} · ${n(item.suggestedSlot.freeMinutes)} د)`}
              </span>
            </div>
          ):null}
        </div>
        <div className="coach-item-actions">
          {matchingTask?.plan&&onOpenPlanTask&&(
            <button type="button" className="soft-btn coach-action-btn" onClick={()=>onOpenPlanTask(matchingTask)}>
              {matchingTask.plan.kind==='day'
                ?(isEn?'Start Lesson':'ابدأ المقرر')
                :(isEn?'Start Revision':'ابدأ المراجعة')}
            </button>
          )}
          {matchingTask?.hifz&&onOpenHifzTask&&(
            <button type="button" className="soft-btn coach-action-btn" onClick={()=>onOpenHifzTask(matchingTask.hifz!)}>
              {isEn?'Start Recitation':'ابدأ التسميع'}
            </button>
          )}
          {item.source==='habit'&&!onCompleteWird&&onOpenWirds&&(
            <button type="button" className="soft-btn coach-action-btn" onClick={onOpenWirds}>{isEn?'Open':'فتح'}</button>
          )}
          {!item.scheduledTimeToday&&item.suggestedSlot&&onScheduleSmartItem&&(
            <button type="button" className="soft-btn coach-action-btn" onClick={()=>onScheduleSmartItem(item)}>
              <CalendarPlus size={14} aria-hidden="true"/>
              <span>{isEn?'Schedule Today':'جدولة في يومي'}</span>
            </button>
          )}
          {((item.source==='goal'&&onCompleteGoalStep)||(item.source==='course'&&onCompleteCourseTask)||(item.source==='habit'&&onCompleteWird))&&(
            <button
              type="button"
              className="primary coach-action-btn"
              onClick={()=>{
                if(item.source==='goal')onCompleteGoalStep?.(item.goalId,item.stepId);
                else if(item.source==='course')onCompleteCourseTask?.(item.stepId);
                else if(item.source==='habit')onCompleteWird?.(item.stepId);
              }}
            >
              <CheckCircle2 size={14} aria-hidden="true"/>
              <span>
                {matchingWird
                  ?(isEn?`Complete (${n(matchingWird.target)})`:`إتمام (${n(matchingWird.target)})`)
                  :(isEn?'Complete':'إنجاز')}
              </span>
            </button>
          )}
        </div>
      </div>
    </li>;
  };

  return <section className="panel coach-today" aria-label={isEn?'Today’s Suggestions':'اقتراحات اليوم'}>
    <div className="coach-today-header">
      <div className="coach-today-brand">
        <span className="coach-today-icon" aria-hidden="true"><Sparkles size={18}/></span>
        <div>
          <strong className="coach-today-heading">{isEn?'Today’s Suggestions':'اقتراحات اليوم'}</strong>
          <small className="muted coach-today-sub">{isEn?'Works offline · Suggestions only':'تعمل دون اتصال · اقتراحات فقط'}</small>
        </div>
      </div>
    </div>

    <div className="coach-controls-row">
      <label className="goal-coach-switch">
        <input type="checkbox" role="switch" aria-label={isEn?'Enable smart suggestions for course tasks':'تفعيل الاقتراحات الذكية لمهام المقرر'} checked={courseOn} onChange={e=>toggleCourse(e.target.checked)}/>
        <Sparkles size={15}/>
        <span>{isEn?'Smart suggestions for course tasks':'اقتراحات ذكية لمهام المقرر'}</span>
      </label>
      <CoachAboutNote/>
    </div>

    <div className="coach-tabs" role="tablist" aria-label={isEn?'Smart system view':'عرض النظام الذكي'}>
      <button type="button" role="tab" aria-selected={tab==='today'} className={tab==='today'?'primary':'soft-btn'} onClick={()=>setTab('today')}>
        {isEn?'Today’s Plan':'خطة اليوم'}{plan.anyCoachOn&&plan.recommended.length>0?` (${n(plan.recommended.length)})`:''}
      </button>
      <button type="button" role="tab" aria-selected={tab==='weekly'} className={tab==='weekly'?'primary':'soft-btn'} onClick={()=>setTab('weekly')}>
        <TrendingUp size={15} aria-hidden="true"/>
        <span>{isEn?'Weekly Report':'التقرير الأسبوعي'}</span>
      </button>
    </div>

    {tab==='today'&&<>
      {!plan.anyCoachOn&&(
        <div className="coach-empty-invite">
          <p className="muted small">{M.uiInvite.text({})}</p>
        </div>
      )}

      {plan.anyCoachOn&&<>
        <div className="coach-status-strip">
          {courseOn&&(
            <span>
              {isEn
                ?<>Completed <strong>{n(courseDaysDone(coach,now,coachSettings))}</strong> of the last 7 days in course</>
                :<>أنجزت <strong>{n(courseDaysDone(coach,now,coachSettings))}</strong> من آخر 7 أيام في المقرر</>}
            </span>
          )}
          <span>
            {isEn
              ?<>Suggested capacity today: <strong>{n(plan.budget)}</strong> steps</>
              :<>السعة المقترحة اليوم: <strong>{n(plan.budget)}</strong> خطوات</>}
          </span>
          {plan.patterns.peakWindowLabel&&(
            <span>
              {isEn
                ?<>Your peak time: <strong>{tr(plan.patterns.peakWindowLabel)}</strong></>
                :<>وقت ذروتك: <strong>{plan.patterns.peakWindowLabel}</strong></>}
            </span>
          )}
        </div>

        {(plan.workload.level!=='ok'||plan.workload.exceedsCapacity)&&(
          <div className="goal-coach-card coach-workload-card" role="region" aria-label={isEn?'Workload notice':'تنبيه الحمل'}>
            <div className="coach-callout-head">
              <Clock3 size={17} aria-hidden="true"/>
              <strong>{isEn?'Workload Notice':'تنبيه الحمل'}</strong>
            </div>
            {plan.workload.level==='over'&&<p>{M.workloadOver.text({planned:plan.workload.plannedMinutes,free:plan.workload.freeMinutes})}</p>}
            {plan.workload.level==='tight'&&<p>{M.workloadTight.text({planned:plan.workload.plannedMinutes,free:plan.workload.freeMinutes})}</p>}
            {plan.workload.exceedsCapacity&&<p>{M.workloadOverCapacity.text({})}</p>}
            <p className="muted small">{M.workloadNoHistory.text({})}</p>
          </div>
        )}

        {plan.recovery.active&&(
          <div className="goal-coach-card coach-recovery-card" role="region" aria-label={isEn?'Gentle restart':'عودة هادئة'}>
            <div className="coach-callout-head">
              <Flame size={17} aria-hidden="true"/>
              <strong>
                {isEn
                  ?`Gentle Restart · Day ${n(plan.recovery.dayNumber)} of 3 (half usual load)`
                  :`عودة هادئة · اليوم ${n(plan.recovery.dayNumber)} من 3 (نصف الحمل المعتاد)`}
              </strong>
            </div>
            <p>{M.uiRecoveryNote.text({gap: plan.recovery.gapDays, limit: plan.recovery.dailyLimit})}</p>
            {onCoachSettings&&(
              <div className="goal-coach-actions">
                <button type="button" className="soft-btn" onClick={dismissRecoveryToday}>
                  {isEn?'Show Full Load Today':'عرض الحمل الكامل اليوم'}
                </button>
              </div>
            )}
          </div>
        )}

        {plan.quran.message&&(
          <div className="goal-coach-card coach-quran-card" role="region" aria-label={isEn?'Memorization and revision guidance':'توجيه الحفظ والمراجعة'}>
            <div className="coach-callout-head">
              <BookOpen size={17} aria-hidden="true"/>
              <strong>{isEn?'Consolidate Memorization First':'تثبيت المحفوظ أولًا'}</strong>
            </div>
            <p>{plan.quran.message}</p>
            {(topQuranTask&&onOpenPlanTask)||onOpenQuran?(
              <div className="goal-coach-actions">
                <button
                  type="button"
                  className="soft-btn"
                  onClick={()=>{
                    if(topQuranTask&&onOpenPlanTask)onOpenPlanTask(topQuranTask);
                    else onOpenQuran?.();
                  }}
                >
                  {isEn?'Start Revision & Consolidation':'ابدأ المراجعة والتثبيت'}
                </button>
              </div>
            ):null}
          </div>
        )}

        {plan.coldStart.slice(0,2).map(c=>(
          <div className="goal-coach-card" key={c.id}>
            <strong>{c.title}</strong>
            <p>{c.detail}</p>
          </div>
        ))}
      </>}

      {warnings.map(w=>(
        <div className="goal-coach-card" role="group" aria-label={isEn?'Smart suggestion':'اقتراح ذكي'} key={w.id}>
          <p>{M.uiCourseLate.text({title: w.stepId==='course-month'?M.courseMonthTitle.text({}):M.courseWeekTitle.text({})})}</p>
          <div className="goal-coach-actions">
            <button type="button" className="soft-btn" onClick={()=>coach&&onCoach(dismissCourse(coach,w.id))}>{isEn?'Got it':'تمام'}</button>
          </div>
        </div>
      ))}

      {plan.recommended.length>0&&(
        <>
          <h2 className="coach-today-title">{isEn?'Start Here':'ابدأ من هنا'}</h2>
          <ol className="coach-today-list">
            {plan.recommended.map(renderItem)}
          </ol>
        </>
      )}

      {plan.deferred.length>0&&(
        <div className="coach-deferred-wrap">
          <button type="button" className="soft-btn" onClick={()=>setShowDeferred(v=>!v)}>
            {showDeferred
              ?(isEn?`Hide deferred steps (${n(plan.deferred.length)})`:`إخفاء المهام المؤجلة (${n(plan.deferred.length)})`)
              :(isEn?`Deferred steps to lighten today (${n(plan.deferred.length)})`:`بقية الخطوات المؤجلة لتخفيف اليوم (${n(plan.deferred.length)})`)}
          </button>
          {showDeferred&&(
            <ol className="coach-today-list is-deferred">
              {plan.deferred.map(renderItem)}
            </ol>
          )}
        </div>
      )}

      {plan.anyCoachOn&&plan.freeSlots.length>0&&(
        <details className="coach-slots-details">
          <summary>
            {isEn
              ?`Available slots between prayers today (${n(plan.freeSlots.length)})`
              :`الأوقات المتاحة بين الصلوات اليوم (${n(plan.freeSlots.length)})`}
          </summary>
          <ul className="coach-slots-list">
            {plan.freeSlots.map(slot=>(
              <li key={slot.id} className={slot.inWorkHours?'is-work':''}>
                <strong>{tr(slot.label)}</strong>
                <span>
                  {timeLabel(slot.startTime,locale)} – {timeLabel(slot.endTime,locale)} ({n(slot.freeMinutes)} {isEn?'min':'د'})
                  {slot.inWorkHours?(isEn?' · during work hours':' · ضمن ساعات العمل'):''}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>}

    {tab==='weekly'&&report&&(
      <div className="coach-weekly-report" aria-label={isEn?'Smart weekly report':'التقرير الأسبوعي الذكي'}>
        <div className="coach-kpi-grid">
          <div className="coach-kpi-card">
            <small>{isEn?'Overall Consistency (7 days)':'الالتزام العام (7 أيام)'}</small>
            <strong>{report.overallRate===null?'—':`${n(Math.round(report.overallRate*100))}${pctSuffix}`}</strong>
            <span>{n(report.overallDone)} {isEn?'of':'من'} {n(report.overallExpected)}</span>
          </div>
          {report.pillars.map(p=>(
            <div className="coach-kpi-card" key={p.id}>
              <small>{tr(p.label)}</small>
              <strong>{p.rate===null?'—':`${n(Math.round(p.rate*100))}${pctSuffix}`}</strong>
              <span>
                {p.activeCount===0
                  ?(isEn?'Inactive':'غير مفعّل')
                  :`${n(p.done)} ${isEn?'of':'من'} ${n(p.expected)}`}
              </span>
            </div>
          ))}
        </div>

        <div className="goal-coach-card coach-rhythm-card">
          <strong>{isEn?'Personal Rhythm Analysis':'تحليل الإيقاع الشخصي'}</strong>
          <p>
            {report.patterns.peakWindowLabel?M.rhythmPeak.text({window: tr(report.patterns.peakWindowLabel)}):M.rhythmNoPeak.text({})}
            {report.patterns.weakestWeekdayLabel?M.rhythmWeakDay.text({day: tr(report.patterns.weakestWeekdayLabel)}):''}
            {M.rhythmCapacity.text({capacity: report.patterns.estimatedCapacity})}
          </p>
        </div>

        {report.recommendations.length===0?(
          <p className="muted small">{M.noRecommendations.text({})}</p>
        ):(
          <div className="coach-weekly-recs">
            <h3 className="coach-today-title">{isEn?'Next Week’s Recommendations':'توصيات الأسبوع القادم'}</h3>
            {report.recommendations.map(rec=>(
              <div className="goal-coach-card" key={rec.id} role="group" aria-label={isEn?'Weekly recommendation':'توصية أسبوعية'}>
                <strong>{rec.title}</strong>
                <p>{rec.body}</p>
                <div className="goal-coach-actions">
                  {rec.actionable&&(
                    <button type="button" className="primary" onClick={()=>acceptWeeklyRec(rec)}>{isEn?'Accept':'أقبل'}</button>
                  )}
                  <button type="button" className="soft-btn" onClick={()=>dismissWeeklyAction(rec)}>
                    {rec.actionable?(isEn?'Keep as is':'أبقها كما هي'):(isEn?'Got it':'تمام')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    )}
  </section>;
}
