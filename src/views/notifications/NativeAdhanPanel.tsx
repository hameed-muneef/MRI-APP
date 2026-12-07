// src/views/notifications/NativeAdhanPanel.tsx
import { resolveSchedulingLocation } from '../../notifications/scheduling-location';
import { useCallback, useEffect, useState } from 'react';
import { loadPrefs, loadReminders, savePrefs } from '../../notifications/prefs-store';
import { type PrayerLocation } from '../../prayer-location';
import {
  addAppResumeListener,
  getAndroidEnvironmentStatus,
  getNativeRecomputeState,
  type NativeRecomputeState,
  openAppSettings as openNativeAppSettings,
  openBatterySettings as openNativeBatterySettings,
  openExactAlarmSettings as openNativeExactAlarmSettings,
  stopNativeAdhan,
  type AndroidEnvironmentStatus,
} from '../../lib/settings-opener';
import { getNativeBackgroundAudioPlugin } from '../../audio/native-bridge';
import {
  BUNDLED_ADHAN_SOUNDS,
  getSelectedDefaultAdhanId,
  resolvePrayerAdhan,
} from '../../sounds/adhan-catalog';
import {
  ensureChannels,
  checkPermissions,
  requestPermissions,
  schedulePrayerNotifications,
  scheduleNativePersonalReminders,
  buildNativeAdhanAlarmInputs,
  DEFAULT_SCHEDULE_DAYS,
  notifyNativePrefsChanged,
  cancelAllPrayerNotifications,
  getActiveAdhanChannelInfo,
  isNativePlatform,
  ADHAN_CHANNEL_ID,
  GENERAL_CHANNEL_ID,
  NATIVE_SCHEDULE_UPDATED_EVENT,
  type ActiveChannelInfo,
} from '../../notifications/native-prayer-scheduler';

import { useLocale } from '../../i18n/locale';
import {adhanLabel} from '../../i18n/display-names';

const PRAYER_EN_MAP: Record<string, string> = {
  'الفجر': 'Fajr',
  'الظهر': 'Dhuhr',
  'العصر': 'Asr',
  'المغرب': 'Maghrib',
  'العشاء': 'Isha',
};

interface Props {
  prayerLocation?: PrayerLocation;
  onNotify: (m: string) => void;
  /** داخل شاشة الإشعارات: لا عنوان مكرر، فالقسم الأعلى يسمّي نفسه. */
  embedded?: boolean;
}

export default function NativeAdhanPanel({ prayerLocation, onNotify, embedded = false }: Props) {
  const isEn = useLocale() === 'en';
  const [perm, setPerm] = useState<{ display: string; exact: string }>({ display: 'prompt', exact: 'unsupported' });
  const [envStatus, setEnvStatus] = useState<AndroidEnvironmentStatus | null>(null);
  const [channelInfo, setChannelInfo] = useState<ActiveChannelInfo>(() => getActiveAdhanChannelInfo());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string>('');
  const [supported] = useState(isNativePlatform());
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [recompute, setRecompute] = useState<NativeRecomputeState | null>(null);
  const [health, setHealth] = useState<{ hasLocation: boolean; upcoming: number; inAppOnly: string[]; until: string; globalOff: boolean; dnd: boolean } | null>(null);

  const fmtPrayerList = (list: string[]) =>
    isEn ? list.map(n => PRAYER_EN_MAP[n] ?? n).join(', ') : list.join('، ');

  const refresh = useCallback(async () => {
    // حالة الجدولة تُحسب محليًا ولا تتوقف على استجابة إضافات النظام.
    try {
      const { prefs } = await loadPrefs();
      const loc = resolveSchedulingLocation(prayerLocation);
      const alarms = loc ? buildNativeAdhanAlarmInputs({ location: loc, prefs, days: DEFAULT_SCHEDULE_DAYS }) : [];
      const upcoming = alarms.length;
      const last = alarms.length ? new Date(alarms[alarms.length - 1].triggerAtMs) : null;
      const until = last ? last.toLocaleDateString(isEn ? 'en-US' : 'ar', { day: 'numeric', month: 'long' }) : '';
      const inAppOnly = (Object.keys(prefs.prayer_settings) as Array<keyof typeof prefs.prayer_settings>)
        .filter((n) => prefs.prayer_settings[n].enabled && prefs.prayer_settings[n].channel === 'in_app');
      setHealth({ hasLocation: !!loc, upcoming, inAppOnly, until, globalOff: prefs.global_enabled === false, dnd: prefs.dnd_enabled === true });
    } catch { /* ignore */ }
    try {
      const [p, ch, env] = await Promise.all([
        checkPermissions(),
        ensureChannels(),
        getAndroidEnvironmentStatus(),
      ]);
      setPerm(p);
      setChannelInfo(ch);
      setEnvStatus(env);
    } catch { /* ignore */ }
    try { setRecompute(await getNativeRecomputeState()); } catch { /* ignore */ }
  }, [prayerLocation, isEn]);

  useEffect(() => {
    void refresh();
    const stopResume = addAppResumeListener(() => { void refresh(); });
    const onUpdated = () => { void refresh(); };
    window.addEventListener(NATIVE_SCHEDULE_UPDATED_EVENT, onUpdated);
    return () => {
      stopResume();
      window.removeEventListener(NATIVE_SCHEDULE_UPDATED_EVENT, onUpdated);
    };
  }, [refresh]);

  const handleEnable = () => setExplainerOpen(true);

  const confirmEnable = async () => {
    setExplainerOpen(false);
    setBusy(true);
    try {
      const ch = await ensureChannels();
      setChannelInfo(ch);
      const p = await requestPermissions();
      setPerm(p);
      setEnvStatus(await getAndroidEnvironmentStatus());
      if (p.display !== 'granted') {
        setResult(isEn ? 'Notification permission was not granted.' : 'لم يُمنح إذن الإشعارات.');
        onNotify(isEn ? 'Notification permission was not granted. You can enable it in system settings.' : 'لم يُمنح إذن الإشعارات. يمكنك تفعيله من إعدادات النظام.');
        return;
      }
      const loc = resolveSchedulingLocation(prayerLocation);
      if (!loc) {
        onNotify(isEn ? 'Please select your city first.' : 'اختر موقعك (المدينة) أولاً.');
        return;
      }
      const [{ prefs }, { reminders }] = await Promise.all([loadPrefs(), loadReminders()]);
      const r = await schedulePrayerNotifications({ location: loc, prefs, days: DEFAULT_SCHEDULE_DAYS });
      await scheduleNativePersonalReminders(reminders, prefs);
      await refresh();
      if (r.scheduled > 0) {
        setResult(isEn
          ? `Scheduled ${r.scheduled} alarms (${r.cancelled} cancelled).${r.warning ? ' Note: ' + r.warning : ''}`
          : `تم جدولة ${r.scheduled} منبه (${r.cancelled} ملغى).${r.warning ? ' ملاحظة: ' + r.warning : ''}`);
        onNotify(r.exactAlarm === 'denied'
          ? (isEn ? 'Alarms scheduled as inexact because Exact Alarms permission is off.' : 'تمت جدولة التنبيهات بشكل تقريبي (inexact) لأن إذن المنبهات الدقيقة غير مفعل.')
          : (isEn ? 'System-level Adhan notifications enabled.' : 'تم تفعيل تنبيهات الأذان على مستوى النظام.'));
      } else {
        setResult(isEn
          ? `No alarms scheduled (${r.cancelled} cancelled).${r.warning ? ' ' + r.warning : ' Make sure notifications and prayers are enabled.'}`
          : `لم تتم جدولة أي منبه (${r.cancelled} ملغى).${r.warning ? ' ' + r.warning : ' تأكد من تفعيل الإشعارات والصلوات.'}`);
        onNotify(r.warning ?? (isEn ? 'No alarms were scheduled.' : 'لم تتم جدولة أي منبه.'));
      }
    } catch (e) {
      onNotify(e instanceof Error ? e.message : (isEn ? 'Failed to enable notifications.' : 'فشل تفعيل التنبيهات.'));
    } finally {
      setBusy(false);
    }
  };

  const openAppSettings = async () => {
    const r = await openNativeAppSettings();
    if (r.opened) onNotify(isEn ? 'Opened app settings.' : 'تم فتح إعدادات التطبيق.');
    else if (r.error === 'not-native') onNotify(isEn ? 'Available in the Android app only. Manually: Settings -> Apps -> Al-Rabbaniyyun -> Permissions.' : 'متاح في تطبيق Android فقط. يدويا: Settings -> Apps -> Al-Rabbaniyyun -> Permissions.');
    else onNotify(isEn ? 'Could not open settings. Manually: Settings -> Apps -> Al-Rabbaniyyun -> Permissions.' : 'تعذر فتح الإعدادات. يدويا: Settings -> Apps -> Al-Rabbaniyyun -> Permissions.');
  };

  const openBatterySettings = async () => {
    const r = await openNativeBatterySettings();
    if (r.opened) onNotify(isEn ? 'Opened battery optimization settings.' : 'تم فتح إعدادات توفير البطارية.');
    else if (r.error === 'not-native') onNotify(isEn ? "Available in the Android app only. Manually: Settings -> Battery -> Battery optimization -> Al-Rabbaniyyun -> Don't optimize." : 'متاح في تطبيق Android فقط. يدويا: Settings -> Battery -> Battery optimization -> Al-Rabbaniyyun -> Don\'t optimize.');
    else onNotify(isEn ? "Could not open battery settings. Manually: Settings -> Battery -> Battery optimization -> Al-Rabbaniyyun -> Don't optimize." : 'تعذر فتح إعدادات البطارية. يدويا: Settings -> Battery -> Battery optimization -> Al-Rabbaniyyun -> Don\'t optimize.');
  };

  const openExactAlarmSettings = async () => {
    const r = await openNativeExactAlarmSettings();
    if (r.opened) {
      onNotify(isEn ? 'Opened Alarms & reminders settings.' : 'تم فتح إعدادات المنبهات الدقيقة (Alarms & reminders).');
      return;
    }
    try {
      const mod = await import('@capacitor/local-notifications');
      const changed = await mod.LocalNotifications.changeExactNotificationSetting();
      setPerm((prev) => ({ ...prev, exact: changed.exact_alarm }));
      onNotify(isEn ? 'Opened exact alarm settings.' : 'تم فتح إعدادات المنبهات الدقيقة.');
    } catch {
      onNotify(isEn ? 'Could not open exact alarm settings. Manually: Settings -> Apps -> Al-Rabbaniyyun -> Alarms & reminders.' : 'تعذر فتح إعدادات المنبهات الدقيقة. يدويا: Settings -> Apps -> Al-Rabbaniyyun -> Alarms & reminders.');
    }
  };

  const handleReschedule = async () => {
    setBusy(true);
    try {
      const loc = resolveSchedulingLocation(prayerLocation);
      if (!loc) { onNotify(isEn ? 'Please select your location first.' : 'اختر موقعك أولاً.'); return; }
      const [{ prefs }, { reminders }] = await Promise.all([loadPrefs(), loadReminders()]);
      const r = await schedulePrayerNotifications({ location: loc, prefs, days: DEFAULT_SCHEDULE_DAYS });
      await scheduleNativePersonalReminders(reminders, prefs);
      await refresh();
      if (r.scheduled > 0) {
        setResult(isEn ? `Rescheduled: ${r.scheduled} alarms.${r.warning ? ' Note: ' + r.warning : ''}` : `إعادة جدولة: ${r.scheduled} منبه.${r.warning ? ' ملاحظة: ' + r.warning : ''}`);
        onNotify(r.exactAlarm === 'denied'
          ? (isEn ? 'Rescheduled as inexact alarms.' : 'تمت إعادة الجدولة كتنبيهات تقريبية (inexact).')
          : (isEn ? 'Adhan notifications rescheduled.' : 'تمت إعادة جدولة الأذان.'));
      } else {
        setResult(isEn ? `No alarms scheduled.${r.warning ? ' ' + r.warning : ''}` : `لم تتم جدولة أي منبه.${r.warning ? ' ' + r.warning : ''}`);
        onNotify(r.warning ?? (isEn ? 'No alarms were scheduled.' : 'لم تتم جدولة أي منبه.'));
      }
    } catch (e) {
      onNotify(e instanceof Error ? e.message : (isEn ? 'Failed.' : 'فشل.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    try {
      await cancelAllPrayerNotifications();
      await refresh();
      setResult(isEn ? 'All Adhan alarms cancelled.' : 'تم إلغاء جميع منبهات الأذان.');
      onNotify(isEn ? 'Alarms cancelled.' : 'تم إلغاء المنبهات.');
    } finally {
      setBusy(false);
    }
  };

  // خيار صريح من المستخدم فقط: لا يُغيَّر أي إعداد محفوظ تلقائيًا.
  const enableInAppOnlyPrayers = async () => {
    if (!health || health.inAppOnly.length === 0) return;
    setBusy(true);
    try {
      const { prefs } = await loadPrefs();
      const next = { ...prefs, prayer_settings: { ...prefs.prayer_settings } };
      for (const name of health.inAppOnly) {
        const key = name as keyof typeof next.prayer_settings;
        if (next.prayer_settings[key]?.channel === 'in_app') {
          next.prayer_settings[key] = { ...next.prayer_settings[key], channel: 'both' };
        }
      }
      await savePrefs(next);
      notifyNativePrefsChanged();
      await refresh();
      onNotify(isEn ? `Enabled background Adhan for: ${fmtPrayerList(health.inAppOnly)}` : `تم تفعيل الأذان في الخلفية: ${health.inAppOnly.join('، ')}`);
    } finally {
      setBusy(false);
    }
  };

  const handleStopAdhan = async () => {
    await stopNativeAdhan();
    await refresh();
    onNotify(isEn ? 'Adhan audio stopped.' : 'تم إيقاف صوت الأذان.');
  };

  const handleTestAdhan = async () => {
    const plugin = getNativeBackgroundAudioPlugin();
    if (!plugin) {
      onNotify(isEn ? 'Native Adhan testing is available in the Android app.' : 'اختبار الأذان الأصلي متاح في تطبيق Android.');
      return;
    }
    const { prefs } = await loadPrefs();
    const active = resolvePrayerAdhan(prefs.prayer_settings?.['الفجر']?.sound_id, getSelectedDefaultAdhanId());
    try {
      await plugin.testAdhanNotification({
        rawSound: active.rawName,
        soundTitle: active.name,
        full: true,
        delayMs: 250,
      });
      setTimeout(() => { void refresh(); }, 600);
      onNotify(isEn ? `Sent test Adhan notification (${adhanLabel(active, isEn)}).` : `تم إرسال إشعار الأذان التجريبي بصوت ${active.name}.`);
    } catch {
      onNotify(isEn ? 'Could not play test Adhan.' : 'تعذر تشغيل الأذان التجريبي.');
    }
  };

  if (!supported) {
    return null;
  }

  const activeSoundLabel = channelInfo.soundMode === 'adhan'
    ? `${channelInfo.soundTitle} (res/raw/${channelInfo.soundFile})`
    : (isEn ? 'Default system sound' : 'صوت النظام الافتراضي');

  const batteryLabel = envStatus
    ? (envStatus.ignoringBatteryOptimizations
      ? (isEn ? 'Unrestricted (Recommended)' : 'مستثنى (موصى به)')
      : (isEn ? 'Restricted by battery optimization' : 'مقيّد بتوفير البطارية'))
    : (isEn ? 'Unknown' : 'غير معروف');

  return (
    <>
      {explainerOpen && (
        <div className="qibla-banner info" role="dialog" aria-modal="true" style={{ marginBottom: 12 }}>
          <strong>{isEn ? 'Before enabling Adhan notifications' : 'قبل تفعيل تنبيهات الأذان'}</strong>
          <p className="muted small" style={{ margin: '6px 0' }}>
            {isEn
              ? 'We will request Notification and Exact Alarm permissions to trigger Adhan on time. Adhan works offline. You can disable any prayer anytime in Settings.'
              : 'سنطلب إذن الإشعارات وإذن المنبهات الدقيقة لجدولة الأذان في وقتها. الأذان يعمل محليًا (بدون إنترنت). يمكنك إيقاف أي صلاة من الإعدادات.'}
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="primary" disabled={busy} onClick={() => void confirmEnable()}>
              {isEn ? 'Continue & request permission' : 'متابعة وطلب الإذن'}
            </button>
            <button className="soft-btn" onClick={() => setExplainerOpen(false)}>
              {isEn ? 'Cancel' : 'إلغاء'}
            </button>
          </div>
        </div>
      )}
      <div className={embedded ? 'notif-prayer-panel notif-prayer-panel-embedded' : 'notif-prayer-panel'}>
      {!embedded && <h3>{isEn ? 'Adhan Notifications' : 'تنبيهات الأذان'}</h3>}
      <p className="muted small">{isEn ? 'The permissions below apply to all alerts.' : 'الأذونات أدناه تشمل كل التنبيهات.'}</p>
      <details className="settings-inner-details"><summary>{isEn ? 'Permissions & Diagnostics' : 'حالة الأذونات والتشخيص'}</summary>
      <div className="form-grid">
        <div><strong>{isEn ? 'Notifications:' : 'الإشعارات:'}</strong> {perm.display==='granted'?(isEn?'Enabled':'مفعّلة'):(isEn?'Permission needed':'تحتاج إذنًا')}</div>
        <div><strong>{isEn ? 'Exact Alarms:' : 'المنبهات الدقيقة:'}</strong> {perm.exact==='granted'?(isEn?'Enabled':'مفعّلة'):perm.exact==='unsupported'?(isEn?'Unsupported':'غير مدعومة'):(isEn?'Permission needed':'تحتاج إذنًا')}</div>
        <div><strong>{isEn ? 'Adhan Channel:' : 'قناة الأذان:'}</strong> {channelInfo.adhanChannelId || ADHAN_CHANNEL_ID} · {activeSoundLabel}</div>
        <div><strong>{isEn ? 'General Channel:' : 'قناة عامة:'}</strong> {GENERAL_CHANNEL_ID} · <strong>{isEn ? 'Battery:' : 'البطارية:'}</strong> {batteryLabel}</div>
        {recompute && (
          <div data-native-recompute={recompute.result}><strong>{isEn ? 'Auto-renew Adhan in background:' : 'تجديد الأذان تلقائيًا (بدون فتح التطبيق):'}</strong>{' '}
            {recompute.result === 'ok'
              ? (isEn
                ? `Active · Last run ${recompute.lastRunMs ? new Date(recompute.lastRunMs).toLocaleString('en-US') : '—'} · Added ${recompute.added}`
                : `يعمل · آخر تجديد ${recompute.lastRunMs ? new Date(recompute.lastRunMs).toLocaleString('ar') : '—'} · أُضيف ${recompute.added}`)
              : recompute.result === 'unsupported'
                ? (isEn ? 'Unsupported for the current calculation method; alarms renew when you open the app' : 'غير مدعوم لطريقة الحساب الحالية، فيبقى الأذان المجدول عند فتح التطبيق فقط')
                : recompute.result === 'invalid_spec' || recompute.result === 'failed'
                  ? (isEn ? 'Renewal failed; previously scheduled alarms remain and will renew on app open' : 'تعذّر التجديد؛ الأذان المجدول سابقًا باقٍ وسيُجدَّد عند فتح التطبيق')
                  : recompute.result === 'no_spec'
                    ? (isEn ? 'No saved schedule spec yet (saved upon scheduling)' : 'لا توجد إعدادات محفوظة بعد (تُحفظ عند الجدولة)')
                    : (isEn ? 'Not run yet' : 'لم يُشغَّل بعد')}
            {' · '}{isEn ? 'Pre/post prayer alerts, tasks, review, and reminders renew when opening the app.' : 'تنبيهات ما قبل/بعد الصلاة والمهام والمراجعة والتذكيرات تتجدد عند فتح التطبيق فقط.'}
          </div>
        )}
      </div></details>

      {health && (health.globalOff || health.dnd) && (
        <div className="qibla-banner warn" role="alert" data-notif-blocker="global">
          {health.globalOff
            ? (isEn ? 'Alerts paused: master notifications switch is off.' : 'التنبيهات متوقفة: مفتاح التفعيل مغلق.')
            : (isEn ? 'Alerts paused: Do Not Disturb is active.' : 'التنبيهات متوقفة: وضع عدم الإزعاج مفعّل.')}
        </div>
      )}
      {health && !health.hasLocation && (
        <div className="qibla-banner warn" role="alert">
          {isEn ? 'No location set for prayer times. Choose your city or allow location access, then tap "Reschedule".' : 'لا يوجد موقع لحساب المواقيت. حدّد مدينتك أو اسمح بالموقع ثم اضغط «إعادة جدولة».'}
        </div>
      )}
      {health && health.hasLocation && health.inAppOnly.length > 0 && (
        <div className="qibla-banner warn" role="alert">
          {isEn
            ? `Prayers set to "In-app only" will not trigger Adhan while closed: ${fmtPrayerList(health.inAppOnly)}. Change them in Prayer Settings or enable background Adhan below.`
            : `صلوات مضبوطة «داخل التطبيق فقط» ولن يصلك أذانها والتطبيق مغلق: ${health.inAppOnly.join('، ')}. غيّرها من إعدادات الصلاة، أو فعّلها هنا بضغطة واحدة.`}
          <div style={{ marginTop: 8 }}>
            <button className="soft-btn" disabled={busy} onClick={() => void enableInAppOnlyPrayers()}>
              {isEn ? `Enable background Adhan for: ${fmtPrayerList(health.inAppOnly)}` : `تفعيل الأذان في الخلفية لـ: ${health.inAppOnly.join('، ')}`}
            </button>
          </div>
        </div>
      )}
      {health && health.hasLocation && perm.display === 'granted' && (
        <p className="muted small">
          {isEn
            ? `Upcoming Adhan alarms scheduled on this device: ${health.upcoming}${health.until ? ` · covered until ${health.until}, auto-renewed whenever you open the app` : ''}`
            : `منبهات الأذان القادمة المحسوبة على هذا الجهاز: ${health.upcoming}${health.until ? ` · تغطي حتى ${health.until}، وتتجدد كلما فتحت التطبيق` : ''}`}
        </p>
      )}
      {perm.display !== 'granted' && (
        <div className="qibla-banner warn" role="alert">
          {isEn ? 'Notification permission not granted. Tap "Enable" to request permission, or open system settings.' : 'لم يُمنح إذن الإشعارات. اضغط «تفعيل» لطلب الإذن، أو افتح إعدادات النظام.'}
          <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="soft-btn" onClick={() => void openAppSettings()}>{isEn ? 'Open app settings' : 'فتح إعدادات التطبيق'}</button>
            <button className="soft-btn" onClick={() => void openBatterySettings()}>{isEn ? 'Battery optimization settings' : 'إعدادات توفير البطارية'}</button>
          </div>
        </div>
      )}
      {perm.exact !== 'granted' && perm.exact !== 'unsupported' && (
        <div className="qibla-banner warn" role="alert">
          {isEn ? 'Exact Adhan alarms are off; scheduling is approximate and alerts may arrive a few minutes late.' : 'منبهات الأذان الدقيقة غير مفعلة؛ الجدولة تقريبية وقد تتأخر التنبيهات دقائق.'}
          <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="soft-btn" onClick={() => void openExactAlarmSettings()}>{isEn ? 'Open Exact Alarms settings' : 'فتح إعدادات المنبهات الدقيقة'}</button>
          </div>
        </div>
      )}
      {perm.display === 'granted' && envStatus && !envStatus.ignoringBatteryOptimizations && (
        <div className="qibla-banner warn" role="alert">
          {isEn ? 'Battery optimization may delay or stop Adhan alerts when the screen is off.' : 'توفير البطارية قد يؤخر تنبيهات الأذان أو يوقفها عند إغلاق الشاشة.'}
          <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="soft-btn" onClick={() => void openBatterySettings()}>{isEn ? 'Battery optimization settings' : 'إعدادات توفير البطارية'}</button>
          </div>
        </div>
      )}

      <div className="notif-form-actions">
        <button className="primary" disabled={busy} onClick={() => void handleEnable()}>
          {busy ? (isEn ? 'Working…' : 'جارٍ…') : (isEn ? 'Enable Adhan Alerts' : 'تفعيل تنبيهات الأذان')}
        </button>
        <button className="soft-btn" disabled={busy} onClick={() => void handleReschedule()}>
          {isEn ? 'Reschedule' : 'إعادة جدولة'}
        </button>
        <button className="soft-btn" type="button" disabled={busy} onClick={() => void handleTestAdhan()}>
          {isEn ? 'Test Adhan Notification' : 'تجربة إشعار الأذان'}
        </button>
        <button className="soft-btn" disabled={busy} onClick={() => void handleCancel()}>
          {isEn ? 'Cancel All' : 'إلغاء الكل'}
        </button>
        {envStatus?.isAdhanPlaying && (
          <button className="soft-btn" type="button" onClick={() => void handleStopAdhan()}>
            {isEn ? 'Stop Adhan' : 'إيقاف الأذان'}
          </button>
        )}
      </div>

      {result && <p className="muted small">{result}</p>}

      <details className="qibla-steps" style={{ marginTop: 8 }}>
        <summary><strong>{isEn ? 'Troubleshooting delayed Adhan' : 'مساعدة عند تأخر الأذان'}</strong></summary>
        <ul style={{ paddingInlineStart: 20, fontSize: 13 }}>
          {isEn ? (
            <>
              <li>Android 13+: Allow POST_NOTIFICATIONS when prompted.</li>
              <li>Android 12+: Allow Alarms & reminders (SCHEDULE_EXACT_ALARM) in system settings; approximate alarms are used as fallback if denied.</li>
              <li>Exclude from battery optimization: Settings → Battery → Battery optimization → Al-Rabbaniyyun → Don't optimize.</li>
              <li>Xiaomi / Huawei / Oppo: Enable Auto-start, Background activity, and Lock screen notifications.</li>
            </>
          ) : (
            <>
              <li>Android 13+: صلاحية POST_NOTIFICATIONS (تُطلب وقت التشغيل).</li>
              <li>Android 12+: صلاحية SCHEDULE_EXACT_ALARM (exact alarm) — توجيه المستخدم لإعدادات النظام، مع استمرار العمل بالمنبه التقريبي عند الرفض.</li>
              <li>استثناء توفير البطارية: Settings → Battery → Battery optimization → Al-Rabbaniyyun → Don't optimize.</li>
              <li>Xiaomi/Huawei/Oppo: فعّل "التشغيل التلقائي" (Auto-start) و"التشغيل في الخلفية" (Background activity) و"عرض الإشعارات على شاشة القفل".</li>
            </>
          )}
        </ul>
      </details>

      <details className="qibla-steps" style={{ marginTop: 8 }}>
        <summary><strong>{isEn ? 'Adhan playback information' : 'معلومات تشغيل الأذان'}</strong></summary>
        <ol style={{ paddingInlineStart: 20, fontSize: 13 }}>
          {isEn ? (
            <>
              <li>The app bundles {BUNDLED_ADHAN_SOUNDS.length} full offline Adhan recordings locally, plus a standalone Eid Takbeerat track.</li>
              <li>To change the muezzin, select a voice from the Adhan section or Sound Library.</li>
            </>
          ) : (
            <>
              <li>التطبيق يضم {BUNDLED_ADHAN_SOUNDS.length} تسجيلات أذان كاملة مدمجة محليًا في `res/raw/adhan_*.ogg` (تعمل دون إنترنت)، إضافة إلى ملف `takbeerat_eid.ogg` المستقل لتكبيرات العيد.</li>
              <li>لتبديل صوت الأذان، اختر المؤذن من قسم «الأذان» أو «إعدادات الأصوات».</li>
            </>
          )}
        </ol>
      </details>
    </div>
    </>
  );
}
