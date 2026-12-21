import {salvageStoredState,type SalvageReport} from './state-schema';
import {type DayPlan} from './DayPlanner';
import {type DayRecords} from './day-tracking';
import {type Goal} from './goal-plan';
import {type AchievementEntry} from './achievement/log';
import {type PrayerLocation} from './prayer-location';
import {createQuranState} from './quran/learning';
import type {QuranLearningState} from './quran/types';
import {normalizeWirds} from './wird-periods';
export {periodKey} from './wird-periods';

// أنواع الحالة المشتركة ومساعداتها، لاستخدامها في App والواجهات المستخرجة
export type View='home'|'day'|'tasks'|'week'|'month'|'goals'|'coach'|'quran'|'haramain'|'reflect'|'wird'|'profile'|'settings'|'licenses'|'payment'|'paymentHistory'|'qibla'|'mosques'|'achievement';
export type Period='daily'|'weekly'|'monthly';
// doneKey: مفتاح الفترة التي تأشر فيها المهمة («يومي مع الله» جديد يوميًا، والأسبوعي والشهري مرتبطان بفترتهما)؛ راجع task-periods.ts
export type Task={id:string;title:string;period:Period;done:boolean;optional:boolean;weekStart?:string;monthKey?:string;scheduledDate?:string;doneKey?:string;sourceLabel?:string;source?:{groupId:string;revision:number;position:number};hifz?:{passageId:string;sessionId:string;surah:number;from:number;to:number;tail?:{surah:number;from:number;to:number}[]};plan?:{planId:string;kind:'day'|'week'|'month';step?:number}};
export type TaskSchedule={initialDate?:string;initialSlot?:string;initialTime?:string;confirmedDate?:string;confirmedSlot?:string;confirmedTime?:string;title:string;sourceLabel:string;notifyEnabled?:boolean;remindBeforeMinutes?:number;alarmMode?:boolean;soundId?:string};
export type Wird={id:string;title:string;target:number;count:number;period:Period;periodKey:string;coach?:{enabled:boolean;enabledAt:string;dismissed?:string[];log?:string[];mode?:CoachMode}};
import type {CourseCoach} from './coach/course';
import type {CoachMode,CoachSettings} from './coach/types';
export type State={coachSettings?:CoachSettings;courseCoach?:CourseCoach;dayPlan?:DayPlan;dayRecords?:DayRecords;taskSchedules?:Record<string,TaskSchedule>;tasks:Task[];goals:Goal[];wirds:Wird[];reflections:{id:string;date:string;text:string}[];lessonStep:number;prayers:Record<string,string>;prayerLocation?:PrayerLocation;quran:QuranLearningState;achievementLog?:AchievementEntry[]};

export const today=()=>new Date().toLocaleDateString('en-CA');

const LEGACY_SEED_TASK_TITLES: Record<string, string> = {
  d1: 'قراءة ما تيسر من القرآن',
  d2: 'أذكار الصباح',
  d3: 'وقت للأسرة',
  w1: 'صلة رحم أو زيارة قريب',
  m1: 'مراجعة أهداف الشهر',
};

const LEGACY_SEED_WIRD_TITLES: Record<string, string> = {
  z1: 'الاستغفار',
  z2: 'الصلاة على النبي ﷺ',
};

export function createSeed():State{
  return {tasks:[],goals:[],wirds:[],reflections:[],lessonStep:0,prayers:{},quran:createQuranState()};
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
    const tasks=(x.tasks??[]).filter(t=>!(LEGACY_SEED_TASK_TITLES[t.id]===t.title && !t.done));
    const wirds=droppedKeys.has('wirds')
      ? seed.wirds
      : normalizeWirds((x.wirds||[]).filter(w=>!(LEGACY_SEED_WIRD_TITLES[w.id]===w.title && w.count===0)));
    return {
      ...seed,
      ...x,
      tasks,
      quran:{...createQuranState(),...(x.quran??{})},
      wirds,
    };
  }
  return createSeed();
}
