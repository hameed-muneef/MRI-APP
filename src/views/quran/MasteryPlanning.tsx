import {useState} from 'react';
import type {QuranAsset} from '../../quran/types';
import type {MasteryPlan,MasteryStateRoot,VerseRange} from '../../quran-mastery/types';
import {applyCatchUp,catchUpProposal,dashboard,localDay,planNextDate,reshapePlan,revisionQueue} from '../../quran-mastery/planning';
import {SESSION_RECITERS,selectRange} from '../../quran-mastery/services';
import {uid} from '../../id';
import {loadReminders,storeLocalReminder} from '../../notifications/prefs-store';
import type {Reminder} from '../../notifications/types';
import {NOTIFICATIONS_CHANGED_EVENT} from '../../notifications/native-prayer-scheduler';
import {useLocale} from '../../i18n/locale';
import {assessmentLabel,localizedRefLabel,surahDisplayName,weekdayLabel} from './i18n-helpers';

const presets=[['beginner','مبتدئ','Beginner',3,20],['limited','وقت محدود','Limited Time',1,10],['regular','منتظم','Regular',5,30],['full','رحلة القرآن كاملًا','Full Quran Journey',5,45],['revision','المراجعة أولًا','Revision First',3,20]] as const;
const days=[0,1,2,3,4,5,6];
// التاريخ بالحروف يومًا أولًا: 12/08/2026 بتتقري 12 أغسطس عندنا، والحقل الأصلي بيتبع لغة المتصفح.
const deferralDateLabel = (iso: string, isEn: boolean): string => {
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(isEn ? 'en-GB' : 'ar-EG-u-nu-latn', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}).format(date);
};

type Props={asset:QuranAsset;root:MasteryStateRoot;commit:(fn:(r:MasteryStateRoot)=>MasteryStateRoot)=>boolean;open:(range:VerseRange,id:string,resume:undefined,purpose:'new'|'revision')=>void};

export default function MasteryPlanning({asset,root,commit,open}:Props){
  const isEn = useLocale() === 'en';
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
  const [editing,setEditing]=useState<string|null>(null),[title,setTitle]=useState(() => isEn ? 'My Hifz Plan' : 'خطتي للحفظ'),[preset,setPreset]=useState<NonNullable<MasteryPlan['preset']>>('beginner');
  const [surah,setSurah]=useState(1),[from,setFrom]=useState(1),[to,setTo]=useState(7),[target,setTarget]=useState(3),[minutes,setMinutes]=useState(20),[repeat,setRepeat]=useState(3),[reciter,setReciter]=useState(7),[weekdays,setWeekdays]=useState([0,1,2,3,4,5,6]),[timezone,setTimezone]=useState(zone),[limit,setLimit]=useState(3);
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[proposal,setProposal]=useState<ReturnType<typeof catchUpProposal>|null>(null);
  const [reminderTime,setReminderTime]=useState('09:00');
  const metrics=dashboard(root),queue=revisionQueue(root);
  const label=(id:string)=>{const p=root.passages.find(p=>p.id===id);return p?localizedRefLabel(asset,p.range.surah,p.range.ayahStart,p.range.ayahEnd,isEn):id;};
  const save=()=>{try{
    if(!title.trim()||!Number.isInteger(minutes)||minutes<1||minutes>240||!Number.isInteger(repeat)||repeat<1||repeat>100)throw new Error(isEn?'Check the plan title, time budget (1–240 min), and repetitions (1–100).':'راجع الاسم والوقت (1–240 دقيقة) والتكرار (1–100).');
    new Intl.DateTimeFormat('en',{timeZone:timezone});
    const range={surah,ayahStart:from,ayahEnd:to};if(!selectRange(asset,range).length)throw new Error(isEn?'Invalid ayah range.':'نطاق الآيات غير صالح.');
    const previous=root.plans.find(p=>p.id===editing),now=new Date().toISOString();
    const plan:MasteryPlan={...previous,id:editing??uid(),title:title.trim(),range,ranges:preset==='full'?asset.surahs.map(s=>({surah:s.n,ayahStart:1,ayahEnd:s.ayahs})):undefined,mode:'organized',preset,dailyTargetVerses:target,timeBudgetMinutes:minutes,repeatPreset:repeat,weekdays,timezone,reciterId:reciter,revisionLimit:limit,status:previous?.status??'active',schemaVersion:1,createdAt:previous?.createdAt??now,updatedAt:now};
    const next=reshapePlan(root,plan,uid);if(commit(()=>next)){setNotice(isEn?'Plan saved. Only unstarted portions were reshaped; your history and mastery evidence are preserved.':'حُفظت الخطة. أعيد تقسيم العمل الذي لم يبدأ فقط؛ التاريخ والأدلة محفوظان.');setEditing(null);setError('');}
  }catch(e){setError(e instanceof Error?e.message:(isEn?'Unable to save plan.':'تعذر إعداد الخطة.'));}};
  const edit=(p:MasteryPlan)=>{setEditing(p.id);setTitle(p.title);setPreset(p.preset??'regular');setSurah(p.range.surah);setFrom(p.range.ayahStart);setTo(p.range.ayahEnd);setTarget(p.dailyTargetVerses);setMinutes(p.timeBudgetMinutes??20);setRepeat(p.repeatPreset);setReciter(p.reciterId??7);setWeekdays(p.weekdays??[0,1,2,3,4,5,6]);setTimezone(p.timezone??zone);setLimit(p.revisionLimit??3);};
  const reminder=async()=>{try{
    const now=new Date(),date=new Date();const [h,m]=reminderTime.split(':').map(Number);date.setHours(h,m,0,0);if(date<=now)date.setDate(date.getDate()+1);
    const {reminders}=await loadReminders();const id='quran-mastery-daily-review';
    const next:Reminder={id,user_id:'',title:isEn?'Hifz Mushaf Review':'مراجعة مصحف الحفظ والإتقان',description:isEn?'Open your review queue to revise due passages.':'افتح قائمة المراجعة للاطلاع على المقاطع المستحقة.',scheduled_at:date.toISOString(),recurrence:'daily',category:'worship',enabled:true,created_at:now.toISOString(),updated_at:now.toISOString()};
    storeLocalReminder([...reminders.filter(r=>r.id!==id),next],true);window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
    setNotice(isEn?'Daily reminder saved. You can adjust it in Notification Settings.':'حُفظ التذكير اليومي. يمكن ضبطه من إعدادات التنبيهات.');
  }catch{setError(isEn?'Unable to save local reminder.':'تعذر حفظ التذكير المحلي.');}};
  const completionReasonLabel = (reason?: string) => {
    if (!isEn) return reason ?? 'جارية';
    if (reason === 'completed') return 'Completed';
    if (reason === 'interrupted') return 'Paused';
    if (reason === 'abandoned') return 'Ended';
    return 'In Progress';
  };
  return <div className="qm-planning">
    <section className="qm-card" aria-label={isEn ? 'Progress dashboard' : 'لوحة التقدم'}>
      <h3>{isEn ? 'Self-Assessed Progress' : 'تقدم مبني على التقييم الذاتي'}</h3>
      <div className="qm-metrics">
        {(isEn
          ? [['Ayahs Started',metrics.started],['In Progress',metrics.inProgress],['Needs Reinforcement',metrics.weak],['Mastered',metrics.mastered],['Completed Today',metrics.completedToday],['Reviews Due',metrics.due],['Overdue Reviews',metrics.overdue]]
          : [['آيات بدأت',metrics.started],['قيد الحفظ',metrics.inProgress],['بحاجة إلى تثبيت',metrics.weak],['متقن',metrics.mastered],['جلسات مكتملة اليوم',metrics.completedToday],['مراجعات مستحقة',metrics.due],['مراجعات متأخرة',metrics.overdue]]
        ).map(([name,value])=><div key={String(name)}><strong>{value}</strong><span>{name}</span></div>)}
      </div>
      <p>{isEn ? 'Surahs started:' : 'السور التي بدأت:'} {metrics.surahs.map(n=>surahDisplayName(asset,n,isEn)).join(isEn ? ', ' : '، ')||(isEn ? 'None yet' : 'لا توجد بعد')}</p>
      <p>{isEn ? 'Fully mastered surahs:' : 'السور المتقنة كاملة:'} {asset.surahs.filter(s=>Array.from({length:s.ayahs},(_,i)=>i+1).every(a=>root.passages.some(p=>p.range.surah===s.n&&p.range.ayahStart<=a&&p.range.ayahEnd>=a&&root.projections.some(x=>x.passageId===p.id&&x.state==='mastered'))&&!root.passages.some(p=>p.range.surah===s.n&&p.range.ayahStart<=a&&p.range.ayahEnd>=a&&root.projections.some(x=>x.passageId===p.id&&x.state==='needs_reinforcement')))).map(s=>isEn?(s.ename||s.name):s.name).join(isEn ? ', ' : '، ')||(isEn ? 'None yet' : 'لا توجد بعد')}</p>
    </section>

    <details className="qm-card" open={editing?true:undefined}>
      <summary>{editing?(isEn ? 'Edit Current Plan' : 'تعديل الخطة الحالية'):(isEn ? 'Create or Edit a Structured Plan' : 'إنشاء خطة منظمة أو تعديلها')}</summary>
      <div className="qm-fields">
        <label>{isEn ? 'Plan Name' : 'اسم الخطة'}<input value={title} onChange={e=>setTitle(e.target.value)}/></label>
        <label>{isEn ? 'Plan Type' : 'نوع الخطة'}<select value={preset} onChange={e=>{const p=presets.find(p=>p[0]===e.target.value)!;setPreset(p[0]);setTarget(p[3]);setMinutes(p[4]);}}>{presets.map(p=><option value={p[0]} key={p[0]}>{isEn ? p[2] : p[1]}</option>)}</select></label>
        {preset!=='full'&&<>
          <label>{isEn ? 'Surah' : 'سورة الخطة'}<select value={surah} onChange={e=>{const n=Number(e.target.value);setSurah(n);setFrom(1);setTo(asset.surahs.find(s=>s.n===n)?.ayahs??1);}}>{asset.surahs.map(s=><option key={s.n} value={s.n}>{isEn ? (s.ename || s.name) : s.name}</option>)}</select></label>
          <label>{isEn ? 'Start Ayah' : 'بداية الخطة'}<input type="number" min="1" value={from} onChange={e=>setFrom(Number(e.target.value))}/></label>
          <label>{isEn ? 'End Ayah' : 'نهاية الخطة'}<input type="number" min={from} value={to} onChange={e=>setTo(Number(e.target.value))}/></label>
        </>}
        <label>{isEn ? 'Daily Ayah Target' : 'هدف الآيات اليومي'}<input type="number" min="1" max="100" value={target} onChange={e=>setTarget(Number(e.target.value))}/></label>
        <label>{isEn ? 'Daily Minutes' : 'الدقائق المتاحة'}<input type="number" min="1" max="240" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}/></label>
        <label>{isEn ? 'Repeat Count' : 'تكرار الخطة'}<input type="number" min="1" max="100" value={repeat} onChange={e=>setRepeat(Number(e.target.value))}/></label>
        <label>{isEn ? 'Plan Reciter' : 'قارئ الخطة'}<select value={reciter} onChange={e=>setReciter(Number(e.target.value))}>{SESSION_RECITERS.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label>{isEn ? 'Time Zone' : 'المنطقة الزمنية للخطة'}<input value={timezone} onChange={e=>setTimezone(e.target.value)}/></label>
        <label>{isEn ? 'Daily Review Limit' : 'حد المراجعات اليومي'}<input type="number" min="1" max="20" value={limit} onChange={e=>setLimit(Number(e.target.value))}/></label>
      </div>
      <fieldset><legend>{isEn ? 'Plan Days' : 'أيام الخطة'}</legend><div className="qm-chips">{days.map(i=><label className="qm-check" key={i}><input type="checkbox" checked={weekdays.includes(i)} onChange={()=>setWeekdays(weekdays.includes(i)?weekdays.filter(x=>x!==i):[...weekdays,i])}/>{weekdayLabel(i, isEn, true)}</label>)}</div></fieldset>
      <button className="qm-primary" onClick={save}>{isEn ? 'Save Plan' : 'حفظ الخطة'}</button>
      {editing&&<button onClick={()=>setEditing(null)}>{isEn ? 'Cancel Edit' : 'إلغاء التعديل'}</button>}
    </details>
    {error&&<p role="alert" className="qm-error">{error}</p>}{notice&&<p role="status" className="qm-notice">{notice}</p>}

    {root.plans.map(p=>{
      const next=root.passages.filter(x=>x.planId===p.id).sort((a,b)=>a.order-b.order).find(x=>!root.sessions.some(s=>s.passageId===x.id));
      const today=localDay(new Date(),p.timezone??zone),day=planNextDate(root,p);
      return <section className="qm-card" key={p.id}>
        <h3>{p.title}</h3>
        <p>{p.status==='paused'?(isEn ? 'Paused' : 'متوقفة'):p.status==='completed'?(isEn ? 'All portions assigned' : 'انتهى توزيع المقاطع'):(isEn ? 'Active' : 'نشطة')} · {isEn ? `${p.dailyTargetVerses} ayahs · ${p.timeBudgetMinutes??20} min` : `${p.dailyTargetVerses} آيات · ${p.timeBudgetMinutes??20} دقيقة`} · {p.timezone??zone}</p>
        <p>{isEn ? 'Next target:' : 'الهدف التالي:'} {next?label(next.id):(isEn ? 'No new portion; review your mastery evidence and due revisions. Completing portions does not guarantee mastery.' : 'لا مقطع جديد؛ راجع الأدلة والمراجعات. إكمال المقاطع لا يعني الإتقان.')}{next?` · ${day}`:''}</p>
        <div className="qm-chips">
          <button onClick={()=>edit(p)}>{isEn ? `Edit ${p.title}` : `تعديل ${p.title}`}</button>
          <button onClick={()=>commit(r=>({...r,plans:r.plans.map(x=>x.id===p.id?{...x,status:x.status==='paused'?'active':'paused',updatedAt:new Date().toISOString()}:x)}))}>{p.status==='paused'?(isEn ? 'Resume Plan' : 'استئناف الخطة'):(isEn ? 'Pause Plan' : 'إيقاف الخطة مؤقتًا')}</button>
          {next&&p.status==='active'&&p.preset!=='revision'&&<button className="qm-primary" onClick={()=>open(next.range,next.id,undefined,'new')}>{isEn ? `Start Next Target${day!==today?' Early (Optional)':''}` : `ابدأ الهدف التالي${day!==today?' مبكرًا (اختياري)':''}`}</button>}
        </div>
      </section>;
    })}

    <section className="qm-card">
      <h3>{isEn ? "Today's Reviews & Gentle Catch-Up" : 'مراجعة اليوم والتعويض الهادئ'}</h3>
      <p>{isEn ? 'Weakest passages first.' : 'الضعيف أولًا.'}</p>
      <label>{isEn ? 'Max catch-up reviews per day' : 'أقصى مراجعات في يوم التعويض'}<input type="number" min="1" max="20" value={limit} onChange={e=>{setLimit(Number(e.target.value));setProposal(null);}}/></label>
      <button onClick={()=>{try{setProposal(catchUpProposal(root,limit));setError('');}catch(e){setError((e as Error).message);}}}>{isEn ? 'Suggest Overdue Catch-Up Plan' : 'اقتراح توزيع المتأخرات'}</button>
      {proposal&&<div className="qm-notice">
        <h4>{isEn ? 'Preview only — no dates changed yet' : 'معاينة فقط، لم يتغير أي موعد'}</h4>
        {proposal.slice(0,20).map(p=><p key={p.passageId}>{label(p.passageId)}: {p.from} {isEn ? '→' : '←'} {p.to}</p>)}
        {proposal.length>20&&<p>{isEn ? `Plus ${proposal.length-20} more passages scheduled within the same daily limit.` : `ومقاطع أخرى: ${proposal.length-20} موزعة بنفس الحد.`}</p>}
        <button disabled={!proposal.length} onClick={()=>{if(commit(r=>applyCatchUp(r,proposal))){setProposal(null);setNotice(isEn ? 'Catch-up dates applied without altering your mastery evidence.' : 'تم توزيع المواعيد بموافقتك دون تغيير دليل الإتقان.');}}}>{isEn ? 'Apply Schedule' : 'اعتماد التوزيع'}</button>
        <button onClick={()=>setProposal(null)}>{isEn ? 'Cancel Suggestion' : 'إلغاء الاقتراح'}</button>
      </div>}
      {queue.length===0&&<p>{isEn ? 'No reviews due right now.' : 'لا مراجعات مستحقة الآن.'}</p>}
      {queue.slice(0,limit).map(s=><div className="qm-passage" key={s.passageId}>
        <div><strong>{label(s.passageId)}</strong><p>{s.dueDate}{s.dueTime?` · ${s.dueTime}`:''} · {s.timezone}{s.scheduledSessionId?(isEn ? ' · Scheduled recitation' : ' · تسميع مجدول'):''}</p></div>
        <button onClick={()=>{const p=root.passages.find(p=>p.id===s.passageId);if(p)open(p.range,p.id,undefined,'revision');}}>{isEn ? 'Start Review' : 'ابدأ هذه المراجعة'}</button>
        <label>{isEn ? 'Defer to' : 'تأجيل إلى'}<input type="date" lang={isEn ? 'en-GB' : 'ar-EG'} min={localDay(new Date(),s.timezone)} value={s.dueDate} onChange={e=>{const date=e.target.value;if(date>=localDay(new Date(),s.timezone)&&date>=s.dueDate)commit(r=>({...r,schedules:r.schedules.map(x=>x.passageId===s.passageId?{...x,dueDate:date,deferrals:[...x.deferrals,{date,reason:'learner requested'}],updatedAt:new Date().toISOString()}:x)}));}}/><span className="qm-date-text">{deferralDateLabel(s.dueDate, isEn)}</span></label>
      </div>)}
      {queue.length>limit&&<p>{isEn ? `${queue.length-limit} more reviews waiting. Use Catch-Up to spread them calmly — no need to finish all today.` : `مراجعات أخرى: ${queue.length-limit}. استخدم التعويض لتوزيعها، ليست مطالبة بإنهائها اليوم.`}</p>}
    </section>

    <details className="qm-card">
      <summary>{isEn ? 'Optional Daily Reminder' : 'تذكير محلي اختياري'}</summary>
      <p>{isEn ? 'A daily local reminder for your due reviews.' : 'تذكير يومي بمراجعاتك المستحقة.'}</p>
      <label>{isEn ? 'Reminder Time' : 'وقت التذكير'}<input type="time" value={reminderTime} onChange={e=>setReminderTime(e.target.value)}/></label>
      <button onClick={()=>void reminder()}>{isEn ? 'Add or Update Review Reminder' : 'إضافة أو تحديث تذكير المراجعة'}</button>
    </details>

    <details className="qm-card">
      <summary>{isEn ? 'Hifz, Review & Assessment Log' : 'سجل الحفظ والمراجعة والتقييم'}</summary>
      {root.sessions.length===0
        ? <p>{isEn ? 'No sessions recorded yet.' : 'لا جلسات مسجلة بعد.'}</p>
        : [...root.sessions].reverse().slice(0,50).map(s=>{
            const assessed = root.assessments.find(a=>root.recallAttempts.find(x=>x.id===a.attemptId)?.sessionId===s.id)?.label;
            return <p key={s.id}>{label(s.passageId)} · {s.purpose==='new'?(isEn ? 'Hifz' : 'حفظ'):(isEn ? 'Review' : 'مراجعة')} · {new Date(s.startedAt).toLocaleString(isEn ? 'en-US' : 'ar-EG-u-nu-latn')} · {completionReasonLabel(s.completionReason)} · {assessed ? assessmentLabel(assessed, isEn) : (isEn ? 'Unrated' : 'دون تقييم')}</p>;
          })}
    </details>
  </div>;
}
