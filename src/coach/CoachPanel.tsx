import {Sparkles} from 'lucide-react';
import {goalSteps,type Goal,type GoalPeriod} from '../goal-plan';
import {applyStepPeriod,coachEntitled,coachOn,dismissSuggestion,setCoach,suggestionsFor,weeklySummary,type GoalPace,type Suggestion} from './engine';
import {COACH_MESSAGES as M} from './messages';
import type {CoachSettings} from './types';
import {useLocale} from '../i18n/locale';

const labelAr:Record<GoalPeriod,string>={daily:'يوميًا',weekly:'أسبوعيًا',monthly:'شهريًا',yearly:'سنويًا',custom:'تاريخ مخصص'};
const labelEn:Record<GoalPeriod,string>={daily:'daily',weekly:'weekly',monthly:'monthly',yearly:'yearly',custom:'custom date'};
type Props={goal:Goal;coachSettings?:CoachSettings;onChange:(goal:Goal)=>void};

function text(goal:Goal,s:Suggestion,isEn:boolean){
  const step=goalSteps(goal).find(x=>x.id===s.stepId);
  const label=isEn?labelEn:labelAr;
  const name=step?(isEn?`"${step.title}"`:`«${step.title}»`):'';
  if(s.kind==='lighten'){
    return isEn
      ?`Step ${name} has been slipping recently. Suggestion: switch it to ${label[s.to as GoalPeriod]} instead of ${label[step?.period??'daily']}.`
      :`خطوة ${name} تتعثر في الفترات الأخيرة. اقتراح: اجعلها ${label[s.to as GoalPeriod]} بدل ${label[step?.period??'daily']}.`;
  }
  if(s.kind==='increase'){
    return isEn
      ?`Great momentum on ${name}. Suggestion: raise its pace to ${label[s.to as GoalPeriod]}.`
      :`ماشي كويس في خطوة ${name}. اقتراح: ارفع وتيرتها إلى ${label[s.to as GoalPeriod]}.`;
  }
  if(s.kind==='early-warning'){
    return isEn
      ?`You paused on ${name} in recent periods. Resume it today before the gap widens.`
      :`انقطعت عن خطوة ${name} في الفترات الأخيرة. ابدأ بها اليوم قبل أن يتسع الفارق.`;
  }
  return isEn
    ?'This goal’s deadline is near with less than half completed. Consider lightening the steps or adjusting the date.'
    :'اقترب موعد الهدف والالتزام بخطواته أقل من النصف. فكّر في تخفيف الخطوات أو تعديل الموعد.';
}

/** سطر وتيرة الهدف: أرقام الفترات الأخيرة وما قبلها، وحالة واحدة من الرسائل الثابتة. */
export function goalPaceText(pace:GoalPace):string{
  if(!pace.steps)return M.goalsNoSteps.text({});
  if(!pace.enough)return M.goalsPaceUnknown.text({});
  const line=M.goalsPaceLine.text({done:pace.recent.done,expected:pace.recent.expected,prevDone:pace.previous.done,prevExpected:pace.previous.expected});
  return `${line} ${pace.behind?M.goalsBehind.text({}):M.goalsOnTrack.text({})}`;
}

export default function CoachPanel({goal,coachSettings,onChange}:Props){
  const isEn=useLocale()==='en';
  if(!coachEntitled())return null;
  const globalOn=Boolean(coachSettings?.globalEnabled);
  const on=coachOn(goal,coachSettings);
  const now=new Date();
  const items=on?suggestionsFor(goal,now,coachSettings):[];
  const sum=on?weeklySummary(goal,now,coachSettings):null;
  const numLocale=isEn?'en-US':'ar-EG-u-nu-latn';
  const toggle=(checked:boolean)=>{
    if(globalOn)onChange(setCoach(goal,checked,now,checked?'inherit':'off'));
    else onChange(setCoach(goal,checked,now));
  };
  return <section className="goal-coach" aria-label={isEn?`Suggestions for goal ${goal.title}`:`اقتراحات الهدف ${goal.title}`}>
    <label className="goal-coach-switch">
      <input type="checkbox" role="switch" aria-label={isEn?`Enable smart suggestions for goal ${goal.title}`:`تفعيل الاقتراحات الذكية لهدف ${goal.title}`} checked={on} onChange={e=>toggle(e.target.checked)}/>
      <Sparkles size={15}/>
      <span>{isEn?'Smart suggestions for this goal':'اقتراحات ذكية لهذا الهدف'}</span>
      {globalOn&&!on&&<small className="muted">{isEn?'(excluded)':'(مستثنى)'}</small>}
    </label>
    {!on&&(
      <p className="muted small">
        {globalOn
          ?(isEn?'You excluded this goal from global suggestions; toggle it back on to track it.':'استثنيت هذا الهدف من التفعيل العام؛ أعد المفتاح لمتابعته.')
          :(isEn?'Suggests pace adjustments based on your consistency. Nothing changes without your approval.':'يقترح تعديل وتيرة خطواتك بحسب التزامك. لا يغيّر شيئًا إلا بموافقتك.')}
      </p>
    )}
    {on&&sum&&(
      <p className="small goal-coach-summary">
        {sum.rate===null
          ?(isEn?'Not enough completed periods yet. Suggestions will appear once history builds up.':'لا توجد فترات منتهية كافية بعد. ستبدأ الاقتراحات بعد أن يتجمع سجل.')
          :(isEn?`Last week: ${sum.done.toLocaleString(numLocale)} of ${sum.expected.toLocaleString(numLocale)} periods completed.`:`آخر أسبوع: ${sum.done.toLocaleString(numLocale)} من ${sum.expected.toLocaleString(numLocale)} فترة منجزة.`)}
      </p>
    )}
    {items.map(s=>(
      <div className="goal-coach-card" key={s.id} role="group" aria-label={isEn?'Smart suggestion':'اقتراح ذكي'}>
        <p>{text(goal,s,isEn)}</p>
        <div className="goal-coach-actions">
          {s.to&&s.stepId&&(
            <button type="button" className="primary" onClick={()=>onChange(dismissSuggestion(applyStepPeriod(goal,s.stepId as string,s.to as 'daily'|'weekly'|'monthly'),s.id))}>
              {isEn?'Accept':'أقبل'}
            </button>
          )}
          <button type="button" className="soft-btn" onClick={()=>onChange(dismissSuggestion(goal,s.id))}>
            {s.to?(isEn?'Keep as is':'أبقها كما هي'):(isEn?'Got it':'تمام')}
          </button>
        </div>
      </div>
    ))}
  </section>;
}
