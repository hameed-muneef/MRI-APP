import {salvageStoredState,type SalvageReport} from './state-schema';
import {type DayPlan} from './DayPlanner';
import {type DayRecords} from './day-tracking';
import {type Goal} from './goal-plan';
import {type AchievementEntry} from './achievement/log';
import {type PrayerLocation} from './prayer-location';
import {createQuranState} from './quran/learning';
import type {QuranLearningState} from './quran/types';
import {periodKey, normalizeWirds} from './wird-periods';
export {periodKey} from './wird-periods';

// أنواع الحالة المشتركة ومساعداتها، لاستخدامها في App والواجهات المستخرجة
export type View='home'|'day'|'tasks'|'week'|'month'|'goals'|'coach'|'quran'|'haramain'|'reflect'|'wird'|'profile'|'settings'|'licenses'|'payment'|'paymentHistory'|'qibla'|'mosques'|'achievement';
export type Period='daily'|'weekly'|'monthly';
// doneKey: مفتاح الفترة التي تأشر فيها المهمة («يومي مع الله» جديد يوميًا، والأسبوعي والشهري مرتبطان بفترتهما)؛ راجع task-periods.ts
export type Task={id:string;title:string;period:Period;done:boolean;optional:boolean;weekStart?:string;monthKey?:string;scheduledDate?:string;doneKey?:string;sourceLabel?:string;source?:{groupId:string;revision:number;position:number};hifz?:{passageId:string;sessionId:string;surah:number;from:number;to:number;tail?:{surah:number;from:number;to:number}[]};plan?:{planId:string;kind:'day'|'week'|'month';step?:number}};
export type TaskSchedule={initialDate?:string;initialSlot?:string;initialTime?:string;confirmedDate?:string;confirmedSlot?:string;confirmedTime?:string;title:string;sourceLabel:string;notifyEnabled?:boolean;remindBeforeMinutes?:number;alarmMode?:boolean};
export type Wird={id:string;title:string;target:number;count:number;period:Period;periodKey:string;coach?:{enabled:boolean;enabledAt:string;dismissed?:string[];log?:string[];mode?:CoachMode}};
import type {CourseCoach} from './coach/course';
import type {CoachMode,CoachSettings} from './coach/types';
export type State={coachSettings?:CoachSettings;courseCoach?:CourseCoach;dayPlan?:DayPlan;dayRecords?:DayRecords;taskSchedules?:Record<string,TaskSchedule>;tasks:Task[];goals:Goal[];wirds:Wird[];reflections:{id:string;date:string;text:string}[];lessonStep:number;prayers:Record<string,string>;prayerLocation?:PrayerLocation;quran:QuranLearningState;achievementLog?:AchievementEntry[]};

export const today=()=>new Date().toLocaleDateString('en-CA');

export function createSeed():State{
  return {tasks:[
    {id:'d1',title:'قراءة ما تيسر من القرآن',period:'daily',done:false,optional:true},
    {id:'d2',title:'أذكار الصباح',period:'daily',done:false,optional:true},
    {id:'d3',title:'وقت للأسرة',period:'daily',done:false,optional:true},
    {id:'w1',title:'صلة رحم أو زيارة قريب',period:'weekly',done:false,optional:true},
    {id:'m1',title:'مراجعة أهداف الشهر',period:'monthly',done:false,optional:true},
  ],goals:[],wirds:[
    {id:'z1',title:'الاستغفار',target:100,count:0,period:'daily',periodKey:periodKey('daily')},
    {id:'z2',title:'الصلاة على النبي ﷺ',target:100,count:0,period:'weekly',periodKey:periodKey('weekly')},
  ],reflections:[],lessonStep:0,prayers:{},quran:createQuranState()};
}

// الحقول العليا التي تعرفها هذه النسخة. أي حقل آخر في التخزين يُحفظ كما هو
// ويُعاد كتابته مع الحالة، كي لا تفقد نسخة أقدم بيانات كتبتها نسخة أحدث.
const STATE_KEYS = new Set(['coachSettings','courseCoach','dayPlan','dayRecords','taskSchedules','tasks','goals','wirds','reflections','lessonStep','prayers','prayerLocation','quran','achievementLog']);
let unknownExtras: Record<string, unknown> = {};

/** يحوّل الحالة إلى نص التخزين مع إبقاء الحقول التي لا تعرفها هذه النسخة. */
export function serializeState(state: State): string {
  return JSON.stringify({ ...unknownExtras, ...state });
}

export type LoadReport=SalvageReport&{at:string;backupKey?:string;resetToSeed:boolean};
let lastLoadReport:LoadReport|null=null;

/** تقرير آخر قراءة للحالة: كم حقلًا أُعيد لقيمه الافتراضية (يُعرض في السجل فقط، بلا نافذة). */
export function lastStateLoadReport():LoadReport|null{return lastLoadReport}

export function load(storageKey='rabbani-v1'):State{
  try{
    const raw=localStorage.getItem(storageKey);
    const state=loadFromRaw(raw);
    if(raw&&lastLoadReport&&(lastLoadReport.dropped.length>0||lastLoadReport.jsonBroken||lastLoadReport.resetToSeed)){
      // نسخة .bak قبل أول كتابة بعد أي ترحيل جزئي: تبقى البيانات الأصلية قابلة للاسترجاع.
      const backupKey=`${storageKey}.bak`;
      try{
        if(!localStorage.getItem(backupKey))localStorage.setItem(backupKey,raw);
        lastLoadReport.backupKey=backupKey;
      }catch{/* التخزين ممتلئ: لا نُفشل القراءة من أجل النسخة الاحتياطية */}
    }
    return state;
  }catch{return createSeed()}
}

export function loadFromRaw(raw:string|null):State{
  unknownExtras={};
  lastLoadReport=null;
  if(raw){
    const {value,report}=salvageStoredState(raw);
    lastLoadReport={...report,at:new Date().toISOString(),resetToSeed:value===null};
    if(!value){
      console.warn('[state] تعذر قراءة الحالة المحفوظة (JSON غير صالح)؛ بدأنا من القيم الافتراضية.');
      return createSeed();
    }
    try{
      const stored=JSON.parse(raw) as Record<string,unknown>;
      unknownExtras=Object.fromEntries(Object.entries(stored).filter(([key])=>!STATE_KEYS.has(key)));
    }catch{unknownExtras={}}
    const x=value as Partial<State>;
    if(report.dropped.length>0){
      console.warn(`[state] أُعيد ${report.dropped.length} حقلًا إلى قيمه الافتراضية: ${report.dropped.join(' · ')}`);
    }
    const seed=createSeed();
    const droppedKeys=new Set(report.dropped.map(entry=>entry.split(' ')[0]));
    return {
      ...seed,
      ...x,
      quran:{...createQuranState(),...(x.quran??{})},
      // قائمة أُسقطت بالكامل تعود إلى قيمها الافتراضية لا إلى قائمة فارغة
      wirds:droppedKeys.has('wirds')?seed.wirds:normalizeWirds(x.wirds||[]),
    };
  }
  return createSeed();
}
