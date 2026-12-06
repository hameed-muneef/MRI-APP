import {useState} from 'react';
import {CheckCircle2,History} from 'lucide-react';
import {goalIsoWeek,goalPeriodKey,goalPeriodLabel,goalPeriods,goalSteps,goalWeekKey,goalWeeksInYear,localGoalDate,type Goal,type GoalPeriod} from './goal-plan';
import {useLocale} from './i18n/locale';

type Props={goals:Goal[]};
type HistoryEntry={id:string;goalTitle:string;stepTitle:string;period:GoalPeriod;key:string};
const labelsAr:Record<GoalPeriod,string>={daily:'يومي',weekly:'أسبوعي',monthly:'شهري',yearly:'سنوي',custom:'تاريخ مخصص'};
const labelsEn:Record<GoalPeriod,string>={daily:'Daily',weekly:'Weekly',monthly:'Monthly',yearly:'Yearly',custom:'Custom Date'};

export default function GoalHistory({goals}:Props){
  const isEn=useLocale()==='en';
  const labels=isEn?labelsEn:labelsAr;
  const numLoc=isEn?'en-US':'ar-EG-u-nu-latn';
  const [period,setPeriod]=useState<GoalPeriod|'all'>('daily');
  const [keys,setKeys]=useState<Record<GoalPeriod,string>>(()=>({daily:goalPeriodKey('daily'),weekly:goalPeriodKey('weekly'),monthly:goalPeriodKey('monthly'),yearly:goalPeriodKey('yearly'),custom:''}));
  const [limit,setLimit]=useState(12);
  const today=localGoalDate();
  const currentWeek=goalIsoWeek(goalPeriodKey('weekly'));
  const selectedWeek=goalIsoWeek(keys.weekly);
  const changeKey=(value:GoalPeriod,key:string)=>{setKeys(previous=>({...previous,[value]:key}));setLimit(12)};
  const entries:HistoryEntry[]=goals.flatMap(goal=>goalSteps(goal).flatMap(step=>Object.entries(step.done).filter(([,done])=>done).map(([key])=>({id:`${goal.id}:${step.id}:${key}`,goalTitle:goal.title,stepTitle:step.title,period:step.period,key}))));
  const filtered=entries.filter(entry=>period==='all'||entry.period===period&&(period==='custom'||entry.key===keys[period])).sort((a,b)=>b.key.localeCompare(a.key));
  const maxWeek=selectedWeek.year===currentWeek.year?currentWeek.week:goalWeeksInYear(selectedWeek.year);
  const selectWeek=(year:number,week:number)=>changeKey('weekly',goalWeekKey(year,Math.min(week,year===currentWeek.year?currentWeek.week:goalWeeksInYear(year))));
  const formatPeriod=(p:GoalPeriod,k:string)=>{
    if(!isEn)return goalPeriodLabel(p,k);
    if(p==='daily'||p==='custom')return new Intl.DateTimeFormat('en-US',{day:'numeric',month:'long',year:'numeric'}).format(new Date(`${k}T12:00:00`));
    if(p==='weekly'){const w=goalIsoWeek(k);return `Week ${w.week}, ${w.year}`;}
    if(p==='monthly')return new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric'}).format(new Date(`${k}-01T12:00:00`));
    return k;
  };
  return <section className="goal-history" aria-labelledby="goal-history-title">
    <div className="goal-history-heading">
      <span className="goal-history-icon"><History size={22}/></span>
      <div>
        <h2 id="goal-history-title">{isEn?'Completion History':'سجل الإنجاز'}</h2>
        <p>{isEn?'Choose a period to review what you accomplished.':'اختر الفترة التي تريد مراجعة ما أُنجز فيها.'}</p>
      </div>
      <span className="goal-history-total">{isEn?`${entries.length} completed`:`${entries.length.toLocaleString(numLoc)} إنجاز`}</span>
    </div>
    <div className="goal-history-filters" aria-label={isEn?'Period Type':'نوع الفترة'}>
      <button type="button" className={period==='all'?'active':''} aria-pressed={period==='all'} onClick={()=>{setPeriod('all');setLimit(12)}}>{isEn?'All History':'كل السجل'}</button>
      {goalPeriods.map(value=><button type="button" key={value} className={period===value?'active':''} aria-pressed={period===value} onClick={()=>{setPeriod(value);setLimit(12)}}>{labels[value]}</button>)}
    </div>
    {period!=='all'&&<div className="goal-history-period-picker">
      {period==='daily'&&<label>{isEn?'Choose a day':'اختر يومًا'}<input type="date" max={today} value={keys.daily} onChange={event=>changeKey('daily',event.target.value)}/></label>}
      {period==='weekly'&&<><label>{isEn?'Year':'السنة'}<input type="number" min="1970" max={currentWeek.year} value={selectedWeek.year} onChange={event=>{const year=Number(event.target.value);if(year>=1970&&year<=currentWeek.year)selectWeek(year,selectedWeek.week)}}/></label><label>{isEn?'Week Number (ISO)':'رقم الأسبوع (ISO)'}<select value={selectedWeek.week} onChange={event=>selectWeek(selectedWeek.year,Number(event.target.value))}>{Array.from({length:maxWeek},(_,index)=><option key={index+1} value={index+1}>{isEn?`Week ${index+1}`:`الأسبوع ${(index+1).toLocaleString(numLoc)}`}</option>)}</select></label></>}
      {period==='monthly'&&<label>{isEn?'Choose a month':'اختر شهرًا'}<input type="month" max={today.slice(0,7)} value={keys.monthly} onChange={event=>changeKey('monthly',event.target.value)}/></label>}
      {period==='yearly'&&<label>{isEn?'Choose a year':'اختر سنة'}<input type="number" min="1970" max={today.slice(0,4)} value={keys.yearly} onChange={event=>changeKey('yearly',event.target.value)}/></label>}
      <strong className="goal-history-selected">{keys[period]?formatPeriod(period,keys[period]):(isEn?'Choose a period':'اختر فترة')}</strong>
    </div>}
    {filtered.length===0?<p className="goal-history-empty">{period==='all'?(isEn?'No completed steps recorded yet.':'لا توجد إنجازات مسجّلة بعد.'):(isEn?`No completed steps in ${keys[period]?formatPeriod(period,keys[period]):'the selected period'}.`:`لا توجد خطوات مُنجزة في ${keys[period]?goalPeriodLabel(period,keys[period]):'الفترة المختارة'}.`)}</p>:<><ul className="goal-history-list">{filtered.slice(0,limit).map(entry=><li key={entry.id}><CheckCircle2 size={19}/><div><strong>{entry.stepTitle}</strong><small>{isEn?`Goal: ${entry.goalTitle}`:`هدف: ${entry.goalTitle}`}</small></div><span>{formatPeriod(entry.period,entry.key)}</span></li>)}</ul>{filtered.length>limit&&<button type="button" className="soft-btn goal-history-more" onClick={()=>setLimit(limit+12)}>{isEn?'Show More':'عرض المزيد'}</button>}</>}
  </section>;
}
