// آثار الحالة (PR-21): مدرّب الأوراد والمقرر، خطة الحفظ ← المهام، سجل الإنجاز،
// مزامنة تعلّم القرآن، والمهام اليومية المشتقة. خرجت من App.tsx كما هي حرفيًا.
import {useEffect, useState} from 'react';
import type {Dispatch, SetStateAction} from 'react';
import type {User} from '@supabase/supabase-js';
import {today, type State, type Task, type View} from '../app-state';
import type {Goal} from '../goal-plan';
import {authClient} from '../auth';
import {recordCourseCompletions} from '../coach/course';
import {recordHabitCompletions} from '../coach/habit';
import {analyzePatterns, analyzeRecovery} from '../coach/smart';
import {migrateSuggestionsDefault} from '../coach/types';
import {ACHIEVEMENT_LOG_EVENT, appendEntry, emitAchievement, makeEntry, type AchievementEntry} from '../achievement/log';
import {BILQURAN_PLAN_CHANGED_EVENT, buildBilQuranDailySteps, completeBilQuranStep, findBilQuranPlan, formatStepSummary, loadActiveBilQuranPlan} from '../quran-mastery/bilquran-plans';
import {clearPlanTasks, planTaskLaunch, reconcilePlanTasks} from '../quran-mastery/plan-tasks';
import {loadMasteryState} from '../quran-mastery/storage';
import {revisionQueue} from '../quran-mastery/planning';
import {loadQuran} from '../quran/content';
import {localDay} from '../quran-mastery/planning';
import {logRoutineCompletion, mergeQuranState, syncRoutineTasks} from '../quran/learning';
import {fetchQuranLearningState, saveQuranLearningState} from '../quran/sync';
import type {QuranSection} from '../features/quran/QuranSunnahView.tsx';

export function useAppEffects({user, state, setState, update, goals, cloudReady, currentDate, retrySync, navigate, setQuranSection, notify}: {
  user: User | null;
  state: State;
  setState: Dispatch<SetStateAction<State>>;
  update: (fn: (s: State) => State) => void;
  goals: Goal[];
  cloudReady: boolean;
  currentDate: string;
  retrySync: () => void;
  navigate: (v: View) => void;
  setQuranSection: (section?: QuranSection) => void;
  notify: (message: string) => void;
}) {
  const retrySyncTick = retrySync; // اسم محلي كي تبقى قائمة الاعتماديات كما هي
  // مدرّب المقرر والأوراد يحتفظ بسجل فترات منجزة + تتبع التعافي الهادئ لثلاثة أيام عند التفعيل العام.
  useEffect(()=>{setState(s=>{const wirds=recordHabitCompletions(s.wirds,new Date(),s.coachSettings);return wirds===s.wirds?s:{...s,wirds}})},[state.wirds,state.coachSettings]);
  useEffect(()=>{setState(s=>{const next=recordCourseCompletions(s.courseCoach,s.tasks,new Date(),s.coachSettings);return next===s.courseCoach?s:{...s,courseCoach:next}})},[state.tasks,state.courseCoach?.enabled,state.coachSettings]);
  // اقتراحات التطبيق الذكية مفعّلة افتراضيًا لمن لم يختر بنفسه؛ من أوقفها صراحةً تبقى متوقفة.
  useEffect(()=>{setState(s=>{const next=migrateSuggestionsDefault(s.coachSettings,today());return next===s.coachSettings?s:{...s,coachSettings:next}})},[state.coachSettings]);
  useEffect(()=>{
    if(!state.coachSettings?.globalEnabled)return;
    const now=new Date();
    const todayKey=today();
    const rec=state.coachSettings.recovery;
    if(rec?.startedAt&&!rec.completed){
      const elapsed=Math.round((new Date(`${todayKey}T12:00:00Z`).getTime()-new Date(`${rec.startedAt}T12:00:00Z`).getTime())/86400000)+1;
      if(elapsed>3){
        setState(s=>s.coachSettings?.recovery?{...s,coachSettings:{...s.coachSettings,recovery:{...s.coachSettings.recovery,completed:true}}}:s);
      }
      return;
    }
    const patterns=analyzePatterns({goals,wirds:state.wirds,courseCoach:state.courseCoach,dayRecords:state.dayRecords,achievementLog:state.achievementLog,coachSettings:state.coachSettings,now});
    const status=analyzeRecovery({goals,wirds:state.wirds,courseCoach:state.courseCoach,dayRecords:state.dayRecords,achievementLog:state.achievementLog,coachSettings:state.coachSettings,normalCapacity:patterns.estimatedCapacity,now});
    if(status.active&&(!rec?.startedAt||rec.completed)){
      setState(s=>s.coachSettings?{...s,coachSettings:{...s.coachSettings,recovery:{startedAt:todayKey}}}:s);
    }
  },[state.coachSettings?.globalEnabled,state.coachSettings?.recovery?.startedAt,state.coachSettings?.recovery?.completed,goals,state.wirds,state.dayRecords,state.achievementLog,state.courseCoach]);
  // خطة الحفظ الثابتة ← المهام: مقرر اليوم (يومي)، مراجعة الربط (أسبوعي)، مراجعة الشهر (شهري). معرّفات حتمية، وبلا تنبيهات جديدة.
  useEffect(()=>{
    if(!cloudReady)return;
    let on=true;
    const sync=async()=>{
      try{
        const plan=loadActiveBilQuranPlan();
        const spec=plan?findBilQuranPlan(plan.planId):undefined;
        if(!plan||!spec){setState(s=>{const tasks=clearPlanTasks(s.tasks);return tasks===s.tasks?s:{...s,tasks}});return}
        const asset=await loadQuran();
        if(!on)return;
        const steps=buildBilQuranDailySteps(asset,spec,plan.direction);
        let dueReviews=0;try{dueReviews=revisionQueue(loadMasteryState()).length}catch{/* ignore */}
        setState(s=>{const tasks=reconcilePlanTasks({tasks:s.tasks,plan,spec,steps,summarize:step=>formatStepSummary(asset,step),dueReviews});return tasks===s.tasks?s:{...s,tasks}});
      }catch{/* ignore */}
    };
    void sync();
    const onVisible=()=>{if(document.visibilityState==='visible')void sync()};
    window.addEventListener(BILQURAN_PLAN_CHANGED_EVENT,sync);
    window.addEventListener('rabbani-mastery-changed',sync);
    document.addEventListener('visibilitychange',onVisible);
    return()=>{on=false;window.removeEventListener(BILQURAN_PLAN_CHANGED_EVENT,sync);window.removeEventListener('rabbani-mastery-changed',sync);document.removeEventListener('visibilitychange',onVisible)};
  },[cloudReady]);
  const completePlanDayTask=async(task:Task):Promise<'advanced'|'stale'|'failed'>=>{
    try{
      const plan=loadActiveBilQuranPlan();const spec=plan?findBilQuranPlan(plan.planId):undefined;
      const step=task.plan?.step;
      if(!plan||!spec||step===undefined||step!==plan.currentIndex)return 'stale';
      const asset=await loadQuran();
      const total=buildBilQuranDailySteps(asset,spec,plan.direction).length;
      completeBilQuranStep(plan,step,total);
      emitAchievement(makeEntry('bilquran_step',`${plan.planId}#${step}`,localDay(new Date(),Intl.DateTimeFormat().resolvedOptions().timeZone||'Africa/Cairo'),String(step+1)));
      return 'advanced';
    }catch{return 'failed'}
  };
  const openPlanTask=async(task:Task)=>{
    try{
      const plan=loadActiveBilQuranPlan();const spec=plan?findBilQuranPlan(plan.planId):undefined;
      if(!plan||!spec)return;
      const asset=await loadQuran();
      const launch=planTaskLaunch(task,plan,spec,buildBilQuranDailySteps(asset,spec,plan.direction));
      if(!launch)return;
      localStorage.setItem('rabbani-hifz-pending-range-v1',JSON.stringify(launch));
      setQuranSection('hifz');navigate('quran');setQuranSection('hifz');
    }catch{notify('تعذر فتح مهمة الخطة. افتح مصحف الحفظ من القرآن.')}
  };
  // سجل الإنجاز المؤرّخ: الأحداث تأتي من الشاشات العميقة (مصحف الحفظ، الأذكار) وتُدمج هنا بالمعرّف دون تكرار.
  useEffect(()=>{
    const onEntry=(event:Event)=>{const entry=(event as CustomEvent<AchievementEntry>).detail;if(!entry||!entry.id||!entry.date)return;setState(cur=>{const next=appendEntry(cur.achievementLog,entry);return next===cur.achievementLog?cur:{...cur,achievementLog:next}})};
    window.addEventListener(ACHIEVEMENT_LOG_EVENT,onEntry);
    return()=>window.removeEventListener(ACHIEVEMENT_LOG_EVENT,onEntry);
  },[]);
  // Quran learning sync: merge server rows on load, then save debounced. Local
  // storage remains the offline source of truth; failures never delete data.
  const [quranSynced,setQuranSynced]=useState(!user);
  useEffect(()=>{
    if(!user||!authClient)return;
    let active=true;
    fetchQuranLearningState().then(remote=>{if(active&&remote)setState(current=>({...current,quran:mergeQuranState(current.quran,remote)}))}).catch(()=>{}).finally(()=>{if(active)setQuranSynced(true)});
    return()=>{active=false};
  },[user?.id,retrySyncTick]);
  useEffect(()=>{
    if(!user||!cloudReady||!quranSynced)return;
    const timer=window.setTimeout(()=>{saveQuranLearningState(state.quran).catch(()=>{})},1500);
    return()=>window.clearTimeout(timer);
  },[state.quran,user?.id,cloudReady,quranSynced]);
  // Keep the daily routine inside the existing task list without a second engine.
  useEffect(()=>{
    const date=currentDate;
    setState(current=>{
      const next=syncRoutineTasks(current.tasks,current.quran.routine,date,current.quran.plans);
      return JSON.stringify(next.map(task=>[task.id,task.title,task.sourceLabel,task.period]))===JSON.stringify(current.tasks.map(task=>[task.id,task.title,task.sourceLabel,task.period]))?current:{...current,tasks:next};
    });
  },[state.quran.routine,state.quran.plans,currentDate]);
  const completeQuranTask=(taskId:string)=>{
    update(current=>{
      const activity=current.quran.routine.find(item=>`quran:${item.id}`===taskId);
      return activity?{...current,quran:logRoutineCompletion(current.quran,activity,today())}:current;
    });
  };
  return {completePlanDayTask, openPlanTask, completeQuranTask};
}
