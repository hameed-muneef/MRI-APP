import {useState} from 'react';
import {Calendar,CalendarDays,Check,Crown,Plus,Trash2} from 'lucide-react';
import type {Task,TaskSchedule} from '../../app-state';
import {isTaskDone,markTaskDone} from '../../task-periods';
import {goalPeriodKey} from '../../goal-plan';
import {localDateKey} from '../../day-tracking';
import {monthDays,scheduleMonthlyTask,moveMonthlyTask} from '../../weekly-planning';
import {hijriDate} from '../../hijri';
import {useHijriOffset} from '../../hijri-offset';
import {uid} from '../../id';
import {useEntitlement} from '../../subscription/useEntitlement';
import {canUseLongTermPlanners} from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import {useLocale, type Locale} from '../../i18n/locale';
import {translateUiPhrase} from '../../i18n/phrase-map';
import {
  TaskAlertComposerField,
  TaskAlertInlineControl,
  createDefaultAlertDraft,
  formatAlertClock,
  type TaskAlertDraft,
} from '../../components/TaskAlertControls';
import {notifyNativePrefsChanged} from '../../notifications/native-prayer-scheduler';
import ProgressSummaryCard from '../../components/ProgressSummaryCard';
import '../../weekly-planning.css';
import '../tasks/task-source-accents.css';
import '../tasks/task-composer-cards.css';

type Props={
  tasks:Task[];
  onTasks:(tasks:Task[])=>void;
  taskSchedules?:Record<string,TaskSchedule>;
  onTaskSchedules?:(schedules:Record<string,TaskSchedule>)=>void;
  notify?:(message:string)=>void;
};

const formatDate=(date:string,locale:Locale)=>
  new Intl.DateTimeFormat(locale==='en'?'en-US':'ar-EG-u-nu-latn',{
    weekday:'long',
    day:'numeric',
    month:'long',
    year:'numeric',
  }).format(new Date(`${date}T12:00:00`));

export default function MonthlyPlanner({tasks,onTasks,taskSchedules,onTaskSchedules,notify}:Props){
  const locale=useLocale();
  const isEn=locale==='en';
  const numLocale=isEn?'en-US':'ar-EG-u-nu-latn';
  const entitlement=useEntitlement();
  const hijriOffset=useHijriOffset();
  const allowed=canUseLongTermPlanners(entitlement.premium,entitlement.enforced);
  const [showPlans,setShowPlans]=useState(false);
  const [monthKey,setMonthKey]=useState(()=>goalPeriodKey('monthly'));
  const [title,setTitle]=useState('');
  const [day,setDay]=useState('');
  const [alertDraft,setAlertDraft]=useState<TaskAlertDraft>(()=>createDefaultAlertDraft('09:00',false));
  const [addedNotice,setAddedNotice]=useState('');
  const [year,month]=monthKey.split('-').map(Number);
  const monthNames=Array.from({length:12},(_,i)=>
    new Intl.DateTimeFormat(numLocale,{month:'long',calendar:'gregory'}).format(new Date(2026,i,1))
  );
  const days=monthDays(monthKey);
  const todayKey=localDateKey();
  const defaultAlertDate=days.includes(todayKey)?todayKey:days[0];
  const midDay=days[Math.min(14,days.length-1)];
  const lastDay=days[days.length-1];
  const quickDayOptions:Array<{value:string;label:string}>=[
    {value:'',label:isEn?'Any day':'خلال الشهر'},
    ...(days.includes(todayKey)?[{value:todayKey,label:isEn?'Today':'اليوم'}]:[]),
    ...(midDay&&midDay!==todayKey?[{value:midDay,label:isEn?'Mid-month':'منتصف الشهر'}]:[]),
    ...(lastDay&&lastDay!==todayKey?[{value:lastDay,label:isEn?'Month end':'نهاية الشهر'}]:[]),
  ];
  const visible=tasks.filter(task=>task.monthKey===monthKey);
  const unscheduled=tasks.filter(task=>!task.monthKey);
  const changeMonth=(start:string)=>{setMonthKey(start);setDay('')};
  const changeTask=(task:Task)=>{
    if(!allowed){setShowPlans(true);return;}
    onTasks(tasks.map(item=>item.id===task.id?task:item));
  };
  const upsertTaskAlert=(
    taskId:string,
    taskTitle:string,
    date:string,
    time:string,
    notifyEnabled:boolean,
    remindBeforeMinutes?:number,
    alarmMode=false,
    soundId?:string,
  )=>{
    if(!onTaskSchedules)return;
    const prev=taskSchedules?.[taskId];
    const nextEntry:TaskSchedule={
      ...prev,
      title:taskTitle,
      sourceLabel:'شهري مع الله',
      initialDate:prev?.initialDate??date,
      initialTime:prev?.initialTime??time,
      confirmedDate:date,
      confirmedTime:time,
      notifyEnabled,
      remindBeforeMinutes,
      alarmMode:alarmMode?true:undefined,
      soundId:soundId||undefined,
    };
    onTaskSchedules({...(taskSchedules??{}),[taskId]:nextEntry});
    notifyNativePrefsChanged();
  };
  const syncTaskScheduleDate=(taskId:string,nextDate?:string)=>{
    if(!onTaskSchedules||!taskSchedules||!(taskId in taskSchedules)||!nextDate)return;
    const prev=taskSchedules[taskId];
    onTaskSchedules({
      ...taskSchedules,
      [taskId]:{
        ...prev,
        initialDate:nextDate,
        confirmedDate:nextDate,
      },
    });
    notifyNativePrefsChanged();
  };
  const removeTaskAlert=(taskId:string)=>{
    if(!onTaskSchedules||!taskSchedules||!(taskId in taskSchedules))return;
    const next={...taskSchedules};
    delete next[taskId];
    onTaskSchedules(next);
    notifyNativePrefsChanged();
  };
  const deleteTask=(taskId:string)=>{
    onTasks(tasks.filter(item=>item.id!==taskId));
    removeTaskAlert(taskId);
  };
  const hijriStart=hijriDate(days[0],locale,hijriOffset);
  const hijriEnd=hijriDate(days[days.length-1],locale,hijriOffset);

  return <div className="weekly-planner">
    <div className="page-intro">
      <span className="eyebrow">{isEn?'My Life with Allah':'حياتي مع الله'}</span>
      <h1>{isEn?'My Month with Allah':'شهري مع الله'}</h1>
    </div>
    {visible.length>0&&<ProgressSummaryCard
      title={isEn?`${monthNames[month-1]} Progress`:`إنجاز شهر ${monthNames[month-1]}`}
      subtitle={hijriStart?`${hijriStart} — ${hijriEnd}`:`${year}`}
      done={visible.filter(task=>isTaskDone(task)).length}
      total={visible.length}
      metaLeft={isEn?`${visible.length-visible.filter(task=>isTaskDone(task)).length} remaining`:`متبقٍ ${(visible.length-visible.filter(task=>isTaskDone(task)).length).toLocaleString(numLocale)}`}
    />}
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
      <form className="weekly-add task-composer-card" data-source-kind="monthly" onSubmit={event=>{
        event.preventDefault();
        if(!allowed){setShowPlans(true);return;}
        const cleanTitle=title.trim();
        if(!cleanTitle)return;
        const id=uid();
        const resolvedDay=day||(alertDraft.enabled?defaultAlertDate:'');
        onTasks([...tasks,scheduleMonthlyTask({id,title:cleanTitle,period:'monthly',done:false,optional:true},monthKey,resolvedDay)]);
        if(alertDraft.enabled&&onTaskSchedules){
          const alertDate=resolvedDay||defaultAlertDate;
          const alertTime=alertDraft.time||'09:00';
          upsertTaskAlert(id,cleanTitle,alertDate,alertTime,true,alertDraft.remindBeforeMinutes,alertDraft.alarmMode,alertDraft.soundId);
          notify?.(isEn?`Reminder scheduled at ${formatAlertClock(alertTime,true)}`:`تم جدولة التنبيه الساعة ${formatAlertClock(alertTime,false)}`);
        }
        setAddedNotice(cleanTitle);
        setTitle('');
        setAlertDraft(createDefaultAlertDraft('09:00',false));
      }}>
        <div className="task-composer-head">
          <div className="task-composer-identity">
            <span className="task-composer-icon" aria-hidden="true"><Calendar size={16}/></span>
            <strong className="task-composer-title">{isEn?'Add Monthly Task':'إضافة مهمة شهرية'}</strong>
          </div>
          <span className="task-composer-badge">{isEn?'Monthly':'شهري مع الله'}</span>
        </div>
        <label className="task-composer-field">
          <span>{isEn?'Task':'المهمة'}</span>
          <input className="task-composer-title-input" required={allowed} aria-label={isEn?'Monthly task':'المهمة الشهرية'} placeholder={isEn?'What milestone would you like to complete this month?':'مثلًا: ختم كتاب نافع أو صدقة شهرية…'} value={title} onChange={event=>setTitle(event.target.value)}/>
        </label>
        <div className="task-composer-chips" role="group" aria-label={isEn?'Quick date pick':'اختيار تاريخ سريع'}>
          <span className="task-composer-chips-label">{isEn?'Quick pick:':'اختيار سريع:'}</span>
          {quickDayOptions.map(opt=>(
            <button key={opt.value||'any'} type="button" className={`task-composer-chip${day===opt.value?' is-selected':''}`} onClick={()=>setDay(opt.value)}>{opt.label}</button>
          ))}
        </div>
        <div className="task-composer-row">
          <label className="task-composer-field">
            <span>{isEn?'Specific Day (Optional)':'يوم محدد (اختياري)'}</span>
            <select aria-label={isEn?'Task day':'يوم المهمة'} value={day} onChange={event=>setDay(event.target.value)}>
              <option value="">{isEn?'Any day this month':'خلال الشهر دون يوم محدد'}</option>
              {days.map(date=><option key={date} value={date}>{formatDate(date,locale)}</option>)}
            </select>
          </label>
        </div>
        {onTaskSchedules&&(
          <TaskAlertComposerField
            draft={alertDraft}
            onChange={setAlertDraft}
            showTime={true}
            labelPrefix={isEn?'monthly task alert':'تنبيه المهمة الشهرية'}
            hint={!day?(isEn?`If no day is selected, the alert will be scheduled for ${formatDate(defaultAlertDate,locale)}.`:`إذا لم تحدّد يومًا، سيُجدول التنبيه يوم ${formatDate(defaultAlertDate,locale)}.`):undefined}
          />
        )}
        <div className="task-composer-actions">
          <button type="submit" className="task-composer-submit"><Plus size={17} aria-hidden="true"/> {isEn?'Add Task':'إضافة المهمة'}</button>
        </div>
        {addedNotice&&<p className="task-composer-added" role="status"><span><Check size={14} aria-hidden="true"/> {isEn?`Added “${addedNotice}” to your month & Agenda`:`أُضيفت «${addedNotice}» إلى خطتك والأجندة`}</span><button type="button" className="icon-btn" aria-label={isEn?'Close':'إغلاق'} onClick={()=>setAddedNotice('')}>✕</button></p>}
      </form>

      {!visible.length&&<p className="muted">{isEn?'No tasks for this month yet.':'لا توجد مهام لهذا الشهر بعد.'}</p>}
      <div className="task-list">{visible.map(task=>{
        const existingSchedule=taskSchedules?.[task.id];
        return <div className="weekly-task" data-source-kind="monthly" key={task.id}>
          <div className="task">
            <label className="task-main">
              <input type="checkbox" checked={isTaskDone(task)} onChange={()=>changeTask(markTaskDone(task,!isTaskDone(task)))}/>
              <span className={isTaskDone(task)?'completed':''}>{task.title}</span>
            </label>
            <button className="icon-btn danger" aria-label={isEn?`Delete ${task.title}`:`حذف ${task.title}`} onClick={()=>deleteTask(task.id)}><Trash2 size={17}/></button>
          </div>
          <div className="week-task-schedule">
            <label>
              {isEn?'Day':'اليوم'}
              <select aria-label={isEn?`Day for ${task.title}`:`يوم ${task.title}`} value={task.scheduledDate??''} onChange={event=>{const nextDay=event.target.value;changeTask(scheduleMonthlyTask(task,monthKey,nextDay));if(nextDay)syncTaskScheduleDate(task.id,nextDay);}}>
                <option value="">{isEn?'No specific day':'دون يوم محدد'}</option>
                {days.map(date=><option key={date} value={date}>{formatDate(date,locale)}</option>)}
              </select>
            </label>
            <label>
              {isEn?'Move to month':'نقل إلى شهر'}
              <input aria-label={isEn?`Month for ${task.title}`:`شهر ${task.title}`} type="month" min="1970-01" max="9998-12" value={monthKey} onChange={event=>{const value=event.target.value;const targetDays=monthDays(value);if(targetDays.length){const updated=moveMonthlyTask(task,value);changeTask(updated);syncTaskScheduleDate(task.id,updated.scheduledDate??targetDays[0]);}}}/>
            </label>
          </div>
          {onTaskSchedules&&(
            <div className="weekly-task-alert-row">
              <TaskAlertInlineControl
                title={task.title}
                schedule={existingSchedule}
                defaultDate={task.scheduledDate||defaultAlertDate}
                defaultTime={existingSchedule?.confirmedTime??existingSchedule?.initialTime??'09:00'}
                showDate={false}
                showTime={true}
                onSave={payload=>{
                  if(!allowed){setShowPlans(true);return;}
                  const targetDate=task.scheduledDate||payload.date||defaultAlertDate;
                  if(!task.scheduledDate){
                    changeTask(scheduleMonthlyTask(task,monthKey,targetDate));
                  }
                  upsertTaskAlert(task.id,task.title,targetDate,payload.time,true,payload.remindBeforeMinutes,payload.alarmMode,payload.soundId);
                  notify?.(isEn?`Reminder saved for ${formatAlertClock(payload.time,true)}`:`تم حفظ التنبيه الساعة ${formatAlertClock(payload.time,false)}`);
                }}
                onDisable={()=>{
                  if(!allowed){setShowPlans(true);return;}
                  const d=existingSchedule?.confirmedDate??existingSchedule?.initialDate??task.scheduledDate??defaultAlertDate;
                  const t=existingSchedule?.confirmedTime??existingSchedule?.initialTime??'09:00';
                  upsertTaskAlert(task.id,task.title,d,t,false,undefined,false,existingSchedule?.soundId);
                  notify?.(isEn?'Task reminder turned off':'تم إيقاف تنبيه المهمة');
                }}
              />
            </div>
          )}
        </div>;
      })}</div>
    </section>
    {unscheduled.length>0&&<section className="panel">
      <h2>{isEn?'Unassigned Earlier Tasks':'مهام سابقة دون شهر محدد'}</h2>
      <p className="muted">{isEn?'Your earlier tasks are preserved; select a month above and move them there.':'مهامك القديمة محفوظة؛ حدّد الشهر أعلاه ثم انقل المهمة إليه.'}</p>
      {unscheduled.map(task=>{const label=isEn?(translateUiPhrase(task.title)??task.title):task.title;return <div className="weekly-unscheduled-card" key={task.id}>
        <span className={`weekly-unscheduled-title${isTaskDone(task)?' completed':''}`}>{label}</span>
        <div className="weekly-unscheduled-actions">
          <button type="button" className="soft-btn" onClick={()=>changeTask(scheduleMonthlyTask(task,monthKey))}>{isEn?'Move to Selected Month':'إلى الشهر المختار'}</button>
          <button className="icon-btn danger" aria-label={isEn?`Delete ${label}`:`حذف ${task.title}`} onClick={()=>deleteTask(task.id)}><Trash2 size={17}/></button>
        </div>
      </div>;})}
    </section>}
  </div>;
}
