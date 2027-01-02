import {useEffect,useState} from 'react';
import {CalendarDays,ChevronDown,Pencil,Plus,Search,Target,Trash2} from 'lucide-react';
import type {TaskSchedule} from './app-state';
import {changeGoalStepPeriod,daysToGoal,formatGoalDateShort,formatGoalPeriodKey,goalStepCompleted,goalStepCompletedOn,goalSteps,isGoalDateInRange,localGoalDate,setGoalStepDone,type Goal,type GoalPeriod} from './goal-plan';
import GoalPeriodCards from './GoalPeriodCards';
import GoalHistory from './GoalHistory';
import {goalPaceText} from './coach/CoachPanel';
import {applyStepPeriod,coachOn,dismissSuggestion,goalPace,suggestionsFor} from './coach/engine';
import {selectWisdom} from './coach/wisdom';
import SuggestionLine from './coach/SuggestionLine';
import './coach/coach-hub.css';
import './features/tasks/task-source-accents.css';
import './features/tasks/task-composer-cards.css';
import {useBackHandler} from './navigation/useBackHandler';
import SubscriptionPrompt from './subscription/SubscriptionPrompt';
import {useLocale} from './i18n/locale';
import {
  TaskAlertComposerField,
  TaskAlertInlineControl,
  createDefaultAlertDraft,
  formatAlertClock,
  type TaskAlertDraft,
} from './components/TaskAlertControls';
import {notifyNativePrefsChanged} from './notifications/native-prayer-scheduler';
import BottomSheet from './components/BottomSheet';
import ProgressSummaryCard from './components/ProgressSummaryCard';

import type {CoachSettings} from './coach/types';

type Props={
  goals:Goal[];
  coachSettings?:CoachSettings;
  onGoals:(goals:Goal[])=>void;
  canCreate?:boolean;
  hiddenCount?:number;
  taskSchedules?:Record<string,TaskSchedule>;
  onTaskSchedules?:(schedules:Record<string,TaskSchedule>)=>void;
  notify?:(message:string)=>void;
};
const periodLabelAr:Record<GoalPeriod,string>={daily:'يوميًا',weekly:'أسبوعيًا',monthly:'شهريًا',yearly:'سنويًا',custom:'تاريخ مخصص'};
const periodLabelEn:Record<GoalPeriod,string>={daily:'Daily',weekly:'Weekly',monthly:'Monthly',yearly:'Yearly',custom:'Custom Date'};
const goalStepAlertKey=(goalId:string,stepId:string)=>`goal:${goalId}:${stepId}`;

export default function StrongGoals({goals,coachSettings,onGoals,canCreate=true,hiddenCount=0,taskSchedules,onTaskSchedules,notify}:Props){
  const isEn=useLocale()==='en';
  const numLoc=isEn?'en-US':'ar-EG-u-nu-latn';
  const periodLabel=isEn?periodLabelEn:periodLabelAr;
  const formatDate=(iso:string)=>formatGoalDateShort(iso,isEn);

  const [showPlans,setShowPlans]=useState(false);
  const [title,setTitle]=useState('');const [intention,setIntention]=useState('');const [targetDate,setTargetDate]=useState('');
  const [drafts,setDrafts]=useState<Record<string,string>>({});const [periods,setPeriods]=useState<Record<string,GoalPeriod>>({});
  const [stepAlertDrafts,setStepAlertDrafts]=useState<Record<string,TaskAlertDraft>>({});
  const [editing,setEditing]=useState<string|null>(null);const [editTitle,setEditTitle]=useState('');const [editIntention,setEditIntention]=useState('');const [editTarget,setEditTarget]=useState('');
  const [editingStep,setEditingStep]=useState<string|null>(null);const [hintGoal,setHintGoal]=useState<string|null>(null);const [stepTitle,setStepTitle]=useState('');const [stepPeriod,setStepPeriod]=useState<GoalPeriod>('daily');const [stepDate,setStepDate]=useState('');const [addDates,setAddDates]=useState<Record<string,string>>({});
  const [today,setToday]=useState(localGoalDate);
  const [expandedGoalId,setExpandedGoalId]=useState<string|null>(null);
  const [confirmDeleteGoalId,setConfirmDeleteGoalId]=useState<string|null>(null);
  const [goalError,setGoalError]=useState<string>('');
  const [goalQuery,setGoalQuery]=useState('');
  const [createOpen,setCreateOpen]=useState(false);
  useBackHandler(()=>setExpandedGoalId(null),Boolean(expandedGoalId));
  useBackHandler(()=>setEditingStep(null),Boolean(editingStep));
  useBackHandler(()=>setEditing(null),Boolean(editing));
  useBackHandler(()=>setConfirmDeleteGoalId(null),Boolean(confirmDeleteGoalId));
  useEffect(()=>{const check=()=>setToday(localGoalDate());const timer=window.setInterval(check,30000);window.addEventListener('focus',check);return ()=>{clearInterval(timer);window.removeEventListener('focus',check)}},[]);
  const update=(goalId:string,change:(goal:Goal)=>Goal)=>onGoals(goals.map(goal=>goal.id===goalId?change(goal):goal));
  const upsertStepAlert=(
    goalId:string,
    stepId:string,
    stepName:string,
    date:string,
    time:string,
    notifyEnabled:boolean,
    remindBeforeMinutes?:number,
    alarmMode=false,
    soundId?:string,
  )=>{
    if(!onTaskSchedules)return;
    const key=goalStepAlertKey(goalId,stepId);
    const prev=taskSchedules?.[key];
    const nextEntry:TaskSchedule={
      ...prev,
      title:stepName,
      sourceLabel:'المؤمن القوي',
      initialDate:date,
      initialTime:time,
      confirmedDate:date,
      confirmedTime:time,
      notifyEnabled,
      remindBeforeMinutes,
      alarmMode:alarmMode?true:undefined,
      soundId:soundId||undefined,
    };
    onTaskSchedules({...(taskSchedules??{}),[key]:nextEntry});
    notifyNativePrefsChanged();
  };
  const syncStepAlertMeta=(goalId:string,stepId:string,nextTitle:string,nextPeriod:GoalPeriod,nextDate?:string,prevPeriod?:GoalPeriod)=>{
    if(!onTaskSchedules||!taskSchedules)return;
    const key=goalStepAlertKey(goalId,stepId);
    if(!(key in taskSchedules))return;
    const prev=taskSchedules[key];
    let movedDate: string | undefined;
    if(nextPeriod==='custom') movedDate=nextDate||undefined;
    else if(prevPeriod!==nextPeriod) movedDate=today;
    onTaskSchedules({
      ...taskSchedules,
      [key]:{
        ...prev,
        title:nextTitle,
        ...(movedDate?{initialDate:movedDate,confirmedDate:movedDate}:{}),
      },
    });
    notifyNativePrefsChanged();
  };
  const removeStepAlerts=(keys:string[])=>{
    if(!onTaskSchedules||!taskSchedules)return;
    const matched=keys.filter(k=>k in taskSchedules);
    if(!matched.length)return;
    const next={...taskSchedules};
    for(const k of matched)delete next[k];
    onTaskSchedules(next);
    notifyNativePrefsChanged();
  };
  const create=(event:React.FormEvent)=>{event.preventDefault();if(!canCreate){setShowPlans(true);return}const cleanTitle=title.trim();const cleanIntention=intention.trim();if(!cleanTitle||!cleanIntention){setGoalError(isEn?'Please enter the goal and its intention.':'يرجى إدخال الهدف والنية.');return}if(!targetDate||targetDate<today){setGoalError(isEn?'Target date cannot be before today.':'لا يمكن أن يكون موعد الوصول قبل اليوم.');return}const id=crypto.randomUUID();onGoals([...goals,{id,title:cleanTitle,benefit:cleanIntention,targetDate,createdAt:today,steps:[]}]);setExpandedGoalId(id);setGoalError('');setGoalQuery('');setTitle('');setIntention('');setTargetDate('');setCreateOpen(false)};
  const visibleGoals=goals.filter(goal=>`${goal.title} ${goal.benefit}`.toLocaleLowerCase(isEn?'en':'ar').includes(goalQuery.trim().toLocaleLowerCase(isEn?'en':'ar')));
  const allStepsCount=goals.reduce((sum,g)=>sum+goalSteps(g).length,0);
  const doneStepsCount=goals.reduce((sum,g)=>sum+goalSteps(g).filter(s=>goalStepCompleted(s,new Date())).length,0);

  return <div className="strong-goals">
    <div className="page-intro">
      <span className="eyebrow">{isEn?'My Life with Allah · The Strong Believer':'حياتي مع الله · المؤمن القوي'}</span>
      <h1>{isEn?'Your Goals':'أهدافك'}</h1>
    </div>
    {goals.length>0&&<ProgressSummaryCard
      title={isEn?'Strong Believer Progress':'تقدّمك في المؤمن القوي'}
      subtitle={isEn?`${goals.length} active goals`:`${goals.length.toLocaleString(numLoc)} أهداف نشطة`}
      done={doneStepsCount}
      total={allStepsCount}
      metaLeft={allStepsCount===0?(isEn?'Add steps inside any goal':'أضف خطوات عملية داخل كل هدف'):(isEn?`${doneStepsCount} steps completed now`:`${doneStepsCount.toLocaleString(numLoc)} خطوة مكتملة الآن`)}
    />}
    <div className="strong-goals-layout">
    <div className="strong-goals-main">
    <div className="goal-section-heading goal-list-heading">
      <div><h2>{isEn?'Your Goals & Action Plans':'أهدافك وخططها'}</h2></div>
      {goals.length>0&&<button type="button" className="primary" onClick={()=>setCreateOpen(true)}><Plus size={16}/> {isEn?'New Goal':'هدف جديد'}</button>}
    </div>
    <BottomSheet
      open={createOpen}
      title={isEn?'Set Your Goal':'حدّد هدفك الجديد'}
      onClose={()=>setCreateOpen(false)}
    >
      <form className="goal-create-form" onSubmit={create}>
        <label>{isEn?'Goal':'الهدف'}<input required maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder={isEn?'e.g., Read a beneficial book':'مثلًا: قراءة كتاب نافع'}/></label>
        <label>{isEn?'Intention & Benefit You Seek':'النية والمنفعة التي ترجوها'}<textarea required rows={2} maxLength={500} value={intention} onChange={e=>setIntention(e.target.value)} placeholder={isEn?'e.g., Learn what benefits me and act upon it':'مثلًا: تعلّم ما ينفعني والعمل به'}/></label>
        <label>{isEn?'Target Date':'أريد بلوغه بحلول'}<input required type="date" min={today} value={targetDate} onChange={e=>setTargetDate(e.target.value)}/></label>
        <button className="primary"><Plus size={17}/> {isEn?'Add Goal':'إضافة الهدف'}</button>
      </form>
    </BottomSheet>
    {showPlans&&!canCreate&&<SubscriptionPrompt reason="goals" onClose={()=>setShowPlans(false)}/>}
    {hiddenCount>0&&<p className="muted small" role="status">{isEn?`${hiddenCount} of your goals are hidden until your subscription is renewed. Nothing has been deleted.`:`${hiddenCount.toLocaleString(numLoc)} من أهدافك مخفية حتى يتجدد الاشتراك. لم يُحذف شيء.`}</p>}
    {goalError&&<p className="notif-error" role="alert">{goalError}</p>}
    {goals.length>0&&<label className="goal-search"><Search size={17} aria-hidden="true"/><input type="search" value={goalQuery} onChange={event=>setGoalQuery(event.target.value)} placeholder={isEn?'Search goals':'ابحث عن هدف'} aria-label={isEn?'Search goals':'ابحث عن هدف'}/>{goalQuery.trim()&&<span role="status" aria-live="polite">{isEn?`${visibleGoals.length} of ${goals.length}`:`${visibleGoals.length.toLocaleString(numLoc)} من ${goals.length.toLocaleString(numLoc)}`}</span>}</label>}
    {goals.length===0&&<div className="goal-empty"><Target size={28}/><strong>{isEn?'No goals yet':'لا توجد أهداف بعد'}</strong><p>{isEn?'Start by defining your first goal and intention.':'ابدأ بتحديد أول هدف ونيّة صالحة.'}</p><button type="button" className="primary goal-empty-cta" onClick={()=>setCreateOpen(true)}><Plus size={16} aria-hidden="true"/> {isEn?'Add Goal':'إضافة هدف'}</button></div>}
    {goals.length>0&&visibleGoals.length===0&&<div className="goal-empty"><Search size={26}/><strong>{isEn?'No matching goals':'لا توجد أهداف مطابقة'}</strong><p>{isEn?'Try a different word from the goal title or intention.':'جرّب كلمة أخرى من اسم الهدف أو النية.'}</p></div>}
    <div className="goal-cards">{visibleGoals.map(goal=>{
      const steps=goalSteps(goal);
      const completed=steps.filter(step=>goalStepCompleted(step)).length;
      const remaining=goal.targetDate?daysToGoal(goal.targetDate):null;
      const expanded=expandedGoalId===goal.id;
      const nowDate=new Date();
      const coachActive=coachOn(goal,coachSettings);
      const pace=coachActive?goalPace(goal,nowDate,coachSettings):null;
      const upgrade=coachActive?suggestionsFor(goal,nowDate,coachSettings).find(s=>s.kind==='increase'&&s.stepId&&s.to):undefined;
      const upgradeStep=upgrade?steps.find(s=>s.id===upgrade.stepId):undefined;
      const behindWisdom=pace?.behind?selectWisdom('slacking',today,goal.id):null;
      return <section className={`goal-plan-card${expanded?' is-expanded':''}`} key={goal.id}>
        <div className="goal-plan-head">
          <div className="goal-plan-identity">
            <span className="eyebrow">{isEn?'Goal':'هدف'}</span>
            <h3 data-no-translate="true">{goal.title}</h3>
            <p><strong>{isEn?'Intention:':'النية:'}</strong> {goal.benefit?<span data-no-translate="true">{goal.benefit}</span>:(isEn?'Add your intention and hoped-for benefit.':'أضف نيتك والمنفعة التي ترجوها.')}</p>
            <span className="goal-summary-count">{isEn?`${completed} of ${steps.length} steps completed now`:`${completed.toLocaleString(numLoc)} من ${steps.length.toLocaleString(numLoc)} خطوات مكتملة الآن`}</span>
          </div>
          <div className="goal-head-actions">
            <button className="soft-btn goal-expand-btn" aria-expanded={expanded} aria-controls={`goal-details-${goal.id}`} onClick={()=>{setExpandedGoalId(expanded?null:goal.id);setConfirmDeleteGoalId(null);setGoalError('')}}>{expanded?(isEn?'Hide Plan':'طي الخطة'):(isEn?'View Plan':'عرض الخطة')}<ChevronDown size={16}/></button>
          </div>
        </div>
        {pace&&<SuggestionLine text={goalPaceText(pace)}/>}
        {behindWisdom&&(
          <div className="sc-inline-motivation" role="note">
            <p className="sc-inline-motivation-text" lang={isEn?'en':'ar'}>
              {isEn?`“${behindWisdom.textEn}”`:`«${behindWisdom.textAr}»`}
            </p>
            <span className="sc-inline-motivation-cite">
              — {isEn?`${behindWisdom.authorEn} · ${behindWisdom.bookEn}`:`${behindWisdom.authorAr} · ${behindWisdom.bookAr}`}
            </span>
          </div>
        )}
        {upgrade&&upgradeStep&&upgrade.to&&(
          <div className="sc-inline-upgrade" role="group" aria-label={isEn?'Optional level up':'ترقية اختيارية للهمّة'}>
            <div className="sc-inline-upgrade-copy">
              <strong>{isEn?`Level up "${upgradeStep.title}"`:`ترقية خطوة «${upgradeStep.title}»`}</strong>
              <span>{isEn?`Strong consistency — optionally raise pace to ${periodLabel[upgrade.to]}.`:`ثباتك ممتاز — يمكنك رفع وتيرتها اختياريًا إلى ${periodLabel[upgrade.to]}.`}</span>
            </div>
            <div className="sc-inline-upgrade-actions">
              <button type="button" className="primary sc-btn-primary" onClick={()=>update(goal.id,item=>dismissSuggestion(applyStepPeriod(item,upgrade.stepId as string,upgrade.to as 'daily'|'weekly'|'monthly'),upgrade.id))}>{isEn?'Level Up':'رفع الهمّة'}</button>
              <button type="button" className="sc-btn-secondary" onClick={()=>update(goal.id,item=>dismissSuggestion(item,upgrade.id))}>{isEn?'Keep':'إبقاء'}</button>
            </div>
          </div>
        )}
        {expanded&&<div id={`goal-details-${goal.id}`} className="goal-details">
          <div className="goal-detail-actions">
            <button type="button" className="soft-btn" onClick={()=>{setEditing(goal.id);setEditTitle(goal.title);setEditIntention(goal.benefit);setEditTarget(goal.targetDate??'');setGoalError('')}}>{isEn?'Edit Goal':'تعديل الهدف'}</button>
            <button type="button" className="icon-btn danger" aria-label={isEn?`Delete goal ${goal.title}`:`حذف هدف ${goal.title}`} onClick={()=>setConfirmDeleteGoalId(goal.id)}><Trash2 size={16}/></button>
          </div>
          {confirmDeleteGoalId===goal.id&&<div className="notif-confirm" role="alertdialog" aria-label={isEn?`Confirm deleting goal ${goal.title}`:`تأكيد حذف هدف ${goal.title}`}>
            <p className="small">{isEn?`Permanently delete goal “${goal.title}” and all its steps?`:`حذف هدف «${goal.title}» وخطواته نهائيًا؟`}</p>
            <div className="goal-delete-confirm-actions">
              <button type="button" className="outline-danger" onClick={()=>{removeStepAlerts(steps.map(s=>goalStepAlertKey(goal.id,s.id)));onGoals(goals.filter(item=>item.id!==goal.id));setConfirmDeleteGoalId(null)}}>{isEn?'Confirm Delete':'تأكيد الحذف'}</button>
              <button type="button" className="soft-btn" onClick={()=>setConfirmDeleteGoalId(null)}>{isEn?'Cancel':'إلغاء'}</button>
            </div>
          </div>}
          {editing===goal.id&&<form className="goal-edit-form" onSubmit={e=>{e.preventDefault();if(!editTitle.trim()||!editIntention.trim())return;const next={...goal,targetDate:editTarget||undefined};if(editTarget&&!isGoalDateInRange({...goal,targetDate:undefined},editTarget)){setGoalError(isEn?'Target date must be on or after the goal start date.':'يجب أن يكون موعد انتهاء الهدف في أو بعد تاريخ بدء الهدف.');return}if(goalSteps(goal).some(step=>step.period==='custom'&&step.customDate&&!isGoalDateInRange(next,step.customDate))){setGoalError(isEn?'Step dates must stay within the goal range.':'يجب أن تبقى مواعيد الخطوات ضمن مدة الهدف. عدّل موعد الخطوة أولًا أو اختر موعد انتهاء يشملها.');return}setGoalError('');update(goal.id,item=>({...item,title:editTitle.trim(),benefit:editIntention.trim(),targetDate:editTarget||undefined,steps:goalSteps(item)}));setEditing(null)}}>
            <label>{isEn?'Goal':'الهدف'}<input required value={editTitle} onChange={e=>setEditTitle(e.target.value)}/></label>
            <label>{isEn?'Intention & Benefit':'النية والمنفعة'}<textarea required rows={2} value={editIntention} onChange={e=>setEditIntention(e.target.value)}/></label>
            <label>{isEn?'Target Date':'موعد الوصول'}<input type="date" min={goal.createdAt} value={editTarget} onChange={e=>setEditTarget(e.target.value)}/></label>
            <div className="goal-edit-actions"><button className="primary">{isEn?'Save Changes':'حفظ التعديل'}</button><button type="button" className="soft-btn" onClick={()=>{setEditing(null);setGoalError('')}}>{isEn?'Cancel':'إلغاء'}</button></div>
          </form>}
          <div className="goal-meta">
            <span><CalendarDays size={15}/>{goal.targetDate?formatDate(goal.targetDate):(isEn?'No target date set':'لم يحدد موعد بعد')}</span>
            {remaining!==null&&<span>{remaining>0?(isEn?`${remaining} days left`:`باقي ${remaining.toLocaleString(numLoc)} يوم`):remaining===0?(isEn?'Goal due today':'موعد الهدف اليوم'):(isEn?`${Math.abs(remaining)} days past target`:`مرّ الموعد منذ ${Math.abs(remaining).toLocaleString(numLoc)} يوم`)}</span>}
            <span>{isEn?`${completed} of ${steps.length} steps completed now`:`${completed.toLocaleString(numLoc)} من ${steps.length.toLocaleString(numLoc)} خطوات مكتملة الآن`}</span>
          </div>
          <div className="goal-plan-body">
            <h4>{isEn?'Action Plan':'خطة المتابعة'}</h4>
            {steps.length===0&&<p className="muted small">{isEn?'Add your first actionable step for this goal.':'أضف أول خطوة تجعل الهدف قابلًا للتنفيذ.'}</p>}
            {steps.map(step=>{
              const checked=goalStepCompletedOn(step,today);
              const scheduleKey=goalStepAlertKey(goal.id,step.id);
              const existingSchedule=taskSchedules?.[scheduleKey];
              const stepDefaultDate=step.period==='custom'&&step.customDate?step.customDate:today;
              return <div className="goal-step-wrap" key={step.id}>
                <div className="goal-action-row">
                  <div className="goal-step-top">
                    <label><input type="checkbox" aria-label={isEn?`Complete ${step.title}`:`إنجاز ${step.title}`} checked={checked} onChange={e=>{const nextChecked=e.target.checked;update(goal.id,item=>({...item,steps:goalSteps(item).map(s=>s.id===step.id?setGoalStepDone(s,nextChecked,new Date()):s)}))}}/><span className={checked?'completed':''}>{step.title}</span></label>
                    <div className="goal-step-actions">
                      <button type="button" className="icon-btn" aria-label={isEn?`Edit step ${step.title}`:`تعديل خطوة ${step.title}`} title={isEn?'Edit Step':'تعديل الخطوة'} onClick={()=>{setEditingStep(step.id);setStepTitle(step.title);setStepPeriod(step.period);setStepDate(step.customDate??'');setGoalError('')}}><Pencil size={15}/></button>
                      <button type="button" className="icon-btn danger" aria-label={isEn?`Delete step ${step.title}`:`حذف خطوة ${step.title}`} title={isEn?'Delete Step':'حذف الخطوة'} onClick={()=>{removeStepAlerts([scheduleKey]);update(goal.id,item=>({...item,steps:goalSteps(item).filter(s=>s.id!==step.id)}))}}><Trash2 size={15}/></button>
                    </div>
                  </div>
                  <span className="goal-period-badge">{step.period==='custom'&&step.customDate?(isEn?`Due: ${formatDate(step.customDate)}`:`موعد التنفيذ: ${formatDate(step.customDate)}`):periodLabel[step.period]}</span>
                  {onTaskSchedules&&(
                    <div className="goal-step-alert-row">
                      <TaskAlertInlineControl
                        title={step.title}
                        schedule={existingSchedule}
                        defaultDate={stepDefaultDate}
                        defaultTime={existingSchedule?.confirmedTime??existingSchedule?.initialTime??'09:00'}
                        showDate={step.period!=='custom'}
                        showTime={true}
                        minDate={goal.createdAt}
                        maxDate={goal.targetDate}
                        onSave={payload=>{
                          const alertDate=step.period==='custom'&&step.customDate?step.customDate:(payload.date||today);
                          upsertStepAlert(goal.id,step.id,step.title,alertDate,payload.time,true,payload.remindBeforeMinutes,payload.alarmMode,payload.soundId);
                          notify?.(isEn?`Reminder saved for ${formatAlertClock(payload.time,true)}`:`تم حفظ التنبيه الساعة ${formatAlertClock(payload.time,false)}`);
                        }}
                        onDisable={()=>{
                          const d=existingSchedule?.confirmedDate??existingSchedule?.initialDate??stepDefaultDate;
                          const t=existingSchedule?.confirmedTime??existingSchedule?.initialTime??'09:00';
                          upsertStepAlert(goal.id,step.id,step.title,d,t,false,undefined,false,existingSchedule?.soundId);
                          notify?.(isEn?'Step reminder turned off':'تم إيقاف تنبيه الخطوة');
                        }}
                      />
                    </div>
                  )}
                </div>
                {Object.values(step.done).some(Boolean)&&<details className="goal-step-history"><summary>{isEn?`Completion History (${Object.values(step.done).filter(Boolean).length})`:`سجل الإنجاز (${Object.values(step.done).filter(Boolean).length.toLocaleString(numLoc)})`}</summary><ul>{Object.entries(step.done).filter(([,done])=>done).sort(([a],[b])=>b.localeCompare(a)).map(([k])=><li key={k}>{formatGoalPeriodKey(step.period,k,isEn)}</li>)}</ul></details>}
                {editingStep===step.id&&<form className="goal-step-edit" onSubmit={e=>{e.preventDefault();if(!stepTitle.trim())return;if(stepPeriod==='custom'&&(!stepDate||!isGoalDateInRange(goal,stepDate))){setGoalError(!goal.createdAt||stepDate>=goal.createdAt?(isEn?'Step date must be within the goal timeframe.':'يجب أن يكون موعد تنفيذ الخطوة ضمن المدة المحددة للهدف.'):(isEn?'Step date cannot be before the goal start date.':'لا يمكن تحديد موعد قبل تاريخ بدء الهدف'));return}setGoalError('');const nextTitle=stepTitle.trim();const prevPeriod=step.period;update(goal.id,item=>({...item,steps:goalSteps(item).map(s=>s.id===step.id?{...changeGoalStepPeriod(s,stepPeriod,stepPeriod==='custom'?stepDate:undefined,new Date()),title:nextTitle}:s)}));syncStepAlertMeta(goal.id,step.id,nextTitle,stepPeriod,stepPeriod==='custom'?stepDate:undefined,prevPeriod);setEditingStep(null)}}><input aria-label={isEn?'Step name':'اسم الخطوة'} required value={stepTitle} onChange={e=>setStepTitle(e.target.value)}/><select aria-label={isEn?'Step frequency':'تكرار الخطوة'} value={stepPeriod} onChange={e=>setStepPeriod(e.target.value as GoalPeriod)}><option value="daily">{isEn?'Daily':'يومي'}</option><option value="weekly">{isEn?'Weekly':'أسبوعي'}</option><option value="monthly">{isEn?'Monthly':'شهري'}</option><option value="yearly">{isEn?'Yearly':'سنوي'}</option><option value="custom">{isEn?'Custom Date':'تاريخ مخصص'}</option></select>{stepPeriod==='custom'&&<label>{isEn?'Choose Date':'اختر التاريخ'}<input required type="date" aria-label={isEn?'Due date':'موعد التنفيذ'} min={goal.createdAt} max={goal.targetDate} value={stepDate} onChange={e=>setStepDate(e.target.value)}/></label>}<div className="goal-step-edit-actions"><button className="soft-btn">{isEn?'Save':'حفظ'}</button><button type="button" className="soft-btn" onClick={()=>{setEditingStep(null);setGoalError('')}}>{isEn?'Cancel':'إلغاء'}</button></div></form>}
              </div>;
            })}
            {(()=>{
              const curPeriod=periods[goal.id]??'daily';
              const curAlertDraft=stepAlertDrafts[goal.id]??createDefaultAlertDraft('09:00',false);
              const freqChips:Array<{value:GoalPeriod;label:string}>=[{value:'daily',label:isEn?'Daily':'يومي'},{value:'weekly',label:isEn?'Weekly':'أسبوعي'},{value:'monthly',label:isEn?'Monthly':'شهري'},{value:'custom',label:isEn?'Custom Date':'تاريخ مخصص'}];
              return <form className="goal-add-step task-composer-card" data-source-kind="goal" onSubmit={e=>{
                e.preventDefault();
                const text=drafts[goal.id]?.trim();
                const period=periods[goal.id]??'daily';
                const customDate=addDates[goal.id]??'';
                if(!text||(period==='custom'&&!customDate))return;
                if(period==='custom'&&!isGoalDateInRange(goal,customDate)){setGoalError(!goal.createdAt||customDate>=goal.createdAt?(isEn?'Step date must be within the goal timeframe.':'يجب أن يكون موعد تنفيذ الخطوة ضمن المدة المحددة للهدف.'):(isEn?'Step date cannot be before the goal start date.':'لا يمكن تحديد موعد قبل تاريخ بدء الهدف'));return}
                setGoalError('');
                const stepId=crypto.randomUUID();
                update(goal.id,item=>({...item,steps:[...goalSteps(item),{id:stepId,title:text,period,done:{},...(period==='custom'?{customDate}:{})}]}));
                if(curAlertDraft.enabled&&onTaskSchedules){
                  const alertDate=period==='custom'?customDate:today;
                  const alertTime=curAlertDraft.time||'09:00';
                  upsertStepAlert(goal.id,stepId,text,alertDate,alertTime,true,curAlertDraft.remindBeforeMinutes,curAlertDraft.alarmMode,curAlertDraft.soundId);
                  notify?.(isEn?`Reminder scheduled at ${formatAlertClock(alertTime,true)}`:`تم جدولة التنبيه الساعة ${formatAlertClock(alertTime,false)}`);
                }
                setDrafts({...drafts,[goal.id]:''});
                setAddDates({...addDates,[goal.id]:''});
                setStepAlertDrafts({...stepAlertDrafts,[goal.id]:createDefaultAlertDraft('09:00',false)});
                setHintGoal(goal.id);
              }}>
                <div className="task-composer-head"><div className="task-composer-identity"><span className="task-composer-icon" aria-hidden="true"><Target size={16}/></span><strong className="task-composer-title">{isEn?'Add Action Step':'إضافة خطوة عملية'}</strong></div><span className="task-composer-badge">{isEn?'Goal':'المؤمن القوي'}</span></div>
                <label className="task-composer-field"><span>{isEn?'Step':'الخطوة'}</span><input className="task-composer-title-input" aria-label={isEn?`New step for ${goal.title}`:`خطوة جديدة لهدف ${goal.title}`} placeholder={isEn?'Actionable step for this goal':'خطوة عملية لهذا الهدف'} value={drafts[goal.id]??''} onChange={e=>setDrafts({...drafts,[goal.id]:e.target.value})}/></label>
                <div className="task-composer-chips" role="group" aria-label={isEn?'Quick frequency':'التكرار السريع'}><span className="task-composer-chips-label">{isEn?'Pace:':'التكرار:'}</span>{freqChips.map(ch=><button key={ch.value} type="button" className={`task-composer-chip${curPeriod===ch.value?' is-selected':''}`} onClick={()=>setPeriods({...periods,[goal.id]:ch.value})}>{ch.label}</button>)}</div>
                <div className="task-composer-row"><label className="task-composer-field"><span>{isEn?'Frequency':'الوتيرة'}</span><select aria-label={isEn?`Frequency for ${goal.title}`:`تكرار خطوة هدف ${goal.title}`} value={curPeriod} onChange={e=>setPeriods({...periods,[goal.id]:e.target.value as GoalPeriod})}><option value="daily">{isEn?'Daily':'يومي'}</option><option value="weekly">{isEn?'Weekly':'أسبوعي'}</option><option value="monthly">{isEn?'Monthly':'شهري'}</option><option value="yearly">{isEn?'Yearly':'سنوي'}</option><option value="custom">{isEn?'Custom Date':'تاريخ مخصص'}</option></select></label>{curPeriod==='custom'&&<label className="task-composer-field goal-custom-date"><span>{isEn?'Choose Date':'اختر التاريخ'}</span><input required type="date" aria-label={isEn?'Due date':'موعد التنفيذ'} min={goal.createdAt} max={goal.targetDate} value={addDates[goal.id]??''} onChange={e=>setAddDates({...addDates,[goal.id]:e.target.value})}/></label>}</div>
                {onTaskSchedules&&(
                  <TaskAlertComposerField
                    draft={curAlertDraft}
                    onChange={next=>setStepAlertDrafts({...stepAlertDrafts,[goal.id]:next})}
                    showTime={true}
                    labelPrefix={isEn?'goal step alert':'تنبيه خطوة الهدف'}
                  />
                )}
                <div className="task-composer-actions"><button type="submit" className="task-composer-submit"><Plus size={16} aria-hidden="true"/> {isEn?'Add Step':'إضافة خطوة'}</button></div>
              </form>;
            })()}
            {hintGoal===goal.id&&<p className="muted small goal-next-hint" role="status">{isEn?'Step added. Follow it from “Agenda”.':'أُضيفت الخطوة. تابعها من «الأجندة».'} <button type="button" className="icon-btn" aria-label={isEn?'Close':'إغلاق'} onClick={()=>setHintGoal(null)}>✕</button></p>}
          </div>
        </div>}
      </section>;
    })}</div>
    </div>
    {goals.length>0&&<aside className="strong-goals-aside" aria-label={isEn?'Goal steps by period':'خطوات الأهداف حسب الفترة'}><GoalPeriodCards goals={goals} onGoals={onGoals}/></aside>}
    </div>
    {goals.length>0&&<GoalHistory goals={goals}/>}
  </div>;
}
