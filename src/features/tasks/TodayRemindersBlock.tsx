import {useEffect, useMemo, useState} from 'react';
import {Bell, BellOff, Clock3} from 'lucide-react';
import {NOTIFICATIONS_CHANGED_EVENT, notifyNativePrefsChanged} from '../../notifications/native-prayer-scheduler';
import {loadReminders, readStoredReminders, REMINDERS_STORAGE_KEY, storeLocalReminder} from '../../notifications/prefs-store';
import {nextDueDate} from '../../notifications/scheduler';
import {toggleReminder} from '../../notifications/service';
import type {Reminder} from '../../notifications/types';
import {useLocale} from '../../i18n/locale';
import {translateUiPhrase} from '../../i18n/phrase-map';

const clockFmt = new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit'});

function sameLocalDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** أول موعد للتذكير في يوم `now` (مضى وقته أو لم يحن). null لو لا يقع اليوم. */
export function reminderTimeToday(reminder: Reminder, now: Date): Date | null {
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const next = nextDueDate({...reminder, enabled: true}, new Date(startOfDay.getTime() - 1));
  return next && sameLocalDay(next, now) ? next : null;
}

export function remindersForToday(reminders: Reminder[], now: Date): {reminder: Reminder; at: Date}[] {
  return reminders
    .map(reminder => ({reminder, at: reminderTimeToday(reminder, now)}))
    .filter((row): row is {reminder: Reminder; at: Date} => row.at !== null)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

export default function TodayRemindersBlock() {
  const isEn = useLocale() === 'en';
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const sync = () => {
      void (async () => {
        try {
          const {reminders: loaded} = await loadReminders();
          if (active) {setReminders(loaded); setNow(new Date());}
        } catch {/* القائمة تبقى فارغة */}
      })();
    };
    sync();
    const onStorage = (event: StorageEvent) => {if (event.key === null || event.key === REMINDERS_STORAGE_KEY) sync();};
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
    window.addEventListener('storage', onStorage);
    const ticker = window.setInterval(() => setNow(new Date()), 60000);
    return () => {
      active = false;
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
      window.removeEventListener('storage', onStorage);
      window.clearInterval(ticker);
    };
  }, []);

  const rows = useMemo(() => remindersForToday(reminders, now), [reminders, now]);
  if (rows.length === 0) return null;

  const toggle = async (reminder: Reminder) => {
    if (busy) return;
    setBusy(true);
    try {
      const enabled = !reminder.enabled;
      try {await toggleReminder(reminder.id, enabled);} catch {/* تعديل محلي عند غياب السحابة */}
      const next = storeLocalReminder(
        (readStoredReminders() ?? reminders).map(item => (item.id === reminder.id ? {...item, enabled, updated_at: new Date().toISOString()} : item)),
      );
      setReminders(next);
      setNow(new Date());
      notifyNativePrefsChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="today-reminders" aria-label={isEn ? 'Today’s Reminders' : 'تذكيرات اليوم'}>
      <div className="today-task-heading" role="heading" aria-level={3}>{isEn ? 'Today’s Reminders' : 'تذكيرات اليوم'}</div>
      <ul className="today-task-list">
        {rows.map(({reminder, at}) => {
          const displayTitle = isEn ? (translateUiPhrase(reminder.title) ?? reminder.title) : reminder.title;
          return (
            <li key={reminder.id} className="today-task-card today-reminder-row">
              <div className="today-task-head">
                <div className="today-task-info">
                  <strong className="today-task-title">{displayTitle}</strong>
                  <span className="today-task-meta-item"><Clock3 size={13} aria-hidden="true"/> <span dir="ltr">{clockFmt.format(at)}</span></span>
                </div>
                <button
                  type="button"
                  className={`today-task-notify-btn${reminder.enabled ? ' is-on' : ''}`}
                  aria-pressed={reminder.enabled}
                  aria-label={
                    reminder.enabled
                      ? (isEn ? `Pause reminder ${displayTitle}` : `إيقاف تذكير ${reminder.title}`)
                      : (isEn ? `Enable reminder ${displayTitle}` : `تشغيل تذكير ${reminder.title}`)
                  }
                  disabled={busy}
                  onClick={() => {void toggle(reminder);}}
                >
                  {reminder.enabled ? <Bell size={16} aria-hidden="true"/> : <BellOff size={16} aria-hidden="true"/>}
                  <span>{reminder.enabled ? (isEn ? 'Enabled' : 'مفعّل') : (isEn ? 'Paused' : 'موقوف')}</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
