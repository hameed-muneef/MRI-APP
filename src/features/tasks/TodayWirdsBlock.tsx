import {CheckCircle2, ChevronLeft} from 'lucide-react';
import type {Task, Wird} from '../../app-state';
import {periodKey} from '../../wird-periods';

const PERIOD_LABEL = {daily: 'يومي', weekly: 'أسبوعي', monthly: 'شهري'} as const;

/** أوراد الفترة الحالية غير المكتملة، ما عدا الورد اللي ليه مهمة جاهزة في مركز المهام (wird-task-<id>) عشان ما يتكررش. */
export function wirdsForToday(wirds: Wird[], tasks: Task[], now = new Date()): Wird[] {
  const withTask = new Set(tasks.map(task => task.id));
  return wirds.filter(wird => {
    if (wird.target < 1 || withTask.has(`wird-task-${wird.id}`)) return false;
    const count = wird.periodKey === periodKey(wird.period, now) ? wird.count : 0;
    return count < wird.target;
  });
}

type Props = {
  wirds: Wird[];
  tasks: Task[];
  onComplete?: (wirdId: string) => void;
  onOpen?: () => void;
};

export default function TodayWirdsBlock({wirds, tasks, onComplete, onOpen}: Props) {
  const rows = wirdsForToday(wirds, tasks);
  if (rows.length === 0) return null;
  const nowKey = (wird: Wird) => periodKey(wird.period, new Date());
  return (
    <section className="today-reminders today-wirds" aria-label="أوراد النهاردة">
      <div className="today-task-heading" role="heading" aria-level={3}>الأوراد</div>
      <ul className="today-task-list">
        {rows.map(wird => {
          const count = wird.periodKey === nowKey(wird) ? wird.count : 0;
          return (
            <li key={wird.id} className="today-task-card today-wird-row">
              <div className="today-task-head">
                <button type="button" className="today-wird-open" aria-label={`فتح الورد ${wird.title}`} onClick={() => onOpen?.()} disabled={!onOpen}>
                  <span className="today-task-info">
                    <strong className="today-task-title">{wird.title}</strong>
                    <span className="today-task-source">
                      <span>ورد {PERIOD_LABEL[wird.period]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{count.toLocaleString('ar-EG')} / {wird.target.toLocaleString('ar-EG')}</span>
                    </span>
                  </span>
                  <ChevronLeft size={16} aria-hidden="true"/>
                </button>
                <button
                  type="button"
                  className="today-task-complete-btn"
                  aria-label={`إنجاز الورد ${wird.title}`}
                  onClick={() => onComplete?.(wird.id)}
                  disabled={!onComplete}
                >
                  <CheckCircle2 size={16} aria-hidden="true"/>
                  <span>إنجاز</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
