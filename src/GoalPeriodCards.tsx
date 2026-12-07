import {CalendarDays,CalendarRange,CalendarCheck,CalendarClock} from 'lucide-react';
import {goalIsoWeek,goalPeriodKey,goalPeriodLabel,goalPeriods,goalStepCompleted,goalStepCompletionKey,goalSteps,stepsForPeriod,type Goal,type GoalPeriod} from './goal-plan';
import {useLocale} from './i18n/locale';

type Props={goals:Goal[];onGoals:(goals:Goal[])=>void};
const configAr:Record<GoalPeriod,{title:string;empty:string;icon:typeof CalendarDays}>={
  daily:{title:'خطوات اليوم',empty:'لا توجد خطوات يومية بعد.',icon:CalendarDays},
  weekly:{title:'خطوات الأسبوع',empty:'لا توجد خطوات أسبوعية بعد.',icon:CalendarRange},
  monthly:{title:'خطوات الشهر',empty:'لا توجد خطوات شهرية بعد.',icon:CalendarCheck},
  yearly:{title:'خطوات السنة',empty:'لا توجد خطوات سنوية بعد.',icon:CalendarClock},
  custom:{title:'خطوات بتاريخ مخصص',empty:'لا توجد خطوات بموعد مخصص بعد.',icon:CalendarDays},
};
const configEn:Record<GoalPeriod,{title:string;empty:string;icon:typeof CalendarDays}>={
  daily:{title:'Today’s Steps',empty:'No daily steps yet.',icon:CalendarDays},
  weekly:{title:'Weekly Steps',empty:'No weekly steps yet.',icon:CalendarRange},
  monthly:{title:'Monthly Steps',empty:'No monthly steps yet.',icon:CalendarCheck},
  yearly:{title:'Yearly Steps',empty:'No yearly steps yet.',icon:CalendarClock},
  custom:{title:'Custom-Date Steps',empty:'No custom-date steps yet.',icon:CalendarDays},
};

export default function GoalPeriodCards({goals,onGoals}:Props){
  const isEn=useLocale()==='en';
  const config=isEn?configEn:configAr;
  const numLoc=isEn?'en-US':'ar-EG-u-nu-latn';
  const toggle=(goalId:string,stepId:string,checked:boolean)=>{
    onGoals(goals.map(goal=>goal.id===goalId?{...goal,steps:goalSteps(goal).map(step=>step.id===stepId?{...step,done:{...step.done,[goalStepCompletionKey(step)]:checked}}:step)}:goal));
  };
  const formatPeriodSub=(period:GoalPeriod,key:string)=>{
    if(period==='custom')return isEn?'Individual Dates':'مواعيد فردية';
    if(!isEn)return goalPeriodLabel(period,key);
    if(period==='daily')return new Intl.DateTimeFormat('en-US',{day:'numeric',month:'long',year:'numeric'}).format(new Date(`${key}T12:00:00`));
    if(period==='weekly'){const w=goalIsoWeek(key);return `Week ${w.week}, ${w.year}`;}
    if(period==='monthly')return new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric'}).format(new Date(`${key}-01T12:00:00`));
    return key;
  };
  return <section className="goal-period-section" aria-label={isEn?'Goal steps by period':'خطوات الأهداف حسب الفترة'}>
    <div className="goal-period-heading">
      <div>
        <span className="eyebrow">{isEn?'Track Your Steps':'متابعة خطواتك'}</span>
        <h2>{isEn?'What are you working on now?':'ما الذي تعمل عليه الآن؟'}</h2>
        <p>{isEn?'Steps you add to each goal appear here automatically by frequency.':'الخطوات التي تضيفها لكل هدف تظهر هنا تلقائيًا حسب تكرارها.'}</p>
      </div>
    </div>
    <div className="goal-period-grid">{goalPeriods.map(period=>{
      const entries=stepsForPeriod(goals,period);
      const key=goalPeriodKey(period);
      const done=entries.filter(entry=>(period==='daily'||period==='custom')?goalStepCompleted(entry.step):entry.step.done[goalPeriodKey(period,new Date(),entry.step.customDate)]).length;
      const Icon=config[period].icon;
      return <article className={`goal-period-card goal-period-card-${period}`} key={period}>
        <div className="goal-period-card-head">
          <span className="goal-period-icon"><Icon size={21}/></span>
          <div className="goal-period-title"><h3>{config[period].title}</h3><small>{formatPeriodSub(period,key)}</small></div>
          <span className="goal-period-count" aria-label={isEn?`${done} of ${entries.length} steps completed`:`${done} من ${entries.length} خطوات مكتملة`}>{done.toLocaleString(numLoc)} <span>{isEn?'of':'من'}</span> {entries.length.toLocaleString(numLoc)}</span>
        </div>
        <div className="goal-period-card-list">{entries.length===0?<p className="goal-period-empty">{config[period].empty}</p>:entries.map(({goalId,goalTitle,step})=>{
          const stepKey=goalPeriodKey(period,new Date(),step.customDate);
          const checked=goalStepCompleted(step)||!!step.done[stepKey];
          return <label className="goal-period-item" key={`${goalId}:${step.id}`}>
            <input type="checkbox" aria-label={isEn?`Complete ${step.title} in ${config[period].title}`:`إنجاز ${step.title} ضمن ${config[period].title}`} checked={checked} disabled={(period==='daily'||period==='custom')&&checked} onChange={event=>toggle(goalId,step.id,event.target.checked)}/>
            <span>
              <strong className={checked?'completed':''} data-no-translate="true">{step.title}</strong>
              <small>{isEn?`Goal: ${goalTitle}`:`هدف: ${goalTitle}`}{period==='custom'&&step.customDate?(isEn?` · Due: ${new Intl.DateTimeFormat('en-US',{calendar:'gregory',day:'numeric',month:'long',year:'numeric'}).format(new Date(`${step.customDate}T12:00:00`))}`:` · موعد التنفيذ: ${new Intl.DateTimeFormat('ar-EG-u-nu-latn',{calendar:'gregory',day:'numeric',month:'long',year:'numeric'}).format(new Date(`${step.customDate}T12:00:00`))}`):''}</small>
            </span>
          </label>;
        })}</div>
      </article>;
    })}</div>
  </section>;
}
