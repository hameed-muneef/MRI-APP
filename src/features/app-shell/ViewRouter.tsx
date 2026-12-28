// موزّع الشاشات (PR-21): كل شاشة في مكان واحد، ويستقبل من App.tsx كائن سياق واحد
// بدل عشرات الـprops المارّة. لا منطق هنا، فقط اختيار الشاشة وتمرير السياق.
import {lazy} from 'react';
import type {Dispatch, SetStateAction} from 'react';
import type {User} from '@supabase/supabase-js';
import HomeView from '../home/HomeView.tsx';
import {canCreateGoal, mergeGoalEdits, visibleGoals} from '../../subscription/gates';
import type {useEntitlement} from '../../subscription/useEntitlement';
import {appendEntry, entryId, makeEntry, removeEntry, type AchievementEntry} from '../../achievement/log';
import {isTaskDone} from '../../task-periods';
import {replacePeriodTasks, updateDayRecords} from '../../weekly-planning';
import {slotClockTime} from '../../day-timing';
import {setTrackedStatus} from '../../day-tracking';
import {today, type State, type Task, type View} from '../../app-state';
import {setPlanForDate, withPlanForDate} from '../../day-plan-store';
import type {Profile} from '../../user-profile';
import {uid} from '../../id';
import type {Goal} from '../../goal-plan';
import type {QuranSection} from '../quran/QuranSunnahView.tsx';
import {LOCAL_ONLY} from '../../config';
import {requestNotificationSection} from '../../views/notifications/open-section';
import {changeWirdCount, normalizeWirds} from '../../wird-periods';
import {PENDING_RANGE_KEY} from '../../views/quran/pending-range-key';
import {openQuranAt} from '../../views/quran/open-surah';
import {requestOpenAzkarCategory} from '../../azkar/azkar-store';
import {currentLocale} from '../../i18n/locale';

const AchievementView=lazy(()=>import('../achievement/AchievementView.tsx'));
const DayPlanner=lazy(()=>import('../../DayPlanner'));
const StrongGoals=lazy(()=>import('../../StrongGoals'));
const WeeklyPlanner=lazy(()=>import('../planners/WeeklyPlanner.tsx'));
const MonthlyPlanner=lazy(()=>import('../planners/MonthlyPlanner.tsx'));
const ReflectionView=lazy(()=>import('../reflection/ReflectionView.tsx'));
const WirdsView=lazy(()=>import('../wirds/WirdsView.tsx'));
const SettingsView=lazy(()=>import('../settings/SettingsView.tsx'));
const LicensesView=lazy(()=>import('../settings/LicensesView.tsx'));
const TodayTasksView=lazy(()=>import('../tasks/TodayTasksView.tsx'));
const SmartCoachView=lazy(()=>import('../coach/SmartCoachView.tsx'));
const ProfileView=lazy(()=>import('../account/ProfileView.tsx'));
const QuranSunnahView=lazy(()=>import('../quran/QuranSunnahView.tsx'));
const HaramainLive=lazy(()=>import('../haramain/HaramainLive.tsx'));
const QiblaScreen=lazy(()=>import('../../features/qibla/QiblaScreen'));
const MosquesScreen=lazy(()=>import('../../features/mosques/MosquesScreen'));
const PaymentCheckout=lazy(()=>import('../account/PaymentCheckout.tsx'));
const PaymentHistory=lazy(()=>import('../account/PaymentHistory.tsx'));

const newReflection=(text:string)=>({id:uid(),date:today(),text});

export function syncTaskAchievementLog(prevTasks:Task[],nextTasks:Task[],log:State['achievementLog']):State['achievementLog']{
  const now=new Date();
  const date=today();
  const prevById=new Map(prevTasks.map(t=>[t.id,isTaskDone(t,now)]));
  let nextLog=log;
  for(const task of nextTasks){
    const wasDone=prevById.get(task.id)??false;
    const nowDone=isTaskDone(task,now);
    if(!wasDone&&nowDone){
      nextLog=appendEntry(nextLog,makeEntry('task_complete',task.id,date,task.title,now));
    }else if(wasDone&&!nowDone){
      // التراجع قد يحصل بعد يوم من التأشير: نحذف أحدث سطر لنفس المهمة بغض النظر عن تاريخه.
      const latest=(nextLog??[]).filter(e=>e.kind==='task_complete'&&e.refId===task.id).reduce<AchievementEntry|undefined>((a,e)=>!a||e.date>a.date||(e.date===a.date&&e.at>a.at)?e:a,undefined);
      nextLog=removeEntry(nextLog,latest?latest.id:entryId('task_complete',task.id,date));
    }
  }
  return nextLog;
}

export type ScreenContext={
  view:View;
  state:State;
  setState:Dispatch<SetStateAction<State>>;
  update:(fn:(s:State)=>State)=>void;
  navigate:(v:View)=>void;
  navigateBack:()=>void;
  notify:(message:string)=>void;
  admin:boolean;
  user:User|null;
  profile:Profile|null;
  mergedTaskPrayers:Record<string,string>;
  goals:Goal[];
  hiddenGoals:number;
  currentDate:string;
  entitlement:ReturnType<typeof useEntitlement>;
  quranSection:QuranSection|undefined;
  setQuranSection:(section?:QuranSection)=>void;
  quranHubToken:number;
  completePlanDayTask:(task:Task)=>Promise<'advanced'|'stale'|'failed'>;
  openPlanTask:(task:Task)=>Promise<void>;
  completeQuranTask:(taskId:string)=>void;
  paymentFeature:string|null;
};

export function ViewRouter({ctx}:{ctx:ScreenContext}){
  const {view,state,setState,update,navigate,navigateBack,notify,admin,user,profile,mergedTaskPrayers,goals,currentDate,entitlement,quranSection,setQuranSection,quranHubToken,completePlanDayTask,openPlanTask,completeQuranTask,paymentFeature}=ctx;
  const visible={goals,hidden:ctx.hiddenGoals};
  const applyTasks=(tasks:Task[])=>update(s=>({...s,tasks,achievementLog:syncTaskAchievementLog(s.tasks,tasks,s.achievementLog)}));
  const completeHomeDayPlanStep=(slot:string,itemId:string,title:string,dateKey:string)=>{
    update(s=>{
      // الإتمام يُكتب في خطة اليوم الذي أُشّر فيه فقط.
      const dayPlans=withPlanForDate(s.dayPlans,dateKey,plan=>plan?{...plan,completed:{...(plan.completed??{}),[itemId]:dateKey}}:plan);
      const trackId=`${slot}:${itemId}`;
      const dayRecords=s.dayRecords?.[dateKey]?setTrackedStatus(s.dayRecords,dateKey,trackId,'done'):s.dayRecords;
      const achievementLog=appendEntry(s.achievementLog,makeEntry('day_item_complete',trackId,dateKey,title));
      return {...s,dayPlans,dayRecords,achievementLog};
    });
    notify(currentLocale()==='en'?"Today's step completed":'تم إتمام خطوة اليوم');
  };
  const uncompleteDayPlanStep=(slot:string,itemId:string,dateKey:string)=>{
    update(s=>{
      const dayPlans=withPlanForDate(s.dayPlans,dateKey,plan=>{
        if(!plan?.completed||!(itemId in plan.completed))return plan;
        const nextCompleted={...plan.completed};
        delete nextCompleted[itemId];
        return {...plan,completed:nextCompleted};
      });
      const trackId=`${slot}:${itemId}`;
      const dayRecords=s.dayRecords?.[dateKey]?setTrackedStatus(s.dayRecords,dateKey,trackId,'pending'):s.dayRecords;
      const achievementLog=removeEntry(s.achievementLog,entryId('day_item_complete',trackId,dateKey));
      return {...s,dayPlans,dayRecords,achievementLog};
    });
  };
  const updateDayPlanActivityTime=(slot:string,itemId:string,time:string)=>{
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return;
    const [h,m]=time.split(':').map(Number);
    update(s=>{
      // تعديل وقت عمل من الأجندة اليومية يخصّ خطة اليوم الحالي وحده.
      const dateKey=today();
      const plan=s.dayPlans?.[dateKey];
      if(!plan?.activities?.[slot])return s;
      const items=plan.activities[slot];
      if(!items.some(a=>a.id===itemId))return s;
      const nextItems=items.map(a=>a.id===itemId?{...a,timing:{anchor:'منتصف الليل',offset:h*60+m},scheduleStatus:'confirmed' as const}:a);
      return {...s,dayPlans:setPlanForDate(s.dayPlans,dateKey,{...plan,activities:{...plan.activities,[slot]:nextItems}})};
    });
  };
  const completeWird=(id:string)=>{
    update(s=>{
      const before=normalizeWirds(s.wirds).find(w=>w.id===id);
      if(!before)return s;
      const delta=Math.max(1,before.target-before.count);
      const wirds=changeWirdCount(s.wirds,id,delta);
      const after=wirds.find(w=>w.id===id);
      const completed=!!after&&after.target>0&&before.count<before.target&&after.count>=after.target;
      return {...s,wirds,achievementLog:completed?appendEntry(s.achievementLog,makeEntry('wird_complete',id,today(),after.title)):s.achievementLog};
    });
  };
  return (<>
      {view==='home'&&<HomeView navigate={navigate} admin={admin} prayers={mergedTaskPrayers} prayerLocation={state.prayerLocation} onPrayerLocation={prayerLocation=>update(s=>({...s,prayerLocation}))} currentDate={currentDate} tasks={state.tasks} onTasks={applyTasks} onCompleteDayPlanStep={completeHomeDayPlanStep} onCompleteWird={completeWird} taskSchedules={state.taskSchedules??{}} onTaskSchedules={taskSchedules=>update(s=>({...s,taskSchedules}))} dayPlan={state.dayPlans?.[currentDate]} dayRecords={state.dayRecords} goals={goals} wirds={state.wirds} reflections={state.reflections} courseCoach={state.courseCoach} coachSettings={state.coachSettings} onCoachSettings={coachSettings=>update(s=>({...s,coachSettings}))} achievementLog={state.achievementLog} quranPassages={state.quran?.passages??[]} notify={notify} onOpenQuran={surah=>openQuranAt(surah,{setSection:setQuranSection,navigate})} onOpenAzkar={categoryId=>{requestOpenAzkarCategory(categoryId);setQuranSection('azkar');navigate('quran')}} onUpdateGoal={nextGoal=>update(s=>({...s,goals:s.goals.map(g=>g.id===nextGoal.id?nextGoal:g)}))} onUpdateWird={nextWird=>update(s=>({...s,wirds:normalizeWirds(s.wirds.map(w=>w.id===nextWird.id?nextWird:w))}))}/>}
      {view==='tasks'&&<TodayTasksView onCompletePlanDay={completePlanDayTask} onCompleteDayPlanStep={completeHomeDayPlanStep} onUncompleteDayPlanStep={uncompleteDayPlanStep} onUpdateDayPlanActivityTime={updateDayPlanActivityTime} onOpenPlanTask={t=>{void openPlanTask(t)}} onOpenHifzTask={h=>{try{localStorage.setItem(PENDING_RANGE_KEY,JSON.stringify({surah:h.surah,ayahStart:h.from,ayahEnd:h.to,mode:'review',autoStart:true,...(h.tail&&h.tail.length?{group:[{surah:h.surah,ayahStart:h.from,ayahEnd:h.to},...h.tail.map(t=>({surah:t.surah,ayahStart:t.from,ayahEnd:t.to}))]}:{})}))}catch{/* ignore */}setQuranSection('hifz');navigate('quran');setQuranSection('hifz')}} tasks={state.tasks} goals={goals} wirds={state.wirds} reflections={state.reflections} courseCoach={state.courseCoach} coachSettings={state.coachSettings} prayers={mergedTaskPrayers} dayPlan={state.dayPlans?.[currentDate]} dayRecords={state.dayRecords} achievementLog={state.achievementLog} quranPassages={state.quran?.passages??[]} onCourseCoach={courseCoach=>update(s=>({...s,courseCoach}))} onCoachSettings={coachSettings=>update(s=>({...s,coachSettings}))} onCompleteWird={completeWird} onUpdateWird={nextWird=>update(s=>({...s,wirds:normalizeWirds(s.wirds.map(w=>w.id===nextWird.id?nextWird:w))}))} onOpenQuran={surah=>openQuranAt(surah,{setSection:setQuranSection,navigate})} onOpenWirds={()=>navigate('wird')} onOpenDayPlanner={()=>navigate('day')} onOpenReflection={()=>navigate('reflect')} onOpenGoals={()=>navigate('goals')} taskSchedules={state.taskSchedules??{}} onTaskSchedules={taskSchedules=>update(s=>({...s,taskSchedules}))} onTasks={applyTasks} onGoals={next=>update(s=>({...s,goals:mergeGoalEdits(s.goals,visibleGoals(s.goals,entitlement.premium,entitlement.enforced),next)}))} onQuranTaskComplete={completeQuranTask} onBack={()=>navigate('day')} notify={notify} onOpenNotificationSettings={()=>{requestNotificationSection('tasks');navigate('settings')}}/>}
      {view==='day'&&<DayPlanner scheduledTasks={state.tasks.filter(task=>task.period==='weekly'||task.period==='monthly')} confirmedTasks={Object.entries(state.taskSchedules??{}).flatMap(([id,schedule])=>{if(id.startsWith('dayplan:'))return [];const date=schedule.confirmedDate??schedule.initialDate;const time=schedule.confirmedTime??schedule.initialTime??slotClockTime(schedule.confirmedSlot??schedule.initialSlot,{...((profile?.prayer_settings?.times as Record<string,string>|undefined)??{}),...state.prayers});if(!date||!time)return [];return [{id,title:schedule.title,date,time,confirmed:Boolean(schedule.confirmedDate)}]})} onWeek={()=>navigate('week')} onMonth={()=>navigate('month')} records={state.dayRecords} dailyTasks={state.tasks.filter(task=>task.period==='daily')} onRecords={dayRecords=>update(s=>updateDayRecords(s,dayRecords))} plans={state.dayPlans} prayers={{...((profile?.prayer_settings?.times as Record<string,string>|undefined)??{}),...state.prayers}} onPlan={(date,plan)=>update(s=>({...s,dayPlans:setPlanForDate(s.dayPlans,date,plan)}))} onPrayer={(name,time)=>update(s=>({...s,prayers:{...s.prayers,[name]:time}}))} prayerLocation={state.prayerLocation} onPrayerLocation={prayerLocation=>update(s=>({...s,prayerLocation}))} onReflect={()=>navigate('reflect')} taskSchedules={state.taskSchedules??{}} onTaskSchedules={taskSchedules=>update(s=>({...s,taskSchedules}))} notify={notify}/>}
      {view==='week'&&<WeeklyPlanner tasks={state.tasks.filter(t=>t.period==='weekly')} onTasks={tasks=>update(s=>{const next=replacePeriodTasks(s,'weekly',tasks);return {...next,achievementLog:syncTaskAchievementLog(s.tasks,next.tasks,next.achievementLog)}})} taskSchedules={state.taskSchedules??{}} onTaskSchedules={taskSchedules=>update(s=>({...s,taskSchedules}))} notify={notify}/>}
      {view==='month'&&<MonthlyPlanner tasks={state.tasks.filter(t=>t.period==='monthly')} onTasks={tasks=>update(s=>{const next=replacePeriodTasks(s,'monthly',tasks);return {...next,achievementLog:syncTaskAchievementLog(s.tasks,next.tasks,next.achievementLog)}})} taskSchedules={state.taskSchedules??{}} onTaskSchedules={taskSchedules=>update(s=>({...s,taskSchedules}))} notify={notify}/>}
      {view==='goals'&&<StrongGoals goals={goals} hiddenCount={visible.hidden} canCreate={canCreateGoal(state.goals.length,entitlement.premium,entitlement.enforced)} coachSettings={state.coachSettings} onGoals={next=>update(s=>({...s,goals:mergeGoalEdits(s.goals,visibleGoals(s.goals,entitlement.premium,entitlement.enforced),next)}))} taskSchedules={state.taskSchedules??{}} onTaskSchedules={taskSchedules=>update(s=>({...s,taskSchedules}))} notify={notify}/>}
      {view==='coach'&&<SmartCoachView tasks={state.tasks} goals={goals} wirds={state.wirds} reflections={state.reflections} courseCoach={state.courseCoach} coachSettings={state.coachSettings} prayers={mergedTaskPrayers} dayPlan={state.dayPlans?.[currentDate]} dayRecords={state.dayRecords} taskSchedules={state.taskSchedules??{}} achievementLog={state.achievementLog} quranPassages={state.quran?.passages??[]} onTasks={applyTasks} onGoals={next=>update(s=>({...s,goals:mergeGoalEdits(s.goals,visibleGoals(s.goals,entitlement.premium,entitlement.enforced),next)}))} onTaskSchedules={taskSchedules=>update(s=>({...s,taskSchedules}))} onCoachSettings={coachSettings=>update(s=>({...s,coachSettings}))} onCompleteWird={completeWird} onUpdateWird={nextWird=>update(s=>({...s,wirds:normalizeWirds(s.wirds.map(w=>w.id===nextWird.id?nextWird:w))}))} onOpenView={navigate} onOpenQuran={surah=>openQuranAt(surah,{setSection:setQuranSection,navigate})} onOpenHifzTask={h=>{try{localStorage.setItem(PENDING_RANGE_KEY,JSON.stringify({surah:h.surah,ayahStart:h.from,ayahEnd:h.to,mode:'review',autoStart:true,...(h.tail&&h.tail.length?{group:[{surah:h.surah,ayahStart:h.from,ayahEnd:h.to},...h.tail.map(t=>({surah:t.surah,ayahStart:t.from,ayahEnd:t.to}))]}:{})}))}catch{/* ignore */}setQuranSection('hifz');navigate('quran');setQuranSection('hifz')}} notify={notify}/>}
      {view==='achievement'&&<AchievementView state={visible.hidden>0?{...state,goals}:state} onQuran={quran=>update(s=>({...s,quran}))} notify={notify} onOpenQuranSection={section=>{setQuranSection(section);navigate('quran')}} onOpenView={target=>navigate(target)}/>}
      {view==='quran'&&<QuranSunnahView state={state.quran} onState={quran=>update(s=>({...s,quran}))} tasks={state.tasks} onTasks={applyTasks} taskSchedules={state.taskSchedules??{}} onTaskSchedules={taskSchedules=>update(s=>({...s,taskSchedules}))} notify={notify} onOpenTasks={()=>navigate('tasks')} initialSection={quranSection} hubResetToken={quranHubToken} onBackToPrevious={navigateBack}/>}
      {view==='haramain'&&<HaramainLive/>}
  {view==='qibla'&&<QiblaScreen notify={notify}/>}
      {view==='mosques'&&<MosquesScreen notify={notify} onOpenLicenses={()=>navigate('licenses')}/>}
      {view==='reflect'&&<ReflectionView reflections={state.reflections} onAdd={text=>{const refl=newReflection(text);update(s=>({...s,reflections:[refl,...s.reflections],achievementLog:appendEntry(s.achievementLog,makeEntry('reflection_entry',refl.id,refl.date,text.trim().slice(0,60)))}));notify(currentLocale()==='en'?'Reflection saved':'حُفظت المراجعة')}} onEdit={(id,text)=>{const clean=text.trim();if(!clean)return;update(s=>({...s,reflections:s.reflections.map(x=>x.id===id?{...x,text:clean}:x)}));notify(currentLocale()==='en'?'Reflection updated':'حُدِّثت المراجعة')}} onDelete={id=>update(s=>{const removed=s.reflections.find(x=>x.id===id);return {...s,reflections:s.reflections.filter(x=>x.id!==id),achievementLog:removed?removeEntry(s.achievementLog,entryId('reflection_entry',removed.id,removed.date)):s.achievementLog}})} navigate={navigate}/>}

      {view==='wird'&&<WirdsView wirds={state.wirds} coachSettings={state.coachSettings} onCountChange={(id,delta)=>update(s=>{const before=normalizeWirds(s.wirds).find(w=>w.id===id);const wirds=changeWirdCount(s.wirds,id,delta);const after=wirds.find(w=>w.id===id);const completed=!!before&&!!after&&after.target>0&&before.count<before.target&&after.count>=after.target;const uncompleted=!!before&&!!after&&after.target>0&&before.count>=before.target&&after.count<after.target;return {...s,wirds,achievementLog:completed?appendEntry(s.achievementLog,makeEntry('wird_complete',id,today(),after.title)):uncompleted?removeEntry(s.achievementLog,entryId('wird_complete',id,today())):s.achievementLog}})} onWirds={wirds=>update(s=>({...s,wirds:normalizeWirds(wirds)}))} notify={notify} navigate={navigate} onAddTask={(task,schedule)=>update(s=>({...s,tasks:[...s.tasks,task],taskSchedules:schedule?{...(s.taskSchedules??{}),[task.id]:schedule}:s.taskSchedules}))}/>}
      {!LOCAL_ONLY&&view==='profile'&&<ProfileView user={user!} notify={notify} onProfileSaved={()=>{}}/>}
      {view==='settings'&&<SettingsView state={state} onReplace={setState} notify={notify} onOpenProfile={()=>navigate('profile')} onOpenLicenses={()=>navigate('licenses')}/>}
      {view==='licenses'&&<LicensesView/>}
      {!LOCAL_ONLY&&view==='payment'&&<PaymentCheckout user={user!} featureKey={paymentFeature} onBack={()=>navigate('home')}/>}
      {!LOCAL_ONLY&&view==='paymentHistory'&&<PaymentHistory user={user!} onBack={()=>navigate('home')} onNotify={notify}/>}
  </>);
}
