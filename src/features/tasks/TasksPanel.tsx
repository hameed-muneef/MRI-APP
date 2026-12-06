import {useState} from 'react';
import {Clock,Check,Plus,Trash2} from 'lucide-react';
import {type Period,type Task} from '../../app-state';
import {isTaskDone,markTaskDone} from '../../task-periods';
import {uid} from '../../id';
import {useLocale} from '../../i18n/locale';
import {translateUiPhrase} from '../../i18n/phrase-map';

type Props={period:Period;tasks:Task[];prayers:Record<string,string>;showPrayerTimes?:boolean;onPrayer?:(name:string,time:string)=>void;onTasks:(tasks:Task[])=>void};

const prayerNames=['الفجر','الظهر','العصر','المغرب','العشاء'] as const;
const prayerLabelsEn:Record<string,string>={'الفجر':'Fajr','الظهر':'Dhuhr','العصر':'Asr','المغرب':'Maghrib','العشاء':'Isha'};

// قائمة الأنشطة اليومية/الأسبوعية/الشهرية، مع مواقيت الصلاة اليدوية في وضع اليوم.
export default function TasksPanel({period,tasks,prayers,showPrayerTimes=false,onPrayer,onTasks}:Props) {
  const isEn=useLocale()==='en';
  const [taskText,setTaskText]=useState('');
  const addTask=()=>{if(!taskText.trim())return;onTasks([...tasks,{id:uid(),title:taskText.trim(),period,done:false,optional:true}]);setTaskText('')};
  const heading=isEn
    ?(period==='daily'?'My Day with Allah':period==='weekly'?'My Week with Allah':'My Month with Allah')
    :(period==='daily'?'يومي مع الله':period==='weekly'?'أسبوعي مع الله':'شهري مع الله');
  return <>
    <div className="page-intro">
      <span className="eyebrow">{isEn?'My Life with Allah':'حياتي مع الله'}</span>
      <h1>{heading}</h1>
    </div>
    {showPrayerTimes&&(
      <section className="panel">
        <div className="panel-head"><Clock size={20}/><h2>{isEn?'Prayer Times':'مواقيت الصلاة'}</h2></div>
        <div className="prayer-grid">
          {prayerNames.map(n=>{
            const label=isEn?(prayerLabelsEn[n]??n):n;
            return <label key={n} className="prayer">
              <span>{label}</span>
              <input type="time" aria-label={isEn?`${label} time`:`وقت ${n}`} value={prayers[n]||''} onChange={e=>onPrayer?.(n,e.target.value)}/>
            </label>;
          })}
        </div>
      </section>
    )}
    <section className="panel">
      <div className="panel-head"><Check size={20}/><h2>{isEn?'Your Selected Activities':'الأنشطة التي اخترتها'}</h2></div>
      <div className="task-list">
        {tasks.length===0&&<p className="muted">{isEn?'No activities added yet.':'لم تُضف أنشطة بعد.'}</p>}
        {tasks.map(t=>{
          const displayTitle=isEn?(translateUiPhrase(t.title)??t.title):t.title;
          return <div className="task" key={t.id}>
            <label className="task-main">
              <input type="checkbox" checked={isTaskDone(t)} onChange={()=>onTasks(tasks.map(x=>x.id===t.id?markTaskDone(x,!isTaskDone(t)):x))}/>
              <span className={isTaskDone(t)?'completed':''}>{displayTitle}</span>
            </label>
            <button className="icon-btn danger" aria-label={isEn?`Delete ${displayTitle}`:`حذف ${t.title}`} onClick={()=>onTasks(tasks.filter(x=>x.id!==t.id))}><Trash2 size={16}/></button>
          </div>;
        })}
      </div>
      <form className="add-row" onSubmit={e=>{e.preventDefault();addTask()}}>
        <input placeholder={isEn?'Add an activity that suits you...':'أضف نشاطًا يناسبك...'} value={taskText} onChange={e=>setTaskText(e.target.value)}/>
        <button className="primary small-btn"><Plus size={17}/> {isEn?'Add':'إضافة'}</button>
      </form>
    </section>
  </>;
}
