import {useState} from 'react';
import {CalendarDays,CalendarRange,Check,Crown,Plus,Trash2} from 'lucide-react';
import type {Task} from '../../app-state';
import {isTaskDone,markTaskDone} from '../../task-periods';
import {goalIsoWeek,goalPeriodKey,goalWeekKey,goalWeeksInYear} from '../../goal-plan';
import {localDateKey} from '../../day-tracking';
import {parseWeek,scheduleTask,weekDays} from '../../weekly-planning';
import {hijriDate} from '../../hijri';
import {uid} from '../../id';
import {useEntitlement} from '../../subscription/useEntitlement';
import {canUseLongTermPlanners} from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import {useLocale, type Locale} from '../../i18n/locale';
import {translateUiPhrase} from '../../i18n/phrase-map';
import '../../weekly-planning.css';
import '../tasks/task-source-accents.css';
import '../tasks/task-composer-cards.css';

type Props={tasks:Task[];onTasks:(tasks:Task[])=>void};

const formatDate=(date:string,locale:Locale)=>
  new Intl.DateTimeFormat(locale==='en'?'en-US':'ar-EG-u-nu-latn',{
    weekday:'long',
    day:'numeric',
    month:'long',
    year:'numeric',
  }).format(new Date(`${date}T12:00:00`));

const weekValue=(start:string)=>{const {year,week}=goalIsoWeek(start);return `${year}-W${String(week).padStart(2,'0')}`};

export default function WeeklyPlanner({tasks,onTasks}:Props){
  const locale=useLocale();
  const isEn=locale==='en';
  const numLocale=isEn?'en-US':'ar-EG-u-nu-latn';
  const entitlement=useEntitlement();
  const allowed=canUseLongTermPlanners(entitlement.premium,entitlement.enforced);
  const [showPlans,setShowPlans]=useState(false);
  const [weekStart,setWeekStart]=useState(()=>goalPeriodKey('weekly'));
  const [title,setTitle]=useState('');
  const [day,setDay]=useState('');
  const [addedNotice,setAddedNotice]=useState('');
  const selected=goalIsoWeek(weekStart);
  const days=weekDays(weekStart);
  const todayKey=localDateKey();
  const fridayDate=days.find(d=>new Date(`${d}T12:00:00`).getDay()===5);
  const quickDayOptions:Array<{value:string;label:string}>=[
    {value:'',label:isEn?'Any day':'خلال الأسبوع'},
    ...(days.includes(todayKey)?[{value:todayKey,label:isEn?'Today':'اليوم'}]:[]),
    ...(fridayDate&&fridayDate!==todayKey?[{value:fridayDate,label:isEn?'Friday':'الجمعة'}]:[]),
    ...(days[6]&&days[6]!==todayKey&&days[6]!==fridayDate?[{value:days[6],label:isEn?'End of week':'نهاية الأسبوع'}]:[]),
  ];
  const visible=tasks.filter(task=>task.weekStart===weekStart);
  const unscheduled=tasks.filter(task=>!task.weekStart);
  const changeWeek=(start:string)=>{setWeekStart(start);setDay('')};
  const changeTask=(task:Task)=>{
    if(!allowed){setShowPlans(true);return;}
    onTasks(tasks.map(item=>item.id===task.id?task:item));
  };
  const hijriStart=hijriDate(days[0],locale);
  const hijriEnd=hijriDate(days[6],locale);

  return <div className="weekly-planner">
    <div className="page-intro">
      <span className="eyebrow">{isEn?'My Life with Allah':'حياتي مع الله'}</span>
      <h1>{isEn?'My Week with Allah':'أسبوعي مع الله'}</h1>
    </div>
    {!allowed&&(showPlans
      ? <SubscriptionPrompt reason="planners" onClose={()=>setShowPlans(false)}/>
      : <section className="panel sub-inline-lock" aria-label={isEn?'الربانيون بلس Feature':'ميزة الربانيون بلس'}>
          <div className="sub-settings-row">
            <p className="muted">
              {isEn
                ? <>Weekly and monthly planning are part of <strong>الربانيون بلس</strong> (Daily planning and Today’s Tasks are always free).</>
                : <>التخطيط الأسبوعي والشهري ضمن باقة <strong>الربانيون بلس</strong> (التخطيط اليومي ومهام اليوم مجانية دائمًا).</>}
            </p>
            <button type="button" className="primary" onClick={()=>setShowPlans(true)}>
              <Crown size={16}/> {isEn?'Activate الربانيون بلس':'تفعيل الربانيون بلس'}
            </button>
          </div>
        </section>)}
    <section className="panel" aria-label={isEn?'Select Week':'اختيار الأسبوع'}>
      <div className="panel-head"><CalendarDays size={22}/><h2>{isEn?'Weekly Plan':'خطّة الأسبوع'}</h2></div>
      <div className="week-picker">
        <label>
          {isEn?'Year':'السنة'}
          <input aria-label={isEn?'Year':'سنة الأسبوع'} type="number" min="1970" max="9998" value={selected.year} onChange={event=>{const year=Number(event.target.value);if(Number.isInteger(year)&&year>=1970&&year<=9998)changeWeek(goalWeekKey(year,Math.min(selected.week,goalWeeksInYear(year))))}}/>
        </label>
        <label>
          {isEn?'Week Number':'رقم الأسبوع'}
          <select aria-label={isEn?'Week Number':'رقم الأسبوع'} value={selected.week} onChange={event=>changeWeek(goalWeekKey(selected.year,Number(event.target.value)))}>
            {Array.from({length:goalWeeksInYear(selected.year)},(_,i)=><option key={i+1} value={i+1}>{isEn?`Week ${i+1}`:`الأسبوع ${(i+1).toLocaleString(numLocale)}`}</option>)}
          </select>
        </label>
        <button type="button" className="soft-btn" onClick={()=>changeWeek(goalPeriodKey('weekly'))}>
          {isEn?'Current Week':'الأسبوع الحالي'}
        </button>
      </div>
      <div className="week-range-box">
        <p className="week-range">{formatDate(days[0],locale)} — {formatDate(days[6],locale)}</p>
        {hijriStart&&<p className="week-hijri">{isEn?'Hijri Equivalent:':'الموافق هجريًا:'} {hijriStart} — {hijriEnd}</p>}
      </div>
    </section>
    <section className="panel" aria-label={isEn?'Tasks for Selected Week':'مهام الأسبوع المختار'}>
      <div className="panel-head"><h2>{isEn?`Week ${selected.week} Tasks`:`مهام الأسبوع ${selected.week.toLocaleString(numLocale)}`}</h2></div>
      <form className="weekly-add task-composer-card" data-source-kind="weekly" onSubmit={event=>{event.preventDefault();if(!allowed){setShowPlans(true);return;}if(!title.trim())return;onTasks([...tasks,scheduleTask({id:uid(),title:title.trim(),period:'weekly',done:false,optional:true},weekStart,day)]);setAddedNotice(title.trim());setTitle('')}}>
        <div className="task-composer-head">
          <div className="task-composer-identity">
            <span className="task-composer-icon" aria-hidden="true"><CalendarRange size={16}/></span>
            <strong className="task-composer-title">{isEn?'Add Weekly Task':'إضافة مهمة أسبوعية'}</strong>
          </div>
          <span className="task-composer-badge">{isEn?'Weekly':'أسبوعي مع الله'}</span>
        </div>
        <label className="task-composer-field">
          <span>{isEn?'Task':'المهمة'}</span>
          <input className="task-composer-title-input" required={allowed} aria-label={isEn?'Weekly task':'المهمة الأسبوعية'} placeholder={isEn?'What would you like to accomplish this week?':'مثلًا: صلة الرحم أو قراءة سورة الكهف…'} value={title} onChange={event=>setTitle(event.target.value)}/>
        </label>
        <div className="task-composer-chips" role="group" aria-label={isEn?'Quick day pick':'اختيار يوم سريع'}>
          <span className="task-composer-chips-label">{isEn?'Quick pick:':'اختيار سريع:'}</span>
          {quickDayOptions.map(opt=>(
            <button key={opt.value||'any'} type="button" className={`task-composer-chip${day===opt.value?' is-selected':''}`} onClick={()=>setDay(opt.value)}>{opt.label}</button>
          ))}
        </div>
        <div className="task-composer-row">
          <label className="task-composer-field">
            <span>{isEn?'Specific Day (Optional)':'يوم محدد (اختياري)'}</span>
            <select aria-label={isEn?'Task day':'يوم المهمة'} value={day} onChange={event=>setDay(event.target.value)}>
              <option value="">{isEn?'Any day this week':'خلال الأسبوع دون يوم محدد'}</option>
              {days.map(date=><option key={date} value={date}>{formatDate(date,locale)}</option>)}
            </select>
          </label>
        </div>
        <div className="task-composer-actions">
          <button type="submit" className="task-composer-submit"><Plus size={17} aria-hidden="true"/> {isEn?'Add Task':'إضافة المهمة'}</button>
        </div>
        {addedNotice&&<p className="task-composer-added" role="status"><span><Check size={14} aria-hidden="true"/> {isEn?`Added “${addedNotice}” to your week & Agenda`:`أُضيفت «${addedNotice}» إلى خطتك والأجندة`}</span><button type="button" className="icon-btn" aria-label={isEn?'Close':'إغلاق'} onClick={()=>setAddedNotice('')}>✕</button></p>}
      </form>

      {!visible.length&&<p className="muted">{isEn?'No tasks for this week yet.':'لا توجد مهام لهذا الأسبوع بعد.'}</p>}
      <div className="task-list">{visible.map(task=><div className="weekly-task" data-source-kind="weekly" key={task.id}>
        <div className="task">
          <label className="task-main">
            <input type="checkbox" checked={isTaskDone(task)} onChange={()=>changeTask(markTaskDone(task,!isTaskDone(task)))}/>
            <span className={isTaskDone(task)?'completed':''}>{task.title}</span>
          </label>
          <button className="icon-btn danger" aria-label={isEn?`Delete ${task.title}`:`حذف ${task.title}`} onClick={()=>onTasks(tasks.filter(item=>item.id!==task.id))}><Trash2 size={17}/></button>
        </div>
        <div className="week-task-schedule">
          <label>
            {isEn?'Day':'اليوم'}
            <select aria-label={isEn?`Day for ${task.title}`:`يوم ${task.title}`} value={task.scheduledDate??''} onChange={event=>changeTask(scheduleTask(task,weekStart,event.target.value))}>
              <option value="">{isEn?'No specific day':'دون يوم محدد'}</option>
              {days.map(date=><option key={date} value={date}>{formatDate(date,locale)}</option>)}
            </select>
          </label>
          <label>
            {isEn?'Move to week':'نقل إلى أسبوع'}
            <input aria-label={isEn?`Week for ${task.title}`:`أسبوع ${task.title}`} type="week" min="1970-W01" max="9998-W52" value={weekValue(weekStart)} onChange={event=>{const start=parseWeek(event.target.value);if(start){const index=days.indexOf(task.scheduledDate??'');changeTask(scheduleTask(task,start,index>=0?weekDays(start)[index]:undefined))}}}/>
          </label>
        </div>
      </div>)}</div>
    </section>
    {unscheduled.length>0&&<section className="panel">
      <h2>{isEn?'Unassigned Earlier Tasks':'مهام سابقة دون أسبوع محدد'}</h2>
      <p className="muted">{isEn?'Your earlier tasks are preserved.':'مهامك القديمة محفوظة.'}</p>
      {unscheduled.map(task=>{const label=isEn?(translateUiPhrase(task.title)??task.title):task.title;return <div className="weekly-unscheduled-card" key={task.id}>
        <span className={`weekly-unscheduled-title${isTaskDone(task)?' completed':''}`}>{label}</span>
        <div className="weekly-unscheduled-actions">
          <button type="button" className="soft-btn" onClick={()=>changeTask(scheduleTask(task,weekStart))}>{isEn?'Move to Selected Week':'إلى الأسبوع المختار'}</button>
          <button className="icon-btn danger" aria-label={isEn?`Delete ${label}`:`حذف ${task.title}`} onClick={()=>onTasks(tasks.filter(item=>item.id!==task.id))}><Trash2 size={17}/></button>
        </div>
      </div>;})}
    </section>}
  </div>;
}
