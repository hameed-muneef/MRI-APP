import {useState} from 'react';
import {Bell, BellOff, CalendarClock, CheckCircle2, Clock3, Wind} from 'lucide-react';
import type {Period, Task, TaskSchedule, Wird} from '../../app-state';
import {periodKey} from '../../wird-periods';
import {TaskTimeSelect} from '../../TaskTimeSelect';
import {dateLabel, timeLabel} from '../../day-timing';
import {useLocale} from '../../i18n/locale';
import {isAgendaScheduleMissed} from './agenda-order';
import {effectiveWirdScheduleDate} from './agenda-logic';
import {builtinTitle} from '../../i18n/builtin-labels';

const PERIOD_LABEL: Record<Period, string> = {daily: 'يومي', weekly: 'أسبوعي', monthly: 'شهري'};
const PERIOD_LABEL_EN: Record<Period, string> = {daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly'};

/** أوراد الفترة الحالية غير المكتملة، ما عدا الورد اللي ليه مهمة جاهزة في الأجندة (wird-task-<id>) عشان ما يتكررش. */
export function wirdsForToday(wirds: Wird[], tasks: Task[], now = new Date()): Wird[] {
  const withTask = new Set(tasks.map(task => task.id));
  return wirds.filter(wird => {
    if (wird.target < 1 || withTask.has(`wird-task-${wird.id}`)) return false;
    const count = wird.periodKey === periodKey(wird.period, now) ? wird.count : 0;
    return count < wird.target;
  });
}

/** أوراد غير مكتملة مفلترة حسب تبويب الأجندة (يومي / أسبوعي / شهري). */
export function wirdsForAgendaPeriod(
  wirds: Wird[],
  tasks: Task[],
  period: Period,
  now = new Date(),
): Wird[] {
  return wirdsForToday(wirds, tasks, now).filter(wird => wird.period === period);
}

type Props = {
  wirds: Wird[];
  tasks: Task[];
  /** قائمة أوراد مفلترة مسبقًا حسب التبويب الفرعي (اليوم / غدًا / متأخرة / قادمة). */
  filteredWirds?: Wird[];
  period?: Period;
  todayDate: string;
  nowMs?: number;
  taskSchedules?: Record<string, TaskSchedule>;
  onScheduleWird?: (
    wirdId: string,
    title: string,
    period: Period,
    payload: {date: string; time: string; notifyEnabled: boolean},
  ) => void;
  onComplete?: (wirdId: string, title: string) => void;
  onOpenWirds?: () => void;
};

const currentClock = (date: Date) =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

export default function TodayWirdsBlock({
  wirds,
  tasks,
  filteredWirds,
  period,
  todayDate,
  nowMs,
  taskSchedules = {},
  onScheduleWird,
  onComplete,
  onOpenWirds,
}: Props) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const [openScheduleId, setOpenScheduleId] = useState<string | null>(null);
  const [draftDate, setDraftDate] = useState<Record<string, string>>({});
  const [draftTime, setDraftTime] = useState<Record<string, string>>({});
  const [draftNotify, setDraftNotify] = useState<Record<string, boolean>>({});

  const nowDate = nowMs ? new Date(nowMs) : new Date();
  const rawRows = filteredWirds ?? (period ? wirdsForAgendaPeriod(wirds, tasks, period, nowDate) : wirdsForToday(wirds, tasks, nowDate));
  if (rawRows.length === 0) return null;

  const isWirdMissed = (wird: Wird) => {
    const sch = taskSchedules[`wird-task-${wird.id}`];
    const effDate = effectiveWirdScheduleDate(wird, sch, todayDate);
    return isAgendaScheduleMissed(
      effDate,
      sch?.confirmedTime ?? sch?.initialTime,
      todayDate,
      nowDate,
    );
  };

  // الأوراد التي فات وقتها تُنقل تلقائيًا إلى نهاية قائمة الأوراد
  const rows = [
    ...rawRows.filter(wird => !isWirdMissed(wird)),
    ...rawRows.filter(wird => isWirdMissed(wird)),
  ];

  const closeSchedule = (id: string) => {
    setOpenScheduleId(null);
    setDraftDate(prev => { const next = {...prev}; delete next[id]; return next; });
    setDraftTime(prev => { const next = {...prev}; delete next[id]; return next; });
    setDraftNotify(prev => { const next = {...prev}; delete next[id]; return next; });
  };

  const numLocale = isEn ? 'en-US' : 'ar-EG-u-nu-latn';

  return (
    <section className="today-reminders today-wirds" aria-label={isEn ? 'Wirds' : 'الأوراد'}>
      <div className="today-task-heading" role="heading" aria-level={3}>{isEn ? 'Wirds' : 'الأوراد'}</div>
      <ul className="today-task-list">
        {rows.map(wird => {
          const count = wird.periodKey === periodKey(wird.period, nowDate) ? wird.count : 0;
          const scheduleKey = `wird-task-${wird.id}`;
          const schedule = taskSchedules[scheduleKey];
          const scheduledDate = effectiveWirdScheduleDate(wird, schedule, todayDate);
          const scheduledTime = schedule?.confirmedTime ?? schedule?.initialTime;
          const isOpen = openScheduleId === wird.id;
          const isMissed = isWirdMissed(wird);
          const dateValue = draftDate[wird.id] ?? (isMissed ? todayDate : scheduledDate ?? todayDate);
          const timeValue = draftTime[wird.id] ?? ((isMissed ? '' : scheduledTime) || currentClock(nowDate));
          const notifyEnabled = draftNotify[wird.id] ?? schedule?.notifyEnabled ?? true;
          const displayTitle = builtinTitle(wird.id, wird.title, isEn);
          const scheduleBtnLabel = isMissed
            ? (isEn ? 'Reschedule' : 'إعادة جدولة')
            : scheduledDate
              ? (isEn ? 'Edit Time' : 'تعديل الموعد')
              : (isEn ? 'Schedule' : 'جدولة');

          return (
            <li key={wird.id} data-source-kind="wird" className={`today-task-card today-wird-row${isMissed ? ' is-missed' : ''}${isOpen ? ' is-schedule-open' : ''}`}>
              <div className="today-task-head">
                <div className="today-task-info">
                  <strong className="today-task-title" data-no-translate="true">{displayTitle}</strong>
                  <span className="today-task-source">
                    <span className="task-source-tag">
                      <Wind size={12} aria-hidden="true"/>
                      <span className="task-source-tag-text">{isEn ? `${PERIOD_LABEL_EN[wird.period]} Wird` : `ورد ${PERIOD_LABEL[wird.period]}`}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="agenda-nums">
                      {count.toLocaleString(numLocale)} {isEn ? 'of' : 'من'} {wird.target.toLocaleString(numLocale)}
                    </span>
                  </span>
                  {isMissed && (
                    <span className="today-task-nextup is-missed" data-nextup="missed">
                      <Clock3 size={12} aria-hidden="true"/> {isEn ? 'Missed today' : 'فات وقته اليوم'}
                    </span>
                  )}
                </div>
              </div>

              {scheduledDate && (
                <div className="today-task-meta">
                  <span className="today-task-meta-item is-confirmed">
                    <CalendarClock size={13} aria-hidden="true"/>
                    <span>
                      {isEn ? 'Scheduled: ' : 'مجدول: '}
                      <span className="agenda-nums">
                        {dateLabel(scheduledDate, locale)}
                        {scheduledTime ? ` · ${timeLabel(scheduledTime, locale)}` : ''}
                      </span>
                    </span>
                  </span>
                  <span className={`today-task-meta-item task-notify-meta ${schedule?.notifyEnabled !== false ? 'active' : 'muted'}`}>
                    {schedule?.notifyEnabled !== false ? <Bell size={13} aria-hidden="true"/> : <BellOff size={13} aria-hidden="true"/>}
                    <span>
                      {schedule?.notifyEnabled !== false
                        ? (isEn ? 'Alert on' : 'التنبيه مفعّل')
                        : (isEn ? 'Alert off' : 'التنبيه موقوف')}
                    </span>
                  </span>
                </div>
              )}

              <div className="today-task-actions">
                <button
                  type="button"
                  className="today-task-complete-btn"
                  aria-label={isEn ? `Complete ${displayTitle}` : `إنجاز ${wird.title}`}
                  onClick={() => onComplete?.(wird.id, wird.title)}
                  disabled={!onComplete}
                >
                  <CheckCircle2 size={16} aria-hidden="true"/>
                  <span className="today-task-btn-label">{isEn ? 'Complete' : 'إنجاز'}</span>
                </button>
                {onOpenWirds && (
                  <button type="button" className="soft-btn today-task-open-btn" onClick={onOpenWirds}>
                    {isEn ? 'Open' : 'فتح'}
                  </button>
                )}
                {onScheduleWird && (
                  <button
                    type="button"
                    className={`soft-btn agenda-schedule-btn${isOpen ? ' is-open' : ''}`}
                    aria-label={scheduleBtnLabel}
                    aria-expanded={isOpen}
                    aria-controls={`wird-schedule-${wird.id}`}
                    onClick={() => (isOpen ? closeSchedule(wird.id) : setOpenScheduleId(wird.id))}
                  >
                    <CalendarClock size={15} aria-hidden="true"/>
                    <span className="today-task-btn-label">{scheduleBtnLabel}</span>
                  </button>
                )}
              </div>

              {isOpen && onScheduleWird && (
                <div className="today-task-schedule" id={`wird-schedule-${wird.id}`}>
                  <div className="today-task-fields">
                    <label className="today-task-field today-task-field-date">
                      <span>{isEn ? 'Date' : 'التاريخ'}</span>
                      <input
                        type="date"
                        aria-label={isEn ? `Schedule date for ${displayTitle}` : `تاريخ جدولة ${wird.title}`}
                        min={todayDate}
                        value={dateValue}
                        onChange={event => setDraftDate(prev => ({...prev, [wird.id]: event.target.value}))}
                      />
                    </label>

                    <label className="today-task-field today-task-field-time">
                      <span>{isEn ? 'Time' : 'الوقت'}</span>
                      <TaskTimeSelect
                        value={timeValue}
                        label={isEn ? `Schedule time for ${displayTitle}` : `وقت جدولة ${wird.title}`}
                        onChange={value => setDraftTime(prev => ({...prev, [wird.id]: value}))}
                      />
                    </label>

                    <div className="today-task-alert-row">
                      <button
                        type="button"
                        className={`today-task-notify-btn${notifyEnabled ? ' is-on' : ''}`}
                        aria-pressed={notifyEnabled}
                        onClick={() => setDraftNotify(prev => ({...prev, [wird.id]: !notifyEnabled}))}
                      >
                        {notifyEnabled ? <Bell size={15} aria-hidden="true"/> : <BellOff size={15} aria-hidden="true"/>}
                        <span>{notifyEnabled ? (isEn ? 'Alert on' : 'التنبيه مفعّل') : (isEn ? 'Alert off' : 'التنبيه موقوف')}</span>
                      </button>
                    </div>
                  </div>

                  <div className="today-task-footer">
                    <button
                      type="button"
                      className="today-task-draft-btn"
                      onClick={() => closeSchedule(wird.id)}
                    >
                      {isEn ? 'Cancel' : 'إلغاء'}
                    </button>
                    <button
                      type="button"
                      className="primary today-task-confirm-btn"
                      onClick={() => {
                        onScheduleWird(wird.id, wird.title, wird.period, {
                          date: dateValue,
                          time: timeValue,
                          notifyEnabled,
                        });
                        closeSchedule(wird.id);
                      }}
                    >
                      {isEn ? 'Confirm Schedule' : 'تأكيد الجدولة'}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
