import {useEffect} from 'react';
import {CalendarClock, CheckCircle2, Plus, Trash2} from 'lucide-react';
import type {QuranAsset, QuranLearningState, RoutineActivity, RoutineKind, RoutineSlot} from '../../quran/types';
import {
  ROUTINE_KINDS, ROUTINE_SLOTS, WEEK_DAYS, dateKey, defaultRoutine, logRoutineCompletion,
  syncRoutineTasks
} from '../../quran/learning';
import {isTaskDone, markTaskDone} from '../../task-periods';
import type {Task} from '../../app-state';
import {uid} from '../../id';
import {useLocale} from '../../i18n/locale';
import {routineKindLabel, routineSlotLabel, surahDisplayName, weekdayLabel} from './i18n-helpers';
import {EmptyNote} from './ui';

type Props = {
  asset: QuranAsset;
  state: QuranLearningState;
  onState: (next: QuranLearningState) => void;
  tasks: Task[];
  onTasks: (tasks: Task[]) => void;
  notify: (text: string) => void;
  onOpenTasks: () => void;
};

export default function QuranRoutine({asset, state, onState, tasks, onTasks, notify, onOpenTasks}: Props) {
  const isEn = useLocale() === 'en';
  const today = dateKey();
  const patch = (partial: Partial<QuranLearningState>) =>
    onState({...state, ...partial, updatedAt: new Date().toISOString()});

  useEffect(() => {
    const next = syncRoutineTasks(tasks, state.routine, today, state.plans);
    if (JSON.stringify(next.map(task => [task.id, task.title, task.sourceLabel, task.period])) !== JSON.stringify(tasks.map(task => [task.id, task.title, task.sourceLabel, task.period]))) {
      onTasks(next);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.routine, state.plans, tasks, today]);

  const update = (id: string, partial: Partial<RoutineActivity>) => {
    patch({routine: state.routine.map(activity => activity.id === id ? {...activity, ...partial, updatedAt: new Date().toISOString()} : activity)});
  };

  const add = () => {
    const stamp = new Date().toISOString();
    patch({routine: [...state.routine, {
      id: uid(), kind: 'quran_reading', slot: 'any', days: [0, 1, 2, 3, 4, 5, 6], enabled: true,
      config: {}, createdAt: stamp, updatedAt: stamp
    }]});
  };

  const addSuggested = () => {
    patch({routine: defaultRoutine()});
    notify(isEn ? 'Suggested Wird added. You can edit or disable any activity.' : 'أُضيف الورد المقترح. يمكنك تعديل كل نشاط أو تعطيله.');
  };

  const remove = (id: string) => {
    patch({routine: state.routine.filter(activity => activity.id !== id)});
    notify(isEn ? 'Activity removed from your Wird. Memorization and reading logs remain saved.' : 'أُزيل النشاط من الورد. تقدم الحفظ والقراءة محفوظ في سجلاته.');
  };

  const todayTasks = tasks.filter(task => task.id.startsWith('quran:'));
  const complete = (activity: RoutineActivity) => {
    const task = todayTasks.find(item => item.id === `quran:${activity.id}`);
    if (task) onTasks(tasks.map(item => item.id === task.id ? markTaskDone(item, true) : item));
    onState(logRoutineCompletion(state, activity, today));
    notify(activity.kind === 'quran_memorization'
      ? (isEn ? 'Hifz Wird logged, and a new passage was queued for today’s revision without marking it mastered yet.' : 'سُجّل ورد الحفظ، ونُقل مقطع جديد إلى مراجعة اليوم دون اعتباره راسخًا.')
      : (isEn ? 'Wird completion logged in your achievement record.' : 'سُجّل إنجاز الورد في سجل الإنجاز.'));
  };

  return <div className="quran-routine">
    <div className="quran-section-head">
      <div><span className="eyebrow">{isEn ? 'My Daily Wird' : 'وردي اليومي'}</span><h2>{isEn ? 'Quran & Sunnah Routine' : 'ورد القرآن والسنة'}</h2><p>{isEn ? 'Selected activities appear in your Today’s Tasks.' : 'تظهر الأنشطة المختارة في مهام اليوم.'}</p></div>
      <div className="quran-head-actions"><button className="primary" onClick={add}><Plus size={16}/> {isEn ? 'New Activity' : 'نشاط جديد'}</button><button className="soft-btn" onClick={onOpenTasks}><CalendarClock size={16}/> {isEn ? 'Agenda' : 'الأجندة'}</button></div>
    </div>

    <section className="panel quran-routine-today">
      <h3>{isEn ? 'Today’s Wird' : 'ورد اليوم'}</h3>
      {todayTasks.length === 0 ? <EmptyNote>{isEn ? 'No activities scheduled for today. Enable an activity or add a new one.' : 'لا توجد أنشطة مجدولة اليوم. فعّل نشاطًا أو أضف غيره.'}</EmptyNote> : <ul className="quran-today-list">
        {todayTasks.map(task => {
          const activity = state.routine.find(item => `quran:${item.id}` === task.id);
          const done = isTaskDone(task);
          return <li key={task.id} className={done ? 'done' : ''}>
            <div><strong>{task.title}</strong><small>{task.sourceLabel}</small></div>
            {done ? <span className="quran-done"><CheckCircle2 size={16}/> {isEn ? 'Completed today' : 'منجز اليوم'}</span>
              : <button className="primary" disabled={!activity} onClick={() => activity && complete(activity)}><CheckCircle2 size={15}/> {isEn ? 'Complete' : 'إنجاز'}</button>}
          </li>;
        })}
      </ul>}
      
    </section>

    <section className="panel">
      <h3>{isEn ? 'Configure Wird' : 'إعداد الورد'}</h3>
      {state.routine.length === 0 ? <div className="quran-routine-suggest">
        <EmptyNote>{isEn ? 'No activities added yet. Tasks are only added to your daily list after you choose an activity.' : 'لم تُضف نشاطًا بعد. لا تُضاف مهام إلى قائمتك اليومية إلا بعد أن تختار نشاطًا.'}</EmptyNote>
        <button className="soft-btn" onClick={addSuggested}><Plus size={15}/> {isEn ? 'Add Suggested Wird (Recitation, Hifz, Revision, Hadith)' : 'أضف الورد المقترح (قراءة، حفظ، مراجعة، حديث)'}</button>
      </div> : <ul className="quran-routine-list">
        {state.routine.map(activity => {
          const plan = activity.config.planId ? state.plans.find(item => item.id === activity.config.planId) : undefined;
          const surah = activity.config.surah ? asset.surahs.find(item => item.n === activity.config.surah) : undefined;
          return <li key={activity.id} className={activity.enabled ? '' : 'disabled'}>
            <div className="quran-routine-row">
              <label className="quran-switch"><input type="checkbox" checked={activity.enabled} onChange={event => update(activity.id, {enabled: event.target.checked})}/> <span>{isEn ? 'Enabled' : 'مفعّل'}</span></label>
              <label>{isEn ? 'Activity' : 'النشاط'}<select value={activity.kind} onChange={event => update(activity.id, {kind: event.target.value as RoutineKind})}>
                {ROUTINE_KINDS.map(item => <option key={item.value} value={item.value}>{routineKindLabel(item.value, isEn)}</option>)}
              </select></label>
              <label>{isEn ? 'Suggested Time' : 'الوقت المقترح'}<select value={activity.slot} onChange={event => update(activity.id, {slot: event.target.value as RoutineSlot})}>
                {ROUTINE_SLOTS.map(item => <option key={item.value} value={item.value}>{routineSlotLabel(item.value, isEn)}</option>)}
              </select></label>
              <button className="icon-btn" aria-label={isEn ? 'Delete activity' : 'حذف النشاط'} onClick={() => remove(activity.id)}><Trash2 size={15}/></button>
            </div>

            {(activity.kind === 'quran_reading') && <div className="quran-routine-row quran-routine-config">
              <label>{isEn ? 'Surah' : 'السورة'}<select value={activity.config.surah ?? ''} onChange={event => update(activity.id, {config: {...activity.config, surah: event.target.value ? Number(event.target.value) : undefined, ayahFrom: 1, ayahTo: event.target.value ? asset.surahs.find(item => item.n === Number(event.target.value))?.ayahs : undefined}})}>
                <option value="">{isEn ? 'Not specified' : 'بدون تحديد'}</option>
                {asset.surahs.map(item => <option key={item.n} value={item.n}>{item.n}. {surahDisplayName(asset, item.n, isEn)}</option>)}
              </select></label>
              {surah && <><label>{isEn ? 'From Ayah' : 'من الآية'}<input type="number" min={1} max={surah.ayahs} value={activity.config.ayahFrom ?? 1} onChange={event => update(activity.id, {config: {...activity.config, ayahFrom: Number(event.target.value)}})}/></label>
                <label>{isEn ? 'To Ayah' : 'إلى الآية'}<input type="number" min={1} max={surah.ayahs} value={activity.config.ayahTo ?? surah.ayahs} onChange={event => update(activity.id, {config: {...activity.config, ayahTo: Number(event.target.value)}})}/></label></>}
            </div>}

            {(activity.kind === 'quran_memorization') && <div className="quran-routine-row quran-routine-config">
              <label>{isEn ? 'Hifz Plan' : 'خطة الحفظ'}<select value={activity.config.planId ?? ''} onChange={event => update(activity.id, {config: {...activity.config, planId: event.target.value || undefined}})}>
                <option value="">{isEn ? 'First active plan' : 'أول خطة نشطة'}</option>
                {state.plans.filter(item => item.contentType === 'quran' && item.status !== 'paused').map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select></label>
              {plan && <small>{isEn ? `Selected plan: ${plan.title}` : `الخطة المختارة: ${plan.title}`}</small>}
            </div>}

            {(activity.kind === 'hadith_reading' || activity.kind === 'hadith_memorization') && <div className="quran-routine-row quran-routine-config">
              <label>{isEn ? 'Collection' : 'المجموعة'}<select value={activity.config.collectionKey ?? ''} onChange={event => update(activity.id, {config: {...activity.config, collectionKey: event.target.value || undefined}})}>
                <option value="">{isEn ? 'Based on available source' : 'حسب المصدر المتاح'}</option>
                <option value="bukhari">{isEn ? 'Sahih al-Bukhari' : 'صحيح البخاري'}</option>
                <option value="muslim">{isEn ? 'Sahih Muslim' : 'صحيح مسلم'}</option>
              </select></label>
              <small>{isEn ? 'Hadith activities appear as content once a licensed source is imported.' : 'لا يظهر نشاط الحديث كمحتوى حتى يُستورد المصدر المرخص.'}</small>
            </div>}

            <fieldset className="quran-days quran-routine-days"><legend>{isEn ? 'Days' : 'الأيام'}</legend>
              {[6, 0, 1, 2, 3, 4, 5].map(index => { const label = WEEK_DAYS[index]; return <label key={label} className={activity.days.includes(index) ? 'selected' : ''}>
                <input type="checkbox" checked={activity.days.includes(index)} onChange={event => update(activity.id, {days: event.target.checked ? [...new Set([...activity.days, index])].sort() : activity.days.filter(day => day !== index)})}/>{weekdayLabel(index, isEn)}
              </label>; })}
            </fieldset>
          </li>;
        })}
      </ul>}
    </section>

    
  </div>;
}
