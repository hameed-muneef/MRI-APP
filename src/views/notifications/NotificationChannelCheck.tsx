// صف واحد جوه إعدادات الإشعارات: حالة قناة التذكيرات + إشعار تجريبي على نفس القناة الحقيقية
// + طريق مباشر لإعدادات القناة لو النظام كتمها. مقصود إنه يبقى صف أزرار مش قسم جديد.
import {useCallback, useEffect, useState} from 'react';
import {BellRing, Settings2} from 'lucide-react';
import {GENERAL_CHANNEL_ID, isNativePlatform} from '../../notifications/native-prayer-scheduler';
import {
  getNotificationChannelState,
  openNotificationChannelSettings,
  postTestNotification,
  type NotificationChannelState,
} from '../../lib/settings-opener';
import {useLocale} from '../../i18n/locale';

export default function NotificationChannelCheck({notify}: {notify: (message: string) => void}) {
  const isEn = useLocale() === 'en';
  const [state, setState] = useState<NotificationChannelState | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setState(await getNotificationChannelState(GENERAL_CHANNEL_ID));
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!isNativePlatform()) return null;

  const muted = Boolean(state && (
    state.notificationsEnabled === false ||
    state.exists === false ||
    state.hasSound === false ||
    (typeof state.importance === 'number' && state.importance < 3)
  ));

  const sendTest = async () => {
    setBusy(true);
    try {
      const posted = await postTestNotification(
        GENERAL_CHANNEL_ID,
        isEn ? 'Test notification' : 'إشعار تجريبي',
        isEn ? 'This is the reminder channel and its sound.' : 'دي قناة التذكيرات وصوتها.',
      );
      notify(posted
        ? (isEn ? 'Test notification sent on the reminder channel.' : 'اتبعت إشعار تجريبي على قناة التذكيرات.')
        : (isEn ? 'Could not send the test notification.' : 'مقدرتش أبعت الإشعار التجريبي.'));
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const openSettings = async () => {
    const opened = await openNotificationChannelSettings(GENERAL_CHANNEL_ID);
    if (!opened) notify(isEn ? 'Could not open the channel settings.' : 'مقدرتش أفتح إعدادات القناة.');
  };

  return (
    <div className="notif-form-actions">
      <span className="muted">
        {muted
          ? (isEn ? 'Reminder channel: muted on this phone' : 'قناة التذكيرات: مكتومة على التليفون')
          : (isEn ? 'Reminder channel: on, with sound' : 'قناة التذكيرات: مفعّلة وبصوت')}
      </span>
      <button type="button" className="soft-btn" onClick={() => void sendTest()} disabled={busy}>
        <BellRing size={15}/> {isEn ? 'Test notification' : 'إشعار تجريبي'}
      </button>
      {muted && (
        <button type="button" className="soft-btn" onClick={() => void openSettings()}>
          <Settings2 size={15}/> {isEn ? 'Channel settings' : 'إعدادات القناة'}
        </button>
      )}
    </div>
  );
}
