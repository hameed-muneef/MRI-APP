import {Sparkles} from 'lucide-react';
import {applyHabitTarget,dismissHabit,habitOn,habitSuggestions,setHabitCoach,type HabitSuggestion,type WirdPace,type WirdWithCoach} from './habit';
import {COACH_MESSAGES as M} from './messages';
import {coachEntitled} from './engine';
import type {CoachSettings} from './types';
import {currentLocale,useLocale} from '../i18n/locale';

type Props={wird:WirdWithCoach;coachSettings?:CoachSettings;onChange:(wird:WirdWithCoach)=>void};
const unitAr={daily:'اليومي',weekly:'الأسبوعي',monthly:'الشهري'} as const;
const unitEn={daily:'daily',weekly:'weekly',monthly:'monthly'} as const;

function text(w:WirdWithCoach,s:HabitSuggestion,isEn:boolean){
  const n=(v:number)=>v.toLocaleString(isEn?'en-US':'ar-EG-u-nu-latn');
  if(s.kind==='early-warning'){
    return isEn
      ?`You paused on "${w.title}" in recent periods. Start today with what you can.`
      :`انقطعت عن «${w.title}» في الفترات الأخيرة. ابدأ به اليوم بما تستطيع.`;
  }
  if(s.kind==='lighten-target'){
    return isEn
      ?`Your ${unitEn[w.period]} target (${n(w.target)}) has been heavy recently. Suggestion: set it to ${n(s.target as number)} to stay consistent.`
      :`هدفك ${unitAr[w.period]} (${n(w.target)}) صعب عليك مؤخرًا. اقتراح تنظيمي: اجعله ${n(s.target as number)} لتثبت عليه.`;
  }
  return isEn
    ?`You’ve stayed consistent on your ${unitEn[w.period]} target (${n(w.target)}). Suggestion: raise it to ${n(s.target as number)} if you wish.`
    :`ثبتّ على هدفك ${unitAr[w.period]} (${n(w.target)}). اقتراح تنظيمي: ارفعه إلى ${n(s.target as number)} إن شئت.`;
}
/** سطر إيقاع الورد: نسبة ما مضى من الفترة مقابل نسبة ما أُنجز منها. */
const paceUnitAr={daily:'اليوم',weekly:'الأسبوع',monthly:'الشهر'} as const;
const paceUnitEn={daily:'day',weekly:'week',monthly:'month'} as const;
export function wirdPaceText(w:WirdWithCoach,pace:WirdPace):string{
  if(!pace.enough)return M.wirdPaceUnknown.text({});
  const isEn=currentLocale()==='en';
  const unit=isEn?paceUnitEn[w.period]:paceUnitAr[w.period];
  const line=M.wirdPaceLine.text({elapsed:Math.round(pace.elapsed*100),progress:Math.round(pace.progress*100),unit});
  return `${line} ${pace.behind?M.wirdBehind.text({}):M.wirdOnTrack.text({})}`;
}

/** Optional per-wird coach. Targets are organizational; the coach never treats a number as better in itself. */
export default function CoachWird({wird,coachSettings,onChange}:Props){
  const isEn=useLocale()==='en';
  if(!coachEntitled())return null;
  const globalOn=Boolean(coachSettings?.globalEnabled);
  const on=habitOn(wird,coachSettings);
  const now=new Date();
  const items=on?habitSuggestions(wird,now,coachSettings):[];
  const toggle=(checked:boolean)=>{
    if(globalOn)onChange(setHabitCoach(wird,checked,now,checked?'inherit':'off'));
    else onChange(setHabitCoach(wird,checked,now));
  };
  return <div className="goal-coach" role="group" aria-label={isEn?`Suggestions for ${wird.title}`:`اقتراحات ${wird.title}`}>
    <label className="goal-coach-switch">
      <input type="checkbox" role="switch" aria-label={isEn?`Enable smart suggestions for Wird ${wird.title}`:`تفعيل الاقتراحات الذكية لورد ${wird.title}`} checked={on} onChange={e=>toggle(e.target.checked)}/>
      <Sparkles size={15}/>
      <span>{isEn?'Smart suggestions':'اقتراحات ذكية'}</span>
      {globalOn&&!on&&<small className="muted">{isEn?'(excluded)':'(مستثنى)'}</small>}
    </label>
    {items.map(s=>(
      <div className="goal-coach-card" role="group" aria-label={isEn?'Smart suggestion':'اقتراح ذكي'} key={s.id}>
        <p>{text(wird,s,isEn)}</p>
        <div className="goal-coach-actions">
          {s.target!==undefined&&(
            <button type="button" className="primary" onClick={()=>onChange(dismissHabit(applyHabitTarget(wird,s.target as number),s.id))}>
              {isEn?'Accept':'أقبل'}
            </button>
          )}
          <button type="button" className="soft-btn" onClick={()=>onChange(dismissHabit(wird,s.id))}>
            {s.target!==undefined?(isEn?'Keep as is':'أبقه كما هو'):(isEn?'Got it':'تمام')}
          </button>
        </div>
      </div>
    ))}
  </div>;
}
