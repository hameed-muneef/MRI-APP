// بوابة أقسام التنبيهات: تصدير موجّهات التنقل الداخلي وعرض حالة الإذن وأقسام التنبيهات.

import {useEffect, useState, useRef} from 'react';
import {AlarmClock, Bell, BellOff, BellRing, CheckCircle2, Clock3, MoonStar} from 'lucide-react';
import {
  ensureSystemNotificationPermission,
  getBrowserPermission,
  isBrowserNotificationSupported,
  requestBrowserPermission,
} from '../../notifications/delivery';
import {stopAudio, unlockAudioPlayback} from '../../notifications/audio';
import {
  NOTIFICATIONS_CHANGED_EVENT,
  checkPermissions as checkNativePermissions,
  isNativePlatform,
  notifyNativePrefsChanged,
} from '../../notifications/native-prayer-scheduler';
import {loadPrefs, savePrefs} from '../../notifications/prefs-store';
import {openAppSettings} from '../../lib/settings-opener';
import type {TaskScheduleContext} from '../../notifications/task-planner';
import GeneralNotifications from './GeneralNotifications';
import PrayerNotifications from './PrayerNotifications';
import RemindersPanel from './RemindersPanel';
import TaskNotificationsPanel from './TaskNotificationsPanel';
import type {PrayerLocation} from '../../prayer-location';
import {latestNotifFailure, notifFailureText} from '../../notifications/diagnostics';
import {useLocale} from '../../i18n/locale';
// مفاتيح ودوال قسم التنبيهات انتقلت لملف مستقل (open-section.ts) عشان الـimport يبقى خفيف.
export {OPEN_SECTION_KEY, OPEN_SECTION_EVENT, requestNotificationSection, peekOpenSection, consumeOpenSection, type OpenSection} from './open-section';
import type {OpenSection} from './open-section';

/** سطر واحد هادي: يظهر فقط إن سجّلنا فشلًا فعليًا، بلا تفاصيل تقنية. */
function NotifFailureNote() {
  const [note, setNote] = useState('');
  useEffect(() => {
    const failure = latestNotifFailure();
    if (failure) setNote(notifFailureText(failure));
  }, []);
  if (!note) return null;
  return <p className="muted notif-failure-note" role="status">{note}</p>;
}

export function PermissionStatus() {
  const isEn = useLocale() === 'en';
  const nativeApp = isNativePlatform();
  const [nativeDisplay, setNativeDisplay] = useState<string>('prompt');
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | null>(() => getBrowserPermission());
  // سبب عدم اكتمال التفعيل: يظهر بدل أن يبدو الزر بلا أثر.
  const [enableNote, setEnableNote] = useState('');
  const browserSupported = !nativeApp && isBrowserNotificationSupported();

  useEffect(() => {
    if (!nativeApp) {
      setBrowserPerm(getBrowserPermission());
      return;
    }
    let active = true;
    void checkNativePermissions().then((p) => {
      if (active) setNativeDisplay(p.display);
    });
    return () => {
      active = false;
    };
  }, [nativeApp]);

  if (!nativeApp) {
    if (!browserSupported) {
      return (
        <div className="task-push-permission-bar perm-default">
          <div>
            <strong>{isEn ? 'Browser notifications:' : 'تنبيهات المتصفح:'}</strong>{' '}
            <span>{isEn ? 'Your current browser does not support system notifications; alerts and sounds will still play while the app is open.' : 'المتصفح الحالي لا يدعم إشعارات النظام؛ ستظهر التنبيهات والأصوات داخل التطبيق أثناء فتحه.'}</span>
          </div>
        </div>
      );
    }
    if (browserPerm === 'granted') {
      return (
        <div className="task-push-permission-bar perm-granted">
          <div>
            <strong>{isEn ? 'Browser notifications:' : 'إشعارات المتصفح:'}</strong>{' '}
            <span>{isEn ? 'Enabled — you will receive alerts and sounds via your browser and inside the app.' : 'مفعّلة — ستصلك التنبيهات والأصوات عبر المتصفح وداخل التطبيق.'}</span>
          </div>
          <span className="task-push-ok"><CheckCircle2 size={15}/> {isEn ? 'Active' : 'نشط'}</span>
        </div>
      );
    }
    if (browserPerm === 'denied') {
      return (
        <div className="task-push-permission-bar perm-denied">
          <div>
            <strong>{isEn ? 'Browser notifications:' : 'إشعارات المتصفح:'}</strong>{' '}
            <span role="status">{isEn ? 'Blocked. Enable them in site settings (lock icon).' : 'محظورة. فعّلها من إعدادات الموقع (رمز القفل).'}</span>
          </div>
        </div>
      );
    }
    return (
      <div className="task-push-permission-bar perm-default">
        <div>
          <strong>{isEn ? 'Browser notifications:' : 'إشعارات المتصفح:'}</strong>{' '}
          <span role="status">{isEn ? 'Permission not granted yet — enable it to receive alerts and Adhan outside the app as well.' : 'الإذن غير مفعّل بعد — فعّله لتصلك التنبيهات والأذان خارج التطبيق أيضًا.'}</span>
        </div>
        <button
          type="button"
          className="primary"
          onClick={() => {
            unlockAudioPlayback();
            setEnableNote('');
            void requestBrowserPermission().then((next) => {
              setBrowserPerm(next);
              if (next !== 'granted') {
                setEnableNote(isEn ? 'Notifications are blocked. Enable them in site settings (lock icon).' : 'الإشعارات محظورة. فعّلها من إعدادات الموقع (رمز القفل).');
              }
            });
          }}
        >
          <BellRing size={15}/> {isEn ? 'Enable browser notifications' : 'تفعيل إشعارات المتصفح'}
        </button>
        {enableNote&&<p className="small notif-enable-note" role="status">{enableNote}</p>}
      </div>
    );
  }

  if (nativeDisplay === 'granted') {
    return (
      <div className="task-push-permission-bar perm-granted">
        <div>
          <strong>{isEn ? 'System notifications:' : 'تنبيهات النظام:'}</strong>{' '}
          <span>{isEn ? 'Notifications and alarms run directly through your device, even when the app is closed.' : 'الإشعارات والمنبهات تعمل مباشرة عبر نظام الهاتف، حتى والتطبيق مغلق.'}</span>
        </div>
        <span className="task-push-ok"><CheckCircle2 size={15}/> {isEn ? 'Active' : 'نشط'}</span>
      </div>
    );
  }
  return (
    <div className="task-push-permission-bar perm-denied">
      <div>
        <strong>{isEn ? 'System notifications:' : 'تنبيهات النظام:'}</strong>{' '}
        <span role="status">{isEn ? 'Notification permission is off on this device; alarms and reminders will not fire while closed until enabled.' : 'إذن الإشعارات غير مفعّل على الهاتف؛ لن تصل المنبهات والتذكيرات والتطبيق مغلق حتى تفعيله.'}</span>
      </div>
      <button
        type="button"
        className="primary"
        onClick={() => void (async () => {
          setEnableNote('');
          const result = await ensureSystemNotificationPermission({force: true});
          setNativeDisplay(result);
          if (result === 'granted') return;
          const opened = await openAppSettings();
          if (!opened.opened) {
            setEnableNote(isEn ? 'Notifications are blocked. Enable them in Device Settings > Apps > الربانيون.' : 'الإشعارات محظورة. فعّلها من إعدادات الجهاز > التطبيقات > الربانيون.');
          }
        })()}
      >
        <BellRing size={15}/> {isEn ? 'Enable phone notifications' : 'تفعيل إشعارات الهاتف'}
      </button>
      {enableNote&&<p className="small notif-enable-note" role="status">{enableNote}</p>}
    </div>
  );
}

export function MasterAlarmsBar({notify}: {notify: (message: string) => void}) {
  const isEn = useLocale() === 'en';
  const [globalEnabled, setGlobalEnabled] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const sync = () => {
      void loadPrefs().then(({prefs}) => {
        if (active) setGlobalEnabled(prefs.global_enabled !== false);
      }).catch(() => {/* ignore */});
    };
    sync();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === 'rabbani-notif-prefs-v1') sync();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggleAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const {prefs: fresh} = await loadPrefs();
      const nextEnabled = fresh.global_enabled === false;
      await savePrefs({...fresh, global_enabled: nextEnabled});
      if (!nextEnabled) {
        stopAudio();
      } else {
        void ensureSystemNotificationPermission();
      }
      setGlobalEnabled(nextEnabled);
      notifyNativePrefsChanged();
      notify(
        nextEnabled
          ? (isEn ? 'All alarms and notifications enabled' : 'تم تفعيل كل المنبهات والتنبيهات')
          : (isEn ? 'All alarms and notifications disabled' : 'تم تعطيل كل المنبهات والتنبيهات'),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`notif-master-bar${globalEnabled ? '' : ' is-disabled'}`}
      data-master-alarms={globalEnabled ? 'enabled' : 'disabled'}
    >
      <div className="notif-master-copy">
        <strong>
          {globalEnabled
            ? (isEn ? 'Alarms & alerts are active' : 'المنبهات والتنبيهات مفعّلة')
            : (isEn ? 'All alarms are currently disabled' : 'كل المنبهات معطّلة حاليًا')}
        </strong>
        <span>
          {globalEnabled
            ? (isEn ? 'Includes personal alarms, task reminders, and Adhan.' : 'يشمل المنبهات الشخصية وتذكيرات المهام والأذان.')
            : (isEn ? 'No alarms, reminders, or Adhan will fire until re-enabled.' : 'لن تصلك منبهات أو تذكيرات أو أذان حتى إعادة التفعيل.')}
        </span>
      </div>
      <button
        type="button"
        className={globalEnabled ? 'outline-danger notif-master-btn' : 'primary notif-master-btn'}
        disabled={busy}
        aria-pressed={!globalEnabled}
        onClick={() => void toggleAll()}
      >
        {globalEnabled ? <BellOff size={16} aria-hidden="true"/> : <BellRing size={16} aria-hidden="true"/>}
        <span>
          {globalEnabled
            ? (isEn ? 'Disable all alarms' : 'تعطيل كل المنبهات')
            : (isEn ? 'Enable all alarms' : 'تفعيل كل المنبهات')}
        </span>
      </button>
    </div>
  );
}

type Props = {
  notify: (message: string) => void;
  goals?: {id: string; title: string}[];
  prayerLocation?: PrayerLocation;
  onPrayerLocation?: (location?: PrayerLocation) => void;
  taskContext?: TaskScheduleContext;
  mode?: 'alarms' | 'adhan' | 'quiet';
  focusTarget?: OpenSection | null;
  extraAdhanContent?: React.ReactNode;
  onOpenLicenses?: () => void;
  prayerTimes?: Record<string, string>;
};

export default function NotificationSettings({
  notify,
  goals,
  prayerLocation,
  onPrayerLocation,
  taskContext,
  mode,
  focusTarget,
  extraAdhanContent,
  onOpenLicenses,
  prayerTimes,
}: Props) {
  const isEn = useLocale() === 'en';
  const tasksRef = useRef<HTMLElement | null>(null);
  const [alarmsSubTab, setAlarmsSubTab] = useState<'reminders' | 'tasks'>(() =>
    focusTarget === 'tasks' ? 'tasks' : 'reminders',
  );

  useEffect(() => {
    if (focusTarget === 'tasks') {
      setAlarmsSubTab('tasks');
      tasksRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    } else if (focusTarget === 'reminders') {
      setAlarmsSubTab('reminders');
    }
  }, [focusTarget]);

  if (mode === 'alarms') {
    return (
      <div className="settings-section-stack">
        <MasterAlarmsBar notify={notify}/>
        <div className="notif-subtabs" role="tablist" aria-label={isEn ? 'Alarms and reminders sections' : 'أقسام المنبهات والتذكيرات'}>
          <button
            type="button"
            role="tab"
            aria-selected={alarmsSubTab === 'reminders'}
            className={alarmsSubTab === 'reminders' ? 'active' : ''}
            onClick={() => setAlarmsSubTab('reminders')}
          >
            <AlarmClock size={16}/> {isEn ? 'Personal Alarms' : 'منبهاتي الشخصية'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={alarmsSubTab === 'tasks'}
            className={alarmsSubTab === 'tasks' ? 'active' : ''}
            onClick={() => setAlarmsSubTab('tasks')}
          >
            <Clock3 size={16}/> {isEn ? 'Scheduled Task Reminders' : 'تذكيرات المهام المجدولة'}
          </button>
        </div>

        {alarmsSubTab === 'reminders' ? (
          <section className="panel notif-settings" aria-label={isEn ? 'Personal Alarms' : 'المنبهات الشخصية'}>
            <RemindersPanel notify={notify} goals={goals}/>
          </section>
        ) : (
          <section ref={tasksRef} className="panel notif-settings" aria-label={isEn ? 'Scheduled Daily Task Reminders' : 'تذكيرات المهام اليومية المجدولة'}>
            <h3><Clock3 size={18}/> {isEn ? 'Scheduled Daily Task Reminders' : 'تذكيرات المهام اليومية المجدولة'}</h3>
            <TaskNotificationsPanel notify={notify} taskContext={taskContext}/>
          </section>
        )}
      </div>
    );
  }

  if (mode === 'adhan') {
    return (
      <div className="settings-section-stack">
        <section className="panel notif-settings" aria-label={isEn ? 'Prayer Times & Adhan' : 'مواقيت الصلاة والأذان'}>
          <h3><Bell size={18}/> {isEn ? 'Prayer Times & Adhan' : 'مواقيت الصلاة والأذان'}</h3>
          <PrayerNotifications
            notify={notify}
            prayerLocation={prayerLocation}
            onPrayerLocation={onPrayerLocation}
            onOpenLicenses={onOpenLicenses}
            prayerTimes={prayerTimes}
            showGpsHero={focusTarget === 'prayer'}
          />
        </section>
        {extraAdhanContent}
      </div>
    );
  }

  if (mode === 'quiet') {
    return (
      <div className="settings-section-stack">
        <section className="panel notif-settings" aria-label={isEn ? 'General Settings & Quiet Hours' : 'الإعدادات العامة وساعات الهدوء'}>
          <h3><MoonStar size={18}/> {isEn ? 'General Settings & Quiet Hours' : 'الإعدادات العامة وساعات الهدوء'}</h3>
          <PermissionStatus/>
          <NotifFailureNote/>
          <GeneralNotifications notify={notify}/>
        </section>
      </div>
    );
  }

  return (
    <section className="panel notif-settings" aria-labelledby="notif-settings-title">
      <h3 id="notif-settings-title"><Bell size={18}/> {isEn ? 'Notifications & Alerts' : 'الإشعارات والتنبيهات'}</h3>
      <PermissionStatus/>
      <NotifFailureNote/>
      <RemindersPanel notify={notify} goals={goals}/>
    </section>
  );
}
