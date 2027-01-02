import {Sparkles} from 'lucide-react';
import {localDateKey} from '../day-tracking';
import {applyHabitTarget,dismissHabit,habitOn,habitSuggestions,setHabitCoach,type HabitSuggestion,type WirdPace,type WirdWithCoach} from './habit';
import {COACH_MESSAGES as M} from './messages';
import {coachEntitled} from './engine';
import type {CoachSettings} from './types';
import {formatWisdomSource, selectWisdom} from './wisdom';
import {currentLocale,useLocale} from '../i18n/locale';

type Props={wird:WirdWithCoach;coachSettings?:CoachSettings;onChange:(wird:WirdWithCoach)=>void};
const unitAr={daily:'اليومي',weekly:'الأسبوعي',monthly:'الشهري'} as const;
const unitEn={daily:'daily',weekly:'weekly',monthly:'monthly'} as const;

function text(w:WirdWithCoach,s:HabitSuggestion,isEn:boolean){
  const n=(v:number)=>v.toLocaleString(isEn?'en-US':'ar-EG-u-nu-latn');
  if(s.kind==='early-warning'||s.kind==='lighten-target'){
    return isEn
      ?`You paused on "${w.title}" recently. Keep your ${unitEn[w.period]} target (${n(w.target)}) and resume right now.`
      :`انقطعت عن «${w.title}» مؤخرًا. حافظ على هدفك ${unitAr[w.period]} (${n(w.target)}) وابدأ به الآن.`;
  }
  return isEn
    ?`You’ve stayed consistent on your ${unitEn[w.period]} target (${n(w.target)}). Optional upgrade: raise it to ${n(s.target as number)} if you wish.`
    :`ثبتّ على هدفك ${unitAr[w.period]} (${n(w.target)}). ترقية اختيارية: ارفعه إلى ${n(s.target as number)} إن شئت.`;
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

/** Optional per-wird coach. Motivates upon slacking without lowering targets; offers optional upgrades when consistent. */
export default function CoachWird({wird,coachSettings,onChange}:Props){
  const isEn=useLocale()==='en';
  if(!coachEntitled())return null;
  const globalOn=Boolean(coachSettings?.globalEnabled);
  const on=habitOn(wird,coachSettings);
  const now=new Date();
  const dateKey=localDateKey(now);
  const items=on?habitSuggestions(wird,now,coachSettings):[];
  const toggle=(checked:boolean)=>{
    if(globalOn)onChange(setHabitCoach(wird,checked,now,checked?'inherit':'off'));
    else onChange(setHabitCoach(wird,checked,now));
  };
  return <div className="goal-coach" role="group" aria-label={isEn?`Smart coach for ${wird.title}`:`المدرّب الذكي لورد ${wird.title}`}>
    <label className="goal-coach-switch">
      <input type="checkbox" role="switch" aria-label={isEn?`Enable smart coach for Wird ${wird.title}`:`تفعيل المدرّب الذكي لورد ${wird.title}`} checked={on} onChange={e=>toggle(e.target.checked)}/>
      <Sparkles size={15}/>
      <span>{isEn?'Smart Coach':'المدرّب الذكي'}</span>
      {globalOn&&!on&&<small className="muted">{isEn?'(excluded)':'(مستثنى)'}</small>}
    </label>
    {items.map(s=>{
      const isRaise=s.kind==='raise-target'&&s.target!==undefined;
      const wisdom=selectWisdom(isRaise?'upgrade':'slacking',dateKey,s.id);
      return (
        <div className="goal-coach-card" role="group" aria-label={isEn?'Smart motivation':'توجيه ذكي'} key={s.id}>
          <p>{text(wird,s,isEn)}</p>
          <p className="small muted">
            {isEn?`“${wisdom.textEn}” — ${wisdom.authorEn} (${formatWisdomSource(wisdom, true)})`:`«${wisdom.textAr}» — ${wisdom.authorAr} (${formatWisdomSource(wisdom, false)})`}
          </p>
          <div className="goal-coach-actions">
            {isRaise&&(
              <button type="button" className="primary" onClick={()=>onChange(dismissHabit(applyHabitTarget(wird,s.target as number),s.id))}>
                {isEn?'Level Up':'رفع الهمّة'}
              </button>
            )}
            <button type="button" className="soft-btn" onClick={()=>onChange(dismissHabit(wird,s.id))}>
              {isRaise?(isEn?'Keep as is':'أبقه كما هو'):(isEn?'Got it':'تمام')}
            </button>
          </div>
        </div>
      );
    })}
  </div>;
}
