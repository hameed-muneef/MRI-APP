import {useState} from 'react';
import {CalendarDays,Clock,Moon} from 'lucide-react';
import {timeLabel} from './day-timing';
import {setPrayerStatus,setTrackedStatus,prayerNames,prayerStatusLabels,type DayRecords,type PrayerStatus} from './day-tracking';
import {hijriDate} from './hijri';
import DayReview from './DayReview';

type Props={records:DayRecords;date:string;today:string;onDate:(date:string)=>void;onRecords:(records:DayRecords)=>void;onPlan:()=>void;onStartTracking:(date:string)=>void;canStartTracking?:boolean};
export default function DayTracker({records,date,today,onDate,onRecords,onPlan,onStartTracking,canStartTracking=true}:Props) {
  const [hideDone,setHideDone]=useState(false);
  const record=records[date];
  const items=record?.items??[];
  const done=items.filter(item=>item.status==='done').length;
  const deferred=items.filter(item=>item.status==='deferred').length;
  const visible=items.filter(item=>!hideDone || item.status!=='done');
  const statuses=record?.prayers??{};
  const logPrayer=(name:string,current:PrayerStatus|undefined)=>{
    // نقرة على الحالة المسجلة تُلغيها وتعود إلى «غير معروف» دون حكم على الصلاة.
    onRecords(setPrayerStatus(records,date,name,current??null));
  };
  const prayerLog=<section className="prayer-log" aria-label="حالة الصلوات">
    <h3><Moon size={17}/> حالة الصلوات</h3>
    <p className="muted small">سجّل صلاتك إن شئت.</p>
    <div className="prayer-log-grid">{prayerNames.map(name=>{
      const current=statuses[name];
      return <div className="prayer-log-row" key={name}><span>{name}</span><div className="prayer-log-options" role="group" aria-label={`حالة صلاة ${name}`}>{(Object.keys(prayerStatusLabels) as PrayerStatus[]).map(status=><button key={status} type="button" className={`prayer-chip${current===status?' selected':''}`} aria-pressed={current===status} onClick={()=>logPrayer(name,current===status?undefined:status)}>{prayerStatusLabels[status]}</button>)}</div></div>;
    })}</div>
  </section>;
  return <section className="day-tracker" aria-label="متابعة أعمال اليوم">
    <div className="tracking-header"><div><span className="eyebrow">{date===today?'متابعة اليوم':'سجل يوم سابق'}</span><h2><CalendarDays size={22}/>{new Intl.DateTimeFormat('ar-EG-u-nu-latn',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(`${date}T12:00:00`))}</h2><span className="hijri-date">{hijriDate(date)}</span><p>اختر أي يوم سابق لمراجعة ما سُجّل فيه.</p></div><label>تاريخ المتابعة<input type="date" aria-label="تاريخ المتابعة" max={today} value={date} onChange={e=>{if(/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)&&e.target.value<=today)onDate(e.target.value)}}/></label></div>
    <div className="tracking-toolbar">
      {date===today && <button type="button" className="primary" disabled={!canStartTracking} onClick={()=>onStartTracking(date)}>{record?'تحديث متابعة اليوم':'ابدأ متابعة اليوم'}</button>}
      <button type="button" className="soft-btn" onClick={onPlan}>{date===today?'تعديل خطة اليوم':'تخطيط اليوم الحالي'}</button>
    </div>
    {prayerLog}
    {!record ? <div className="tracking-empty"><CalendarDays size={30}/><h3>{date===today?'ابدأ متابعة يومك الآن':'لا توجد متابعة محفوظة لهذا التاريخ'}</h3><p>{date===today?'تُجهَّز قائمة أعمال اليوم تلقائيًا من خطتك اليومية ومهامك المجدولة.':'تُحفظ قائمة مستقلة عندما تبدأ متابعة اليوم.'}</p>{date===today && <button type="button" className="primary" disabled={!canStartTracking} onClick={()=>onStartTracking(date)}>ابدأ متابعة اليوم</button>}</div> : <>
      <div className="tracking-progress"><div><strong>أنجزت {done.toLocaleString('ar-EG-u-nu-latn')} من {items.length.toLocaleString('ar-EG-u-nu-latn')} نشاطًا</strong><span>{deferred.toLocaleString('ar-EG-u-nu-latn')} مؤجل · {(items.length-done-deferred).toLocaleString('ar-EG-u-nu-latn')} متبقٍ</span></div><progress aria-label="تقدم أعمال اليوم" value={done} max={items.length||1}/><label><input type="checkbox" checked={hideDone} onChange={e=>setHideDone(e.target.checked)}/> إخفاء المكتمل</label></div>
      <ul className="tracking-list">{visible.map(item=><li key={item.id} className={`tracking-item tracking-${item.status}`}><label className="task-main"><input type="checkbox" aria-label={`تم: ${item.title}`} checked={item.status==='done'} onChange={e=>onRecords(setTrackedStatus(records,date,item.id,e.target.checked?'done':'pending'))}/><span><strong>{item.title}</strong><small>{item.period}</small></span></label><span className="tracking-status">{item.status==='done'?'مكتمل':item.status==='deferred'?'مؤجل':'لم يكتمل بعد'}</span><div className="tracking-item-footer"><span><Clock size={13}/>{item.start?`${timeLabel(item.start)} ${item.startDay} — ${timeLabel(item.end)} ${item.endDay}`:'دون موعد محدد'}{item.duration>0&&` · ${item.duration.toLocaleString('ar-EG-u-nu-latn')} دقيقة`}</span>{item.status!=='done' && <button className="icon-btn" aria-label={`${item.status==='deferred'?'إلغاء تأجيل':'تأجيل'} ${item.title}`} onClick={()=>onRecords(setTrackedStatus(records,date,item.id,item.status==='deferred'?'pending':'deferred'))}>{item.status==='deferred'?'إلغاء التأجيل':'تأجيل'}</button>}</div></li>)}</ul>
      {visible.length===0 && <p className="tracking-empty">{items.length===0?'لا توجد أعمال في هذه القائمة. أضف أعمالًا إلى خطتك ثم حدّث متابعة اليوم.':'أكملت جميع الأعمال المعروضة. يمكنك إظهار المكتمل لمراجعتها.'}</p>}
      
      <DayReview records={records} date={date} onRecords={onRecords}/>
    </>}
    <p className="muted small">السجل محفوظ في هذا المتصفح على هذا الجهاز. تعديل خطة اليوم لا يغيّر سجلات الأيام السابقة.</p>
  </section>;
}

