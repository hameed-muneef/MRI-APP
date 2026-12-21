import {lazy, Suspense, useCallback, useEffect, useState} from 'react';
import {BellRing, Clock3, ChevronLeft, ChevronRight, Moon, Sun, SunMedium, Sunrise, Sunset} from 'lucide-react';
const LocationQuickModal = lazy(() => import('../../components/LocationQuickModal'));
import {useCentralLocation} from '../../hooks/useCentralLocation';
import usePrayerTimes from '../../usePrayerTimes';
import {sanitizePrayerLocation, type PrayerLocation} from '../../prayer-location';
import {loadReminders} from '../../notifications/prefs-store';
import {
  NATIVE_SCHEDULE_UPDATED_EVENT,
  NOTIFICATIONS_CHANGED_EVENT,
} from '../../notifications/native-prayer-scheduler';
import {hhmmToDate} from '../../notifications/prayer-planner';
import {PRAYER_NAMES, type PrayerName, type Reminder} from '../../notifications/types';
import {formatRemaining, nextPrayer, upcomingReminders, type NextPrayer} from '../../notifications/upcoming';
import {requestNotificationSection} from '../../views/notifications/open-section';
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

const PRAYER_TIMELINE_ICONS: Record<PrayerName, typeof Sun> = {
  'الفجر': Sunrise,
  'الظهر': Sun,
  'العصر': SunMedium,
  'المغرب': Sunset,
  'العشاء': Moon,
};

function computePrayerProgress(prayers: Record<string, string>, next: NextPrayer | null, now: Date): number {
  if (!next) return 0;
  const idx = PRAYER_NAMES.indexOf(next.prayer);
  let prevAt: Date | null = null;
  if (next.tomorrow) {
    prevAt = hhmmToDate(prayers['العشاء'], now);
  } else if (idx <= 0) {
    prevAt = hhmmToDate(prayers['العشاء'], now, -1);
  } else {
    prevAt = hhmmToDate(prayers[PRAYER_NAMES[idx - 1]], now);
  }
  if (!prevAt) return 0.35;
  const total = next.at.getTime() - prevAt.getTime();
  if (total <= 0) return 0.35;
  const elapsed = now.getTime() - prevAt.getTime();
  return Math.min(0.96, Math.max(0.08, elapsed / total));
}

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

const RING_RADIUS = 38;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export default function HomeDashboard({
  prayers,
  prayerLocation,
  onPrayerLocation,
  notify,
  navigate,
}: {
  prayers: Record<string, string>;
  prayerLocation?: PrayerLocation;
  onPrayerLocation?: (location?: PrayerLocation) => void;
  notify?: (message: string) => void;
  navigate: (view: View) => void;
}) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const DirChevron = isEn ? ChevronRight : ChevronLeft;
  const timeFmt = isEn ? timeFmtEn : timeFmtAr;

  const sharedLocation = useCentralLocation();
  const located = usePrayerTimes(Boolean(prayerLocation) || Boolean(sharedLocation.coords), sanitizePrayerLocation(prayerLocation));
  const [reminders, setReminders] = useState<Reminder[] | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [locationModalOpen, setLocationModalOpen] = useState(false);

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

  const mergedPrayers = {...prayers, ...located.prayers};
  const next = nextPrayer(mergedPrayers, now);
  const upcoming = reminders ? upcomingReminders(reminders, now, 3) : [];
  const nextPrayerLabel = next ? (isEn ? (PRAYER_NAME_EN[next.prayer] ?? next.prayer) : next.prayer) : '';
  const progress = computePrayerProgress(mergedPrayers, next, now);
  const ringOffset = RING_CIRCUMFERENCE * (1 - progress);
  const countdownText = next
    ? (next.tomorrow
      ? `${isEn ? 'Tomorrow' : 'غدًا'} · ${formatRemainingLocalized(next.at.getTime() - now.getTime(), locale)}`
      : formatRemainingLocalized(next.at.getTime() - now.getTime(), locale))
    : '';

  return (
    <section className="home-dashboard" aria-label={isEn ? 'Up next today' : 'القادم اليوم'}>
      <button
        type="button"
        className="home-next-card home-next-card-prayer home-prayer-visual"
        onClick={() => {
          requestNotificationSection('prayer');
          navigate('settings');
        }}
      >
        <span className="hpv-main">
          <span className="hpv-info">
            <span className="hpv-header">
              <span className="home-next-icon hpv-clock-chip" aria-hidden="true">
                <Clock3 size={18}/>
              </span>
              <span className="hpv-title-stack">
                <small className="hpv-kicker">{isEn ? 'Next Prayer:' : 'الصلاة القادمة:'}</small>
                {next ? (
                  <strong className="hpv-prayer-name">{nextPrayerLabel}</strong>
                ) : (
                  <strong className="hpv-prayer-name">{isEn ? 'Prayer times not set' : 'لم تُضبط مواقيت الصلاة'}</strong>
                )}
              </span>
            </span>

            {next ? (
              <>
                <span className="home-next-countdown hpv-countdown">{countdownText}</span>
                <span className="hpv-bar" aria-hidden="true">
                  <span className="hpv-bar-fill" style={{width: `${Math.round(progress * 100)}%`}} />
                </span>
              </>
            ) : (
              <small className="hpv-unset-hint">
                {isEn ? 'Tap to enable location or choose your city' : 'اضغط لتفعيل الموقع أو اختيار مدينتك'}
              </small>
            )}
          </span>

          <span className={`hpv-ring-wrap${next ? '' : ' is-empty'}`} aria-hidden="true">
            <svg className="hpv-ring-svg" viewBox="0 0 92 92">
              <defs>
                <linearGradient id="hpvRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="var(--rb-ring-start, #1B4965)" />
                  <stop offset="65%" stopColor="var(--rb-ring-mid, #3E7FA6)" />
                  <stop offset="100%" stopColor="var(--rb-ring-end, #4B5EAA)" />
                </linearGradient>
              </defs>
              <circle className="hpv-ring-track" cx="46" cy="46" r={RING_RADIUS} />
              {next && (
                <circle
                  className="hpv-ring-arc"
                  cx="46"
                  cy="46"
                  r={RING_RADIUS}
                  stroke="url(#hpvRingGrad)"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                />
              )}
            </svg>
            <span className="hpv-ring-inner">
              {next ? (
                <>
                  <strong className="hpv-ring-name">{nextPrayerLabel}</strong>
                  <span className="home-next-time hpv-ring-time" dir="ltr">{timeFmt.format(next.at)}</span>
                </>
              ) : (
                <Clock3 size={22} className="hpv-ring-placeholder-icon" />
              )}
            </span>
          </span>
        </span>

        {next && (
          <span className="hpv-timeline" aria-hidden="true">
            {PRAYER_NAMES.map(name => {
              const Icon = PRAYER_TIMELINE_ICONS[name];
              const at = hhmmToDate(mergedPrayers[name], now);
              const isNext = next.prayer === name;
              const isPassed = Boolean(at && at.getTime() <= now.getTime());
              const stateCls = isNext ? 'is-next' : isPassed ? 'is-passed' : 'is-upcoming';
              return (
                <span key={name} className={`hpv-tl-item ${stateCls}`}>
                  <Icon size={13} className="hpv-tl-icon" />
                  <span className="hpv-tl-label">{isEn ? (PRAYER_NAME_EN[name] ?? name) : name}</span>
                  <span className="hpv-tl-dot" />
                </span>
              );
            })}
          </span>
        )}
      </button>

      {upcoming.length > 0 && (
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
              <span className="home-next-countdown">
                {isEn ? `${upcoming.length} upcoming` : `${toArabicDigits(String(upcoming.length))} قادمة`}
              </span>
            </span>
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
          </span>
          <DirChevron size={18} className="home-next-chevron" aria-hidden="true"/>
        </button>
      )}
      {locationModalOpen && (
        <Suspense fallback={null}>
          <LocationQuickModal
            open={locationModalOpen}
            onClose={() => setLocationModalOpen(false)}
            currentPrayerLocation={prayerLocation}
            onPrayerLocation={onPrayerLocation}
            notify={notify}
          />
        </Suspense>
      )}
    </section>
  );
}
