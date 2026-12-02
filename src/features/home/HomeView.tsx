import {Trophy,BookOpen,CalendarClock,CalendarDays,ChevronLeft,ArrowRight,ArrowLeft,Flower2,ShieldCheck,TrendingUp} from 'lucide-react';
import {type Task, type TaskSchedule, type View, type Wird} from '../../app-state';
import type {Goal} from '../../goal-plan';
import type {CourseCoach} from '../../coach/course';
import type {CoachSettings} from '../../coach/types';
import {type PrayerLocation} from '../../prayer-location';
import {hijriDate} from '../../hijri';
import HomeDashboard from './HomeDashboard.tsx';
import {nearestTasks,planStepsToday,type HomeTask} from '../../home-tasks';
import {buildNextUp} from '../../next-up';
import {useEffect,useState} from 'react';
import type {DayPlan} from '../../DayPlanner';
import {localDateKey,type DayRecords} from '../../day-tracking';

const timeFmt = new Intl.DateTimeFormat('ar-EG', {hour: 'numeric', minute: '2-digit'});
const dayFmt = new Intl.DateTimeFormat('ar-EG', {day: 'numeric', month: 'short'});

function homeTaskWhen(date: string, overdue: boolean, todayKey: string, tomorrowKey: string): string {
  const day = date === todayKey ? 'اليوم' : date === tomorrowKey ? 'غدًا' : dayFmt.format(new Date(`${date}T12:00:00`));
  return `${overdue ? 'متأخرة · ' : ''}${day}`;
}

export default function HomeView({navigate,admin=false,prayers={},prayerLocation,currentDate,tasks=[],taskSchedules={},dayPlan,dayRecords,goals:_goals=[],wirds:_wirds=[],courseCoach:_courseCoach,coachSettings:_coachSettings}:{goals?:Goal[];wirds?:Wird[];courseCoach?:CourseCoach;coachSettings?:CoachSettings;dayPlan?:DayPlan;dayRecords?:DayRecords;navigate:(view:View)=>void;admin?:boolean;prayers?:Record<string,string>;prayerLocation?:PrayerLocation;currentDate?:string;tasks?:Task[];taskSchedules?:Record<string,TaskSchedule>}) {
  const dateObj = currentDate ? new Date(`${currentDate}T12:00:00`) : new Date();
  const hijri = hijriDate(dateObj);
  const gregorian = new Intl.DateTimeFormat('ar-EG', {weekday:'long', day:'numeric', month:'long'}).format(dateObj);
  const [clock,setClock]=useState(()=>Date.now());
  useEffect(()=>{const id=window.setInterval(()=>setClock(Date.now()),20000);return()=>window.clearInterval(id)},[]);
  const now = new Date(clock);
  const todayKey = now.toLocaleDateString('en-CA');
  const tomorrowKey = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toLocaleDateString('en-CA');
  const doneStepIds=new Set((dayRecords?.[localDateKey(now)]?.items??[]).filter(item=>item.status==='done').map(item=>item.id));
  // «الأقرب الآن»: أقرب ٣ مهام مفتوحة من الوقت الحالي، تتحدّث كل ٢٠ ثانية. عرض فقط.
  const planSteps = planStepsToday(dayPlan, prayers, now, doneStepIds);
  const candidates = nearestTasks(tasks, taskSchedules, prayers, now, 60, planSteps);
  const todayCands = candidates.filter(t => t.date === todayKey && !t.overdue);
  const ranked = buildNextUp(todayCands.map(t => ({id: t.id, time: t.time})), now, 3).map(r => ({row: r, task: todayCands.find(t => t.id === r.id)!}));
  const rest = candidates.filter(t => !ranked.some(r => r.task.id === t.id));
  const upcomingTasks: (HomeTask & {live?: string; liveState?: string})[] = [
    ...ranked.map(r => ({...r.task, live: r.row.state === 'untimed' ? undefined : r.row.label, liveState: r.row.state})),
    ...rest,
  ].slice(0, 3);
  return <>
    <div className="home-date-bar" aria-label="تاريخ اليوم">
      <CalendarDays size={16} aria-hidden="true"/>
      <div className="home-date-text">
        {hijri && <span className="home-hijri-date">{hijri}</span>}
        <span className="home-greg-date">{gregorian}</span>
      </div>
    </div>
    <section className="hero"><div className="hero-pattern"/><div className="hero-content"><span className="hero-tag"><Flower2 size={15}/> بسم الله الرحمن الرحيم</span><p className="hero-copy hero-ayah"><span className="hero-ayah-text">﴿يَٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُواْ ٱصۡبِرُواْ وَصَابِرُواْ وَرَابِطُواْ وَٱتَّقُواْ ٱللَّهَ لَعَلَّكُمۡ تُفۡلِحُونَ﴾</span><span className="hero-ayah-ref">آل عمران: ٢٠٠</span></p><button className="hero-btn" onClick={()=>navigate('day')}>ابدأ يومك <ArrowRight size={18}/></button></div><div className="hero-art"><div className="arch"><BookOpen size={64} strokeWidth={1.1}/><span>وَكُونُوا رَبَّانِيِّينَ</span></div></div></section>
    <HomeDashboard prayers={prayers} prayerLocation={prayerLocation} navigate={navigate}/>
    <button className="home-today-entry home-achievement-entry" data-section="journey" data-view="achievement" onClick={()=>navigate('achievement')}><span className="home-tasks-head"><span className="home-today-icon"><Trophy size={19} aria-hidden="true"/></span><span><strong>الإنجاز</strong><small>القرآن، السنة، الأهداف، الأذكار، الصلاة</small></span></span><ChevronLeft size={18} aria-hidden="true"/></button>
    <button className="home-today-entry home-today-list" onClick={()=>navigate('tasks')}><span className="home-tasks-head"><span className="home-today-icon"><CalendarClock size={19} aria-hidden="true"/></span><strong>مهام اليوم</strong></span>{upcomingTasks.length===0?<small className="home-tasks-empty">اليوم · غدًا · المهام المتأخرة</small>:<ul className="home-tasks-rows">{upcomingTasks.map(task=><li key={task.id} className={task.overdue?'home-tasks-row home-tasks-row-overdue':'home-tasks-row'}><span className="home-task-dot" aria-hidden="true"/><span className="home-task-name">{task.title}</span><span className={task.overdue?'home-task-meta home-task-overdue':'home-task-meta'}>{homeTaskWhen(task.date, task.overdue, todayKey, tomorrowKey)}{task.time?` ${timeFmt.format(new Date(`${task.date}T${task.time}:00`))}`:''}{task.live&&<b className={`home-task-live is-${task.liveState}`} data-nextup={task.liveState}> · {task.live}</b>}</span></li>)}</ul>}<span className="home-tasks-all">عرض كل المهام <ArrowLeft size={15} aria-hidden="true"/></span></button>
    {admin&&<a className="home-admin-entry" href="/admin"><span className="home-admin-icon"><ShieldCheck size={22}/></span><span><strong>لوحة الإدارة</strong><small>إدارة المنهج والموارد</small></span><ChevronLeft size={18}/></a>}
    <div className="section-title"><div><span className="eyebrow">اليوم</span><h2>تقدمك اليوم</h2></div></div>
    <button type="button" className="home-today-entry home-progress-card" onClick={()=>navigate('day')}>
      <span className="home-tasks-head"><span className="home-today-icon"><TrendingUp size={19} aria-hidden="true"/></span><strong>تقدم اليوم</strong></span>
      <div className="home-progress-rows">
        <div className="home-progress-row"><span>خطوات خطة اليوم المنجزة</span><b>{planSteps.filter(step=>doneStepIds.has(step.id)).length} من {planSteps.length}</b></div>
        <div className="home-progress-row"><span>مهام مفتوحة اليوم</span><b>{todayCands.length}</b></div>
        <div className="home-progress-row"><span>أهداف نشطة</span><b>{_goals.length}</b></div>
      </div>
      <span className="home-tasks-all">تفاصيل اليوم <ArrowLeft size={15} aria-hidden="true"/></span>
    </button>
    <div className="quote">«احرص على ما ينفعك، واستعن بالله ولا تعجز» <span>— صحيح مسلم</span></div>
  </>;
}
