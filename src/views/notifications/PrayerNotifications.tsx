// إعدادات الأذان الموحّدة لكل الصلوات، مع خيارات إضافية مطوية لتخصيص أذان كل صلاة.

import {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  Play,
  RotateCcw,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import {loadPrefs, savePrefs} from '../../notifications/prefs-store';
import {
  DEFAULT_NOTIFICATION_PREFERENCE,
  DEFAULT_PRAYER_PREFERENCES,
  PRAYER_ADHAN_LABELS,
  PRAYER_NAMES,
  type NotificationChannel,
  type NotificationPreference,
  type PrayerAdhanType,
  type PrayerName,
} from '../../notifications/types';
import {SoundSelectField} from './SoundPanel';
import PrayerLocationPicker from '../../PrayerLocationPicker';
import PrayerGpsPrompt from './PrayerGpsPrompt';
import {sanitizePrayerLocation, type PrayerLocation} from '../../prayer-location';
import NativeAdhanPanel from './NativeAdhanPanel';
import {
  NOTIFICATIONS_CHANGED_EVENT,
  isNativePlatform,
  notifyNativePrefsChanged,
} from '../../notifications/native-prayer-scheduler';
import {resolveSchedulingLocation} from '../../notifications/scheduling-location';
import {
  deliverNotification,
  getBrowserPermission,
  isBrowserNotificationSupported,
  requestBrowserPermission,
} from '../../notifications/delivery';
import {getAudioElement, playAudio, stopAudio, unlockAudioPlayback} from '../../notifications/audio';
import {playBuiltInTone} from '../../notifications/builtin-sounds';
import {
  ADHAN_SELECTION_STORAGE_KEY,
  BUNDLED_ADHAN_SOUNDS,
  findOrdinaryAdhan,
  getSelectedDefaultAdhanId,
  resolvePrayerAdhan,
} from '../../sounds/adhan-catalog';
import {getNativeBackgroundAudioPlugin} from '../../audio/native-bridge';
import {stopNativeAdhan} from '../../lib/settings-opener';
import {clearManualLocation, refreshDeviceLocation, setManualLocation} from '../../lib/location-store';
import {openDeviceLocationSourceSettings, openLocationSettings} from '../../lib/device-location';
import {resolveApproximateWebLocation, shouldAutoFallbackOnWeb} from '../../lib/approx-location';
import {useLocale} from '../../i18n/locale';
import {adhanLabel} from '../../i18n/display-names';
import {localizeLocationMessage} from '../../i18n/location-messages';
import '../../styles/prayer-gps-prompt.css';

type PrayerSetting = NotificationPreference['prayer_settings'][PrayerName];

const MAX_REMINDER_MINUTES = 120;

const PRAYER_NAME_EN: Record<PrayerName, string> = {
  'الفجر': 'Fajr',
  'الظهر': 'Dhuhr',
  'العصر': 'Asr',
  'المغرب': 'Maghrib',
  'العشاء': 'Isha',
};

const PRAYER_ADHAN_LABELS_EN: Record<PrayerAdhanType, string> = {
  full: 'Full Adhan',
  short: 'Short Adhan',
  silent: 'Silent',
};

function prayerLabel(prayer: PrayerName, isEn: boolean): string {
  return isEn ? (PRAYER_NAME_EN[prayer] ?? prayer) : prayer;
}

function adhanTypeLabel(type: PrayerAdhanType, isEn: boolean): string {
  return isEn ? (PRAYER_ADHAN_LABELS_EN[type] ?? PRAYER_ADHAN_LABELS[type]) : PRAYER_ADHAN_LABELS[type];
}

function boundedMinutes(value: string, max: number): number {
  const parsed = Math.round(Number(value));
  return Number.isFinite(parsed) ? Math.max(0, Math.min(max, parsed)) : 0;
}

function unifiedDeviceChannel(prefs: NotificationPreference): NotificationChannel {
  return prefs.reminder_settings?.default_channel === 'system' ? 'system' : 'both';
}

export function summarizePrayer(setting: PrayerSetting, isEn = false): string {
  if (!setting.enabled) return isEn ? 'Off' : 'متوقف';
  const parts: string[] = [adhanTypeLabel(setting.adhan_type, isEn)];
  const customVoice = findOrdinaryAdhan(setting.sound_id);
  if (customVoice && setting.adhan_type !== 'silent') {
    parts.push(customVoice.name);
  }
  if ((setting.remind_before_minutes ?? 0) > 0) {
    parts.push(isEn ? `${setting.remind_before_minutes}m before` : `قبل ${setting.remind_before_minutes} د`);
  }
  if ((setting.remind_after_minutes ?? 0) > 0) {
    parts.push(isEn ? `${setting.remind_after_minutes}m after` : `بعد ${setting.remind_after_minutes} د`);
  }
  return parts.join(' · ');
}

export function summarizePerPrayerExtras(prefs: NotificationPreference, defaultAdhanName: string, isEn = false): string {
  const disabled: PrayerName[] = [];
  const customSounds: PrayerName[] = [];
  const silent: PrayerName[] = [];
  for (const prayer of PRAYER_NAMES) {
    const s = {...DEFAULT_PRAYER_PREFERENCES[prayer], ...prefs.prayer_settings[prayer]};
    if (!s.enabled) {
      disabled.push(prayer);
      continue;
    }
    if (s.adhan_type === 'silent') {
      silent.push(prayer);
    } else if (s.sound_id) {
      customSounds.push(prayer);
    }
  }
  const sep = isEn ? ', ' : '، ';
  const fmtList = (list: PrayerName[]) => list.map(p => prayerLabel(p, isEn)).join(sep);
  const parts: string[] = [];
  if (disabled.length === 0) {
    parts.push(isEn ? `All prayers enabled with "${defaultAdhanName}"` : `جميع الصلوات مفعّلة بصوت «${defaultAdhanName}»`);
  } else {
    parts.push(isEn ? `Disabled prayers: ${fmtList(disabled)}` : `صلوات متوقفة: ${fmtList(disabled)}`);
  }
  if (silent.length > 0) parts.push(isEn ? `Silent: ${fmtList(silent)}` : `صامت: ${fmtList(silent)}`);
  if (customSounds.length > 0) parts.push(isEn ? `Custom voice: ${fmtList(customSounds)}` : `تخصيص صوت منفرد: ${fmtList(customSounds)}`);
  return parts.join(' · ');
}

export function applyUnifiedAdhanToPrefs(fresh: NotificationPreference): NotificationPreference {
  const channel = unifiedDeviceChannel(fresh);
  const nextPrayerSettings = {...fresh.prayer_settings};
  for (const prayer of PRAYER_NAMES) {
    const current = {...DEFAULT_PRAYER_PREFERENCES[prayer], ...fresh.prayer_settings[prayer]};
    nextPrayerSettings[prayer] = {
      ...current,
      sound_id: undefined,
      adjust_minutes: 0,
      channel,
    };
  }
  return {
    ...fresh,
    prayer_settings: nextPrayerSettings,
  };
}

type Props = {
  notify: (message: string) => void;
  prayerLocation?: PrayerLocation;
  onPrayerLocation?: (location?: PrayerLocation) => void;
  onOpenLicenses?: () => void;
  /** مواقيت اليوم محسوبة في الأعلى (SettingsView) عشان تفضل متزامنة مع الرئيسية وأي تغيير مدينة/طريقة حساب. */
  prayerTimes?: Record<string, string>;
  /** يُعرض كرت تفعيل الموقع الكامل فقط عند الدخول المباشر من بطاقة الصلاة القادمة. */
  showGpsHero?: boolean;
};

export default function PrayerNotifications({
  notify,
  prayerLocation,
  onPrayerLocation,
  onOpenLicenses,
  prayerTimes,
  showGpsHero = false,
}: Props) {
  const isEn = useLocale() === 'en';
  const [prefs, setPrefs] = useState<NotificationPreference>(DEFAULT_NOTIFICATION_PREFERENCE);
  const [loading, setLoading] = useState(true);
  const [savingPrayer, setSavingPrayer] = useState<PrayerName | null>(null);
  const [expandedPrayer, setExpandedPrayer] = useState<PrayerName | null>(null);
  const [extrasOpen, setExtrasOpen] = useState(false);
  // الحفظ لكل صلاة على حدة: تعديل صلاة لا يلمس إعدادات باقي الصلوات.
  const [dirtyPrayers, setDirtyPrayers] = useState<ReadonlySet<PrayerName>>(new Set());
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | null>(() => getBrowserPermission());
  const [defaultAdhanId, setDefaultAdhanId] = useState<string>(() => getSelectedDefaultAdhanId());
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [testingAdhan, setTestingAdhan] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const previewActiveRef = useRef(false);
  const endedCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let active = true;
    const sync = () => {
      setDefaultAdhanId(getSelectedDefaultAdhanId());
      void loadPrefs().then(({prefs: loaded}) => {
        if (!active) return;
        setPrefs(loaded);
        setLoading(false);
      });
    };
    sync();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
    return () => {
      active = false;
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
    };
  }, []);

  useEffect(() => () => {
    if (endedCleanupRef.current) {
      endedCleanupRef.current();
      endedCleanupRef.current = null;
    }
    if (previewActiveRef.current) {
      stopAudio();
      previewActiveRef.current = false;
    }
  }, []);

  const defaultAdhan = resolvePrayerAdhan(undefined, defaultAdhanId);

  const overriddenPrayers = PRAYER_NAMES.filter(prayer => Boolean(prefs.prayer_settings?.[prayer]?.sound_id));

  const stopPreview = () => {
    if (endedCleanupRef.current) {
      endedCleanupRef.current();
      endedCleanupRef.current = null;
    }
    stopAudio();
    previewActiveRef.current = false;
    setPreviewPlaying(false);
  };

  const toggleMuezzinPreview = () => {
    unlockAudioPlayback();
    if (previewPlaying) {
      stopPreview();
      return;
    }
    stopPreview();
    setTestingAdhan(false);
    previewActiveRef.current = true;
    setPreviewPlaying(true);
    playAudio(defaultAdhan.url, () => {
      playBuiltInTone('builtin:chime');
      previewActiveRef.current = false;
      setPreviewPlaying(false);
      notify(isEn ? 'Adhan audio file is unavailable in this bundle; played a fallback chime.' : 'ملف الأذان غير متوفر في هذه الحزمة؛ شُغِّلت نغمة تنبيه بديلة.');
    });
    const el = getAudioElement();
    const onEnded = () => {
      previewActiveRef.current = false;
      setPreviewPlaying(false);
      endedCleanupRef.current = null;
    };
    el.addEventListener('ended', onEnded, {once: true});
    endedCleanupRef.current = () => el.removeEventListener('ended', onEnded);
  };

  const handleUnifiedAdhanChange = async (nextId: string) => {
    stopPreview();
    setTestingAdhan(false);
    setDefaultAdhanId(nextId);
    try {
      localStorage.setItem(ADHAN_SELECTION_STORAGE_KEY, nextId);
    } catch { /* ignore */ }

    const entry = resolvePrayerAdhan(undefined, nextId);
    const {prefs: fresh} = await loadPrefs();
    const nextPrefs = applyUnifiedAdhanToPrefs(fresh);
    await savePrefs(nextPrefs);
    setPrefs(nextPrefs);
    setDirtyPrayers(new Set());
    notifyNativePrefsChanged();
    notify(isEn ? `Set "${entry.name}" as the muezzin for all prayers` : `تم تعيين المؤذن «${entry.name}» لجميع الصلوات`);
  };

  const update = (prayer: PrayerName, patch: Partial<PrayerSetting>) => {
    setPrefs(old => ({
      ...old,
      prayer_settings: {
        ...old.prayer_settings,
        [prayer]: {...DEFAULT_PRAYER_PREFERENCES[prayer], ...old.prayer_settings[prayer], ...patch},
      },
    }));
    setDirtyPrayers(old => new Set(old).add(prayer));
  };

  // يحفظ إعدادات صلاة واحدة فقط مدمجًا معها أحدث نسخة محفوظة لباقي الإعدادات.
  const savePrayer = async (prayer: PrayerName) => {
    setSavingPrayer(prayer);
    try {
      const {prefs: fresh} = await loadPrefs();
      const channel = unifiedDeviceChannel(fresh);
      const setting: PrayerSetting = {
        ...DEFAULT_PRAYER_PREFERENCES[prayer],
        ...prefs.prayer_settings[prayer],
        adjust_minutes: 0,
        channel,
      };
      const result = await savePrefs({...fresh, prayer_settings: {...fresh.prayer_settings, [prayer]: setting}});
      notifyNativePrefsChanged();
      setDirtyPrayers(old => {
        const next = new Set(old);
        next.delete(prayer);
        return next;
      });
      const pName = prayerLabel(prayer, isEn);
      notify(result.source === 'cloud'
        ? (isEn ? `Saved ${pName} prayer settings to your account` : `حُفظت إعدادات صلاة ${prayer} في حسابك`)
        : (isEn ? `Saved ${pName} prayer settings on this device` : `حُفظت إعدادات صلاة ${prayer} على هذا الجهاز`));
    } finally {
      setSavingPrayer(null);
    }
  };

  const restorePrayer = (prayer: PrayerName) => {
    const channel = unifiedDeviceChannel(prefs);
    setPrefs(old => ({
      ...old,
      prayer_settings: {
        ...old.prayer_settings,
        [prayer]: {...DEFAULT_PRAYER_PREFERENCES[prayer], sound_id: undefined, adjust_minutes: 0, channel},
      },
    }));
    setDirtyPrayers(old => new Set(old).add(prayer));
  };

  const stopTestAdhan = async () => {
    stopPreview();
    setTestingAdhan(false);
    if (isNativePlatform()) {
      await stopNativeAdhan();
    }
    notify(isEn ? 'Stopped test Adhan audio.' : 'تم إيقاف صوت الأذان التجريبي.');
  };

  const testAdhanAlert = async () => {
    unlockAudioPlayback();
    stopPreview();
    const adhan = resolvePrayerAdhan(undefined, defaultAdhanId);
    const title = isEn ? `Adhan Test — ${adhan.name}` : `تجربة الأذان — ${adhan.name}`;
    const body = isEn ? 'This is a test alert for Adhan sound and notification.' : 'هذا تنبيه تجريبي لصوت وإشعار الأذان.';

    if (isNativePlatform()) {
      const plugin = getNativeBackgroundAudioPlugin();
      if (plugin) {
        try {
          setTestingAdhan(true);
          await plugin.testAdhanNotification({
            rawSound: adhan.rawName,
            soundTitle: adhan.name,
            full: true,
            delayMs: 250,
          });
          notify(isEn ? `Playing test Adhan notification (${adhan.name}).` : `جاري تشغيل إشعار الأذان التجريبي (${adhan.name}).`);
          return;
        } catch {
          // Fallback to LocalNotifications/Web playback below
        }
      }
      await deliverNotification('prayer', title, body, 'settings', adhan.soundId);
      notify(isEn ? `Sent test alert (${adhan.name}).` : `أُرسل تنبيه تجريبي (${adhan.name}).`);
      return;
    }

    setTestingAdhan(true);
    playAudio(adhan.url, () => {
      playBuiltInTone('builtin:chime');
      setTestingAdhan(false);
    });
    const el = getAudioElement();
    const onEnded = () => {
      setTestingAdhan(false);
      endedCleanupRef.current = null;
    };
    el.addEventListener('ended', onEnded, {once: true});
    endedCleanupRef.current = () => el.removeEventListener('ended', onEnded);
    let perm = getBrowserPermission();
    if (isBrowserNotificationSupported() && perm === 'default') {
      perm = await requestBrowserPermission();
      setBrowserPerm(perm);
    }
    await deliverNotification('prayer', title, body, 'settings', adhan.soundId);
    notify(perm === 'denied'
      ? (isEn ? `Played Adhan in-app only (${adhan.name}) because browser notifications are blocked.` : `تم تشغيل الأذان داخل التطبيق فقط (${adhan.name}) لأن إشعارات المتصفح محظورة.`)
      : (isEn ? `Played test Adhan and notification (${adhan.name}).` : `تم تشغيل تجربة الأذان والإشعار (${adhan.name}).`));
  };

  const handleCompactEnableLocation = async () => {
    if (!onPrayerLocation || detectingLocation) return;
    setDetectingLocation(true);
    try {
      clearManualLocation();
      const res = await refreshDeviceLocation({timeout: 12000, maximumAge: 600000});
      if (!res.ok) {
        if (!isNativePlatform() && shouldAutoFallbackOnWeb(res)) {
          const approx = await resolveApproximateWebLocation(isEn, prayerLocation);
          if (approx) {
            setManualLocation(approx.location.latitude, approx.location.longitude, approx.label);
            onPrayerLocation(approx.location);
            notify(
              isEn
                ? `Approximate location set to ${approx.label} — you can change your city anytime.`
                : `تم تحديد موقعك التقريبي (${approx.label}) تلقائيًا — يمكنك تعديل المدينة في أي وقت.`,
            );
            return;
          }
        }
        if (res.servicesDisabled && isNativePlatform()) {
          await openDeviceLocationSourceSettings();
        } else if (res.reason === 'permanently-denied' && isNativePlatform()) {
          await openLocationSettings();
        }
        notify(
          res.servicesDisabled
            ? (isEn
                ? 'Location Services (GPS) are off. Enable GPS or choose your city below.'
                : 'خدمة الموقع (GPS) متوقفة. فعّلها من إعدادات الهاتف أو اختر مدينتك أدناه.')
            : localizeLocationMessage(res.message, isEn),
        );
        return;
      }
      const next = sanitizePrayerLocation({
        name: isEn ? 'Current Location' : 'موقعي الحالي',
        country: '',
        latitude: res.coords.latitude,
        longitude: res.coords.longitude,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        method: prayerLocation?.method,
        school: prayerLocation?.school,
        highLatitude: prayerLocation?.highLatitude,
      });
      if (next) {
        onPrayerLocation(next);
        notify(isEn ? 'Location enabled — prayer times updated.' : 'تم تفعيل الموقع — تم تحديث مواقيت الصلاة بدقة.');
      } else {
        notify(isEn ? 'Unable to detect your location. Choose your city below.' : 'تعذر تحديد موقعك. اختر مدينتك يدويًا أدناه.');
      }
    } finally {
      setDetectingLocation(false);
    }
  };

  if (loading) return <p className="muted" role="status">{isEn ? 'Loading prayer settings…' : 'جارٍ تحميل إعدادات الصلاة…'}</p>;

  const nativeApp = isNativePlatform();
  const hasWebLocation = Boolean(resolveSchedulingLocation(prayerLocation));
  const useGpsPromptLayout = Boolean(showGpsHero) && !hasWebLocation && Boolean(onPrayerLocation);

  const adhanSettingsContent = (
    <>
      {!hasWebLocation && !useGpsPromptLayout && (
        <div className="pgp-compact-banner" role="status" data-testid="prayer-gps-compact-banner">
          <div className="pgp-compact-banner-text">
            <AlertTriangle size={15} className="pgp-compact-banner-icon" aria-hidden="true"/>
            <span>
              {isEn
                ? 'Location off — prayer times may be approximate'
                : 'الموقع غير مفعّل — قد تكون المواقيت تقريبية'}
            </span>
          </div>
          {onPrayerLocation && (
            <button
              type="button"
              className="pgp-compact-enable-btn"
              disabled={detectingLocation}
              onClick={() => void handleCompactEnableLocation()}
            >
              {detectingLocation
                ? <Loader2 size={14} className="pgp-spin" aria-hidden="true"/>
                : <MapPin size={14} aria-hidden="true"/>}
              <span>{detectingLocation ? (isEn ? 'Enabling…' : 'جارٍ…') : (isEn ? 'Enable' : 'تفعيل')}</span>
            </button>
          )}
        </div>
      )}
      <NativeAdhanPanel prayerLocation={prayerLocation} onNotify={notify} embedded/>
      {!nativeApp && isBrowserNotificationSupported() && browserPerm !== 'granted' && (
        <div className={`task-push-permission-bar perm-${browserPerm ?? 'default'}`}>
          <div>
            <strong>{isEn ? 'Browser Adhan notifications:' : 'إشعارات الأذان في المتصفح:'}</strong>{' '}
            <span>
              {browserPerm === 'denied'
                ? (isEn ? 'Blocked by your browser; enable permission in site settings to receive Adhan alerts outside the page.' : 'محظورة من المتصفح؛ فعّل الإذن من إعدادات الموقع ليظهر تنبيه الأذان خارج الصفحة.')
                : (isEn ? 'Enable browser notifications to receive Adhan alerts with your chosen muezzin.' : 'فعّل إشعارات المتصفح ليصلك تنبيه الأذان بصوته المختار.')}
            </span>
          </div>
          {browserPerm !== 'denied' && (
            <button
              type="button"
              className="primary"
              onClick={() => {
                unlockAudioPlayback();
                void requestBrowserPermission().then(next => {
                  setBrowserPerm(next);
                  if (next === 'granted') notify(isEn ? 'Browser Adhan notifications enabled.' : 'تم تفعيل إشعارات المتصفح للأذان.');
                });
              }}
            >
              <BellRing size={15}/> {isEn ? 'Enable notifications' : 'تفعيل الإشعارات'}
            </button>
          )}
        </div>
      )}
      {!nativeApp && isBrowserNotificationSupported() && browserPerm === 'granted' && (
        <div className="task-push-permission-bar perm-granted">
          <div>
            <strong>{isEn ? 'Browser Adhan notifications:' : 'إشعارات المتصفح للأذان:'}</strong>{' '}
            <span>{isEn ? 'Enabled — you will receive alerts while the app is open.' : 'مفعّلة — ستصلك أثناء فتح التطبيق.'}</span>
          </div>
          <span className="task-push-ok"><CheckCircle2 size={15}/> {isEn ? 'Active' : 'نشط'}</span>
        </div>
      )}
      {onPrayerLocation && !useGpsPromptLayout && (
        <PrayerLocationPicker location={sanitizePrayerLocation(prayerLocation)} onChange={onPrayerLocation}/>
      )}

      {!useGpsPromptLayout && prayerTimes && PRAYER_NAMES.some(name => prayerTimes[name]) && (
        <ul className="notif-prayer-times" aria-label={isEn ? "Today's prayer times" : 'مواقيت الصلوات اليوم'}>
          {PRAYER_NAMES.map(name => (
            <li key={name}>
              <span>{prayerLabel(name, isEn)}</span>
              <strong dir="ltr">{prayerTimes[name] ?? '—'}</strong>
            </li>
          ))}
        </ul>
      )}

      <div className="adhan-unified-box">
        <div className="adhan-unified-head">
          <label htmlFor="unified-muezzin-select">
            <Volume2 size={16}/> {isEn ? `Default Muezzin for All Prayers (${BUNDLED_ADHAN_SOUNDS.length} offline voices)` : `المؤذن الموحّد لجميع الصلوات (${BUNDLED_ADHAN_SOUNDS.length} مؤذنًا بدون إنترنت)`}
          </label>
          <small className="muted">{isEn ? 'Choosing a muezzin here applies to all five daily prayers, with per-prayer overrides below.' : 'اختيار المؤذن هنا ينطبق تلقائيًا على الصلوات الخمس، مع إمكانية التخصيص أدناه.'}</small>
        </div>
        <div className="adhan-row adhan-default-row">
          <select
            id="unified-muezzin-select"
            className="adhan-select"
            aria-label={isEn ? 'Default muezzin for all prayers' : 'المؤذن الموحّد لجميع الصلوات'}
            value={defaultAdhanId}
            onChange={event => void handleUnifiedAdhanChange(event.target.value)}
          >
            {BUNDLED_ADHAN_SOUNDS.map(sound => (
              <option key={sound.id} value={sound.id}>{adhanLabel(sound, isEn)}</option>
            ))}
          </select>
          <button
            type="button"
            className={previewPlaying ? 'soft-btn selected' : 'primary'}
            onClick={toggleMuezzinPreview}
            aria-pressed={previewPlaying}
          >
            {previewPlaying ? <Square size={16}/> : <Play size={16}/>} {previewPlaying ? (isEn ? 'Stop' : 'إيقاف') : (isEn ? 'Preview' : 'معاينة')}
          </button>
        </div>
        {overriddenPrayers.length > 0 && (
          <p className="muted small adhan-override-note">
            {isEn
              ? `Custom voice currently set for: ${overriddenPrayers.map(p => prayerLabel(p, true)).join(', ')} — changing the muezzin above unifies all.`
              : `يوجد حاليًا تخصيص صوت منفرد لـ: ${overriddenPrayers.join('، ')} — تغيير المؤذن بالأعلى يوحّد الجميع.`}
          </p>
        )}
        <div className="notif-form-actions">
          <button type="button" className="soft-btn" onClick={() => void testAdhanAlert()}>
            <Send size={15}/> {isEn ? 'Test Adhan & notification' : 'تجربة صوت وإشعار الأذان'}
          </button>
          {testingAdhan && (
            <button type="button" className="soft-btn" onClick={() => void stopTestAdhan()}>
              <Square size={15}/> {isEn ? 'Stop Adhan' : 'إيقاف الأذان'}
            </button>
          )}
          {onOpenLicenses && (
            <button type="button" className="link-btn" onClick={onOpenLicenses}>
              {isEn ? 'Audio credits & licenses' : 'اعتمادات التسجيلات المرخّصة والتراخيص'}
            </button>
          )}
        </div>
      </div>

      {!prefs.global_enabled && (
        <p className="notif-error" role="status">
          {isEn ? 'Notifications are currently turned off in General & Quiet Hours settings.' : 'الإشعارات متوقفة حاليًا من إعدادات الهدوء والإشعارات.'}
        </p>
      )}

      <details
        className="notif-extras"
        open={extrasOpen}
        onToggle={event => setExtrasOpen(event.currentTarget.open)}
      >
        <summary>
          <ChevronDown size={16}/> {isEn ? 'Additional options — Customize each prayer' : 'خيارات إضافية — تخصيص أذان لكل صلاة'}
        </summary>

        <div className="notif-prayer-list">
          {PRAYER_NAMES.map(prayer => {
            const setting: PrayerSetting = {...DEFAULT_PRAYER_PREFERENCES[prayer], ...prefs.prayer_settings[prayer]};
            const id = `prayer-${PRAYER_NAMES.indexOf(prayer)}`;
            const isOpen = expandedPrayer === prayer;
            const isDirty = dirtyPrayers.has(prayer);
            const pLabel = prayerLabel(prayer, isEn);
            return (
              <fieldset key={prayer} className={`notif-prayer-card${setting.enabled ? '' : ' paused'}`} disabled={!prefs.global_enabled}>
                <legend className="sr-only">{isEn ? `${pLabel} prayer settings` : `إعدادات صلاة ${prayer}`}</legend>
                <div className="notif-prayer-head">
                  <label className="notif-prayer-toggle">
                    <input
                      type="checkbox"
                      checked={setting.enabled}
                      onChange={event => update(prayer, {enabled: event.target.checked})}
                      aria-label={isEn ? `Enable ${pLabel} prayer alert` : `تفعيل تنبيه صلاة ${prayer}`}
                    />
                    <span className="notif-prayer-title-wrap">
                      <strong>{pLabel}</strong>
                      <small className="notif-prayer-summary">{summarizePrayer(setting, isEn)}</small>
                    </span>
                  </label>

                  <div className="notif-prayer-head-actions">
                    {isDirty && !isOpen && (
                      <button
                        type="button"
                        className="primary notif-prayer-quick-save"
                        disabled={savingPrayer !== null}
                        onClick={() => void savePrayer(prayer)}
                      >
                        <Check size={15}/> {isEn ? 'Save' : 'حفظ'}
                      </button>
                    )}
                    <button
                      type="button"
                      className={`soft-btn notif-prayer-expand${isOpen ? ' open' : ''}`}
                      aria-expanded={isOpen}
                      aria-controls={`${id}-details`}
                      onClick={() => setExpandedPrayer(isOpen ? null : prayer)}
                    >
                      <span>{isOpen ? (isEn ? 'Hide' : 'إخفاء') : (isEn ? 'Customize' : 'تخصيص')}</span>
                      {isOpen ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div id={`${id}-details`} className="notif-prayer-details">
                    {setting.enabled ? (
                      <div className="form-grid">
                        <label htmlFor={`${id}-type`}>{isEn ? 'Adhan Type' : 'نوع الأذان'}
                          <select
                            id={`${id}-type`}
                            value={setting.adhan_type}
                            onChange={event => update(prayer, {adhan_type: event.target.value as PrayerAdhanType})}
                          >
                            {(Object.keys(PRAYER_ADHAN_LABELS) as PrayerAdhanType[]).map(key => (
                              <option key={key} value={key}>{adhanTypeLabel(key, isEn)}</option>
                            ))}
                          </select>
                        </label>
                        {setting.adhan_type !== 'silent' && (
                          <label>{isEn ? 'Prayer Adhan Voice' : 'صوت الصلاة'}
                            <SoundSelectField
                              value={setting.sound_id}
                              onChange={sound => update(prayer, {sound_id: sound})}
                              defaultLabel={isEn ? `Default muezzin (${adhanLabel(defaultAdhan, isEn)})` : `حسب المؤذن المختار (${defaultAdhan.name})`}
                              hideTakbeer
                              showTones={false}
                            />
                          </label>
                        )}
                        <label htmlFor={`${id}-before`}>{isEn ? 'Remind before Adhan (minutes, 0 = off)' : 'تذكير قبل الأذان (دقائق، 0 = بلا تذكير)'}
                          <input
                            id={`${id}-before`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={MAX_REMINDER_MINUTES}
                            value={setting.remind_before_minutes ?? 0}
                            onChange={event => update(prayer, {remind_before_minutes: boundedMinutes(event.target.value, MAX_REMINDER_MINUTES)})}
                          />
                        </label>
                        <label htmlFor={`${id}-after`}>{isEn ? 'Remind after Adhan (minutes, 0 = off)' : 'تذكير بعد الأذان (دقائق، 0 = بلا تذكير)'}
                          <input
                            id={`${id}-after`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={MAX_REMINDER_MINUTES}
                            value={setting.remind_after_minutes ?? 0}
                            onChange={event => update(prayer, {remind_after_minutes: boundedMinutes(event.target.value, MAX_REMINDER_MINUTES)})}
                          />
                        </label>
                      </div>
                    ) : (
                      <p className="muted small">{isEn ? 'Alerts are off for this prayer. Enable the switch above to configure Adhan and reminders.' : 'التنبيه متوقف لهذه الصلاة. فعّل المفتاح بالأعلى لضبط خيارات الأذان والتذكير.'}</p>
                    )}

                    <div className="notif-form-actions">
                      <button
                        type="button"
                        className="primary"
                        disabled={savingPrayer !== null || !isDirty}
                        onClick={() => void savePrayer(prayer)}
                      >
                        {savingPrayer === prayer
                          ? (isEn ? 'Saving…' : 'جارٍ الحفظ…')
                          : isDirty
                            ? (isEn ? `Save ${pLabel} settings` : `حفظ إعدادات ${prayer}`)
                            : (isEn ? 'Saved' : 'تم الحفظ')}
                      </button>
                      <button
                        type="button"
                        className="soft-btn"
                        disabled={savingPrayer !== null}
                        onClick={() => restorePrayer(prayer)}
                      >
                        <RotateCcw size={15}/> {isEn ? 'Restore default' : 'استعادة الافتراضي'}
                      </button>
                    </div>
                  </div>
                )}
              </fieldset>
            );
          })}
        </div>
      </details>

      {!extrasOpen && (
        <p className="muted notif-extras-summary">{summarizePerPrayerExtras(prefs, adhanLabel(defaultAdhan, isEn), isEn)}</p>
      )}
    </>
  );

  if (useGpsPromptLayout && onPrayerLocation) {
    return (
      <div className="notif-prayer-panel">
        <PrayerGpsPrompt
          currentLocation={sanitizePrayerLocation(prayerLocation)}
          onChange={onPrayerLocation}
          prayerTimes={prayerTimes}
          notify={notify}
        />
        <details className="pgp-adhan-collapse">
          <summary>
            <span className="pgp-adhan-collapse-title">
              <Bell size={18} aria-hidden="true"/>
              <span>{isEn ? 'Adhan Sound & Notification Settings' : 'إعدادات صوت الأذان والتنبيهات'}</span>
            </span>
            <ChevronDown size={18} className="pgp-adhan-collapse-chevron" aria-hidden="true"/>
          </summary>
          <div className="pgp-adhan-collapse-body">
            {adhanSettingsContent}
          </div>
        </details>
      </div>
    );
  }

  return <div className="notif-prayer-panel">{adhanSettingsContent}</div>;
}
