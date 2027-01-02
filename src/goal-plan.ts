import type {CoachMode} from './coach/types';
export type GoalPeriod='daily'|'weekly'|'monthly'|'yearly'|'custom';
export const goalPeriods:GoalPeriod[]=['daily','weekly','monthly','yearly','custom'];
export type GoalStep={id:string;title:string;period:GoalPeriod;done:Record<string,boolean>;customDate?:string};
export type GoalCoach={enabled:boolean;enabledAt:string;dismissed?:string[];mode?:CoachMode};
export type Goal={id:string;title:string;benefit:string;targetDate?:string;createdAt?:string;steps?:GoalStep[];action?:string;period?:GoalPeriod;coach?:GoalCoach};
export function localGoalDate(now=new Date()){return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`}
/** أول يوم (السبت) من أسبوع الخطة الذي يقع فيه التاريخ. مصدر واحد لبداية الأسبوع. */
export function weekStart(now=new Date()){
  const saturday=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  saturday.setDate(saturday.getDate()-((saturday.getDay()+1)%7));
  return saturday;
}
export function goalPeriodKey(period:GoalPeriod,now=new Date(),customDate?:string){
  if(period==='custom')return customDate??'';
  if(period==='daily')return localGoalDate(now);
  if(period==='monthly')return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  if(period==='yearly')return String(now.getFullYear());
  return localGoalDate(weekStart(now));
}
export function goalPeriodLabel(period:GoalPeriod,key:string){
  if(period==='custom')return formatGoalDate(key);
  if(period==='yearly')return /^\d{4}$/.test(key)?`سنة ${Number(key).toLocaleString('ar-EG-u-nu-latn',{useGrouping:false})}`:key;
  if(period==='monthly'&&!/^\d{4}-\d{2}$/.test(key))return key;
  if((period==='daily'||period==='weekly')&&!/^\d{4}-\d{2}-\d{2}$/.test(key))return key;
  const date=new Date(`${period==='monthly'?`${key}-01`:key}T12:00:00`);
  if(Number.isNaN(date.getTime()))return key;
  if(period==='monthly')return new Intl.DateTimeFormat('ar-EG-u-nu-latn',{calendar:'gregory',month:'long',year:'numeric'}).format(date);
  if(period==='daily')return new Intl.DateTimeFormat('ar-EG-u-nu-latn',{calendar:'gregory',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(date);
  const tuesday=new Date(date.getFullYear(),date.getMonth(),date.getDate());
  tuesday.setDate(tuesday.getDate()+3-((tuesday.getDay()+1)%7));
  const firstTuesday=new Date(tuesday.getFullYear(),0,4);
  firstTuesday.setDate(firstTuesday.getDate()+3-((firstTuesday.getDay()+1)%7));
  const week=Math.round((tuesday.getTime()-firstTuesday.getTime())/604800000)+1;
  return `الأسبوع ${week.toLocaleString('ar-EG-u-nu-latn')} من ${tuesday.getFullYear().toLocaleString('ar-EG-u-nu-latn',{useGrouping:false})} · يبدأ ${new Intl.DateTimeFormat('ar-EG-u-nu-latn',{calendar:'gregory',day:'numeric',month:'long'}).format(date)}`;
}
/** تنسيق آمن لمفاتيح الفترات (يوم/أسبوع/شهر/سنة/مخصص) مع إبقاء المفتاح الخام عند أي قيمة قديمة غير صالحة. */
export function formatGoalPeriodKey(period:GoalPeriod,key:string,isEn=false){
  if(!isEn)return goalPeriodLabel(period,key);
  if(period==='daily'||period==='custom')return formatGoalDateShort(key,true);
  if(period==='weekly'){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return key;
    const week=goalIsoWeek(key);
    return week.year?`Week ${week.week}, ${week.year}`:key;
  }
  if(period==='monthly'){
    if(!/^\d{4}-\d{2}$/.test(key))return key;
    const date=new Date(`${key}-01T12:00:00`);
    if(Number.isNaN(date.getTime()))return key;
    return new Intl.DateTimeFormat('en-US',{calendar:'gregory',month:'long',year:'numeric'}).format(date);
  }
  if(period==='yearly')return /^\d{4}$/.test(key)?`Year ${key}`:key;
  return key;
}
export function formatGoalDateShort(key:string,isEn=false){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return key;
  const date=new Date(`${key}T12:00:00`);
  if(Number.isNaN(date.getTime()))return key;
  return new Intl.DateTimeFormat(isEn?'en-US':'ar-EG-u-nu-latn',{calendar:'gregory',day:'numeric',month:'long',year:'numeric'}).format(date);
}
export function formatGoalDate(key:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return key;
  const [year,month,day]=key.split('-').map(Number);
  const date=new Date(year,month-1,day,12);
  if(date.getFullYear()!==year||date.getMonth()!==month-1||date.getDate()!==day)return key;
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn',{calendar:'gregory',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(date);
}
export function goalStepDueDate(step:GoalStep,now=new Date()){
  if(step.period==='custom')return step.customDate??'';
  if(step.period==='daily')return localGoalDate(now);
  const date=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);
  if(step.period==='weekly')date.setDate(date.getDate()+(12-date.getDay())%7);
  else if(step.period==='monthly')date.setDate(new Date(date.getFullYear(),date.getMonth()+1,0).getDate());
  else date.setMonth(11,31);
  return localGoalDate(date);
}
export function isGoalDateInRange(goal:Goal,date:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
  const [year,month,day]=date.split('-').map(Number);
  const parsed=new Date(year,month-1,day,12);
  if(parsed.getFullYear()!==year||parsed.getMonth()!==month-1||parsed.getDate()!==day)return false;
  return (!goal.createdAt||date>=goal.createdAt)&&(!goal.targetDate||date<=goal.targetDate);
}
/**
 * هل أُنجزت الخطوة في يوم/فترة محددة؟
 * - المخصصة: لمرة واحدة، يكفي وجود أي إنجاز محفوظ.
 * - اليومية: بمفتاح يوم محدد فقط (لا ينتقل الإنجاز ليوم آخر).
 * - الأسبوعية/الشهرية/السنوية: بمفتاح الفترة التي يقع فيها التاريخ.
 */
export function goalStepCompletedOn(step:GoalStep,dateKey:string){
  if(step.period==='custom')return Object.values(step.done).some(Boolean);
  if(step.period==='daily')return Boolean(step.done[dateKey]);
  const date=new Date(`${dateKey}T12:00:00`);
  if(Number.isNaN(date.getTime()))return false;
  return Boolean(step.done[goalPeriodKey(step.period,date)]);
}
/** إنجاز الخطوة في الفترة الجارية فقط (اليوم الحالي/الفترة الحالية). */
export function goalStepCompleted(step:GoalStep,now=new Date()){
  return goalStepCompletedOn(step,localGoalDate(now));
}
/** تعليم الخطوة كمنجزة أو إلغاء إنجازها في الفترة الحالية مع الحفاظ على بقية السجل. */
export function setGoalStepDone(step:GoalStep,checked:boolean,at=new Date()):GoalStep{
  if(step.period==='custom'){
    if(!checked)return {...step,done:{}};
    return {...step,done:{...step.done,[localGoalDate(at)]:true}};
  }
  const key=goalStepCompletionKey(step,at);
  const next={...step.done};
  if(checked)next[key]=true;
  else delete next[key];
  return {...step,done:next};
}
/**
 * تغيير وتيرة الخطوة مع إبقاء سجلها التاريخي.
 * عند تغيير الوتيرة نحذف المفتاح الذي قد يُقرأ خطأً كإنجاز للفترة الجارية بالوتيرة الجديدة،
 * وعند التحويل إلى «تاريخ مخصص» نبدأ بسجل فارغ لأنها لمرة واحدة.
 */
export function changeGoalStepPeriod(step:GoalStep,period:GoalPeriod,customDate?:string,now=new Date()):GoalStep{
  if(period===step.period){
    return {...step,customDate:period==='custom'?(customDate??step.customDate):undefined};
  }
  if(period==='custom')return {...step,period,customDate:customDate??step.customDate,done:{}};
  const done={...step.done};
  delete done[goalPeriodKey(period,now)];
  return {...step,period,customDate:undefined,done};
}
export function goalStepOccurrence(goal:Goal,step:GoalStep,date:string){
  if(!isGoalDateInRange(goal,date))return false;
  if(step.period==='custom')return step.customDate===date&&!goalStepCompletedOn(step,date);
  if(step.period==='daily')return !goalStepCompletedOn(step,date);
  const current=new Date(`${date}T12:00:00`);
  const periodKey=goalPeriodKey(step.period,current);
  const scheduled=goalStepDueDate(step,current);
  return scheduled===date&&!step.done[periodKey];
}
export function goalStepCompletionKey(step:GoalStep,completedOn=new Date()){
  return step.period==='daily'||step.period==='custom'?localGoalDate(completedOn):goalPeriodKey(step.period,completedOn);
}
export function goalIsoWeek(key:string){
  const date=new Date(`${key}T12:00:00`);
  if(Number.isNaN(date.getTime()))return {year:0,week:0};
  const tuesday=new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()));
  tuesday.setUTCDate(tuesday.getUTCDate()+3-((tuesday.getUTCDay()+1)%7));
  const firstTuesday=new Date(Date.UTC(tuesday.getUTCFullYear(),0,4));
  firstTuesday.setUTCDate(firstTuesday.getUTCDate()+3-((firstTuesday.getUTCDay()+1)%7));
  return {year:tuesday.getUTCFullYear(),week:Math.round((tuesday.getTime()-firstTuesday.getTime())/604800000)+1};
}
export function goalWeekKey(year:number,week:number){
  const firstSaturday=new Date(Date.UTC(year,0,4));
  firstSaturday.setUTCDate(firstSaturday.getUTCDate()-((firstSaturday.getUTCDay()+1)%7)+(week-1)*7);
  return firstSaturday.toISOString().slice(0,10);
}
export function goalWeeksInYear(year:number){return goalIsoWeek(goalWeekKey(year,53)).year===year?53:52}
export function stepsForPeriod(goals:Goal[],period:GoalPeriod){
  return goals.flatMap(goal=>goalSteps(goal).filter(step=>step.period===period).map(step=>({goalId:goal.id,goalTitle:goal.title,step})));
}
export function goalSteps(goal:Goal):GoalStep[]{
  if(goal.steps)return goal.steps;
  return goal.action?[{id:`legacy-${goal.id}`,title:goal.action,period:goal.period??'daily',done:{}}]:[];
}
export function daysToGoal(targetDate:string,now=new Date()){
  const target=new Date(`${targetDate}T12:00:00`);
  if(Number.isNaN(target.getTime()))return null;
  const current=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);
  return Math.round((target.getTime()-current.getTime())/86400000);
}
