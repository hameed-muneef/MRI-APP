import {useEffect,useRef,useState} from 'react';
import {CalendarDays,CalendarRange,CalendarCheck,CalendarClock} from 'lucide-react';
import {formatGoalDateShort,formatGoalPeriodKey,goalPeriodKey,goalPeriods,goalStepCompletedOn,goalSteps,localGoalDate,setGoalStepDone,stepsForPeriod,type Goal,type GoalPeriod} from './goal-plan';
import {useLocale} from './i18n/locale';

type Props={goals:Goal[];onGoals:(goals:Goal[])=>void};
type PeriodConfig={short:string;title:string;empty:string;icon:typeof CalendarDays};
const configAr:Record<GoalPeriod,PeriodConfig>={
  daily:{short:'اليوم',title:'خطوات اليوم',empty:'لا توجد خطوات يومية بعد.',icon:CalendarDays},
  weekly:{short:'الأسبوع',title:'خطوات الأسبوع',empty:'لا توجد خطوات أسبوعية بعد.',icon:CalendarRange},
  monthly:{short:'الشهر',title:'خطوات الشهر',empty:'لا توجد خطوات شهرية بعد.',icon:CalendarCheck},
  yearly:{short:'السنة',title:'خطوات السنة',empty:'لا توجد خطوات سنوية بعد.',icon:CalendarClock},
  custom:{short:'مخصص',title:'خطوات بتاريخ مخصص',empty:'لا توجد خطوات بموعد مخصص بعد.',icon:CalendarDays},
};
const configEn:Record<GoalPeriod,PeriodConfig>={
  daily:{short:'Daily',title:'Today’s Steps',empty:'No daily steps yet.',icon:CalendarDays},
  weekly:{short:'Weekly',title:'Weekly Steps',empty:'No weekly steps yet.',icon:CalendarRange},
  monthly:{short:'Monthly',title:'Monthly Steps',empty:'No monthly steps yet.',icon:CalendarCheck},
  yearly:{short:'Yearly',title:'Yearly Steps',empty:'No yearly steps yet.',icon:CalendarClock},
  custom:{short:'Custom',title:'Custom-Date Steps',empty:'No custom-date steps yet.',icon:CalendarDays},
};

export default function GoalPeriodCards({goals,onGoals}:Props){
  const isEn=useLocale()==='en';
  const config=isEn?configEn:configAr;
  const numLoc=isEn?'en-US':'ar-EG-u-nu-latn';
  const todayKey=localGoalDate();
  const toggle=(goalId:string,stepId:string,checked:boolean)=>{
    onGoals(goals.map(goal=>goal.id===goalId?{...goal,steps:goalSteps(goal).map(step=>step.id===stepId?setGoalStepDone(step,checked,new Date()):step)}:goal));
  };
  const formatPeriodSub=(period:GoalPeriod,key:string)=>{
    if(period==='custom')return isEn?'Individual Dates':'مواعيد فردية';
    return formatGoalPeriodKey(period,key,isEn);
  };
  const groups=goalPeriods.map(period=>{
    const entries=stepsForPeriod(goals,period);
    const done=entries.filter(entry=>goalStepCompletedOn(entry.step,todayKey)).length;
    return {period,entries,done};
  });
  const total=groups.reduce((sum,group)=>sum+group.entries.length,0);
  const firstWithSteps=groups.find(group=>group.entries.length>0)?.period;
  const [activePeriod,setActivePeriod]=useState<GoalPeriod>(()=>firstWithSteps??'daily');
  const hadSteps=useRef(total>0);
  useEffect(()=>{
    if(total>0&&!hadSteps.current&&firstWithSteps)setActivePeriod(firstWithSteps);
    hadSteps.current=total>0;
  },[total,firstWithSteps]);
  const active=groups.find(group=>group.period===activePeriod)??groups[0];
  const activeConfig=config[active.period];
  const ActiveIcon=activeConfig.icon;
  const key=goalPeriodKey(active.period);
  return <section className="goal-period-section" aria-label={isEn?'Goal steps by period':'خطوات الأهداف حسب الفترة'}>
    <div className="goal-period-heading">
      <div>
        <span className="eyebrow">{isEn?'Track Your Steps':'متابعة خطواتك'}</span>
        <h2>{isEn?'Your Goal Steps':'خطوات أهدافك'}</h2>
        <p>{isEn?'Steps you add to each goal appear here automatically by frequency.':'الخطوات التي تضيفها لكل هدف تظهر هنا تلقائيًا حسب تكرارها.'}</p>
      </div>
    </div>
    {total===0
      ? <div className="goal-period-empty-summary">
          <CalendarDays size={24} aria-hidden="true"/>
          <strong>{isEn?'No steps to track yet':'لا توجد خطوات للمتابعة بعد'}</strong>
          <p>{isEn?'Open any goal and add an actionable step to see it here.':'افتح أي هدف وأضف خطوة عملية لتظهر هنا.'}</p>
        </div>
      : <>
          <div className="goal-period-tabs" role="tablist" aria-label={isEn?'Step periods':'فترات الخطوات'}>
            {groups.map(group=>{
              const selected=group.period===active.period;
              const item=config[group.period];
              return <button type="button" key={group.period} id={`goal-period-tab-${group.period}`} className={`goal-period-tab${selected?' active':''}`} role="tab" aria-selected={selected} aria-controls="goal-period-panel" data-period={group.period} aria-label={isEn?`${item.title}: ${group.done} of ${group.entries.length} completed`:`${item.title}: ${group.done} من ${group.entries.length} مكتملة`} onClick={()=>setActivePeriod(group.period)}>
                <span className="goal-period-tab-label">{item.short}</span>
                <span className="goal-period-tab-count" dir="ltr">{group.done.toLocaleString(numLoc)}/{group.entries.length.toLocaleString(numLoc)}</span>
              </button>;
            })}
          </div>
          <article className={`goal-period-card goal-period-card-${active.period}`} id="goal-period-panel" role="tabpanel" aria-labelledby={`goal-period-tab-${active.period}`}>
            <div className="goal-period-card-head">
              <span className="goal-period-icon"><ActiveIcon size={21} aria-hidden="true"/></span>
              <div className="goal-period-title"><h3>{activeConfig.title}</h3><small>{formatPeriodSub(active.period,key)}</small></div>
              <span className="goal-period-count" aria-label={isEn?`${active.done} of ${active.entries.length} steps completed`:`${active.done} من ${active.entries.length} خطوات مكتملة`}>{active.done.toLocaleString(numLoc)} <span>{isEn?'of':'من'}</span> {active.entries.length.toLocaleString(numLoc)}</span>
            </div>
            <div className="goal-period-card-list">{active.entries.length===0?<p className="goal-period-empty">{activeConfig.empty}</p>:active.entries.map(({goalId,goalTitle,step})=>{
              const checked=goalStepCompletedOn(step,todayKey);
              return <label className="goal-period-item" key={`${goalId}:${step.id}`}>
                <input type="checkbox" aria-label={isEn?`Complete ${step.title} in ${activeConfig.title}`:`إنجاز ${step.title} ضمن ${activeConfig.title}`} checked={checked} onChange={event=>toggle(goalId,step.id,event.target.checked)}/>
                <span>
                  <strong className={checked?'completed':''} data-no-translate="true">{step.title}</strong>
                  <small>{isEn?`Goal: ${goalTitle}`:`هدف: ${goalTitle}`}{active.period==='custom'&&step.customDate?(isEn?` · Due: ${formatGoalDateShort(step.customDate,true)}`:` · موعد التنفيذ: ${formatGoalDateShort(step.customDate,false)}`):''}</small>
                </span>
              </label>;
            })}</div>
          </article>
        </>}
  </section>;
}
