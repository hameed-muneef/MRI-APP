import {Trophy,BookOpen,BookMarked,CalendarClock,CalendarDays,Heart,Target,ChevronLeft,ChevronRight,ArrowLeft,ArrowRight,Flower2,ShieldCheck,MonitorPlay,Check,Clock,Sparkles} from 'lucide-react';
import {type Task, type TaskSchedule, type View, type Wird} from '../../app-state';
import type {AchievementEntry} from '../../achievement/log';
import {goalStepCompletionKey, goalSteps, type Goal} from '../../goal-plan';
import type {CourseCoach} from '../../coach/course';
import type {WirdWithCoach} from '../../coach/habit';
import type {NeglectedGoalAlert,OverdueTaskAlert,ReflectionNote,SeasonalPrompt} from '../../coach/motivator';
import type {CoachSettings} from '../../coach/types';
import {notifyNativePrefsChanged} from '../../notifications/native-prayer-scheduler';
import type {MemorizationPassage} from '../../quran/types';
import {type PrayerLocation} from '../../prayer-location';
import {hijriDate} from '../../hijri';
import HomeDashboard from './HomeDashboard.tsx';
import {goalStepsForHome,nearestTasks,planStepsToday,wirdsForHome,type HomeTask} from '../../home-tasks';
import {orderTodayAgendaItems} from '../tasks/agenda-order';
import {resolveTaskSourceKind,TASK_SOURCE_ICON,TASK_SOURCE_SHORT_LABEL} from '../tasks/task-source-style';
import '../tasks/task-source-accents.css';
import {lazy,Suspense,useEffect,useState} from 'react';
const SmartCoachCard = lazy(() => import('../../coach/SmartCoachCard'));
import type {DayPlan} from '../../DayPlanner';
import {localDateKey,type DayRecords} from '../../day-tracking';
import {type SectionId} from '../../section-theme';
import {markTaskDone} from '../../task-periods';
import {dailyAyah} from './daily-ayah';
import {useLocale,type Locale} from '../../i18n/locale';
import {surahNameEn} from '../../i18n/surah-names-en';
import {builtinTitle} from '../../i18n/builtin-labels';
import ActiveTracksBridgeCard from '../reflection/ActiveTracksBridgeCard';
import './home-calm.css';

const agendaTimeFmtAr = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {hour: 'numeric', minute: '2-digit'});
const agendaTimeFmtEn = new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit'});
const dayFmtAr = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {day: 'numeric', month: 'short'});
const dayFmtEn = new Intl.DateTimeFormat('en-US', {day: 'numeric', month: 'short'});

function homeTaskWhen(date: string, overdue: boolean, todayKey: string, tomorrowKey: string, locale: Locale): string {
  const isEn = locale === 'en';
  const day = date === todayKey
    ? (isEn ? 'Today' : 'اليوم')
    : date === tomorrowKey
      ? (isEn ? 'Tomorrow' : 'غدًا')
      : (isEn ? dayFmtEn : dayFmtAr).format(new Date(`${date}T12:00:00`));
  return `${overdue ? (isEn ? 'Overdue · ' : 'متأخرة · ') : ''}${day}`;
}

const menu:Array<{id:'day'|'week'|'month'|'goals';title:string;titleEn:string;icon:typeof CalendarDays;desc?:string;descEn?:string;section:SectionId}>= [
  {id:'day',title:'يومي مع الله',titleEn:'Daily Routine',icon:CalendarDays,desc:'خطوات اليوم ومواعيده',descEn:'Today’s steps & schedule',section:'daily'},
  {id:'week',title:'أسبوعي مع الله',titleEn:'Weekly Planner',icon:CalendarDays,desc:'خطة الأسبوع',descEn:'Weekly worship & goals',section:'planning'},
  {id:'month',title:'شهري مع الله',titleEn:'Monthly Planner',icon:CalendarDays,desc:'أهداف الشهر',descEn:'Monthly milestones',section:'planning'},
  {id:'goals',title:'المؤمن القوي',titleEn:'Strong Believer',icon:Target,desc:'أهداف نافعة وخطوات عملية',descEn:'Meaningful goals & habits',section:'strong'},
];

export default function HomeView({navigate,admin=false,prayers={},prayerLocation,currentDate,tasks=[],taskSchedules={},onTaskSchedules,onTasks,onCompleteDayPlanStep,onCompleteWird,dayPlan,dayRecords,goals=[],wirds=[],reflections=[],courseCoach,coachSettings,onCoachSettings,achievementLog=[],quranPassages=[],notify,onOpenQuran,onUpdateGoal,onUpdateWird}:{goals?:Goal[];wirds?:Wird[];reflections?:ReflectionNote[];courseCoach?:CourseCoach;coachSettings?:CoachSettings;onCoachSettings?:(settings:CoachSettings)=>void;achievementLog?:AchievementEntry[];quranPassages?:MemorizationPassage[];dayPlan?:DayPlan;dayRecords?:DayRecords;navigate:(view:View)=>void;admin?:boolean;prayers?:Record<string,string>;prayerLocation?:PrayerLocation;currentDate?:string;tasks?:Task[];taskSchedules?:Record<string,TaskSchedule>;onTaskSchedules?:(schedules:Record<string,TaskSchedule>)=>void;onTasks?:(tasks:Task[])=>void;onCompleteDayPlanStep?:(slot:string,itemId:string,title:string,dateKey:string)=>void;onCompleteWird?:(wirdId:string)=>void;notify?:(message:string)=>void;onOpenQuran?:(surah?:number)=>void;onUpdateGoal?:(goal:Goal)=>void;onUpdateWird?:(wird:WirdWithCoach)=>void}) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const DirChevron = isEn ? ChevronRight : ChevronLeft;
  const DirArrow = isEn ? ArrowRight : ArrowLeft;
  const agendaTimeFmt = isEn ? agendaTimeFmtEn : agendaTimeFmtAr;

  const dateObj = currentDate ? new Date(`${currentDate}T12:00:00`) : new Date();
  const ayah = dailyAyah(dateObj);
  const hijri = hijriDate(dateObj, locale, coachSettings?.hijriOffsetDays ?? 0);
  const gregorian = new Intl.DateTimeFormat(isEn ? 'en-US' : 'ar-EG-u-nu-latn', {weekday:'long', day:'numeric', month:'long'}).format(dateObj);
  const [clock,setClock]=useState(()=>Date.now());
  useEffect(()=>{const id=window.setInterval(()=>setClock(Date.now()),20000);return()=>window.clearInterval(id)},[]);
  const now = new Date(clock);
  const todayKey = localDateKey(now);
  const tomorrowKey = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const doneStepIds=new Set((dayRecords?.[todayKey]?.items??[]).filter(item=>item.status==='done').map(item=>item.id));
  // «الأقرب الآن»: أقرب 4 مهام قادمة من الوقت الحالي بغض النظر عن مصدرها (مهام، يومي مع الله، المؤمن القوي، الأوراد)
  const candidates = nearestTasks(tasks, taskSchedules, prayers, now, 60, [
    ...planStepsToday(dayPlan, prayers, now, doneStepIds, taskSchedules),
    ...goalStepsForHome(goals, taskSchedules, prayers, now),
    ...wirdsForHome(wirds, tasks, taskSchedules, prayers, now),
  ]);
  const todayCands = candidates.filter(t => t.date === todayKey && !t.overdue);
  const todayById = new Map(todayCands.map(t => [t.id, t]));
  const ordered = orderTodayAgendaItems(todayCands.map(t => ({id: t.id, time: t.time})), now, 4);
  const futureCands = candidates.filter(t => t.date > todayKey);
  const pastDayCands = candidates.filter(t => t.overdue);
  const upcomingTasks: (HomeTask & {live?: string; liveState?: string; missedToday?: boolean})[] = [
    ...ordered.nextUp.map(r => ({...todayById.get(r.id)!, live: r.label, liveState: r.state})),
    ...ordered.laterToday.map(r => ({...todayById.get(r.id)!, live: r.label, liveState: r.state})),
    ...ordered.untimedIds.map(id => todayById.get(id)!),
    ...futureCands,
    ...ordered.missed.map(r => ({...todayById.get(r.id)!, live: isEn ? `Missed · ${r.label}` : `فات وقتها · ${r.label}`, liveState: 'missed', missedToday: true})),
    ...pastDayCands,
  ].slice(0, 3);

  const handleAddSeasonalTask = (prompt: SeasonalPrompt) => {
    if (!onTasks) return;
    const title = isEn ? prompt.actionTaskTitleEn : prompt.actionTaskTitleAr;
    if (tasks.some(t => t.title.trim() === prompt.actionTaskTitleAr || t.title.trim() === prompt.actionTaskTitleEn)) return;
    const newTask: Task = {
      id: `season:${prompt.id}:${todayKey}`,
      title,
      period: 'daily',
      done: false,
      optional: false,
      scheduledDate: todayKey,
      sourceLabel: isEn ? 'Blessed Season' : 'موسم طاعة',
    };
    onTasks([...tasks, newTask]);
    notify?.(isEn ? `Added "${title}" to today’s tasks` : `أُضيفت «${title}» إلى مهام اليوم`);
  };

  const handleScheduleOverdueToday = (alert: OverdueTaskAlert) => {
    if (!onTaskSchedules) return;
    const existing = taskSchedules[alert.taskId];
    onTaskSchedules({
      ...taskSchedules,
      [alert.taskId]: {
        ...existing,
        title: alert.title,
        sourceLabel: alert.sourceLabel ?? existing?.sourceLabel ?? (isEn ? 'Daily Task' : 'مهمة يومية'),
        initialDate: todayKey,
        initialTime: alert.suggestedTime,
        confirmedDate: todayKey,
        confirmedTime: alert.suggestedTime,
        notifyEnabled: true,
      },
    });
    if (onTasks) {
      onTasks(tasks.map(t => t.id === alert.taskId ? {...t, scheduledDate: todayKey} : t));
    }
    notifyNativePrefsChanged();
    notify?.(
      isEn
        ? `Scheduled "${alert.title}" for today at ${alert.suggestedTime}`
        : `تم تثبيت «${alert.title}» اليوم الساعة ${alert.suggestedTime}`,
    );
  };

  const handlePullGoalStepToToday = (alert: NeglectedGoalAlert) => {
    if (!onTasks) return;
    if (tasks.some(t => t.title.trim() === alert.nextStepTitle.trim() && (!t.scheduledDate || t.scheduledDate === todayKey))) return;
    const newTask: Task = {
      id: `goal-pull:${alert.goalId}:${alert.nextStepId ?? 'step'}:${todayKey}`,
      title: alert.nextStepTitle,
      period: 'daily',
      done: false,
      optional: false,
      scheduledDate: todayKey,
      sourceLabel: alert.goalTitle,
    };
    onTasks([...tasks, newTask]);
    notify?.(
      isEn
        ? `Added "${alert.nextStepTitle}" from "${alert.goalTitle}" to today`
        : `أُضيفت «${alert.nextStepTitle}» من هدف «${alert.goalTitle}» إلى مهام اليوم`,
    );
  };

  const handleCarryRemainingToTomorrow = (taskIds: string[], nextDateKey: string) => {
    if (!onTasks || taskIds.length === 0) return;
    const idSet = new Set(taskIds);
    onTasks(tasks.map(t => idSet.has(t.id) ? {...t, scheduledDate: nextDateKey} : t));
    if (onTaskSchedules) {
      const nextSchedules = {...taskSchedules};
      let touched = false;
      for (const id of taskIds) {
        const existing = nextSchedules[id];
        if (existing) {
          nextSchedules[id] = {...existing, initialDate: nextDateKey, confirmedDate: nextDateKey};
          touched = true;
        }
      }
      if (touched) {
        onTaskSchedules(nextSchedules);
        notifyNativePrefsChanged();
      }
    }
    notify?.(
      isEn
        ? `Carried ${taskIds.length} remaining tasks to tomorrow`
        : `تم ترحيل ${taskIds.length} مهام متبقية إلى الغد`,
    );
  };

  return <>
    <div className="home-date-bar" aria-label={isEn ? 'Today’s date' : 'تاريخ اليوم'}>
      <CalendarDays size={16} aria-hidden="true"/>
      <div className="home-date-text">
        {hijri && <span className="home-hijri-date">{hijri}</span>}
        <span className="home-greg-date">{gregorian}</span>
      </div>
    </div>
    <section className="hero"><div className="hero-pattern"/><div className="hero-content"><span className="hero-tag"><Flower2 size={15}/> {isEn ? 'In the Name of Allah, the Most Merciful' : 'بسم الله الرحمن الرحيم'}</span><p className="hero-copy hero-ayah"><span className="hero-ayah-text" lang="ar" data-no-translate="true">{ayah.text}</span><span className="hero-ayah-ref" data-no-translate={isEn ? undefined : 'true'}>{isEn ? `${surahNameEn(ayah.s) ?? ayah.surah} ${ayah.a}` : ayah.ref}</span></p><button className="hero-btn" onClick={()=>navigate('day')}>{isEn ? 'Start Your Day' : 'ابدأ يومك'} <DirArrow size={18} aria-hidden="true"/></button></div><div className="hero-art"><div className="arch"><BookOpen size={64} strokeWidth={1.1}/><span lang="ar" data-no-translate="true">وَكُونُوا رَبَّانِيِّينَ</span></div></div></section>
    <HomeDashboard prayers={prayers} prayerLocation={prayerLocation} navigate={navigate}/>
    <Suspense fallback={null}>
      <SmartCoachCard
        mode="home"
        homeSlot="urgent"
        goals={goals}
        tasks={tasks}
        wirds={wirds}
        reflections={reflections}
        courseCoach={courseCoach}
        coachSettings={coachSettings}
        onCoachSettings={onCoachSettings}
        prayers={prayers}
        dayPlan={dayPlan}
        dayRecords={dayRecords}
        taskSchedules={taskSchedules}
        achievementLog={achievementLog}
        quranPassages={quranPassages}
        now={now}
        onOpenCoach={()=>navigate('coach')}
        onOpenAgenda={()=>navigate('tasks')}
        onOpenDayPlanner={()=>navigate('day')}
        onOpenReflection={()=>navigate('reflect')}
        onOpenGoals={()=>navigate('goals')}
        onOpenWirds={()=>navigate('wird')}
        onOpenQuran={onOpenQuran ?? (()=>navigate('quran'))}
        onAddSeasonalTask={onTasks ? handleAddSeasonalTask : undefined}
        onScheduleOverdueToday={onTaskSchedules ? handleScheduleOverdueToday : undefined}
        onPullGoalStepToToday={onTasks ? handlePullGoalStepToToday : undefined}
        onCarryRemainingToTomorrow={onTasks ? handleCarryRemainingToTomorrow : undefined}
        onUpdateGoal={onUpdateGoal}
        onUpdateWird={onUpdateWird}
      />
    </Suspense>
    <button className="home-today-entry home-achievement-entry" data-section="journey" data-view="achievement" onClick={()=>navigate('achievement')}><span className="home-tasks-head"><span className="home-today-icon"><Trophy size={19} aria-hidden="true"/></span><span><strong>{isEn ? 'Progress' : 'الإنجاز'}</strong><small>{isEn ? 'Quran, Sunnah, Goals, Adhkar, Prayers' : 'القرآن، السنة، الأهداف، الأذكار، الصلاة'}</small></span></span><DirChevron size={18} aria-hidden="true"/></button>
    <section className="home-today-entry home-today-list" onClick={()=>navigate('tasks')}>
      <button type="button" className="home-tasks-head" onClick={e=>{e.stopPropagation();navigate('tasks')}}><span className="home-today-icon"><CalendarClock size={19} aria-hidden="true"/></span><strong>{isEn ? 'Agenda' : 'الأجندة'}</strong></button>
      {upcomingTasks.length===0?<small className="home-tasks-empty">{isEn ? 'Your daily, weekly, and monthly agenda' : 'أجندتك اليومية والأسبوعية والشهرية'}</small>:<ul className="home-tasks-rows">{upcomingTasks.map(task=>{const late=task.overdue;const missed=Boolean(task.missedToday);const sourceKind=task.sourceKind??resolveTaskSourceKind({id:task.id});const SourceIcon=TASK_SOURCE_ICON[sourceKind];const sourceTag=isEn?TASK_SOURCE_SHORT_LABEL[sourceKind].en:TASK_SOURCE_SHORT_LABEL[sourceKind].ar;const isPlanStep=task.id.startsWith('plan:');const isGoalStep=task.id.startsWith('goal:');const isWirdStep=task.id.startsWith('wird:');const canComplete=isPlanStep?Boolean(onCompleteDayPlanStep):isGoalStep?Boolean(onUpdateGoal):isWirdStep?Boolean(onCompleteWird):Boolean(onTasks);const handleComplete=()=>{if(isPlanStep){const rest=task.id.slice('plan:'.length);const sep=rest.indexOf(':');if(sep>0)onCompleteDayPlanStep?.(rest.slice(0,sep),rest.slice(sep+1),task.title,todayKey);}else if(isGoalStep){const [,goalId,stepId]=task.id.split(':');const goal=goals.find(g=>g.id===goalId);if(goal&&onUpdateGoal){const compDate=/^\d{4}-\d{2}-\d{2}$/.test(task.date)?new Date(`${task.date}T12:00:00`):now;onUpdateGoal({...goal,steps:goalSteps(goal).map(s=>s.id===stepId?{...s,done:{...s.done,[goalStepCompletionKey(s,compDate)]:true}}:s)});notify?.(isEn?`Completed "${task.title}"`:`تم إنجاز «${task.title}»`);}}else if(isWirdStep){const wirdId=task.id.slice('wird:'.length);onCompleteWird?.(wirdId);notify?.(isEn?`Completed "${task.title}"`:`تم إتمام «${task.title}»`);}else{onTasks?.(tasks.map(item=>item.id===task.id?markTaskDone(item,true):item));}};return <li key={task.id} data-source-kind={sourceKind} className={late?'home-tasks-row home-tasks-row-overdue':missed?'home-tasks-row home-tasks-row-missed':'home-tasks-row'}><span className="home-task-state" data-state={late||missed?'late':'next'} aria-hidden="true"><Clock size={12}/></span><span className="home-task-copy"><span className="home-task-name" data-no-translate="true">{builtinTitle(task.id, task.title, isEn)}</span><span className={late?'home-task-meta home-task-overdue':'home-task-meta'}><span className="home-task-src-tag"><SourceIcon size={11} aria-hidden="true"/><span>{sourceTag}</span></span>{homeTaskWhen(task.date, false, todayKey, tomorrowKey, locale)}{task.time?<> <span>{agendaTimeFmt.format(new Date(`${task.date}T${task.time}:00`))}</span></>:''}{task.live&&<b className={`home-task-live is-${task.liveState}`} data-nextup={task.liveState}> · {task.live}</b>}</span></span>{(late||missed)&&<span className="home-task-chip" data-state={missed?'missed':'late'}>{missed?(isEn?'Missed':'فات وقتها'):(isEn?'Overdue':'متأخرة')}</span>}{canComplete&&<button type="button" className="home-task-check" aria-label={isEn ? `Complete ${task.title}` : `إتمام ${task.title}`} onClick={e=>{e.stopPropagation();handleComplete()}}><Check size={14} aria-hidden="true"/></button>}</li>})}</ul>}
      <button type="button" className="home-tasks-all" onClick={e=>{e.stopPropagation();navigate('tasks')}}>{isEn ? 'View full agenda' : 'عرض الأجندة كاملة'} <DirArrow size={15} aria-hidden="true"/></button>
    </section>
    <ActiveTracksBridgeCard
      todayKey={todayKey}
      variant="home"
      onOpenReflection={() => navigate('reflect')}
      notify={notify}
    />
    <Suspense fallback={null}>
      <SmartCoachCard
        mode="home"
        homeSlot="calm"
        goals={goals}
        tasks={tasks}
        wirds={wirds}
        reflections={reflections}
        courseCoach={courseCoach}
        coachSettings={coachSettings}
        onCoachSettings={onCoachSettings}
        prayers={prayers}
        dayPlan={dayPlan}
        dayRecords={dayRecords}
        taskSchedules={taskSchedules}
        achievementLog={achievementLog}
        quranPassages={quranPassages}
        now={now}
        onOpenCoach={()=>navigate('coach')}
        onOpenAgenda={()=>navigate('tasks')}
        onOpenDayPlanner={()=>navigate('day')}
        onOpenReflection={()=>navigate('reflect')}
        onOpenGoals={()=>navigate('goals')}
        onOpenWirds={()=>navigate('wird')}
        onOpenQuran={onOpenQuran ?? (()=>navigate('quran'))}
        onAddSeasonalTask={onTasks ? handleAddSeasonalTask : undefined}
        onScheduleOverdueToday={onTaskSchedules ? handleScheduleOverdueToday : undefined}
        onPullGoalStepToToday={onTasks ? handlePullGoalStepToToday : undefined}
        onCarryRemainingToTomorrow={onTasks ? handleCarryRemainingToTomorrow : undefined}
        onUpdateGoal={onUpdateGoal}
        onUpdateWird={onUpdateWird}
      />
    </Suspense>
    {admin&&<a className="home-admin-entry" href="/admin"><span className="home-admin-icon"><ShieldCheck size={22}/></span><span><strong>{isEn ? 'Admin Panel' : 'لوحة الإدارة'}</strong><small>{isEn ? 'Manage curriculum & resources' : 'إدارة المنهج والموارد'}</small></span><DirChevron size={18}/></a>}
    <div className="section-title"><div><span className="eyebrow">{isEn ? 'Daily Planning' : 'تنظيم الحياة'}</span><h2>{isEn ? 'My Life with Allah' : 'حياتي مع الله'}</h2></div></div>
    <div className="feature-grid">{menu.map(m=><button key={m.id} data-section={m.section} data-view={m.id} className="feature-card" onClick={()=>navigate(m.id)}><span className="feature-icon"><m.icon size={20} aria-hidden="true"/></span><span className="feature-copy"><strong>{isEn ? m.titleEn : m.title}</strong>{(isEn ? m.descEn : m.desc)&&<span>{isEn ? m.descEn : m.desc}</span>}</span><DirChevron className="feature-arrow" size={16} aria-hidden="true"/></button>)}</div>
    <div className="section-title below"><div><span className="eyebrow">{isEn ? 'Knowledge & Purification' : 'العلم والتزكية'}</span><h2>{isEn ? 'Faith in Knowledge & Action' : 'نمضي بعلم وعمل'}</h2></div></div>
    <div className="large-grid home-compact-grid">
      <button data-section="accountability" className="wide-card" onClick={()=>navigate('reflect')}><div className="wide-icon"><Heart size={20} aria-hidden="true"/></div><div className="wide-body"><h3>{isEn ? 'Self-Reflection' : 'حاسب نفسك'}</h3></div><DirChevron className="card-arrow" size={16} aria-hidden="true"/></button>
      <button data-section="daily" className="wide-card" onClick={()=>navigate('coach')}><div className="wide-icon"><Sparkles size={20} aria-hidden="true"/></div><div className="wide-body"><h3>{isEn ? 'Smart Coach' : 'المدرّب الذكي'}</h3></div><DirChevron className="card-arrow" size={16} aria-hidden="true"/></button>
      <button data-section="quran" className="wide-card" onClick={()=>navigate('quran')}><div className="wide-icon"><BookMarked size={20} aria-hidden="true"/></div><div className="wide-body"><h3>{isEn ? 'Quran & Sunnah' : 'القرآن والسنة'}</h3></div><DirChevron className="card-arrow" size={16} aria-hidden="true"/></button>
      <button data-section="haramain" className="wide-card" onClick={()=>navigate('haramain')}><div className="wide-icon"><MonitorPlay size={20} aria-hidden="true"/></div><div className="wide-body"><h3>{isEn ? 'Haramain Live' : 'الحرمين'}</h3></div><DirChevron className="card-arrow" size={16} aria-hidden="true"/></button>
    </div>
    <div className="quote">{isEn ? '"Strive for that which benefits you, seek help from Allah, and do not feel helpless."' : '«احرص على ما ينفعك، واستعن بالله ولا تعجز»'} <span>— {isEn ? 'Sahih Muslim' : 'صحيح مسلم'}</span></div>
  </>;
}
