import {useMemo,useState} from 'react';
import {wirdPaceText} from '../../coach/CoachWird';
import {applyHabitTarget,dismissHabit,habitOn,habitSuggestions,wirdPace,type WirdWithCoach} from '../../coach/habit';
import {selectWisdom} from '../../coach/wisdom';
import SuggestionLine from '../../coach/SuggestionLine';
import '../../coach/coach-hub.css';
import {Check,Copy,PenLine,Flower2,Sparkles,Trash2,Plus} from 'lucide-react';
import {type View,type Period,type Wird,type Task,type TaskSchedule,periodKey,today} from '../../app-state';
import {uid} from '../../id';
import {useLocale} from '../../i18n/locale';
import BottomSheet from '../../components/BottomSheet';
import {loadMuhasabahData} from '../reflection/muhasabah-store';

import type {CoachSettings} from '../../coach/types';

type Props={wirds:Wird[];coachSettings?:CoachSettings;onWirds:(wirds:Wird[])=>void;onCountChange:(id:string,delta:number)=>void;notify:(message:string)=>void;navigate:(view:View)=>void;onAddTask?:(task:Task,schedule?:TaskSchedule)=>void};

const wirdOptionsAr=['الاستغفار','الصلاة على النبي ﷺ','سبحان الله','الحمد لله','الله أكبر','لا إله إلا الله','لا حول ولا قوة إلا بالله','سبحان الله وبحمده'];
const wirdOptionsEn=['Istighfar (Seeking Forgiveness)','Salawat upon the Prophet ﷺ','SubhanAllah','Alhamdulillah','Allahu Akbar','La ilaha illa Allah','La hawla wa la quwwata illa billah','SubhanAllah wa bihamdihi'];

const TAZKIYAH_FOCUS_KEY = 'rabbani-tazkiyah-focus-days-v1';

interface HeartRemedy {
  id: string;
  labelAr: string;
  labelEn: string;
  titleAr: string;
  titleEn: string;
  contentType: 'quran' | 'hadith' | 'dua';
  referenceAr: string;
  referenceEn: string;
  hadithAr: string;
  hadithEn: string;
  stepsAr: string[];
  stepsEn: string[];
}

const HEART_REMEDIES: HeartRemedy[] = [
  {
    id: 'anger',
    labelAr: 'غضب',
    labelEn: 'Anger',
    titleAr: 'علاج الغضب بالهدي النبوي',
    titleEn: 'Calming Anger',
    contentType: 'hadith',
    referenceAr: 'سنن أبي داود 4782 — صحيح (الألباني)',
    referenceEn: 'Sunan Abi Dawud 4782 — Sahih (Al-Albani)',
    hadithAr: '«إذا غضب أحدكم وهو قائم فليجلس، فإن ذهب عنه الغضب وإلا فليضطجع».',
    hadithEn: '“If one of you becomes angry while standing, let him sit down; if the anger leaves him, well and good; otherwise let him lie down.”',
    stepsAr: ['استعذ بالله من الشيطان الرجيم', 'غيّر وضعيتك أو توضأ بماء بارد', 'أمسك لسانك لدقيقة قبل أي رد'],
    stepsEn: ['Seek refuge in Allah from Shaytan', 'Change posture or make wudu', 'Pause silently for one minute before replying'],
  },
  {
    id: 'futoor',
    labelAr: 'فتور',
    labelEn: 'Lassitude',
    titleAr: 'علاج الفتور وتجديد الهمة',
    titleEn: 'Renewing Motivation',
    contentType: 'hadith',
    referenceAr: 'صحيح البخاري 6465',
    referenceEn: 'Sahih al-Bukhari 6465',
    hadithAr: '«سئل النبي ﷺ: أي الأعمال أحب إلى الله؟ قال: أدومها وإن قل».',
    hadithEn: '“The Prophet ﷺ was asked: Which deeds are most beloved to Allah? He said: The most consistent of them, even if few.”',
    stepsAr: ['اخفض هدف اليوم لأقل قدر تحافظ عليه', 'اقرأ صفحة واحدة من القرآن بتدبر', 'ادعُ: يا مقلب القلوب ثبّت قلبي على دينك'],
    stepsEn: ['Scale today’s goal down to a tiny consistent step', 'Read one calm page of Quran', 'Make dua for steadfastness'],
  },
  {
    id: 'anxiety',
    labelAr: 'قلق',
    labelEn: 'Anxiety',
    titleAr: 'طمأنينة القلب عند القلق',
    titleEn: 'Peace for an Anxious Heart',
    contentType: 'quran',
    referenceAr: 'سورة الرعد 13:28',
    referenceEn: 'Surah Ar-Ra’d 13:28',
    hadithAr: '﴿أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ﴾.',
    hadithEn: '“Verily, in the remembrance of Allah do hearts find rest.”',
    stepsAr: ['ردّد: حسبنا الله ونعم الوكيل', 'صلِّ ركعتين بخشوع وسلم الأمر لله', 'اكتب خطوة واحدة فقط بيدك واترك الباقي'],
    stepsEn: ['Repeat: Hasbunallahu wa ni‘mal Wakeel', 'Pray two calm rak‘ahs and entrust the outcome', 'Focus on the one step within your control'],
  },
  {
    id: 'distraction',
    labelAr: 'تشتت',
    labelEn: 'Distraction',
    titleAr: 'جمع القلب من التشتت',
    titleEn: 'Restoring Focus',
    contentType: 'hadith',
    referenceAr: 'سنن النسائي 1304؛ سنن الترمذي 3407 — صححه الألباني',
    referenceEn: 'Sunan al-Nasa’i 1304; Jami‘ al-Tirmidhi 3407 — Sahih per al-Albani',
    hadithAr: '«اللهم إني أسألك الثبات في الأمر، والعزيمة على الرشد، وأسألك شكر نعمتك وحسن عبادتك، وأسألك قلبًا سليمًا ولسانًا صادقًا، وأسألك من خير ما تعلم، وأعوذ بك من شر ما تعلم، وأستغفرك لما تعلم».',
    hadithEn: '“O Allah, I ask You for steadfastness in all matters and resolve upon right guidance; I ask You for gratitude for Your favours and excellence in worshipping You; I ask You for a sound heart and a truthful tongue; I ask You for the good You know, seek refuge in You from the evil You know, and ask Your forgiveness for what You know.”',
    stepsAr: ['ضع الهاتف بعيدًا لعشر دقائق', 'ابدأ بذكر «سبحان الله» لتهيئة القلب', 'ركّز على عمل واحد صالح الآن'],
    stepsEn: ['Put the phone away for 10 minutes', 'Center yourself with brief dhikr', 'Do one meaningful deed at a time'],
  },
  {
    id: 'procrastination',
    labelAr: 'تسويف',
    labelEn: 'Procrastination',
    titleAr: 'التغلب على التسويف',
    titleEn: 'Overcoming Delay',
    contentType: 'hadith',
    referenceAr: 'صحيح مسلم 118',
    referenceEn: 'Sahih Muslim 118',
    hadithAr: '«بادروا بالأعمال فتناً كقطع الليل المظلم».',
    hadithEn: '“Hasten to do good deeds before trials come like patches of dark night.”',
    stepsAr: ['استعن بالله وابدأ بدقيقتين فقط', 'أغلق ما يلهيك قبل البدء', 'اجعل النية خالصة ولا تنتظر الكمال'],
    stepsEn: ['Begin with just two minutes', 'Remove one distraction right now', 'Aim for sincerity, not perfection'],
  },
];

function loadFocusDays(): string[] {
  try {
    const raw = localStorage.getItem(TAZKIYAH_FOCUS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export default function WirdsView({wirds,coachSettings,onWirds,onCountChange,notify,navigate,onAddTask}:Props) {
  const isEn=useLocale()==='en';
  const numLoc=isEn?'en-US':'ar-EG-u-nu-latn';
  const wirdOptions=isEn?wirdOptionsEn:wirdOptionsAr;
  const todayKey=today();
  const [wirdTitle,setWirdTitle]=useState('');
  const [wirdTarget,setWirdTarget]=useState(100);
  const [wirdPeriod,setWirdPeriod]=useState<Period>('daily');
  const [addToTasks,setAddToTasks]=useState(true);
  const [wirdTime,setWirdTime]=useState('');
  const [confirmDeleteId,setConfirmDeleteId]=useState<string|null>(null);
  const [addSheetOpen,setAddSheetOpen]=useState(false);
  const [activeRemedy,setActiveRemedy]=useState<HeartRemedy|null>(null);
  const [focusDays,setFocusDays]=useState<string[]>(()=>loadFocusDays());

  const muhasabahCounts = useMemo(() => {
    const tracks = loadMuhasabahData().tracks.filter(t => !t.archived);
    return {
      takhliyah: tracks.filter(t => t.kind === 'takhliyah').length,
      qurbah: tracks.filter(t => t.kind === 'qurbah').length,
    };
  }, []);

  const isFocusDoneToday = focusDays.includes(todayKey);
  const focusWeekCount = useMemo(() => {
    const set = new Set(focusDays);
    let count = 0;
    const cursor = new Date(`${todayKey}T12:00:00`);
    for (let i = 0; i < 7; i++) {
      if (set.has(cursor.toLocaleDateString('en-CA'))) count += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }, [focusDays, todayKey]);

  const toggleFocusToday = () => {
    const next = isFocusDoneToday
      ? focusDays.filter(d => d !== todayKey)
      : [...focusDays, todayKey];
    setFocusDays(next);
    try { localStorage.setItem(TAZKIYAH_FOCUS_KEY, JSON.stringify(next.slice(-60))); } catch { /* ignore */ }
    if (!isFocusDoneToday) {
      notify(isEn ? 'May Allah accept today’s step!' : 'تقبّل الله منك خطوة اليوم!');
    }
  };

  const dailyWisdom = useMemo(() => selectWisdom('reflection', todayKey, 'tazkiyah-ishraqah'), [todayKey]);

  const openTracksTab = () => {
    try { window.sessionStorage.setItem('rb_reflect_initial_tab', 'tracks'); } catch { /* ignore */ }
    navigate('reflect');
  };

  const addWird=()=>{
    if(!wirdTitle.trim()||wirdTarget<1)return;
    const id=uid();
    const title=wirdTitle.trim();
    onWirds([...wirds,{id,title,target:wirdTarget,count:0,period:wirdPeriod,periodKey:periodKey(wirdPeriod)}]);
    if(addToTasks&&onAddTask){
      const label=isEn?`Wird: ${title} (${wirdTarget})`:`ورد: ${title} (${wirdTarget.toLocaleString('ar-EG-u-nu-latn')})`;
      const source=isEn?'Purify Your Soul':'زكِّ نفسك';
      const task:Task={id:`wird-task-${id}`,title:label,period:wirdPeriod,done:false,optional:false,sourceLabel:source};
      const schedule:TaskSchedule|undefined=wirdTime?{confirmedDate:today(),confirmedTime:wirdTime,title:label,sourceLabel:source,notifyEnabled:true}:undefined;
      onAddTask(task,schedule);
    }
    setWirdTitle('');
    setAddSheetOpen(false);
    notify(addToTasks&&onAddTask
      ? (wirdTime
        ? (isEn?`Wird added to Agenda with reminder at ${wirdTime}`:`أُضيف الورد إلى الأجندة وسيصلك تنبيه عند ${wirdTime}`)
        : (isEn?'Wird added and synced to Agenda':'أُضيف الورد وظهر في الأجندة'))
      : (isEn?'Wird added':'أُضيف الورد'));
  };

  const copyIshraqah = async () => {
    const text = isEn
      ? `“${dailyWisdom.textEn}” — ${dailyWisdom.authorEn} (${dailyWisdom.bookEn})`
      : `«${dailyWisdom.textAr}» — ${dailyWisdom.authorAr} (${dailyWisdom.bookAr})`;
    try {
      await navigator.clipboard.writeText(text);
      notify(isEn ? 'Reflection copied' : 'تم نسخ الإشراقة');
    } catch {
      notify(isEn ? 'Unable to copy right now' : 'تعذر النسخ الآن');
    }
  };

  return <>
    <div className="page-intro">
      <span className="eyebrow">{isEn?'Self-Reflection':'حاسب نفسك'}</span>
      <h1>{isEn?'Purify Your Soul':'زكِّ نفسك'}</h1>
    </div>
    <div className="switch-row" role="tablist" aria-label={isEn?'Reflection & Wirds Sections':'أقسام المحاسبة والأوراد'}>
      <button type="button" role="tab" aria-selected={false} onClick={()=>navigate('reflect')}><PenLine size={17}/> {isEn?'Self-Reflection':'محاسبة النفس'}</button>
      <button type="button" role="tab" aria-selected={true} className="selected" onClick={()=>navigate('wird')}><Flower2 size={17}/> {isEn?'Purify Your Soul':'زكِّ نفسك'}</button>
    </div>

    {/* Hero Focus Card */}
    <section className="tazkiyah-hero" aria-label={isEn?'This week’s focus':'تركيزك هذا الأسبوع'}>
      <div className="tazkiyah-hero-top">
        <span className="tazkiyah-hero-badge">
          <Sparkles size={13} aria-hidden="true"/> {isEn?'This Week’s Focus':'تركيزك هذا الأسبوع'}
        </span>
        {focusWeekCount > 0 && (
          <span className="tazkiyah-hero-day">
            {isEn?`${focusWeekCount} of 7`:`${focusWeekCount.toLocaleString('ar')} من ٧`}
          </span>
        )}
      </div>
      <h2>{isEn?'Presence of Heart & Gentle Dhikr':'حضور القلب ولزوم الذكر الهادئ'}</h2>
      <p>
        {isEn
          ? 'Daily step: Pause for 2 calm minutes of Istighfar before sleep.'
          : 'خطوة اليوم: توقف دقيقتين هادئتين للاستغفار قبل النوم.'}
      </p>
      <button
        type="button"
        className={`tazkiyah-hero-btn${isFocusDoneToday?' is-done':''}`}
        aria-pressed={isFocusDoneToday}
        onClick={toggleFocusToday}
      >
        <Check size={16} aria-hidden="true"/>
        <span>
          {isFocusDoneToday
            ? (isEn?'Applied Today, Alhamdulillah':'تم التطبيق اليوم بحمد الله')
            : (isEn?'I applied it today':'طبّقتها اليوم')}
        </span>
      </button>
    </section>

    {/* Quick Heart Remedies Chips */}
    <section className="tazkiyah-remedies-wrap" aria-label={isEn?'Quick heart remedies':'إسعافات القلب السريعة'}>
      <h3 className="tazkiyah-section-title">{isEn?'Heart Remedies':'علاجات القلب السريعة'}</h3>
      <div className="tazkiyah-chips" role="group">
        {HEART_REMEDIES.map(r=>(
          <button
            key={r.id}
            type="button"
            className="tazkiyah-chip"
            onClick={()=>setActiveRemedy(r)}
          >
            {isEn?r.labelEn:r.labelAr}
          </button>
        ))}
      </div>
    </section>

    {/* 2-column Summary Cards: التخلية & التحلية */}
    <div className="tazkiyah-summary-grid">
      <button type="button" className="tazkiyah-summary-card is-takhliyah" onClick={openTracksTab}>
        <strong>{isEn?'Takhliyah (Letting Go)':'التخلية'}</strong>
        <span>{muhasabahCounts.takhliyah.toLocaleString(numLoc)}</span>
        <small>{isEn?'Active tracks':'مسارات نشطة'}</small>
      </button>
      <button type="button" className="tazkiyah-summary-card" onClick={openTracksTab}>
        <strong>{isEn?'Tahliyah (Cultivating)':'التحلية'}</strong>
        <span>{muhasabahCounts.qurbah.toLocaleString(numLoc)}</span>
        <small>{isEn?'Active tracks':'مسارات نشطة'}</small>
      </button>
    </div>

    {/* Daily Tazkiyah Reflection (إشراقة اليوم) */}
    <section className="tazkiyah-ishraqah" aria-label={isEn?'Daily reflection':'إشراقة اليوم'}>
      <div className="tazkiyah-ishraqah-head">
        <strong>{isEn?'Today’s Spark':'إشراقة اليوم'}</strong>
        <button type="button" className="icon-btn" onClick={()=>void copyIshraqah()} aria-label={isEn?'Copy reflection':'نسخ الإشراقة'}>
          <Copy size={16} aria-hidden="true"/>
        </button>
      </div>
      <p>{isEn?`“${dailyWisdom.textEn}”`:`«${dailyWisdom.textAr}»`}</p>
      <small>— {isEn?`${dailyWisdom.authorEn} · ${dailyWisdom.bookEn}`:`${dailyWisdom.authorAr} · ${dailyWisdom.bookAr}`}</small>
    </section>

    {/* Personal Wirds Header + Bottom Sheet Trigger */}
    <div className="tazkiyah-wirds-head">
      <h3 className="tazkiyah-section-title">{isEn?'Personal Wirds':'أورادك الشخصية'}</h3>
      {wirds.length > 0 && (
        <button type="button" className="primary" onClick={()=>setAddSheetOpen(true)}>
          <Plus size={16} aria-hidden="true"/> {isEn?'New Wird':'ورد جديد'}
        </button>
      )}
    </div>

    {wirds.length === 0 ? (
      <div className="wird-empty">
        <Flower2 size={26} aria-hidden="true"/>
        <strong>{isEn?'No personal wirds yet':'لا توجد أوراد شخصية بعد'}</strong>
        <p className="muted">{isEn?'Add your daily or weekly wird to track it calmly.':'أضف وردك اليومي أو الأسبوعي لتتابعه بهدوء.'}</p>
        <button type="button" className="primary wird-empty-cta" onClick={()=>setAddSheetOpen(true)}>
          <Plus size={16} aria-hidden="true"/> {isEn?'New Wird':'ورد جديد'}
        </button>
      </div>
    ) : (
    <div className="wird-grid">{wirds.map(w=>{
      const done=w.count>=w.target;
      const periodText=w.period==='daily'?(isEn?'Daily goal':'هدف يومي'):w.period==='weekly'?(isEn?'Weekly goal':'هدف أسبوعي'):(isEn?'Monthly goal':'هدف شهري');
      return <div className={`wird-card${done?' is-complete':''}`} key={w.id}>
        <div className="wird-head">
          <span className="wird-flower"><Flower2 size={20}/></span>
          <div className="wird-head-actions">
            {done&&<span className="wird-done-label">{isEn?'Goal Reached':'أتممت الهدف'}</span>}
            <button className="icon-btn danger" aria-label={isEn?`Delete ${w.title}`:`حذف ${w.title}`} aria-expanded={confirmDeleteId===w.id} onClick={()=>setConfirmDeleteId(confirmDeleteId===w.id?null:w.id)}><Trash2 size={16}/></button>
          </div>
        </div>
        <h3 data-no-translate="true">{w.title}</h3>
        <p>{periodText} · {w.target.toLocaleString(numLoc)}</p>
        {(()=>{
          const coachActive=habitOn(w as WirdWithCoach,coachSettings);
          if(!coachActive)return null;
          const nowDate=new Date();
          const pace=wirdPace(w as WirdWithCoach,nowDate);
          const upgrade=habitSuggestions(w as WirdWithCoach,nowDate,coachSettings).find(s=>s.kind==='raise-target'&&s.target!==undefined);
          const behindWisdom=pace.behind?selectWisdom('slacking',today(),w.id):null;
          return <>
            <SuggestionLine text={wirdPaceText(w as WirdWithCoach,pace)}/>
            {behindWisdom&&(
              <div className="sc-inline-motivation" role="note">
                <p className="sc-inline-motivation-text" lang={isEn?'en':'ar'}>
                  {isEn?`“${behindWisdom.textEn}”`:`«${behindWisdom.textAr}»`}
                </p>
                <span className="sc-inline-motivation-cite">
                  — {isEn?`${behindWisdom.authorEn} · ${behindWisdom.bookEn}`:`${behindWisdom.authorAr} · ${behindWisdom.bookAr}`}
                </span>
              </div>
            )}
            {upgrade&&upgrade.target!==undefined&&(
              <div className="sc-inline-upgrade" role="group" aria-label={isEn?'Optional target upgrade':'ترقية اختيارية للورد'}>
                <div className="sc-inline-upgrade-copy">
                  <strong>{isEn?`Raise target to ${upgrade.target.toLocaleString(numLoc)}`:`ترقية الهدف إلى ${upgrade.target.toLocaleString(numLoc)}`}</strong>
                  <span>{isEn?'Strong consistency — optionally raise your target.':'ثباتك ممتاز — يمكنك رفع الهدف اختياريًا.'}</span>
                </div>
                <div className="sc-inline-upgrade-actions">
                  <button type="button" className="primary sc-btn-primary" onClick={()=>onWirds(wirds.map(item=>item.id===w.id?dismissHabit(applyHabitTarget(item as WirdWithCoach,upgrade.target as number),upgrade.id):item))}>{isEn?'Level Up':'رفع الهمّة'}</button>
                  <button type="button" className="sc-btn-secondary" onClick={()=>onWirds(wirds.map(item=>item.id===w.id?dismissHabit(item as WirdWithCoach,upgrade.id):item))}>{isEn?'Keep':'إبقاء'}</button>
                </div>
              </div>
            )}
          </>;
        })()}
        <div className="progress-track"><div style={{width:`${Math.min(100,w.count/w.target*100)}%`}}/></div>
        {confirmDeleteId===w.id&&<div className="notif-confirm" role="alertdialog" aria-label={isEn?`Confirm deleting ${w.title}`:`تأكيد حذف ${w.title}`}>
          <p className="small">{isEn?`Permanently delete “${w.title}”?`:`حذف «${w.title}» نهائيًا؟`}</p>
          <div className="notif-confirm-actions">
            <button type="button" className="outline-danger" onClick={()=>{onWirds(wirds.filter(x=>x.id!==w.id));setConfirmDeleteId(null)}}>{isEn?'Confirm Delete':'تأكيد الحذف'}</button>
            <button type="button" className="soft-btn" onClick={()=>setConfirmDeleteId(null)}>{isEn?'Cancel':'إلغاء'}</button>
          </div>
        </div>}
        <div className="count-row"><strong>{w.count.toLocaleString(numLoc)}</strong><span>{isEn?`of ${w.target.toLocaleString(numLoc)}`:`من ${w.target.toLocaleString(numLoc)}`}</span></div>
        <div className="counter-actions">{[1,10,100].map(n=><button key={n} onClick={()=>onCountChange(w.id,n)}>+{n}</button>)}<button aria-label={isEn?'Decrement count':'تصحيح العدد'} onClick={()=>onCountChange(w.id,-1)}>−1</button></div>
      </div>;
    })}</div>
    )}

    <BottomSheet
      open={addSheetOpen}
      title={isEn?'Add Personal Wird':'إضافة ورد شخصي'}
      onClose={()=>setAddSheetOpen(false)}
    >
      <form className="form-grid" onSubmit={e=>{e.preventDefault();addWird()}}>
        <label>{isEn?'Dhikr or Wird':'الذكر أو الورد'}<input list="wird-options" value={wirdTitle} onChange={e=>setWirdTitle(e.target.value)} placeholder={isEn?'Choose or enter a wird, e.g., Surah Al-Kahf':'اختر أو اكتب ورد، مثل: قراءة سورة الكهف'} required/><datalist id="wird-options">{wirdOptions.map(x=><option key={x} value={x}/>)}</datalist></label>
        <label>{isEn?'Target Count':'الهدف العددي'}<input type="number" min="1" value={wirdTarget} onChange={e=>setWirdTarget(Number(e.target.value))}/></label>
        <label>{isEn?'Frequency':'الفترة'}<select value={wirdPeriod} onChange={e=>setWirdPeriod(e.target.value as Period)}><option value="daily">{isEn?'Daily':'يومي'}</option><option value="weekly">{isEn?'Weekly':'أسبوعي'}</option><option value="monthly">{isEn?'Monthly':'شهري'}</option></select></label>
        <label>{isEn?'Reminder Time (Optional)':'وقت التنبيه (اختياري)'}<input type="time" value={wirdTime} onChange={e=>setWirdTime(e.target.value)}/></label>
        <label className="hf-follow"><input type="checkbox" checked={addToTasks} onChange={e=>setAddToTasks(e.target.checked)}/> {isEn?'Add to Agenda':'أضفه إلى الأجندة'}</label>
        <button className="primary"><Plus size={17}/> {isEn?'Add Wird':'إضافة الورد'}</button>
      </form>
    </BottomSheet>

    <BottomSheet
      open={Boolean(activeRemedy)}
      title={activeRemedy?(isEn?activeRemedy.titleEn:activeRemedy.titleAr):''}
      onClose={()=>setActiveRemedy(null)}
    >
      {activeRemedy&&(
        <>
          <p className="small muted" style={{margin:'0 0 -0.25rem'}}>
            {isEn
              ? `${activeRemedy.contentType === 'quran' ? 'Quran' : activeRemedy.contentType === 'hadith' ? 'Hadith' : 'Du’a'} · ${activeRemedy.referenceEn}`
              : `${activeRemedy.contentType === 'quran' ? 'القرآن الكريم' : activeRemedy.contentType === 'hadith' ? 'حديث' : 'دعاء'} · ${activeRemedy.referenceAr}`}
          </p>
          <p className="muted" style={{margin:0,fontWeight:600}}>
            {isEn?activeRemedy.hadithEn:activeRemedy.hadithAr}
          </p>
          <ol style={{margin:0,paddingInlineStart:'1.25rem',display:'grid',gap:'0.5rem',lineHeight:1.6}}>
            {(isEn?activeRemedy.stepsEn:activeRemedy.stepsAr).map((step,i)=>(
              <li key={i}>{step}</li>
            ))}
          </ol>
          <button type="button" className="primary" onClick={()=>setActiveRemedy(null)}>
            {isEn?'May Allah grant ease':'نسأل الله التوفيق والسكينة'}
          </button>
        </>
      )}
    </BottomSheet>
  </>;
}
