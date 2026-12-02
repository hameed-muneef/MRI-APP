// إعدادات الأذان الموحّدة لكل الصلوات، مع خيارات إضافية مطوية لتخصيص أذان كل صلاة.

import {useEffect, useRef, useState} from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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

type PrayerSetting = NotificationPreference['prayer_settings'][PrayerName];

const MAX_REMINDER_MINUTES = 120;

function boundedMinutes(value: string, max: number): number {
  const parsed = Math.round(Number(value));
  return Number.isFinite(parsed) ? Math.max(0, Math.min(max, parsed)) : 0;
}

function unifiedDeviceChannel(prefs: NotificationPreference): NotificationChannel {
  return prefs.reminder_settings?.default_channel === 'system' ? 'system' : 'both';
}

export function summarizePrayer(setting: PrayerSetting): string {
  if (!setting.enabled) return 'متوقف';
  const parts: string[] = [PRAYER_ADHAN_LABELS[setting.adhan_type]];
  const customVoice = findOrdinaryAdhan(setting.sound_id);
  if (customVoice && setting.adhan_type !== 'silent') {
    parts.push(customVoice.name);
  }
  if ((setting.remind_before_minutes ?? 0) > 0) parts.push(`قبل ${setting.remind_before_minutes} د`);
  if ((setting.remind_after_minutes ?? 0) > 0) parts.push(`بعد ${setting.remind_after_minutes} د`);
  return parts.join(' · ');
}

export function summarizePerPrayerExtras(prefs: NotificationPreference, defaultAdhanName: string): string {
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
  const parts: string[] = [];
  if (disabled.length === 0) {
    parts.push(`جميع الصلوات مفعّلة بصوت «${defaultAdhanName}»`);
  } else {
    parts.push(`صلوات متوقفة: ${disabled.join('، ')}`);
  }
  if (silent.length > 0) parts.push(`صامت: ${silent.join('، ')}`);
  if (customSounds.length > 0) parts.push(`تخصيص صوت منفرد: ${customSounds.join('، ')}`);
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
};

export default function PrayerNotifications({notify, prayerLocation, onPrayerLocation, onOpenLicenses, prayerTimes}: Props) {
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
      notify('ملف الأذان غير متوفر في هذه الحزمة؛ شُغِّلت نغمة تنبيه بديلة.');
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
    notify(`تم تعيين المؤذن «${entry.name}» لجميع الصلوات`);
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
      notify(result.source === 'cloud' ? `حُفظت إعدادات صلاة ${prayer} في حسابك` : `حُفظت إعدادات صلاة ${prayer} على هذا الجهاز`);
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
    notify('تم إيقاف صوت الأذان التجريبي.');
  };

  const testAdhanAlert = async () => {
    unlockAudioPlayback();
    stopPreview();
    const adhan = resolvePrayerAdhan(undefined, defaultAdhanId);
    const title = `تجربة الأذان — ${adhan.name}`;
    const body = 'هذا تنبيه تجريبي لصوت وإشعار الأذان.';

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
          notify(`جاري تشغيل إشعار الأذان التجريبي (${adhan.name}).`);
          return;
        } catch {
          // Fallback to LocalNotifications/Web playback below
        }
      }
      await deliverNotification('prayer', title, body, 'settings', adhan.soundId);
      notify(`أُرسل تنبيه تجريبي (${adhan.name}).`);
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
      ? `تم تشغيل الأذان داخل التطبيق فقط (${adhan.name}) لأن إشعارات المتصفح محظورة.`
      : `تم تشغيل تجربة الأذان والإشعار (${adhan.name}).`);
  };

  if (loading) return <p className="muted" role="status">جارٍ تحميل إعدادات الصلاة…</p>;

  const nativeApp = isNativePlatform();
  const hasWebLocation = Boolean(resolveSchedulingLocation(prayerLocation));

  return (
    <div className="notif-prayer-panel">
      <NativeAdhanPanel prayerLocation={prayerLocation} onNotify={notify} embedded/>
      {!nativeApp && !hasWebLocation && (
        <div className="qibla-banner warn" role="alert">
          اختر مدينتك أدناه أو اسمح بالموقع لتعمل مواقيت الصلاة وتنبيهات الأذان تلقائيًا.
        </div>
      )}
      {!nativeApp && isBrowserNotificationSupported() && browserPerm !== 'granted' && (
        <div className={`task-push-permission-bar perm-${browserPerm ?? 'default'}`}>
          <div>
            <strong>إشعارات الأذان في المتصفح:</strong>{' '}
            <span>
              {browserPerm === 'denied'
                ? 'محظورة من المتصفح؛ فعّل الإذن من إعدادات الموقع ليظهر تنبيه الأذان خارج الصفحة.'
                : 'فعّل إشعارات المتصفح ليصلك تنبيه الأذان بصوته المختار.'}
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
                  if (next === 'granted') notify('تم تفعيل إشعارات المتصفح للأذان.');
                });
              }}
            >
              <BellRing size={15}/> تفعيل الإشعارات
            </button>
          )}
        </div>
      )}
      {!nativeApp && isBrowserNotificationSupported() && browserPerm === 'granted' && (
        <div className="task-push-permission-bar perm-granted">
          <div>
            <strong>إشعارات المتصفح للأذان:</strong>{' '}
            <span>مفعّلة — ستصلك أثناء فتح التطبيق.</span>
          </div>
          <span className="task-push-ok"><CheckCircle2 size={15}/> نشط</span>
        </div>
      )}
      {onPrayerLocation && (
        <PrayerLocationPicker location={sanitizePrayerLocation(prayerLocation)} onChange={onPrayerLocation}/>
      )}

      {prayerTimes && PRAYER_NAMES.some(name => prayerTimes[name]) && (
        <ul className="notif-prayer-times" aria-label="مواقيت الصلوات اليوم">
          {PRAYER_NAMES.map(name => (
            <li key={name}>
              <span>{name}</span>
              <strong dir="ltr">{prayerTimes[name] ?? '—'}</strong>
            </li>
          ))}
        </ul>
      )}

      <div className="adhan-unified-box">
        <div className="adhan-unified-head">
          <label htmlFor="unified-muezzin-select">
            <Volume2 size={16}/> المؤذن الموحّد لجميع الصلوات ({BUNDLED_ADHAN_SOUNDS.length} مؤذنًا بدون إنترنت)
          </label>
          <small className="muted">اختيار المؤذن هنا ينطبق تلقائيًا على الصلوات الخمس، مع إمكانية التخصيص أدناه.</small>
        </div>
        <div className="adhan-row adhan-default-row">
          <select
            id="unified-muezzin-select"
            className="adhan-select"
            aria-label="المؤذن الموحّد لجميع الصلوات"
            value={defaultAdhanId}
            onChange={event => void handleUnifiedAdhanChange(event.target.value)}
          >
            {BUNDLED_ADHAN_SOUNDS.map(sound => (
              <option key={sound.id} value={sound.id}>{sound.name}</option>
            ))}
          </select>
          <button
            type="button"
            className={previewPlaying ? 'soft-btn selected' : 'primary'}
            onClick={toggleMuezzinPreview}
            aria-pressed={previewPlaying}
          >
            {previewPlaying ? <Square size={16}/> : <Play size={16}/>} {previewPlaying ? 'إيقاف' : 'معاينة'}
          </button>
        </div>
        {overriddenPrayers.length > 0 && (
          <p className="muted small adhan-override-note">
            يوجد حاليًا تخصيص صوت منفرد لـ: {overriddenPrayers.join('، ')} — تغيير المؤذن بالأعلى يوحّد الجميع.
          </p>
        )}
        <div className="notif-form-actions">
          <button type="button" className="soft-btn" onClick={() => void testAdhanAlert()}>
            <Send size={15}/> تجربة صوت وإشعار الأذان
          </button>
          {testingAdhan && (
            <button type="button" className="soft-btn" onClick={() => void stopTestAdhan()}>
              <Square size={15}/> إيقاف الأذان
            </button>
          )}
          {onOpenLicenses && (
            <button type="button" className="link-btn" onClick={onOpenLicenses}>
              اعتمادات التسجيلات المرخّصة والتراخيص
            </button>
          )}
        </div>
      </div>

      {!prefs.global_enabled && (
        <p className="notif-error" role="status">
          الإشعارات متوقفة حاليًا من إعدادات الهدوء والإشعارات.
        </p>
      )}

      <details
        className="notif-extras"
        open={extrasOpen}
        onToggle={event => setExtrasOpen(event.currentTarget.open)}
      >
        <summary>
          <ChevronDown size={16}/> خيارات إضافية — تخصيص أذان لكل صلاة
        </summary>

        <div className="notif-prayer-list">
          {PRAYER_NAMES.map(prayer => {
            const setting: PrayerSetting = {...DEFAULT_PRAYER_PREFERENCES[prayer], ...prefs.prayer_settings[prayer]};
            const id = `prayer-${PRAYER_NAMES.indexOf(prayer)}`;
            const isOpen = expandedPrayer === prayer;
            const isDirty = dirtyPrayers.has(prayer);
            return (
              <fieldset key={prayer} className={`notif-prayer-card${setting.enabled ? '' : ' paused'}`} disabled={!prefs.global_enabled}>
                <legend className="sr-only">إعدادات صلاة {prayer}</legend>
                <div className="notif-prayer-head">
                  <label className="notif-prayer-toggle">
                    <input
                      type="checkbox"
                      checked={setting.enabled}
                      onChange={event => update(prayer, {enabled: event.target.checked})}
                      aria-label={`تفعيل تنبيه صلاة ${prayer}`}
                    />
                    <span className="notif-prayer-title-wrap">
                      <strong>{prayer}</strong>
                      <small className="notif-prayer-summary">{summarizePrayer(setting)}</small>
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
                        <Check size={15}/> حفظ
                      </button>
                    )}
                    <button
                      type="button"
                      className={`soft-btn notif-prayer-expand${isOpen ? ' open' : ''}`}
                      aria-expanded={isOpen}
                      aria-controls={`${id}-details`}
                      onClick={() => setExpandedPrayer(isOpen ? null : prayer)}
                    >
                      <span>{isOpen ? 'إخفاء' : 'تخصيص'}</span>
                      {isOpen ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div id={`${id}-details`} className="notif-prayer-details">
                    {setting.enabled ? (
                      <div className="form-grid">
                        <label htmlFor={`${id}-type`}>نوع الأذان
                          <select
                            id={`${id}-type`}
                            value={setting.adhan_type}
                            onChange={event => update(prayer, {adhan_type: event.target.value as PrayerAdhanType})}
                          >
                            {(Object.keys(PRAYER_ADHAN_LABELS) as PrayerAdhanType[]).map(key => (
                              <option key={key} value={key}>{PRAYER_ADHAN_LABELS[key]}</option>
                            ))}
                          </select>
                        </label>
                        {setting.adhan_type !== 'silent' && (
                          <label>صوت الصلاة
                            <SoundSelectField
                              value={setting.sound_id}
                              onChange={sound => update(prayer, {sound_id: sound})}
                              defaultLabel={`حسب المؤذن المختار (${defaultAdhan.name})`}
                              hideTakbeer
                              showTones={false}
                            />
                          </label>
                        )}
                        <label htmlFor={`${id}-before`}>تذكير قبل الأذان (دقائق، 0 = بلا تذكير)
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
                        <label htmlFor={`${id}-after`}>تذكير بعد الأذان (دقائق، 0 = بلا تذكير)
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
                      <p className="muted small">التنبيه متوقف لهذه الصلاة. فعّل المفتاح بالأعلى لضبط خيارات الأذان والتذكير.</p>
                    )}

                    <div className="notif-form-actions">
                      <button
                        type="button"
                        className="primary"
                        disabled={savingPrayer !== null || !isDirty}
                        onClick={() => void savePrayer(prayer)}
                      >
                        {savingPrayer === prayer ? 'جارٍ الحفظ…' : isDirty ? `حفظ إعدادات ${prayer}` : 'تم الحفظ'}
                      </button>
                      <button
                        type="button"
                        className="soft-btn"
                        disabled={savingPrayer !== null}
                        onClick={() => restorePrayer(prayer)}
                      >
                        <RotateCcw size={15}/> استعادة الافتراضي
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
        <p className="muted notif-extras-summary">{summarizePerPrayerExtras(prefs, defaultAdhan.name)}</p>
      )}
    </div>
  );
}
