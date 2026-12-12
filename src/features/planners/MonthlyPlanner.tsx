import {useState} from 'react';
import {CalendarDays,Crown,Plus,Trash2} from 'lucide-react';
import type {Task} from '../../app-state';
import {isTaskDone,markTaskDone} from '../../task-periods';
import {goalPeriodKey} from '../../goal-plan';
import {monthDays,scheduleMonthlyTask,moveMonthlyTask} from '../../weekly-planning';
import {hijriDate} from '../../hijri';
import {uid} from '../../id';
import {useEntitlement} from '../../subscription/useEntitlement';
import {canUseLongTermPlanners} from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import {useLocale, type Locale} from '../../i18n/locale';
import {translateUiPhrase} from '../../i18n/phrase-map';
import '../../weekly-planning.css';

type Props={tasks:Task[];onTasks:(tasks:Task[])=>void};

const formatDate=(date:string,locale:Locale)=>
  new Intl.DateTimeFormat(locale==='en'?'en-US':'ar-EG-u-nu-latn',{
    weekday:'long',
    day:'numeric',
    month:'long',
    year:'numeric',
  }).format(new Date(`${date}T12:00:00`));

export default function MonthlyPlanner({tasks,onTasks}:Props){
  const locale=useLocale();
  const isEn=locale==='en';
  const numLocale=isEn?'en-US':'ar-EG-u-nu-latn';
  const entitlement=useEntitlement();
  const allowed=canUseLongTermPlanners(entitlement.premium,entitlement.enforced);
  const [showPlans,setShowPlans]=useState(false);
  const [monthKey,setMonthKey]=useState(()=>goalPeriodKey('monthly'));
  const [title,setTitle]=useState('');
  const [day,setDay]=useState('');
  const [year,month]=monthKey.split('-').map(Number);
  const monthNames=Array.from({length:12},(_,i)=>
    new Intl.DateTimeFormat(numLocale,{month:'long',calendar:'gregory'}).format(new Date(2026,i,1))
  );
  const days=monthDays(monthKey);
  const visible=tasks.filter(task=>task.monthKey===monthKey);
  const unscheduled=tasks.filter(task=>!task.monthKey);
  const changeMonth=(start:string)=>{setMonthKey(start);setDay('')};
  const changeTask=(task:Task)=>{
    if(!allowed){setShowPlans(true);return;}
    onTasks(tasks.map(item=>item.id===task.id?task:item));
  };
  const hijriStart=hijriDate(days[0],locale);
  const hijriEnd=hijriDate(days[days.length-1],locale);

  return <div className="weekly-planner">
    <div className="page-intro">
      <span className="eyebrow">{isEn?'My Life with Allah':'حياتي مع الله'}</span>
      <h1>{isEn?'My Month with Allah':'شهري مع الله'}</h1>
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
    <section className="panel" aria-label={isEn?'Select Month':'اختيار الشهر'}>
      <div className="panel-head"><CalendarDays size={22}/><h2>{isEn?'Monthly Plan':'خطّة الشهر'}</h2></div>
      <div className="week-picker">
        <label>
          {isEn?'Year':'السنة'}
          <input aria-label={isEn?'Year':'سنة الشهر'} type="number" min="1970" max="9998" value={year} onChange={event=>{const value=Number(event.target.value);if(Number.isInteger(value)&&value>=1970&&value<=9998)changeMonth(String(value)+'-'+String(month).padStart(2,'0'))}}/>
        </label>
        <label>
          {isEn?'Month':'الشهر'}
          <select aria-label={isEn?'Month':'الشهر'} value={month} onChange={event=>changeMonth(String(year)+'-'+event.target.value.padStart(2,'0'))}>
            {monthNames.map((name,i)=><option key={i+1} value={i+1}>{name} · {(i+1).toLocaleString(numLocale)}</option>)}
          </select>
        </label>
        <button type="button" className="soft-btn" onClick={()=>changeMonth(goalPeriodKey('monthly'))}>
          {isEn?'Current Month':'الشهر الحالي'}
        </button>
      </div>
      <div className="week-range-box">
        <p className="week-range">{formatDate(days[0],locale)} — {formatDate(days[days.length-1],locale)}</p>
        {hijriStart&&<p className="week-hijri">{isEn?'Hijri Equivalent:':'الموافق هجريًا:'} {hijriStart} — {hijriEnd}</p>}
      </div>
    </section>
    <section className="panel" aria-label={isEn?'Tasks for Selected Month':'مهام الشهر المختار'}>
      <div className="panel-head"><h2>{isEn?`Tasks for ${monthNames[month-1]}`:`مهام الشهر ${monthNames[month-1]}`}</h2></div>
      <form className="weekly-add" onSubmit={event=>{event.preventDefault();if(!allowed){setShowPlans(true);return;}if(!title.trim())return;onTasks([...tasks,scheduleMonthlyTask({id:uid(),title:title.trim(),period:'monthly',done:false,optional:true},monthKey,day)]);setTitle('')}}>
        <label>
          {isEn?'Task':'المهمة'}
          <input required={allowed} aria-label={isEn?'Monthly task':'المهمة الشهرية'} placeholder={isEn?'What would you like to accomplish?':'ما الذي تريد إنجازه؟'} value={title} onChange={event=>setTitle(event.target.value)}/>
        </label>
        <label>
          {isEn?'Day (Optional)':'اليوم (اختياري)'}
          <select aria-label={isEn?'Task day':'يوم المهمة'} value={day} onChange={event=>setDay(event.target.value)}>
            <option value="">{isEn?'Any day this month':'خلال الشهر دون يوم محدد'}</option>
            {days.map(date=><option key={date} value={date}>{formatDate(date,locale)}</option>)}
          </select>
        </label>
        <button className="primary"><Plus size={18}/> {isEn?'Add Task':'إضافة المهمة'}</button>
      </form>

      {!visible.length&&<p className="muted">{isEn?'No tasks for this month yet.':'لا توجد مهام لهذا الشهر بعد.'}</p>}
      <div className="task-list">{visible.map(task=><div className="weekly-task" key={task.id}>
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
            <select aria-label={isEn?`Day for ${task.title}`:`يوم ${task.title}`} value={task.scheduledDate??''} onChange={event=>changeTask(scheduleMonthlyTask(task,monthKey,event.target.value))}>
              <option value="">{isEn?'No specific day':'دون يوم محدد'}</option>
              {days.map(date=><option key={date} value={date}>{formatDate(date,locale)}</option>)}
            </select>
          </label>
          <label>
            {isEn?'Move to month':'نقل إلى شهر'}
            <input aria-label={isEn?`Month for ${task.title}`:`شهر ${task.title}`} type="month" min="1970-01" max="9998-12" value={monthKey} onChange={event=>{const value=event.target.value;if(monthDays(value).length)changeTask(moveMonthlyTask(task,value))}}/>
          </label>
        </div>
      </div>)}</div>
    </section>
    {unscheduled.length>0&&<section className="panel">
      <h2>{isEn?'Unassigned Earlier Tasks':'مهام سابقة دون شهر محدد'}</h2>
      <p className="muted">{isEn?'Your earlier tasks are preserved; select a month above and move them there.':'مهامك القديمة محفوظة؛ حدّد الشهر أعلاه ثم انقل المهمة إليه.'}</p>
      {unscheduled.map(task=>{const label=isEn?(translateUiPhrase(task.title)??task.title):task.title;return <div className="weekly-unscheduled-card" key={task.id}>
        <span className={`weekly-unscheduled-title${isTaskDone(task)?' completed':''}`}>{label}</span>
        <div className="weekly-unscheduled-actions">
          <button type="button" className="soft-btn" onClick={()=>changeTask(scheduleMonthlyTask(task,monthKey))}>{isEn?'Move to Selected Month':'إلى الشهر المختار'}</button>
          <button className="icon-btn danger" aria-label={isEn?`Delete ${label}`:`حذف ${task.title}`} onClick={()=>onTasks(tasks.filter(item=>item.id!==task.id))}><Trash2 size={17}/></button>
        </div>
      </div>;})}
    </section>}
  </div>;
}
