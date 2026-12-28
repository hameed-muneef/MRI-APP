import {useState} from 'react';
import {CalendarDays,Clock,Moon} from 'lucide-react';
import {timeLabel} from './day-timing';
import {setPrayerStatus,setTrackedStatus,prayerNames,prayerStatusLabels,type DayRecords,type PrayerStatus} from './day-tracking';
import {hijriDate} from './hijri';
import {useHijriOffset} from './hijri-offset';
import DayReview from './DayReview';
import {useLocale} from './i18n/locale';

const PRAYER_EN: Record<string,string> = {
  'الفجر': 'Fajr',
  'الظهر': 'Dhuhr',
  'العصر': 'Asr',
  'المغرب': 'Maghrib',
  'العشاء': 'Isha',
};

const PRAYER_STATUS_EN: Record<PrayerStatus,string> = {
  ontime: 'On Time',
  late: 'Late',
  missed: 'Missed',
  excused: 'Excused',
};

type Props={records:DayRecords;date:string;today:string;onDate:(date:string)=>void;onRecords:(records:DayRecords)=>void;onPlan:()=>void;onStartTracking:(date:string)=>void;canStartTracking?:boolean};
export default function DayTracker({records,date,today,onDate,onRecords,onPlan,onStartTracking,canStartTracking=true}:Props) {
  const locale=useLocale();
  const isEn=locale==='en';
  const hijriOffset=useHijriOffset();
  const numLoc=isEn?'en-US':'ar-EG-u-nu-latn';
  const [hideDone,setHideDone]=useState(false);
  const record=records[date];
  const items=record?.items??[];
  const done=items.filter(item=>item.status==='done').length;
  const deferred=items.filter(item=>item.status==='deferred').length;
  const visible=items.filter(item=>!hideDone || item.status!=='done');
  const statuses=record?.prayers??{};
  const logPrayer=(name:string,current:PrayerStatus|undefined)=>{
    onRecords(setPrayerStatus(records,date,name,current??null));
  };
  const formattedDate=new Intl.DateTimeFormat(numLoc,{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(`${date}T12:00:00`));
  const prayerLog=<section className="prayer-log" aria-label={isEn?'Prayer Status':'حالة الصلوات'}>
    <h3><Moon size={17}/> {isEn?'Prayer Status':'حالة الصلوات'}</h3>
    <p className="muted small">{isEn?'Log your prayers if you wish.':'سجّل صلاتك إن شئت.'}</p>
    <div className="prayer-log-grid">{prayerNames.map(name=>{
      const current=statuses[name];
      const displayName=isEn?(PRAYER_EN[name]??name):name;
      return <div className="prayer-log-row" key={name}><span>{displayName}</span><div className="prayer-log-options" role="group" aria-label={isEn?`${displayName} prayer status`:`حالة صلاة ${name}`}>{(Object.keys(prayerStatusLabels) as PrayerStatus[]).map(status=><button key={status} type="button" className={`prayer-chip${current===status?' selected':''}`} aria-pressed={current===status} onClick={()=>logPrayer(name,current===status?undefined:status)}>{isEn?PRAYER_STATUS_EN[status]:prayerStatusLabels[status]}</button>)}</div></div>;
    })}</div>
  </section>;
  return <section className="day-tracker" aria-label={isEn?'Daily Tracking':'متابعة أعمال اليوم'}>
    <div className="tracking-header">
      <div>
        <span className="eyebrow">{date===today?(isEn?'Today’s Tracking':'متابعة اليوم'):(isEn?'Past Day Log':'سجل يوم سابق')}</span>
        <h2><CalendarDays size={22}/>{formattedDate}</h2>
        <span className="hijri-date">{hijriDate(date,locale,hijriOffset)}</span>
        <p>{isEn?'Pick any earlier day to review what was logged.':'اختر أي يوم سابق لمراجعة ما سُجّل فيه.'}</p>
      </div>
      <label>{isEn?'Tracking Date':'تاريخ المتابعة'}<input type="date" aria-label={isEn?'Tracking Date':'تاريخ المتابعة'} max={today} value={date} onChange={e=>{if(/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)&&e.target.value<=today)onDate(e.target.value)}}/></label>
    </div>
    <div className="tracking-toolbar">
      {date===today && <button type="button" className="primary" disabled={!canStartTracking} onClick={()=>onStartTracking(date)}>{record?(isEn?'Refresh Today’s Tracking':'تحديث متابعة اليوم'):(isEn?'Start Today’s Tracking':'ابدأ متابعة اليوم')}</button>}
      <button type="button" className="soft-btn" onClick={onPlan}>{date===today?(isEn?'Edit Today’s Plan':'تعديل خطة اليوم'):(isEn?'Plan Current Day':'تخطيط اليوم الحالي')}</button>
    </div>
    {prayerLog}
    {!record ? <div className="tracking-empty"><CalendarDays size={30}/><h3>{date===today?(isEn?'Start tracking your day now':'ابدأ متابعة يومك الآن'):(isEn?'No tracking log saved for this date':'لا توجد متابعة محفوظة لهذا التاريخ')}</h3><p>{date===today?(isEn?'Your checklist is built automatically from your daily plan and scheduled tasks.':'تُجهَّز قائمة أعمال اليوم تلقائيًا من خطتك اليومية ومهامك المجدولة.'):(isEn?'A dedicated log is saved once you start tracking a day.':'تُحفظ قائمة مستقلة عندما تبدأ متابعة اليوم.')}</p>{date===today && <button type="button" className="primary" disabled={!canStartTracking} onClick={()=>onStartTracking(date)}>{isEn?'Start Today’s Tracking':'ابدأ متابعة اليوم'}</button>}</div> : <>
      <div className="tracking-progress">
        <div>
          <strong>{isEn?`Completed ${done} of ${items.length} activities`:`أنجزت ${done.toLocaleString(numLoc)} من ${items.length.toLocaleString(numLoc)} نشاطًا`}</strong>
          <span>{isEn?`${deferred} deferred · ${items.length-done-deferred} remaining`:`${deferred.toLocaleString(numLoc)} مؤجل · ${(items.length-done-deferred).toLocaleString(numLoc)} متبقٍ`}</span>
        </div>
        <progress aria-label={isEn?'Daily progress':'تقدم أعمال اليوم'} value={done} max={items.length||1}/>
        <label><input type="checkbox" checked={hideDone} onChange={e=>setHideDone(e.target.checked)}/> {isEn?'Hide completed':'إخفاء المكتمل'}</label>
      </div>
      <ul className="tracking-list">{visible.map(item=><li key={item.id} className={`tracking-item tracking-${item.status}`}><label className="task-main"><input type="checkbox" aria-label={isEn?`Done: ${item.title}`:`تم: ${item.title}`} checked={item.status==='done'} onChange={e=>onRecords(setTrackedStatus(records,date,item.id,e.target.checked?'done':'pending'))}/><span><strong>{item.title}</strong><small>{item.period}</small></span></label><span className="tracking-status">{item.status==='done'?(isEn?'Completed':'مكتمل'):item.status==='deferred'?(isEn?'Deferred':'مؤجل'):(isEn?'Pending':'لم يكتمل بعد')}</span><div className="tracking-item-footer"><span><Clock size={13}/>{item.start?`${timeLabel(item.start)} ${item.startDay} — ${timeLabel(item.end)} ${item.endDay}`:(isEn?'No fixed time':'دون موعد محدد')}{item.duration>0&&(isEn?` · ${item.duration} min`:` · ${item.duration.toLocaleString(numLoc)} دقيقة`)}</span>{item.status!=='done' && <button className="icon-btn" aria-label={isEn?`${item.status==='deferred'?'Un-defer':'Defer'} ${item.title}`:`${item.status==='deferred'?'إلغاء تأجيل':'تأجيل'} ${item.title}`} onClick={()=>onRecords(setTrackedStatus(records,date,item.id,item.status==='deferred'?'pending':'deferred'))}>{item.status==='deferred'?(isEn?'Undo Defer':'إلغاء التأجيل'):(isEn?'Defer':'تأجيل')}</button>}</div></li>)}</ul>
      {visible.length===0 && <p className="tracking-empty">{items.length===0?(isEn?'No activities in this list. Add activities to your plan then refresh today’s tracking.':'لا توجد أعمال في هذه القائمة. أضف أعمالًا إلى خطتك ثم حدّث متابعة اليوم.'):(isEn?'All displayed activities are completed. Uncheck “Hide completed” to review them.':'أكملت جميع الأعمال المعروضة. يمكنك إظهار المكتمل لمراجعتها.')}</p>}
      <DayReview records={records} date={date} onRecords={onRecords}/>
    </>}
    <p className="muted small">{isEn?'Logs are stored locally on this device. Editing today’s plan never alters earlier days.':'السجل محفوظ في هذا المتصفح على هذا الجهاز. تعديل خطة اليوم لا يغيّر سجلات الأيام السابقة.'}</p>
  </section>;
}
