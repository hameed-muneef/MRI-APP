import {Fragment,useEffect,useState} from 'react';
import DayTracker from './DayTracker';
import type {Task,TaskSchedule} from './app-state';
import {scheduledTasksForDate} from './weekly-planning';
import './weekly-planning.css';
import './features/tasks/task-source-accents.css';
import './features/tasks/task-composer-cards.css';
import './features/tasks/day-planner-task-cards.css';
import DayMessage, {resolveMessage} from './DayMessage';
import {openingMessage} from './day-message';
import {createDayRecord,localDateKey,type DayRecords} from './day-tracking';
import {carryForwardPlan,confirmedOnlyPlan,dateKeyOffset,emptyDayPlan,followRollover,isDateKey,planHasContent,previousPlanDate,type DayPlan,type DayPlanActivity,type DayPlans} from './day-plan-store';
import {isTaskDone} from './task-periods';
import usePrayerTimes from './usePrayerTimes';
import PrayerLocationPicker from './PrayerLocationPicker';
import {sanitizePrayerLocation,type PrayerLocation} from './prayer-location';
import {offsetTime,timeLabel,activitySchedule,type ActivityTiming,slotClockTime} from './day-timing';
export {offsetTime} from './day-timing';
import {TaskTimeSelect} from './TaskTimeSelect';
import {useCentralLocation} from './hooks/useCentralLocation';
import {CalendarCheck2, CalendarDays, CheckCircle2, ChevronDown, ChevronUp, Clock, CopyPlus, MapPin, Pencil, Plus, Sun, Trash2} from 'lucide-react';
import {useLocale} from './i18n/locale';
import {localizeLocationMessage} from './i18n/location-messages';
import LocationQuickModal, {
  locationResultToIssue,
  type LocationModalIssue,
} from './components/LocationQuickModal';
import {
  createDefaultAlertDraft,
  TaskAlertComposerField,
  TaskAlertInlineControl,
  type TaskAlertDraft,
} from './components/TaskAlertControls';
import {notifyNativePrefsChanged} from './notifications/native-prayer-scheduler';

const PRAYER_NAME_EN: Record<string, string> = {
  'الفجر': 'Fajr',
  'الشروق': 'Sunrise',
  'الظهر': 'Dhuhr',
  'العصر': 'Asr',
  'المغرب': 'Maghrib',
  'العشاء': 'Isha',
  'قبل الفجر': 'Before Fajr',
  'منتصف الليل': 'Midnight',
};

const DEFAULT_ACTIVITY_EN: Record<string, string> = {
  'أذكار الصباح': 'Morning Adhkar',
  'قراءة ما تيسر من القرآن': 'Recite what is easy from the Quran',
  'أذكار ما بعد الصلاة': 'After-Prayer Adhkar',
  'أذكار المساء': 'Evening Adhkar',
  'ورد من القرآن': 'Daily Quran Wird',
  'أذكار النوم': 'Sleep Adhkar',
  'صلاة الوتر (إن لم تُصلّها)': 'Witr Prayer (if not yet prayed)',
  'استغفار ودعاء قبل الفجر': 'Istighfar & Dua before Fajr',
  'صلاة الضحى بعد ارتفاع الشمس': 'Duha Prayer after sunrise',
};

type Activity = DayPlanActivity;
export type {DayPlan} from './day-plan-store';
export type ConfirmedTask={id:string;title:string;date:string;slot?:string;time?:string;confirmed:boolean};
type Props = {scheduledTasks:Task[];confirmedTasks?:ConfirmedTask[];onWeek:()=>void;onMonth:()=>void;plans?: DayPlans; records?:DayRecords; dailyTasks:{id:string;title:string}[]; onRecords:(records:DayRecords)=>void; prayers: Record<string, string>; onPlan: (date: string, plan: DayPlan) => void; onPrayer: (name: string, time: string) => void; prayerLocation?:PrayerLocation; onPrayerLocation:(location?:PrayerLocation)=>void; onReflect: () => void; taskSchedules?: Record<string, TaskSchedule>; onTaskSchedules?: (schedules: Record<string, TaskSchedule>) => void; notify?: (message: string) => void};
type HalfHourSlot={id:string;title:string;anchor:string;offset:number;start:string;end:string;items:string[]};
type PrayerGroup={id:string;name:string;next:string;time:string;slots:HalfHourSlot[]};
const intervalDefinitions=[{anchor:'الفجر',key:'after-fajr',next:'الظهر',count:16},{anchor:'الظهر',key:'after-dhuhr',next:'العصر',count:8},{anchor:'العصر',key:'after-asr',next:'المغرب',count:8},{anchor:'المغرب',key:'after-maghrib',next:'العشاء',count:6},{anchor:'العشاء',key:'after-isha',next:'منتصف الليل',count:12}];
export const dayPlanSlots=intervalDefinitions.flatMap(group=>Array.from({length:group.count},(_,index)=>{const offset=index*30;return {id:`${group.key}-${offset}`,title:`بعد ${group.anchor} · ${index===0?'الخانة الأولى':`الخانة ${index+1}`}`,anchor:group.anchor,offset,items:[] as string[]}}));
const beforeFajr={id:'before-fajr-30',title:'قبل الفجر · آخر نصف ساعة',anchor:'الفجر',offset:-30,items:[] as string[]};
const makePrayerGroups=(prayers:Record<string,string>):PrayerGroup[]=>intervalDefinitions.flatMap(group=>{const prayer=prayers[group.anchor],next=group.next==='منتصف الليل'?'24:00':prayers[group.next];if(!prayer||!next)return [];const [sh,sm]=prayer.split(':').map(Number);const [eh,em]=next==='24:00'?[24,0]:next.split(':').map(Number);const span=eh*60+em-(sh*60+sm);if(span<=30)return [];const count=Math.min(group.count,Math.floor(span/30)-1);return [{id:group.key,name:group.anchor,next:group.next,time:prayer,slots:Array.from({length:count},(_,index)=>{const choice=dayPlanSlots.find(slot=>slot.id===`${group.key}-${index*30}`)!;const start=offsetTime(prayer,30+index*30);return {...choice,start,end:offsetTime(prayer,60+index*30)}})}]});
export const initialDayPlan = (_prayers:Record<string,string>={}): DayPlan => {const activities:DayPlan['activities']=Object.fromEntries([...dayPlanSlots,beforeFajr].map(slot=>[slot.id,[]]));return {activities,completed:{},workStart:'',sleep:'',defaultsVersion:1}};
const legacySlotStart:Record<string,string>={before:'04:30',morning:'06:00',sunrise:'07:00',work:'09:00',afternoon:'13:00',evening:'16:00',sunset:'18:30',night:'20:30'};
const oldDefaultTitles:Record<string,string>={'before-0':'قيام وذكر ودعاء بحسب الاستطاعة','morning-0':'أذكار الصباح','morning-1':'قراءة ما تيسر من القرآن','sunrise-0':'إفطار واستعداد لليوم','work-0':'عمل أو دراسة مع استحضار النية','afternoon-0':'استكمال العمل أو الدراسة','afternoon-1':'طعام وراحة بحسب الحاجة','evening-0':'مسؤوليات وأسرة أو رياضة','evening-1':'أذكار المساء في وقتها المناسب','sunset-0':'قرآن أو تعلم أو وقت للأسرة','night-0':'وقت للأسرة','night-1':'مراجعة اليوم وإعداد الغد','night-2':'أذكار النوم','time-05-00-default':'أذكار الصباح','time-05-30-default':'قراءة ما تيسر من القرآن','time-07-00-default':'إفطار واستعداد لليوم','time-09-00-default':'عمل أو دراسة مع استحضار النية','time-13-00-default':'استكمال العمل أو الدراسة','time-16-00-default':'مسؤوليات الأسرة أو رياضة','time-18-30-default':'قرآن أو تعلم','time-20-30-default':'وقت للأسرة ومراجعة اليوم'};
const slotFromClock=(time:string,prayers:Record<string,string>)=>{const minutes=(Number(time.slice(0,2))*60+Number(time.slice(3,5)));const fajr=prayers['الفجر'];if(fajr){const fajrMinutes=Number(fajr.slice(0,2))*60+Number(fajr.slice(3,5));if(minutes>=fajrMinutes-30&&minutes<fajrMinutes)return beforeFajr.id}let chosen:{id:string;gap:number}|undefined;for(const group of makePrayerGroups(prayers)){const anchor=prayers[group.name];const anchorMinutes=Number(anchor.slice(0,2))*60+Number(anchor.slice(3,5));const elapsed=minutes-anchorMinutes;if(elapsed>=30){const offset=Math.floor((elapsed-30)/30)*30;if(group.slots.some(slot=>slot.offset===offset)){const gap=minutes-(anchorMinutes+30+offset);if(!chosen||gap<chosen.gap)chosen={id:`${group.id}-${offset}`,gap}}}}return chosen?.id};
const normalizePlan=(source:DayPlan,prayers:Record<string,string>,slots:HalfHourSlot[]):DayPlan=>{const activities={...source.activities};const targets=new Set([...slots.map(slot=>slot.id),beforeFajr.id]);for(const [oldSlot,start] of Object.entries(legacySlotStart)){const legacy=activities[oldSlot];if(!legacy?.length)continue;const userItems=legacy.filter(activity=>oldDefaultTitles[activity.id]!==activity.title);if(!userItems.length){delete activities[oldSlot];continue}let target=oldSlot==='before'?beforeFajr.id:slotFromClock(start,prayers)??'after-fajr-0';for(const activity of userItems){activities[target]=[...(activities[target]??[]),activity]}delete activities[oldSlot]}for(const id of Object.keys(activities)){const match=/^time-(\d{2})-(\d{2})$/.exec(id);if(match&&activities[id].length){const userItems=activities[id].filter(activity=>oldDefaultTitles[activity.id]!==activity.title);if(userItems.length){const target=slotFromClock(`${match[1]}:${match[2]}`,prayers)??'after-fajr-0';activities[target]=[...(activities[target]??[]),...userItems]}delete activities[id]}}for(const id of Object.keys(activities))if(!targets.has(id)&&!dayPlanSlots.some(slot=>slot.id===id))delete activities[id];return {...source,activities}};
const seedDefaultActivities=(source:DayPlan,_prayers:Record<string,string>):DayPlan=>{if((source.defaultsVersion??0)>=1)return source;return {...source,defaultsVersion:1}};
export default function DayPlanner({scheduledTasks,confirmedTasks=[],onWeek,onMonth,plans:plansProp,records={},dailyTasks,onRecords,prayers:manualPrayers,onPlan,onPrayer,prayerLocation,onPrayerLocation,taskSchedules={},onTaskSchedules,notify}:Props) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const prayerLabel = (name: string) => (isEn ? (PRAYER_NAME_EN[name] ?? name) : name);
  const activityLabel = (title: string) => (isEn ? (DEFAULT_ACTIVITY_EN[title] ?? title) : title);
  const [today,setToday]=useState(localDateKey);
  const [selectedDate,setSelectedDate]=useState(localDateKey);
  const [planDate,setPlanDate]=useState(localDateKey);
  const [tab,setTab]=useState<'home'|'plan'|'track'>('home');
  const [message,setMessage]=useState<'opening'|'resolve'|null>(null);
  const [locBusy,setLocBusy]=useState(false);
  const [locError,setLocError]=useState('');
  const [manualCityOpen,setManualCityOpen]=useState(false);

  const centralLocation=useCentralLocation();
  const savedLocation=sanitizePrayerLocation(prayerLocation);
  const locationEnabled=Boolean(
    savedLocation ||
    centralLocation.coords ||
    centralLocation.manual ||
    centralLocation.permission==='granted'
  );

  useEffect(()=>{
    void centralLocation.syncPermission();
  },[centralLocation.syncPermission]);

  const openPlan=()=>{setTab('plan');setMessage('opening');window.scrollTo({top:0,behavior:'smooth'})};
  const openTrack=()=>{setSelectedDate(localDateKey());setTab('track');setMessage('resolve');window.scrollTo({top:0,behavior:'smooth'})};

  useEffect(()=>{
    const check=()=>{const next=localDateKey();if(next!==today){setToday(next);setSelectedDate(selected=>followRollover(selected,today,next));setPlanDate(current=>followRollover(current,today,next))}};
    const timer=window.setInterval(check,30000);
    window.addEventListener('focus',check);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',check)};
  },[today]);

  const [automatic,setAutomatic]=useState(true);
  const locationTimes=usePrayerTimes(automatic && (tab!=='home' || locationEnabled),savedLocation);
  const prayers=automatic ? locationTimes.prayers : manualPrayers;
  const [settingsOpen,setSettingsOpen]=useState(false);
  const prayerGroups=makePrayerGroups(prayers);
  const slots:HalfHourSlot[]=[...(prayers['الفجر']?[{...beforeFajr,start:offsetTime(prayers['الفجر'],-30),end:prayers['الفجر']}]:[]),...prayerGroups.flatMap(group=>group.slots)];
  const displayGroups:PrayerGroup[]=[...(prayers['الفجر']?[{id:'before-fajr',name:'قبل الفجر',next:'الفجر',time:offsetTime(prayers['الفجر'],-30),slots:[{...beforeFajr,start:offsetTime(prayers['الفجر'],-30),end:prayers['الفجر']}]}]:[]),...prayerGroups];
  const rawDay=plansProp?.[planDate] ?? initialDayPlan(prayers);
  const hasPrayerTimes=['الفجر','الظهر','العصر','المغرب','العشاء'].every(name=>/^([01]\d|2[0-3]):[0-5]\d$/.test(prayers[name]??''));
  const normalizedDay=hasPrayerTimes?normalizePlan(rawDay,prayers,slots):rawDay;
  const day=hasPrayerTimes?seedDefaultActivities(normalizedDay,prayers):normalizedDay;
  const normalizedPlanChanged=JSON.stringify(day)!==JSON.stringify(rawDay);
  const planSaved=Boolean(plansProp?.[planDate]);
  // لا نُنشئ مدخلًا ليوم لم يكتب فيه المستخدم شيئًا: الحفظ فقط إذا كانت الخطة موجودة أصلًا.
  useEffect(()=>{if(hasPrayerTimes&&normalizedPlanChanged&&planSaved)onPlan(planDate,day)},[rawDay,onPlan,planDate,planSaved,hasPrayerTimes,normalizedPlanChanged]);

  const [locModalOpen,setLocModalOpen]=useState(false);
  const [locModalIssue,setLocModalIssue]=useState<LocationModalIssue>(null);

  const enableLocation=async()=>{
    setLocError('');
    setLocBusy(true);
    try{
      centralLocation.clearManual();
      const res=await centralLocation.refresh({timeout:12000});
      if(res.ok){
        const next=sanitizePrayerLocation({
          name:isEn?'Current Location':'موقعي الحالي',
          country:'',
          latitude:res.coords.latitude,
          longitude:res.coords.longitude,
          timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,
          method:savedLocation?.method,
          school:savedLocation?.school,
          highLatitude:savedLocation?.highLatitude,
        });
        if(next) onPrayerLocation(next);
        setManualCityOpen(false);
        locationTimes.refresh();
      }else{
        setLocError(res.message||(isEn ? 'Unable to enable location. Enable it in settings or select your city manually.' : 'تعذر تفعيل الموقع. يمكنك تفعيله من الإعدادات أو اختيار المدينة يدويًا.'));
        setLocModalIssue(locationResultToIssue(res));
        setLocModalOpen(true);
      }
    }finally{
      setLocBusy(false);
    }
  };

  const fixedTiming=(time:string):ActivityTiming=>{const [hour,minute]=time.split(':').map(Number);return {anchor:'منتصف الليل',offset:hour*60+minute}};
  // مهام مركز المهام لهذا اليوم تُحقن تلقائيًا في مخطط اليوم: كل مهمة تحصل على بطاقتها داخل الفترة التي يقع وقتها فيها.
  const nearestSlotId=(time:string):string|undefined=>{const target=Number(time.slice(0,2))*60+Number(time.slice(3,5));let best:{id:string;gap:number}|undefined;for(const slot of slots){if(!slot.start)continue;const start=Number(slot.start.slice(0,2))*60+Number(slot.start.slice(3,5));const gap=Math.abs(start-target);if(!best||gap<best.gap)best={id:slot.id,gap}}return best?.id};
  const buildPlannedDay=(targetDate:string,base:DayPlan=plansProp?.[targetDate]??emptyDayPlan()):DayPlan=>{
    const forDate=confirmedTasks.filter(task=>task.date===targetDate);
    const next={...base.activities};
    for(const task of forDate){
      const time=task.time??slotClockTime(task.slot,prayers);
      if(!time)continue;
      const targetId=slotFromClock(time,prayers)??nearestSlotId(time);
      if(!targetId)continue;
      next[targetId]=[...(next[targetId]??[]),{id:`confirmed:${task.id}`,title:task.title,timing:fixedTiming(time),scheduleStatus:task.confirmed?'confirmed' as const:'initial' as const}];
    }
    return {...base,activities:next};
  };
  const plannedDay=buildPlannedDay(planDate,day);
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [draftTimes,setDraftTimes]=useState<Record<string,string>>({});
  const [alertDrafts,setAlertDrafts]=useState<Record<string,TaskAlertDraft>>({});
  const [addingToSlot,setAddingToSlot]=useState<string|null>(null);
  const [editingActivity,setEditingActivity]=useState<string|null>(null);
  const [expandedTimeCardId,setExpandedTimeCardId]=useState<string|null>(null);
  const [activityTitleDraft,setActivityTitleDraft]=useState('');
  const [scheduleNotice,setScheduleNotice]=useState('');
  const ordered=['الفجر','الشروق','الظهر','العصر','المغرب','العشاء'].map(n=>prayers[n]);
  const invalidOrder=ordered.some((t,i)=>t && ordered.slice(0,i).some(prev=>prev && prev>=t));
  const workConflict=day.workStart && ((prayers['الشروق'] && day.workStart<prayers['الشروق']) || (prayers['الظهر'] && day.workStart>=prayers['الظهر']));
  const setActivities=(id:string,items:Activity[])=>onPlan(planDate,{...day,activities:{...day.activities,[id]:items}});
  const upsertActivityAlert=(activityId:string,title:string,date:string,time:string,status:'initial'|'confirmed',opts:{notifyEnabled:boolean;remindBeforeMinutes?:number;alarmMode?:boolean;soundId?:string})=>{
    if(!onTaskSchedules)return;
    const key=`dayplan:${activityId}`;
    const existing=taskSchedules[key];
    onTaskSchedules({
      ...taskSchedules,
      [key]:{
        ...existing,
        title,
        sourceLabel:'يومي مع الله',
        initialDate:date,
        initialTime:time,
        confirmedDate:status==='confirmed'?date:existing?.confirmedDate,
        confirmedTime:status==='confirmed'?time:existing?.confirmedTime,
        initialSlot:undefined,
        confirmedSlot:undefined,
        notifyEnabled:opts.notifyEnabled,
        remindBeforeMinutes:opts.remindBeforeMinutes,
        alarmMode:opts.alarmMode?true:undefined,
        soundId:opts.soundId||undefined,
      },
    });
    notifyNativePrefsChanged();
  };
  const removeActivityAlert=(activityId:string)=>{
    if(!onTaskSchedules)return;
    const key=`dayplan:${activityId}`;
    if(!(key in taskSchedules))return;
    const next={...taskSchedules};
    delete next[key];
    onTaskSchedules(next);
    notifyNativePrefsChanged();
  };
  const saveActivity=(slot:HalfHourSlot,activity:Activity,time:string,status:'initial'|'confirmed')=>{
    setActivities(slot.id,(day.activities[slot.id]??[]).map(item=>item.id===activity.id?{...item,timing:fixedTiming(time),scheduleStatus:status}:item));
    const key=`dayplan:${activity.id}`;
    if(taskSchedules[key]){
      upsertActivityAlert(activity.id,activity.title,planDate,time,status,{
        notifyEnabled:taskSchedules[key].notifyEnabled!==false,
        remindBeforeMinutes:taskSchedules[key].remindBeforeMinutes,
        alarmMode:taskSchedules[key].alarmMode===true,
        soundId:taskSchedules[key].soundId,
      });
    }
    if(status==='confirmed')setExpandedTimeCardId(current=>current===activity.id?null:current);
  };
  const updateActivityTime=(slot:HalfHourSlot,activity:Activity,time:string)=>{const targetId=slotFromClock(time,prayers);const target=slots.find(candidate=>candidate.id===targetId);setScheduleNotice('');const updated={...activity,timing:fixedTiming(time),scheduleStatus:'initial' as const};if(!target||target.id===slot.id){saveActivity(slot,activity,time,'initial');return}onPlan(planDate,{...day,activities:{...day.activities,[slot.id]:(day.activities[slot.id]??[]).filter(item=>item.id!==activity.id),[target.id]:[...(day.activities[target.id]??[]),updated]}})};
  const addGroupActivity=(group:PrayerGroup,status:'initial'|'confirmed')=>{
    const title=drafts[group.id]?.trim(),time=draftTimes[group.id]||group.slots[0]?.start;
    if(!title||!time)return;
    const targetId=slotFromClock(time,prayers);
    const target=slots.find(slot=>slot.id===targetId)??group.slots[0];
    if(!target){setScheduleNotice(isEn ? 'Could not find a matching time slot for this time.' : 'تعذر تحديد الفترة المناسبة لهذا الوقت.');return}
    setScheduleNotice('');
    const newId=crypto.randomUUID();
    setActivities(target.id,[...(day.activities[target.id]??[]),{id:newId,title,timing:fixedTiming(time),scheduleStatus:status}]);
    const alertDraft=alertDrafts[group.id];
    if(alertDraft?.enabled){
      upsertActivityAlert(newId,title,planDate,time,status,{
        notifyEnabled:true,
        remindBeforeMinutes:alertDraft.remindBeforeMinutes,
        alarmMode:alertDraft.alarmMode,
        soundId:alertDraft.soundId,
      });
      notify?.(isEn ? `Alert enabled for "${title}"` : `تم تفعيل التنبيه لـ «${title}»`);
    }
    setDrafts(current=>({...current,[group.id]:''}));
    setAlertDrafts(current=>({...current,[group.id]:createDefaultAlertDraft(time,false)}));
    setAddingToSlot(null);
  };
  const anchors={...prayers,'بداية العمل':day.workStart,'موعد النوم':day.sleep,'منتصف الليل':'00:00',...Object.fromEntries(slots.map(slot=>[slot.id,slot.start]))};
  const clock24=(time?:string)=>{if(!time)return '';const [h,m]=time.split(':').map(Number);if(!Number.isFinite(h)||!Number.isFinite(m))return '';const period=isEn?(h<12?'AM':'PM'):(h<12?'ص':'م');const hour12=h%12===0?12:h%12;return `${hour12}:${String(m).padStart(2,'0')} ${period}`;};
  const renderSlot=(slot:HalfHourSlot)=>{const items=plannedDay.activities[slot.id]??[];const schedule=activitySchedule(slot.id,items,anchors);return <div key={slot.id} className="half-hour-row"><div className="half-hour-content" data-framed-cards="true">{items.map((item,itemIndex)=>{const startTime=schedule[itemIndex]?.start.time??slot.start;const currentTime=draftTimes[item.id]??startTime;const isAgenda=item.id.startsWith('confirmed:');const confirmed=item.scheduleStatus!=='initial';const cardState=isAgenda?'agenda':(confirmed?'confirmed':'draft');const controlsOpen=!isAgenda && (!confirmed || expandedTimeCardId===item.id);const shownTitle=activityLabel(item.title);const itemAlert=taskSchedules[`dayplan:${item.id}`];return <div className="planned-activity-card" data-card-state={cardState} key={item.id}><div className="planned-activity-main">{editingActivity===item.id?<form className="rename-activity" onSubmit={event=>{event.preventDefault();const title=activityTitleDraft.trim();if(title){setActivities(slot.id,(day.activities[slot.id]??[]).map(activity=>activity.id===item.id?{...activity,title,scheduleStatus:'initial'}:activity));if(itemAlert){upsertActivityAlert(item.id,title,planDate,currentTime,'initial',{notifyEnabled:itemAlert.notifyEnabled!==false,remindBeforeMinutes:itemAlert.remindBeforeMinutes,alarmMode:itemAlert.alarmMode===true,soundId:itemAlert.soundId})}setEditingActivity(null)}}}><input autoFocus aria-label={isEn?'Activity name':'اسم العمل'} value={activityTitleDraft} onChange={event=>setActivityTitleDraft(event.target.value)}/><button type="submit" className="soft-btn">{isEn?'Save':'حفظ'}</button><button type="button" className="icon-btn" onClick={()=>setEditingActivity(null)}>{isEn?'Cancel':'إلغاء'}</button></form>:<div className="planned-activity-title-wrap"><strong>{shownTitle}</strong><div className="day-task-meta-line"><span className="day-task-time-readout"><Clock size={13} aria-hidden="true"/><span>{clock24(currentTime)}</span></span><span className="day-task-meta-sep" aria-hidden="true">·</span><span className={`schedule-badge ${confirmed?'confirmed':'initial'}`}>{confirmed?(isEn?'Confirmed':'مؤكد'):(isEn?'Draft · awaiting confirmation':'مبدئي · بانتظار التأكيد')}</span></div></div>}{!isAgenda&&editingActivity!==item.id&&<div className="planned-activity-head-actions"><button type="button" className="icon-btn" aria-label={isEn?`Rename ${shownTitle}`:`تعديل اسم ${item.title}`} title={isEn?'Rename':'تعديل الاسم'} onClick={()=>{setEditingActivity(item.id);setActivityTitleDraft(item.title)}}><Pencil size={15}/></button><button type="button" className="icon-btn danger" aria-label={isEn?`Delete ${shownTitle}`:`حذف ${item.title}`} title={isEn?'Delete':'حذف'} onClick={()=>{setActivities(slot.id,(day.activities[slot.id]??[]).filter(activity=>activity.id!==item.id));removeActivityAlert(item.id)}}><Trash2 size={15}/></button></div>}</div>{!isAgenda&&onTaskSchedules&&<div className="day-task-alert-strip"><TaskAlertInlineControl title={shownTitle} schedule={itemAlert} defaultDate={planDate} defaultTime={currentTime} showDate={false} showTime={true} onSave={payload=>{if(payload.time!==currentTime){setDraftTimes(current=>({...current,[item.id]:payload.time}));updateActivityTime(slot,item,payload.time)}else if(!confirmed){saveActivity(slot,item,payload.time,'confirmed')}upsertActivityAlert(item.id,item.title,payload.date,payload.time,'confirmed',{notifyEnabled:payload.notifyEnabled,remindBeforeMinutes:payload.remindBeforeMinutes,alarmMode:payload.alarmMode,soundId:payload.soundId});notify?.(isEn?`Alert saved for "${shownTitle}"`:`تم حفظ التنبيه لـ «${item.title}»`)}} onDisable={()=>{upsertActivityAlert(item.id,item.title,planDate,currentTime,confirmed?'confirmed':'initial',{notifyEnabled:false,remindBeforeMinutes:itemAlert?.remindBeforeMinutes,alarmMode:false,soundId:itemAlert?.soundId});notify?.(isEn?`Alert muted for "${shownTitle}"`:`تم إيقاف التنبيه لـ «${item.title}»`)}}/></div>}{isAgenda?<div className="day-task-agenda-foot">{item.scheduleStatus==='confirmed'?(isEn?'Confirmed':'موعد مؤكد'):(isEn?'Tentatively scheduled':'مرتّب مبدئيًا')}{isEn?' from Agenda':' من الأجندة'}</div>:controlsOpen?<div className="planned-activity-controls"><div className="day-task-controls-head"><label><span>{isEn?'Activity time · ':'وقت النشاط · '}<strong className="time-text">{clock24(currentTime)}</strong></span></label>{confirmed&&<button type="button" className="day-task-collapse-btn" onClick={()=>setExpandedTimeCardId(null)}><ChevronUp size={14} aria-hidden="true"/> {isEn?'Close':'إغلاق'}</button>}</div><TaskTimeSelect value={currentTime} label={isEn?`Time for ${shownTitle}`:`وقت ${item.title}`} onChange={value=>{setDraftTimes(current=>({...current,[item.id]:value}));updateActivityTime(slot,item,value)}}/><div className="activity-actions"><button type="button" className="soft-btn" onClick={()=>saveActivity(slot,item,currentTime,'initial')}>{isEn?'Save Draft':'حفظ مبدئي'}</button><button type="button" className="primary" onClick={()=>saveActivity(slot,item,currentTime,'confirmed')}>{confirmed?(isEn?'Confirm Time':'تأكيد التوقيت'):(isEn?'Confirm Schedule':'تأكيد الجدولة')}</button></div></div>:<div className="day-task-compact-bar"><span className="day-task-compact-hint">{isEn?'Scheduled in your day':'مُثبّت في جدول يومك'}</span><button type="button" className="day-task-edit-time-btn" onClick={()=>setExpandedTimeCardId(item.id)}><Clock size={13} aria-hidden="true"/> {isEn?'Edit time':'تعديل الوقت'} <ChevronDown size={14} aria-hidden="true"/></button></div>}</div>})}</div></div>};
  const dueTasks=scheduledTasksForDate(scheduledTasks,planDate);
  const syncTrackingRecord=(date:string)=>{
    const scheduled=scheduledTasksForDate(scheduledTasks,date);
    const forDatePlan=buildPlannedDay(date);
    const trackPlan:DayPlan=confirmedOnlyPlan(forDatePlan);
    const record=createDayRecord(date,slots,trackPlan,anchors,[...dailyTasks,...scheduled],records[date]);
    record.items=record.items.map(item=>{const task=scheduled.find(task=>item.id===`extra:${task.id}`);return task?{...item,period:task.period==='monthly'?'من خطة الشهر':'من خطة الأسبوع',status:isTaskDone(task)?'done':item.status==='deferred'?'deferred':'pending'}:item});
    onRecords({...records,[date]:{...record,openingMessage,resolveMessage}});
    setSelectedDate(date);
  };
  const canStartTracking=!(invalidOrder || (automatic && locationTimes.loading));

  // نسخ خطة أقرب يوم سابق: الطريقة التي تبقى بها الروتين اليومي بلا جعل الخطة عامة.
  const carrySource=previousPlanDate(plansProp,planDate);
  const [planNotice,setPlanNotice]=useState('');
  const dateLabel=(key:string)=>new Intl.DateTimeFormat(isEn?'en-US':'ar-EG-u-nu-latn',{day:'numeric',month:'long'}).format(new Date(`${key}T12:00:00`));
  const carryPlanForward=()=>{
    const result=carryForwardPlan(plansProp,taskSchedules??{},planDate);
    const sourceLabel=result.source?dateLabel(result.source):'';
    if(result.status==='no-source'){setPlanNotice(isEn?'No earlier plan to copy.':'لا توجد خطة في يوم سابق لنسخها.');return}
    if(result.status==='nothing-new'){setPlanNotice(isEn?`Everything in the ${sourceLabel} plan is already here.`:`كل أعمال خطة ${sourceLabel} موجودة هنا بالفعل.`);return}
    onPlan(planDate,result.plans[planDate]);
    if(onTaskSchedules)onTaskSchedules(result.schedules);
    const copied=result.copied===1?(isEn?'one activity':'عمل واحد'):(isEn?`${result.copied} activities`:`${result.copied} أعمال`);
    const skipped=result.skipped?(isEn?` · ${result.skipped} already here`:` · ${result.skipped} موجودة هنا بالفعل`):'';
    setPlanNotice(isEn?`Copied ${copied} from ${sourceLabel}${skipped}.`:`نُسخ ${copied} من خطة ${sourceLabel}${skipped}.`);
  };

  const renderLocationAlert=()=>(
    <section className="day-location-alert" role="alert">
      <div className="day-location-alert-head">
        <MapPin size={20} aria-hidden="true"/>
        <div>
          <strong>{isEn ? 'Location is off' : 'الموقع غير مفعّل'}</strong>
          <p>{isEn ? 'Enable location to calculate prayer times automatically for your day.' : 'فعّل الموقع لحساب أوقات الصلوات تلقائيًا في يومك.'}</p>
        </div>
      </div>
      {(locError || centralLocation.error) && <p className="day-location-alert-err">{localizeLocationMessage(locError || centralLocation.error || '', isEn)}</p>}
      <div className="day-location-alert-actions">
        <button type="button" className="primary" disabled={locBusy} onClick={()=>{void enableLocation()}}>
          {locBusy
            ? (isEn ? 'Enabling location…' : 'جارٍ تفعيل الموقع…')
            : centralLocation.permanentlyDenied
              ? (isEn ? 'Open Location Settings' : 'فتح إعدادات الموقع')
              : (isEn ? 'Enable Location' : 'تفعيل الموقع')}
        </button>
        <button type="button" className="soft-btn" onClick={()=>setManualCityOpen(v=>!v)}>
          {manualCityOpen
            ? (isEn ? 'Hide city picker' : 'إخفاء اختيار المدينة')
            : (isEn ? 'Choose city manually' : 'اختيار المدينة يدويًا')}
        </button>
      </div>
      {manualCityOpen && <div className="day-location-manual-wrap">
        <PrayerLocationPicker location={savedLocation} onChange={loc=>{onPrayerLocation(loc);if(loc){setManualCityOpen(false);locationTimes.refresh()}}}/>
      </div>}
    </section>
  );

  return <div className="day-planner">
    {tab==='home' ? (
      <section className="day-entry-screen" aria-label={isEn ? 'My Day with Allah' : 'يومي مع الله'}>
        <h1 className="day-entry-title">{isEn ? 'My Day with Allah' : 'يومي مع الله'}</h1>
        <div className="day-entry-actions" role="group" aria-label={isEn ? 'My Day with Allah options' : 'خيارات يومي مع الله'}>
          <button type="button" className="day-entry-btn day-entry-btn-primary" onClick={openPlan}>
            <CalendarCheck2 size={24} aria-hidden="true"/>
            <span>{isEn ? 'Daily Planning' : 'تخطيط يومي'}</span>
          </button>
          <button type="button" className="day-entry-btn" onClick={openTrack}>
            <CheckCircle2 size={24} aria-hidden="true"/>
            <span>{isEn ? 'Track Today' : 'متابعة اليوم'}</span>
          </button>
        </div>
        {!locationEnabled && renderLocationAlert()}
      </section>
    ) : (
      <>
        <div className="day-view-switch day-view-switch-compact" aria-label={isEn ? 'My Day with Allah view' : 'عرض يومي مع الله'}>
          <button type="button" aria-pressed={tab==='plan'} className={tab==='plan'?'selected':''} onClick={openPlan}>{isEn ? 'Daily Planning' : 'تخطيط يومي'}</button>
          <button type="button" aria-pressed={tab==='track'} className={tab==='track'?'selected':''} onClick={openTrack}>{isEn ? 'Track Today' : 'متابعة اليوم'}</button>
        </div>

        {tab==='track' ? (
          <DayTracker records={records} date={selectedDate} today={today} onDate={setSelectedDate} onRecords={onRecords} onPlan={openPlan} onStartTracking={syncTrackingRecord} canStartTracking={canStartTracking}/>
        ) : (
          <div className="day-plan-content">
            {!locationEnabled && !hasPrayerTimes && renderLocationAlert()}
            {dueTasks.length>0&&<section className="weekly-due" role="status" aria-live="polite"><h2>{isEn ? 'Reminder: You have tasks scheduled for today' : 'تذكير: لديك مهام مجدولة لليوم'}</h2><p>{isEn ? 'Keep these tasks in mind as you plan your day.' : 'راعِ هذه المهام عند ترتيب يومك.'}</p><ul>{dueTasks.map(task=><li key={task.id}><span className={isTaskDone(task)?'completed':''}>{task.title}</span> · {task.period==='monthly'?(isEn?'From monthly plan':'من خطة الشهر'):(isEn?'From weekly plan':'من خطة الأسبوع')}{isTaskDone(task)&&(isEn?' · Completed':' · مكتملة')}</li>)}</ul>{dueTasks.some(task=>task.period==='weekly')&&<button type="button" className="soft-btn" onClick={onWeek}>{isEn ? 'Review Weekly Plan' : 'مراجعة خطة الأسبوع'}</button>} {dueTasks.some(task=>task.period==='monthly')&&<button type="button" className="soft-btn" onClick={onMonth}>{isEn ? 'Review Monthly Plan' : 'مراجعة خطة الشهر'}</button>}</section>}
            <div className="day-start-bar">
              <div>
                <strong>{isEn ? `Plan for ${new Intl.DateTimeFormat('en-US',{day:'numeric',month:'long',year:'numeric'}).format(new Date(`${planDate}T12:00:00`))}` : `خطة ${new Intl.DateTimeFormat('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric'}).format(new Date(`${planDate}T12:00:00`))}`}</strong>
                <label>{isEn ? 'Plan date' : 'تاريخ الخطة'}<input type="date" value={planDate} onChange={event=>{const next=event.target.value;if(isDateKey(next)){setPlanDate(next);setPlanNotice('')}}}/></label>
                <div className="day-plan-date-actions">
                  {planDate!==today && <button type="button" className="soft-btn" onClick={()=>{setPlanDate(today);setPlanNotice('')}}>{isEn ? 'Back to today' : 'اليوم'}</button>}
                  <button
                    type="button"
                    className="soft-btn day-plan-carry-btn"
                    disabled={!carrySource}
                    title={carrySource ? (isEn ? `Copies the plan of ${dateLabel(carrySource)} into this day` : `ينسخ خطة ${dateLabel(carrySource)} إلى هذا اليوم`) : (isEn ? 'No earlier plan to copy' : 'لا توجد خطة في يوم سابق لنسخها')}
                    onClick={carryPlanForward}
                  >
                    <CopyPlus size={15} aria-hidden="true"/>
                    {carrySource ? (isEn ? `Copy ${dateLabel(carrySource)} plan` : `نسخ خطة ${dateLabel(carrySource)}`) : (isEn ? 'Copy yesterday’s plan' : 'نسخ خطة أمس')}
                  </button>
                </div>
              </div>
            </div>
            <div className="day-plan-state-notes">
              {!carrySource && <p className="day-plan-note">{isEn ? 'No plan on an earlier day to copy yet. Add activities here, and they become what tomorrow’s copy starts from.' : 'لا توجد خطة في يوم سابق لنسخها بعد. أضف أعمال هذا اليوم، وستكون هي ما يُنسخ غدًا.'}</p>}
              {carrySource && carrySource!==dateKeyOffset(planDate,-1) && <p className="day-plan-note">{isEn ? `Yesterday has no plan; the copy comes from the ${dateLabel(carrySource)} plan.` : `أمس لا يحتوي خطة؛ النسخ سيكون من خطة ${dateLabel(carrySource)}.`}</p>}
              {planDate<today && <p className="day-plan-note">{isEn ? `You are editing a past day (${dateLabel(planDate)}). Changes here do not touch today’s plan.` : `أنت تعدّل خطة يوم مضى (${dateLabel(planDate)}). التعديلات هنا لا تمسّ خطة اليوم.`}</p>}
              {planDate>today && <p className="day-plan-note">{isEn ? 'This is a future plan. It appears in the agenda and in tracking on its own day.' : 'هذه خطة يوم قادم. تظهر في الأجندة والمتابعة في يومها.'}</p>}
              {!planHasContent(day) && <p className="day-plan-empty">{isEn ? 'No plan for this day yet. Add an activity from any period below, or copy an earlier day’s plan.' : 'لا خطة لهذا اليوم بعد. أضف عملًا من أي فترة أدناه، أو انسخ خطة يوم سابق.'}</p>}
              {planNotice && <p className="day-plan-note" role="status">{planNotice}</p>}
            </div>
            <details className="panel day-settings" open={settingsOpen} onToggle={event=>setSettingsOpen(event.currentTarget.open)}>
              <summary><Clock size={18}/> {isEn ? 'Your daily times & customization' : 'مواقيت يومك وتخصيصه'}</summary>
              <div className="prayer-location-controls"><label><input type="checkbox" checked={automatic} onChange={e=>setAutomatic(e.target.checked)}/> {isEn ? 'Calculate prayer times automatically from my location' : 'تحديد المواقيت تلقائيًا حسب موقعي'}</label>{automatic && <button type="button" className="soft-btn" disabled={locationTimes.loading} onClick={locationTimes.refresh}>{isEn ? 'Refresh Location & Times' : 'تحديث الموقع والمواقيت'}</button>}</div>{automatic && <p role="status" className="muted small">{locationTimes.status}</p>}{automatic && <PrayerLocationPicker location={savedLocation} onChange={onPrayerLocation}/>}<div className="prayer-grid">{['الفجر','الشروق','الظهر','العصر','المغرب','العشاء'].map(n=>{const sunrise=n==='الشروق';return <label className={sunrise?'prayer prayer-sunrise':'prayer'} key={n}><span className="prayer-name">{prayerLabel(n)}</span>{sunrise&&<span className="prayer-tag">{isEn ? 'Not a prayer' : 'ليس صلاة'}</span>}<input type="time" dir="ltr" readOnly={automatic} aria-label={isEn ? `${prayerLabel(n)} time` : `وقت ${n}`} value={prayers[n]||''} onChange={e=>onPrayer(n,e.target.value)}/><span className="prayer-time-text">{clock24(prayers[n])}</span></label>})}</div>
              <div className="form-grid personal-times"><label>{isEn ? 'Work or study start' : 'بداية العمل أو الدراسة'}<input type="time" dir="ltr" value={day.workStart} onChange={e=>onPlan(planDate,{...day,workStart:e.target.value})}/></label><label>{isEn ? 'Bedtime' : 'موعد النوم'}<input type="time" dir="ltr" value={day.sleep} onChange={e=>onPlan(planDate,{...day,sleep:e.target.value})}/></label></div>
              {invalidOrder && <p role="alert" className="schedule-warning">{isEn ? 'Check prayer time order: Fajr, Sunrise, Dhuhr, Asr, Maghrib, then Isha.' : 'راجع ترتيب المواقيت: الفجر، ثم الشروق، ثم الظهر والعصر والمغرب والعشاء.'}</p>}
              {workConflict && <p role="alert" className="schedule-warning">{isEn ? 'Work start is suggested between Sunrise and Dhuhr; adjust if needed.' : 'العمل مقترح بين الشروق والظهر؛ عدّل إن لزم.'}</p>}
            </details>
            <div className="section-title" id="day-timeline"><span className="eyebrow">{isEn ? 'From before Fajr to end of day' : 'من قبل الفجر إلى نهاية اليوم'}</span><h2>{isEn ? 'A day planned around prayer' : 'خطة مرتبة حول الصلاة'}</h2></div>
            {prayerGroups.length===0?<p className="schedule-warning" role="status">{isEn ? 'Enable location or set prayer times to view your daily schedule.' : 'فعّل الموقع أو اضبط مواقيت الصلاة لعرض الجدول اليومي.'}</p>:<div className="prayer-timeline">{displayGroups.map(group=><section className="prayer-interval" key={group.id}>
              {group.id==='before-fajr'?<header className="prayer-interval-heading"><Sun size={18}/><div><h3>{isEn ? 'Before Fajr' : 'قبل الفجر'}</h3><span>{timeLabel(group.time, locale)} – {timeLabel(prayers['الفجر'], locale)} · {isEn ? '30 mins' : 'نصف ساعة'}</span></div></header>:<><div className="fixed-prayer-bar" aria-label={isEn ? `${prayerLabel(group.name)} prayer from ${group.time} to ${offsetTime(group.time,30)}` : `موعد صلاة ${group.name} من ${group.time} حتى ${offsetTime(group.time,30)}`}><span className="prayer-bar-kicker">{isEn ? 'Prayer Time' : 'موعد الصلاة'}</span><Sun size={21}/><strong>{isEn ? `${prayerLabel(group.name)} Prayer` : `صلاة ${group.name}`}</strong><time>{timeLabel(group.time, locale)} – {timeLabel(offsetTime(group.time,30), locale)}</time><span className="prayer-bar-duration">{isEn ? '30 min' : '٣٠ دقيقة'}</span></div><header className="prayer-interval-heading"><div><h3>{isEn ? `After ${prayerLabel(group.name)}` : `بعد ${group.name}`}</h3><span>{isEn ? `Until ${prayerLabel(group.next)} · Suggested activities & times` : `حتى صلاة ${group.next} · الأعمال المقترحة وأوقاتها`}</span></div></header>{group.id==='after-fajr'&&prayers['الشروق']&&<p className="prayer-note sunrise-marker">{isEn ? `Sunrise · ${timeLabel(prayers['الشروق'], locale)} · Duha prayer can be scheduled after sunrise` : `الشروق · ${timeLabel(prayers['الشروق'])} · يمكن جدولة الضحى بعد ارتفاع الشمس`}</p>}</>}
              <div className="half-hour-list" data-framed-cards="true">{group.slots.map(slot=>{const items=plannedDay.activities[slot.id]??[];if(!items.length)return null;return <Fragment key={slot.id}>{group.id==='after-fajr'&&prayers['الشروق']&&prayers['الشروق']>=slot.start&&prayers['الشروق']<slot.end&&<p className="sunrise-in-slot">{isEn ? `Sunrise · ${timeLabel(prayers['الشروق'], locale)}` : `الشروق · ${timeLabel(prayers['الشروق'])}`}</p>}{renderSlot(slot)}</Fragment>})}</div>
              {addingToSlot===group.id?(()=>{const activeTime=draftTimes[group.id]??group.slots[0]?.start??'';const quickTimes=group.slots.slice(0,4).map(s=>s.start);const activeAlert=alertDrafts[group.id]??createDefaultAlertDraft(activeTime,false);return <form className="planned-activity-add group-activity-add task-composer-card" data-source-kind="daily" onSubmit={event=>{event.preventDefault();addGroupActivity(group,'confirmed')}}><div className="task-composer-head"><div className="task-composer-identity"><span className="task-composer-icon" aria-hidden="true"><CalendarDays size={16}/></span><strong className="task-composer-title">{isEn ? 'New Activity for This Period' : 'إضافة عمل لهذه الفترة'}</strong></div><span className="task-composer-badge">{isEn ? 'My Day' : 'يومي مع الله'}</span></div><label className="task-composer-field"><span>{isEn ? 'Activity' : 'العمل'}</span><input className="task-composer-title-input" autoFocus required value={drafts[group.id]??''} onChange={event=>setDrafts(current=>({...current,[group.id]:event.target.value}))} placeholder={isEn ? 'e.g., Recite a page of Quran or finish a focused task' : 'مثلًا: قراءة ورد من القرآن أو إنجاز مهمة مركّزة'}/></label>{quickTimes.length>0&&<div className="task-composer-chips" role="group" aria-label={isEn ? 'Quick times' : 'أوقات سريعة'}><span className="task-composer-chips-label">{isEn ? 'Quick time:' : 'وقت سريع:'}</span>{quickTimes.map(t=><button key={t} type="button" className={`task-composer-chip${activeTime===t?' is-selected':''}`} onClick={()=>setDraftTimes(current=>({...current,[group.id]:t}))}>{clock24(t)}</button>)}</div>}<div className="task-composer-row"><label className="task-composer-field"><span>{isEn ? 'Exact Time' : 'توقيت دقيق'}</span><TaskTimeSelect value={activeTime} label={isEn ? 'Activity time' : 'وقت العمل'} onChange={value=>setDraftTimes(current=>({...current,[group.id]:value}))}/></label></div>{onTaskSchedules&&<TaskAlertComposerField draft={{...activeAlert,time:activeTime}} showTime={false} labelPrefix={isEn?'activity alert':'تنبيه العمل'} onChange={next=>setAlertDrafts(current=>({...current,[group.id]:next}))}/>}<div className="task-composer-actions"><button type="submit" className="task-composer-submit"><Plus size={16} aria-hidden="true"/> {isEn ? 'Add & Confirm' : 'إضافة وتأكيد'}</button><div className="task-composer-secondary"><button type="button" className="task-composer-ghost" onClick={()=>addGroupActivity(group,'initial')}>{isEn ? 'Add Draft' : 'إضافة مبدئية'}</button><button type="button" className="task-composer-ghost" onClick={()=>setAddingToSlot(null)}>{isEn ? 'Cancel' : 'إلغاء'}</button></div></div></form>;})():<button type="button" className="add-half-hour group-add-trigger" onClick={()=>{const defaultT=group.slots[0]?.start??'';setAddingToSlot(group.id);setDraftTimes(current=>({...current,[group.id]:defaultT}));setAlertDrafts(current=>({...current,[group.id]:createDefaultAlertDraft(defaultT,false)}))}}><Plus size={16}/> {isEn ? 'Add activity to this period' : 'إضافة عمل للفترة'}</button>}
            </section>)}</div>}
            {scheduleNotice&&<p className="schedule-warning" role="alert">{scheduleNotice}</p>}
          </div>
        )}
      </>
    )}
    {message && <DayMessage kind={message} onClose={()=>{
      if(message==='opening'){
        setTab('plan');
        window.setTimeout(()=>document.getElementById('day-timeline')?.scrollIntoView({behavior:'smooth',block:'start'}),120);
      }else if(message==='resolve'){
        if(selectedDate===today && !records[selectedDate] && canStartTracking){
          syncTrackingRecord(selectedDate);
        }
      }
      setMessage(null);
    }}/>}
    <LocationQuickModal
      open={locModalOpen}
      onClose={()=>setLocModalOpen(false)}
      currentPrayerLocation={savedLocation}
      onPrayerLocation={loc=>{onPrayerLocation(loc);if(loc){setManualCityOpen(false);locationTimes.refresh()}}}
      initialIssue={locModalIssue}
    />
  </div>;
}
