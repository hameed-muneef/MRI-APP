import {useCallback, useEffect, useState} from 'react';
import {BellRing, Clock3, ChevronLeft, ChevronRight} from 'lucide-react';
import {useCentralLocation} from '../../hooks/useCentralLocation';
import usePrayerTimes from '../../usePrayerTimes';
import {sanitizePrayerLocation, type PrayerLocation} from '../../prayer-location';
import {loadReminders} from '../../notifications/prefs-store';
import {
  NATIVE_SCHEDULE_UPDATED_EVENT,
  NOTIFICATIONS_CHANGED_EVENT,
} from '../../notifications/native-prayer-scheduler';
import {formatRemaining, nextPrayer, upcomingReminders} from '../../notifications/upcoming';
import {requestNotificationSection} from '../../views/notifications/NotificationSettings';
import type {Reminder} from '../../notifications/types';
import type {View} from '../../app-state';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useLocale, type Locale} from '../../i18n/locale';

const toArabicDigits = (input: string) => toLatinDigits(input);
const timeFmtAr = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {hour: 'numeric', minute: '2-digit'});
const timeFmtEn = new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit'});
const dayFmtAr = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {weekday: 'short', day: 'numeric', month: 'short'});
const dayFmtEn = new Intl.DateTimeFormat('en-US', {weekday: 'short', day: 'numeric', month: 'short'});

const PRAYER_NAME_EN: Record<string, string> = {
  'الفجر': 'Fajr',
  'الشروق': 'Sunrise',
  'الظهر': 'Dhuhr',
  'العصر': 'Asr',
  'المغرب': 'Maghrib',
  'العشاء': 'Isha',
  'الضحى': 'Duha',
};

function formatRemainingLocalized(ms: number, locale: Locale): string {
  if (locale !== 'en') return toArabicDigits(formatRemaining(ms));
  const totalMin = Math.max(0, Math.round(ms / 60000));
  if (totalMin < 1) return 'Now';
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `In ${m}m`;
  if (m === 0) return `In ${h}h`;
  return `In ${h}h ${m}m`;
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

function formatReminderWhen(at: Date, now: Date, locale: Locale, isSnoozed?: boolean): string {
  const isEn = locale === 'en';
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dayLabel = isSameLocalDay(at, now)
    ? (isEn ? 'Today' : 'اليوم')
    : isSameLocalDay(at, tomorrow)
      ? (isEn ? 'Tomorrow' : 'غدًا')
      : (isEn ? dayFmtEn : dayFmtAr).format(at);
  const remaining = formatRemainingLocalized(at.getTime() - now.getTime(), locale);
  return isSnoozed
    ? `${isEn ? 'Snoozed' : 'مؤجل مؤقتًا'} · ${remaining}`
    : `${dayLabel} · ${remaining}`;
}

export default function HomeDashboard({
  prayers,
  prayerLocation,
  navigate,
}: {
  prayers: Record<string, string>;
  prayerLocation?: PrayerLocation;
  navigate: (view: View) => void;
}) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const DirChevron = isEn ? ChevronRight : ChevronLeft;
  const timeFmt = isEn ? timeFmtEn : timeFmtAr;

  // الموقع المركزي المشترك: إن وُجد موقع للجهاز أو موقع يدوي تُحسب المواقيت منه دون طلب إضافي.
  const sharedLocation = useCentralLocation();
  const located = usePrayerTimes(Boolean(prayerLocation) || Boolean(sharedLocation.coords), sanitizePrayerLocation(prayerLocation));
  const [reminders, setReminders] = useState<Reminder[] | null>(null);
  const [now, setNow] = useState(() => new Date());

  const refreshReminders = useCallback(() => {
    let active = true;
    void loadReminders()
      .then(result => {
        if (active) setReminders(result.reminders);
      })
      .catch(() => {
        if (active) setReminders([]);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const cancelInitial = refreshReminders();
    const onChanged = () => {
      setNow(new Date());
      void loadReminders()
        .then(result => setReminders(result.reminders))
        .catch(() => {});
    };
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    window.addEventListener(NATIVE_SCHEDULE_UPDATED_EVENT, onChanged);
    window.addEventListener('storage', onChanged);
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => {
      cancelInitial();
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
      window.removeEventListener(NATIVE_SCHEDULE_UPDATED_EVENT, onChanged);
      window.removeEventListener('storage', onChanged);
      window.clearInterval(timer);
    };
  }, [refreshReminders]);

  const next = nextPrayer({...prayers, ...located.prayers}, now);
  const upcoming = reminders ? upcomingReminders(reminders, now, 3) : [];
  const nextPrayerLabel = next ? (isEn ? (PRAYER_NAME_EN[next.prayer] ?? next.prayer) : next.prayer) : '';

  return (
    <section className="home-dashboard" aria-label={isEn ? 'Up next today' : 'القادم اليوم'}>
      <button
        type="button"
        className="home-next-card home-next-card-prayer"
        onClick={() => {
          requestNotificationSection('prayer');
          navigate('settings');
        }}
      >
        <span className="home-next-icon" aria-hidden="true">
          <Clock3 size={21}/>
        </span>
        <span className="home-next-body">
          <span className="home-next-kicker">
            <small>{isEn ? 'Next Prayer' : 'الصلاة القادمة'}</small>
            {next && (
              <span className="home-next-countdown">
                {next.tomorrow
                  ? `${isEn ? 'Tomorrow' : 'غدًا'} · ${formatRemainingLocalized(next.at.getTime() - now.getTime(), locale)}`
                  : formatRemainingLocalized(next.at.getTime() - now.getTime(), locale)}
              </span>
            )}
          </span>
          {next ? (
            <span className="home-next-headline">
              <strong>{nextPrayerLabel}</strong>
              <span className="home-next-time" dir="ltr">{timeFmt.format(next.at)}</span>
            </span>
          ) : (
            <>
              <strong>{isEn ? 'Prayer times not set' : 'لم تُضبط مواقيت الصلاة'}</strong>
              <small>{isEn ? 'Choose your city in Prayer Settings' : 'اختر مدينتك من إعدادات الصلاة'}</small>
            </>
          )}
        </span>
        <DirChevron size={18} className="home-next-chevron" aria-hidden="true"/>
      </button>

      <button
        type="button"
        className="home-next-card home-next-card-reminders"
        onClick={() => {
          requestNotificationSection('reminders');
          navigate('settings');
        }}
      >
        <span className="home-next-icon" aria-hidden="true">
          <BellRing size={21}/>
        </span>
        <span className="home-next-body">
          <span className="home-next-kicker">
            <small>{isEn ? 'Upcoming Reminders' : 'التذكيرات القادمة'}</small>
            {upcoming.length > 0 && (
              <span className="home-next-countdown">
                {isEn ? `${upcoming.length} upcoming` : `${toArabicDigits(String(upcoming.length))} قادمة`}
              </span>
            )}
          </span>
          {reminders === null ? (
            <strong>{isEn ? 'Loading…' : 'جارٍ التحميل…'}</strong>
          ) : upcoming.length === 0 ? (
            <>
              <strong>{isEn ? 'No upcoming reminders' : 'لا توجد تذكيرات قادمة'}</strong>
              <small>{isEn ? 'Tap to add an alarm or daily preset' : 'اضغط لإضافة منبه أو اختيار قالب يومي'}</small>
            </>
          ) : (
            <ul className="home-upcoming-list">
              {upcoming.map(({reminder, at, isSnoozed}) => (
                <li key={reminder.id} className="home-upcoming-row">
                  <span className="home-upcoming-title-line">
                    <strong>{reminder.title}</strong>
                    <span className="home-next-time" dir="ltr">{timeFmt.format(at)}</span>
                  </span>
                  <small>{formatReminderWhen(at, now, locale, isSnoozed)}</small>
                </li>
              ))}
            </ul>
          )}
        </span>
        <DirChevron size={18} className="home-next-chevron" aria-hidden="true"/>
      </button>
    </section>
  );
}
