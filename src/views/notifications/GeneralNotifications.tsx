// الإعدادات العامة للإشعارات: التفعيل العام، عدم الإزعاج، ساعات الهدوء، الفئات، والقناة والصوت الافتراضيان.

import {useEffect, useState} from 'react';
import {Send, Square} from 'lucide-react';
import {loadPrefs, savePrefs} from '../../notifications/prefs-store';
import {testAlertMessage} from '../../notifications/test-alert-copy';
import {STOP_HINT_TEXT} from '../../notifications/stop-hint-copy';
import {
  DEFAULT_NOTIFICATION_PREFERENCE,
  getSeasonalNotificationSettings,
  type NotificationChannel,
  type NotificationPreference,
} from '../../notifications/types';
import {channelLabel, SoundSelectField} from './SoundPanel';
import {NOTIFICATIONS_CHANGED_EVENT, isNativePlatform, notifyNativePrefsChanged} from '../../notifications/native-prayer-scheduler';
import {
  deliverNotification,
  ensureSystemNotificationPermission,
  getBrowserPermission,
  isBrowserNotificationSupported,
  requestBrowserPermission,
} from '../../notifications/delivery';
import {playAudio, stopAudio, unlockAudioPlayback} from '../../notifications/audio';
import {playBuiltInTone} from '../../notifications/builtin-sounds';
import {soundPlanForReminder} from '../../notifications/sound-selection';
import {useLocale} from '../../i18n/locale';
import NotificationChannelCheck from './NotificationChannelCheck';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const GENERAL_KEYS = ['global_enabled', 'dnd_enabled', 'quiet_hours', 'reminder_settings'] as const;

export default function GeneralNotifications({notify}: {notify: (message: string) => void}) {
  const isEn = useLocale() === 'en';
  const [prefs, setPrefs] = useState<NotificationPreference>(DEFAULT_NOTIFICATION_PREFERENCE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    let active = true;
    const sync = () => {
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

  const change = (patch: Partial<NotificationPreference>) => {
    setPrefs(old => ({...old, ...patch}));
    setDirty(true);
  };

  const save = async () => {
    if (prefs.quiet_hours.enabled && (!TIME.test(prefs.quiet_hours.start) || !TIME.test(prefs.quiet_hours.end))) {
      notify(isEn ? 'Enter valid start and end times for Quiet Hours' : 'أدخل وقت بداية ونهاية صحيحين لساعات الهدوء');
      return;
    }
    setSaving(true);
    try {
      // يدمج حقول هذه اللوحة فقط في أحدث نسخة محفوظة كي لا يمحو إعدادات الصلاة
      const {prefs: fresh} = await loadPrefs();
      const merged: NotificationPreference = {...fresh};
      for (const key of GENERAL_KEYS) (merged as Record<string, unknown>)[key] = prefs[key];
      const unifiedChannel: NotificationChannel = merged.reminder_settings?.default_channel === 'system' ? 'system' : 'both';
      if (merged.reminder_settings?.task_notifications) {
        merged.reminder_settings = {
          ...merged.reminder_settings,
          default_channel: unifiedChannel,
          task_notifications: {...merged.reminder_settings.task_notifications, channel: unifiedChannel},
        };
      }
      const syncedPrayers = {...merged.prayer_settings};
      for (const prayer of Object.keys(syncedPrayers) as Array<keyof typeof syncedPrayers>) {
        syncedPrayers[prayer] = {...syncedPrayers[prayer], channel: unifiedChannel};
      }
      merged.prayer_settings = syncedPrayers;
      const result = await savePrefs(merged);
      if (merged.global_enabled) {
        // إذن النظام يُطلب مركزيًا من هنا أيضًا كي تصل التنبيهات على الهاتف.
        void ensureSystemNotificationPermission();
      }
      notifyNativePrefsChanged();
      setDirty(false);
      notify(result.source === 'cloud'
        ? (isEn ? 'General settings saved to your account' : 'حُفظت الإعدادات العامة في حسابك')
        : (isEn ? 'General settings saved on this device' : 'حُفظت الإعدادات العامة على هذا الجهاز'));
    } finally {
      setSaving(false);
    }
  };

  const testDefaultAlert = async () => {
    unlockAudioPlayback();
    const soundId = prefs.reminder_settings?.default_sound_id;
    const plan = soundPlanForReminder(soundId, prefs, []);
    stopAudio();
    if (plan.mode === 'tone') playBuiltInTone(plan.id);
    else if (plan.mode === 'file') playAudio(plan.url, () => playBuiltInTone('builtin:soft'));

    if (!isNativePlatform() && isBrowserNotificationSupported() && getBrowserPermission() === 'default') {
      await requestBrowserPermission();
    }
    await deliverNotification(
      'reminder',
      isEn ? 'Test Alert · General Reminders' : 'تنبيه تجريبي · التذكيرات العامة',
      isEn ? 'This is how your reminder appears and sounds with the default tone.' : 'هكذا يظهر ويُسمع التذكير بالصوت الافتراضي المختار.',
      'settings',
      soundId,
    );
    notify(isEn
      ? (prefs.global_enabled !== false ? 'Test alert sent with the selected default sound.' : 'Test played, though notifications are currently turned off.')
      : testAlertMessage(plan.mode, prefs.global_enabled !== false));
  };

  if (loading) return <p className="muted" role="status">{isEn ? 'Loading settings…' : 'جارٍ تحميل الإعدادات…'}</p>;
  const quiet = prefs.quiet_hours;
  const seasonal = getSeasonalNotificationSettings(prefs);

  return (
    <div className="notif-general-panel">
      <label className="notif-switch">
        <input type="checkbox" checked={prefs.global_enabled} onChange={event => change({global_enabled: event.target.checked})}/>
        <span>{isEn ? 'Enable all notifications and alarms' : 'تفعيل كل الإشعارات والمنبهات'}</span>
      </label>
      <fieldset disabled={!prefs.global_enabled}>
        <label className="notif-switch">
          <input type="checkbox" checked={prefs.dnd_enabled} onChange={event => change({dnd_enabled: event.target.checked})}/>
          <span>{isEn ? 'Do Not Disturb (mutes Adhan and reminders until turned off)' : 'عدم الإزعاج (يكتم الأذان والتذكيرات حتى تعطّله)'}</span>
        </label>
        <label className="notif-switch">
          <input type="checkbox" checked={quiet.enabled} onChange={event => change({quiet_hours: {...quiet, enabled: event.target.checked}})}/>
          <span>{isEn ? 'Quiet Hours (no notifications or sounds during this window)' : 'ساعات الهدوء (لا إشعارات ولا أصوات خلالها)'}</span>
        </label>
        {quiet.enabled && (
          <div className="form-grid">
            <label>{isEn ? 'From' : 'من'}<input type="time" dir="ltr" value={quiet.start} onChange={event => change({quiet_hours: {...quiet, start: event.target.value}})}/></label>
            <label>{isEn ? 'To' : 'إلى'}<input type="time" dir="ltr" value={quiet.end} onChange={event => change({quiet_hours: {...quiet, end: event.target.value}})}/></label>
          </div>
        )}
        <label className="notif-switch">
          <input
            type="checkbox"
            checked={seasonal.sunnah_fasting}
            onChange={event =>
              change({
                reminder_settings: {
                  ...prefs.reminder_settings,
                  seasonal_notifications: {...seasonal, sunnah_fasting: event.target.checked},
                },
              })
            }
          />
          <span>
            {isEn
              ? 'Sunnah fasting alerts (Mon/Thu & White Days 13–15 Hijri, night-before prep)'
              : 'تنبيهات صيام السنّة (الإثنين والخميس والأيام البيض، مع تذكير الليلة السابقة)'}
          </span>
        </label>
        <label className="notif-switch">
          <input
            type="checkbox"
            checked={seasonal.major_seasons}
            onChange={event =>
              change({
                reminder_settings: {
                  ...prefs.reminder_settings,
                  seasonal_notifications: {...seasonal, major_seasons: event.target.checked},
                },
              })
            }
          />
          <span>
            {isEn
              ? 'Islamic seasons alerts (Ramadan, Last 10 Nights, Dhul-Hijjah, Arafah, Ashura, Shawwal, Friday)'
              : 'تنبيهات المواسم الدينية (رمضان، العشر الأواخر، عشر ذي الحجة، عرفة، عاشوراء، شوال، الجمعة)'}
          </span>
        </label>
        <details className="settings-inner-details"><summary>{isEn ? 'Additional alert options' : 'خيارات إضافية للتنبيهات'}</summary>
        <div className="form-grid">
          <label>{isEn ? 'Where alerts appear' : 'مكان ظهور التذكير'}
            <select value={prefs.reminder_settings.default_channel} onChange={event => change({reminder_settings: {...prefs.reminder_settings, default_channel: event.target.value as NotificationChannel}})}>
              {(['system', 'both'] as NotificationChannel[]).map(key => <option key={key} value={key}>{channelLabel(key, isEn)}</option>)}
            </select>
            <small className="muted">{isEn ? 'Unified across this device (applies to Adhan, tasks, and personal alarms).' : 'طريقة موحّدة على مستوى الجهاز كله (تشمل الأذان والمهام والمنبهات).'}</small>
          </label>
          <label>{isEn ? 'Default reminder tone' : 'صوت التذكيرات الافتراضي'}
            <SoundSelectField value={prefs.reminder_settings.default_sound_id} onChange={sound => change({reminder_settings: {...prefs.reminder_settings, default_sound_id: sound}})} hideTakbeer/>
          </label>
          <label>{isEn ? 'Snooze duration (minutes)' : 'مدة الغفوة (دقائق)'}
            <input type="number" inputMode="numeric" min={1} max={120} value={prefs.reminder_settings.snooze_minutes}
              onChange={event => change({reminder_settings: {...prefs.reminder_settings, snooze_minutes: Math.max(1, Math.min(120, Math.round(Number(event.target.value)) || 10))}})}/>
          </label>
        </div></details>
      </fieldset>
      <p className="hint notif-stop-hint">
        <Square size={15} aria-hidden="true"/> {isEn ? 'To stop any playing Adhan or alarm sound, tap the Stop Sound button in the top bar or notification.' : STOP_HINT_TEXT}
      </p>
      <NotificationChannelCheck notify={notify}/>
      <div className="notif-form-actions">
        <button type="button" className="primary" disabled={saving || !dirty} onClick={() => void save()}>
          {saving ? (isEn ? 'Saving…' : 'جارٍ الحفظ…') : dirty ? (isEn ? 'Save changes' : 'حفظ التغييرات') : (isEn ? 'Saved' : 'تم الحفظ')}
        </button>
        <button type="button" className="soft-btn" onClick={() => void testDefaultAlert()}>
          <Send size={15}/> {isEn ? 'Test sound & alert' : 'تجربة الصوت والتنبيه'}
        </button>
      </div>
    </div>
  );
}
