import {Sparkles} from 'lucide-react';
import {localDateKey} from '../day-tracking';
import {goalSteps,type Goal,type GoalPeriod} from '../goal-plan';
import {applyStepPeriod,coachEntitled,coachOn,dismissSuggestion,setCoach,suggestionsFor,weeklySummary,type GoalPace,type Suggestion} from './engine';
import {COACH_MESSAGES as M} from './messages';
import type {CoachSettings} from './types';
import {formatWisdomSource, selectWisdom} from './wisdom';
import {useLocale} from '../i18n/locale';

const labelAr:Record<GoalPeriod,string>={daily:'يوميًا',weekly:'أسبوعيًا',monthly:'شهريًا',yearly:'سنويًا',custom:'تاريخ مخصص'};
const labelEn:Record<GoalPeriod,string>={daily:'daily',weekly:'weekly',monthly:'monthly',yearly:'yearly',custom:'custom date'};
type Props={goal:Goal;coachSettings?:CoachSettings;onChange:(goal:Goal)=>void};

function text(goal:Goal,s:Suggestion,isEn:boolean){
  const step=goalSteps(goal).find(x=>x.id===s.stepId);
  const label=isEn?labelEn:labelAr;
  const name=step?(isEn?`"${step.title}"`:`«${step.title}»`):'';
  if(s.kind==='increase'){
    return isEn
      ?`Great momentum on ${name}. Optional upgrade: raise its pace to ${label[s.to as GoalPeriod]}.`
      :`ثبات ممتاز في خطوة ${name}. ترقية اختيارية: ارفع وتيرتها إلى ${label[s.to as GoalPeriod]}.`;
  }
  if(s.kind==='early-warning'||s.kind==='lighten'){
    return isEn
      ?`You paused on ${name} recently. Keep your aim high and resume it today before the gap widens.`
      :`انقطعت عن خطوة ${name} مؤخرًا. حافظ على همّتك وابدأ بها اليوم قبل أن يتسع الفارق.`;
  }
  return isEn
    ?'This goal’s deadline is near — intensify your focus on its next step today to finish strong.'
    :'اقترب موعد الهدف — شدّ الهمّة وابدأ بخطوته التالية اليوم لتبلغه في موعده.';
}

/** سطر وتيرة الهدف: أرقام الفترات الأخيرة وما قبلها، وحالة واحدة من الرسائل الثابتة. */
export function goalPaceText(pace:GoalPace):string{
  if(!pace.totalSteps)return M.goalsNoSteps.text({});
  if(!pace.steps||!pace.enough)return M.goalsPaceUnknown.text({});
  const line=M.goalsPaceLine.text({done:pace.recent.done,expected:pace.recent.expected,prevDone:pace.previous.done,prevExpected:pace.previous.expected});
  return `${line} ${pace.behind?M.goalsBehind.text({}):M.goalsOnTrack.text({})}`;
}

export default function CoachPanel({goal,coachSettings,onChange}:Props){
  const isEn=useLocale()==='en';
  if(!coachEntitled())return null;
  const globalOn=Boolean(coachSettings?.globalEnabled);
  const on=coachOn(goal,coachSettings);
  const now=new Date();
  const dateKey=localDateKey(now);
  const items=on?suggestionsFor(goal,now,coachSettings):[];
  const sum=on?weeklySummary(goal,now,coachSettings):null;
  const numLocale=isEn?'en-US':'ar-EG-u-nu-latn';
  const toggle=(checked:boolean)=>{
    if(globalOn)onChange(setCoach(goal,checked,now,checked?'inherit':'off'));
    else onChange(setCoach(goal,checked,now));
  };
  return <section className="goal-coach" aria-label={isEn?`Smart coach for goal ${goal.title}`:`المدرّب الذكي لهدف ${goal.title}`}>
    <label className="goal-coach-switch">
      <input type="checkbox" role="switch" aria-label={isEn?`Enable smart coach for goal ${goal.title}`:`تفعيل المدرّب الذكي لهدف ${goal.title}`} checked={on} onChange={e=>toggle(e.target.checked)}/>
      <Sparkles size={15}/>
      <span>{isEn?'Smart Coach for this goal':'المدرّب الذكي لهذا الهدف'}</span>
      {globalOn&&!on&&<small className="muted">{isEn?'(excluded)':'(مستثنى)'}</small>}
    </label>
    {!on&&(
      <p className="muted small">
        {globalOn
          ?(isEn?'You excluded this goal from the Smart Coach; toggle it back on to track it.':'استثنيت هذا الهدف من التفعيل العام؛ أعد المفتاح لمتابعته.')
          :(isEn?'Motivates you when slacking and offers optional upgrades when consistent. Never lowers your pace.':'يحفّزك عند الفتور ويعرض ترقية اختيارية عند الثبات، ولا يخفّض وتيرتك أبدًا.')}
      </p>
    )}
    {on&&sum&&(
      <p className="small goal-coach-summary">
        {sum.rate===null
          ?(isEn?'Not enough completed periods yet. Insights will appear once history builds up.':'لا توجد فترات منتهية كافية بعد. ستظهر الملاحظات بعد أن يتجمع سجل.')
          :(isEn?`Last week: ${sum.done.toLocaleString(numLocale)} of ${sum.expected.toLocaleString(numLocale)} periods completed.`:`آخر أسبوع: ${sum.done.toLocaleString(numLocale)} من ${sum.expected.toLocaleString(numLocale)} فترة منجزة.`)}
      </p>
    )}
    {items.map(s=>{
      const isUpgrade=s.kind==='increase'&&Boolean(s.to)&&Boolean(s.stepId);
      const wisdom=selectWisdom(s.kind==='increase'?'upgrade':s.kind==='deadline-risk'?'deadline':'slacking',dateKey,s.id);
      return (
        <div className="goal-coach-card" key={s.id} role="group" aria-label={isEn?'Smart motivation':'توجيه ذكي'}>
          <p>{text(goal,s,isEn)}</p>
          <p className="small muted">
            {isEn?`“${wisdom.textEn}” — ${wisdom.authorEn} (${formatWisdomSource(wisdom, true)})`:`«${wisdom.textAr}» — ${wisdom.authorAr} (${formatWisdomSource(wisdom, false)})`}
          </p>
          <div className="goal-coach-actions">
            {isUpgrade&&(
              <button type="button" className="primary" onClick={()=>onChange(dismissSuggestion(applyStepPeriod(goal,s.stepId as string,s.to as 'daily'|'weekly'|'monthly'),s.id))}>
                {isEn?'Level Up':'رفع الهمّة'}
              </button>
            )}
            <button type="button" className="soft-btn" onClick={()=>onChange(dismissSuggestion(goal,s.id))}>
              {isUpgrade?(isEn?'Keep as is':'أبقها كما هي'):(isEn?'Got it':'تمام')}
            </button>
          </div>
        </div>
      );
    })}
  </section>;
}
