import {Trophy,BookOpen,BookMarked,CalendarClock,CalendarDays,Heart,Target,ChevronLeft,ArrowLeft,Flower2,ShieldCheck,MonitorPlay,Compass,MapPin,Check,Clock} from 'lucide-react';
import {type Task, type TaskSchedule, type View, type Wird} from '../../app-state';
import type {Goal} from '../../goal-plan';
import type {CourseCoach} from '../../coach/course';
import type {CoachSettings} from '../../coach/types';
import {type PrayerLocation} from '../../prayer-location';
import {hijriDate} from '../../hijri';
import HomeDashboard from './HomeDashboard.tsx';
import {nearestTasks,planStepsToday,type HomeTask} from '../../home-tasks';
import {orderTodayAgendaItems} from '../tasks/agenda-order';
import {useEffect,useState} from 'react';
import type {DayPlan} from '../../DayPlanner';
import {localDateKey,type DayRecords} from '../../day-tracking';
import {type SectionId} from '../../section-theme';
import {markTaskDone} from '../../task-periods';
import {dailyAyah} from './daily-ayah';

const agendaTimeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {hour: 'numeric', minute: '2-digit'});
const dayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {day: 'numeric', month: 'short'});

function homeTaskWhen(date: string, overdue: boolean, todayKey: string, tomorrowKey: string): string {
  const day = date === todayKey ? 'اليوم' : date === tomorrowKey ? 'غدًا' : dayFmt.format(new Date(`${date}T12:00:00`));
  return `${overdue ? 'متأخرة · ' : ''}${day}`;
}

const menu:Array<{id:'day'|'week'|'month'|'goals'|'qibla'|'mosques';title:string;icon:typeof CalendarDays;desc?:string;section:SectionId}>= [
  {id:'day',title:'يومي مع الله',icon:CalendarDays,desc:'خطوات اليوم ومواعيده',section:'daily'},
  {id:'week',title:'أسبوعي مع الله',icon:CalendarDays,desc:'خطة الأسبوع',section:'planning'},
  {id:'month',title:'شهري مع الله',icon:CalendarDays,desc:'أهداف الشهر',section:'planning'},
  {id:'goals',title:'المؤمن القوي',icon:Target,desc:'أهداف نافعة وخطوات عملية',section:'strong'},
  {id:'qibla',title:'اتجاه القبلة',icon:Compass,section:'daily'},
  {id:'mosques',title:'المساجد القريبة',icon:MapPin,section:'daily'},
];

export default function HomeView({navigate,admin=false,prayers={},prayerLocation,currentDate,tasks=[],taskSchedules={},onTasks,onCompleteDayPlanStep,dayPlan,dayRecords,goals:_goals=[],wirds:_wirds=[],courseCoach:_courseCoach,coachSettings:_coachSettings}:{goals?:Goal[];wirds?:Wird[];courseCoach?:CourseCoach;coachSettings?:CoachSettings;dayPlan?:DayPlan;dayRecords?:DayRecords;navigate:(view:View)=>void;admin?:boolean;prayers?:Record<string,string>;prayerLocation?:PrayerLocation;currentDate?:string;tasks?:Task[];taskSchedules?:Record<string,TaskSchedule>;onTasks?:(tasks:Task[])=>void;onCompleteDayPlanStep?:(slot:string,itemId:string,title:string,dateKey:string)=>void}) {
  const dateObj = currentDate ? new Date(`${currentDate}T12:00:00`) : new Date();
  const ayah = dailyAyah(dateObj);
  const hijri = hijriDate(dateObj);
  const gregorian = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {weekday:'long', day:'numeric', month:'long'}).format(dateObj);
  const [clock,setClock]=useState(()=>Date.now());
  useEffect(()=>{const id=window.setInterval(()=>setClock(Date.now()),20000);return()=>window.clearInterval(id)},[]);
  const now = new Date(clock);
  const todayKey = localDateKey(now);
  const tomorrowKey = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const doneStepIds=new Set((dayRecords?.[todayKey]?.items??[]).filter(item=>item.status==='done').map(item=>item.id));
  // «الأقرب الآن»: أقرب 4 مهام قادمة من الوقت الحالي، واللي فات وقتها تتأخر للأسفل
  const candidates = nearestTasks(tasks, taskSchedules, prayers, now, 60, planStepsToday(dayPlan, prayers, now, doneStepIds));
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
    ...ordered.missed.map(r => ({...todayById.get(r.id)!, live: `فات وقتها · ${r.label}`, liveState: 'missed', missedToday: true})),
    ...pastDayCands,
  ].slice(0, 4);
  return <>
    <div className="home-date-bar" aria-label="تاريخ اليوم">
      <CalendarDays size={16} aria-hidden="true"/>
      <div className="home-date-text">
        {hijri && <span className="home-hijri-date">{hijri}</span>}
        <span className="home-greg-date">{gregorian}</span>
      </div>
    </div>
    <section className="hero"><div className="hero-pattern"/><div className="hero-content"><span className="hero-tag"><Flower2 size={15}/> بسم الله الرحمن الرحيم</span><p className="hero-copy hero-ayah"><span className="hero-ayah-text">{ayah.text}</span><span className="hero-ayah-ref">{ayah.ref}</span></p><button className="hero-btn" onClick={()=>navigate('day')}>ابدأ يومك <ArrowLeft size={18} aria-hidden="true"/></button></div><div className="hero-art"><div className="arch"><BookOpen size={64} strokeWidth={1.1}/><span>وَكُونُوا رَبَّانِيِّينَ</span></div></div></section>
    <HomeDashboard prayers={prayers} prayerLocation={prayerLocation} navigate={navigate}/>
    <button className="home-today-entry home-achievement-entry" data-section="journey" data-view="achievement" onClick={()=>navigate('achievement')}><span className="home-tasks-head"><span className="home-today-icon"><Trophy size={19} aria-hidden="true"/></span><span><strong>الإنجاز</strong><small>القرآن، السنة، الأهداف، الأذكار، الصلاة</small></span></span><ChevronLeft size={18} aria-hidden="true"/></button>
    <section className="home-today-entry home-today-list" onClick={()=>navigate('tasks')}>
      <button type="button" className="home-tasks-head" onClick={e=>{e.stopPropagation();navigate('tasks')}}><span className="home-today-icon"><CalendarClock size={19} aria-hidden="true"/></span><strong>الأجندة</strong></button>
      {upcomingTasks.length===0?<small className="home-tasks-empty">أجندتك اليومية والأسبوعية والشهرية</small>:<ul className="home-tasks-rows">{upcomingTasks.map(task=>{const late=task.overdue;const missed=Boolean(task.missedToday);const isPlanStep=task.id.startsWith('plan:');const canComplete=isPlanStep?Boolean(onCompleteDayPlanStep):Boolean(onTasks);const handleComplete=()=>{if(isPlanStep){const rest=task.id.slice('plan:'.length);const sep=rest.indexOf(':');if(sep>0)onCompleteDayPlanStep?.(rest.slice(0,sep),rest.slice(sep+1),task.title,todayKey);}else{onTasks?.(tasks.map(item=>item.id===task.id?markTaskDone(item,true):item));}};return <li key={task.id} className={late?'home-tasks-row home-tasks-row-overdue':missed?'home-tasks-row home-tasks-row-missed':'home-tasks-row'}><span className="home-task-state" data-state={late||missed?'late':'next'} aria-hidden="true"><Clock size={12}/></span><span className="home-task-copy"><span className="home-task-name">{task.title}</span><span className={late?'home-task-meta home-task-overdue':'home-task-meta'}>{homeTaskWhen(task.date, false, todayKey, tomorrowKey)}{task.time?<> <span>{agendaTimeFmt.format(new Date(`${task.date}T${task.time}:00`))}</span></>:''}{task.live&&<b className={`home-task-live is-${task.liveState}`} data-nextup={task.liveState}> · {task.live}</b>}</span></span>{(late||missed)&&<span className="home-task-chip" data-state={missed?'missed':'late'}>{missed?'فات وقتها':'متأخرة'}</span>}{canComplete&&<button type="button" className="home-task-check" aria-label={`إتمام ${task.title}`} onClick={e=>{e.stopPropagation();handleComplete()}}><Check size={14} aria-hidden="true"/></button>}</li>})}</ul>}
      <button type="button" className="home-tasks-all" onClick={e=>{e.stopPropagation();navigate('tasks')}}>عرض الأجندة كاملة <ArrowLeft size={15} aria-hidden="true"/></button>
    </section>
    {admin&&<a className="home-admin-entry" href="/admin"><span className="home-admin-icon"><ShieldCheck size={22}/></span><span><strong>لوحة الإدارة</strong><small>إدارة المنهج والموارد</small></span><ChevronLeft size={18}/></a>}
    <div className="section-title"><div><span className="eyebrow">تنظيم الحياة</span><h2>حياتي مع الله</h2></div></div>
    <div className="feature-grid">{menu.map(m=><button key={m.id} data-section={m.section} data-view={m.id} className="feature-card" onClick={()=>navigate(m.id)}><span className="feature-icon"><m.icon size={22} aria-hidden="true"/></span><span className="feature-copy"><strong>{m.title}</strong>{m.desc&&<span>{m.desc}</span>}</span><ChevronLeft className="feature-arrow" size={18} aria-hidden="true"/></button>)}</div>
    <div className="section-title below"><div><span className="eyebrow">العلم والتزكية</span><h2>نمضي بعلم وعمل</h2></div></div>
    <div className="large-grid"><button data-section="quran" className="wide-card" onClick={()=>navigate('quran')}><div className="wide-icon"><BookMarked size={24} aria-hidden="true"/></div><div className="wide-body"><h3>القرآن والسنة</h3></div><ChevronLeft className="card-arrow" size={16} aria-hidden="true"/></button><button data-section="haramain" className="wide-card" onClick={()=>navigate('haramain')}><div className="wide-icon"><MonitorPlay size={24} aria-hidden="true"/></div><div className="wide-body"><h3>من الحرمين الشريفين</h3></div><ChevronLeft className="card-arrow" size={16} aria-hidden="true"/></button><button data-section="accountability" className="wide-card" onClick={()=>navigate('reflect')}><div className="wide-icon"><Heart size={24} aria-hidden="true"/></div><div className="wide-body"><h3>حاسب نفسك</h3></div><ChevronLeft className="card-arrow" size={16} aria-hidden="true"/></button></div>
    <div className="quote">«احرص على ما ينفعك، واستعن بالله ولا تعجز» <span>— صحيح مسلم</span></div>
  </>;
}
