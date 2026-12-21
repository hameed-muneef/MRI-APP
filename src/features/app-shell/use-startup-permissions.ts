// أذونات الإقلاع (PR-21): طلب واحد لإذن الإشعارات على الهاتف، وطلب واحد للموقع
// على الهاتف والويب. الرفض يُحترم ولا يُعاد السؤال تلقائيًا.
import {useEffect} from 'react';
import type {User} from '@supabase/supabase-js';
import {LOCAL_ONLY} from '../../config';

export function useStartupPermissions({user}: {user: User | null}) {
  // الأذونات المركزية عند الإقلاع: على الهاتف طلب واحد لإذن الإشعارات حتى تصل
  // المنبهات والتطبيق مغلق، وعلى الهاتف والويب معًا طلب واحد للموقع تشترك فيه
  // المواقيت والقبلة والمساجد. كلاهما يُسأل مرة واحدة فقط؛ الرفض يُحترم ولا
  // يُعاد السؤال تلقائيًا.
  // وعند العودة من إعدادات الهاتف بعد منح إذن الموقع، نلتقط الإذن فورًا ونحسب المواقيت تلقائيًا.
  useEffect(() => {
    if (!LOCAL_ONLY && !user) return;
    let cancelled = false;
    let stopResume: (() => void) | null = null;
    void (async () => {
      const [{ isNativePlatform: isNative }, locationStore, delivery, { addAppResumeListener }] = await Promise.all([
        import('../../lib/device-location'),
        import('../../lib/location-store'),
        import('../../notifications/delivery'),
        import('../../lib/settings-opener'),
      ]);
      if (cancelled) return;
      if (isNative()) {
        const display = await delivery.ensureSystemNotificationPermission();
        if (cancelled) return;
        if (display === 'granted') {
          // أعد مزامنة الجدولة الأصلية فورًا بعد منح الإذن بدل انتظار نبضة الدقيقة.
          const scheduler = await import('../../notifications/native-prayer-scheduler');
          scheduler.notifyNativePrefsChanged();
        }
      }
      // الموقع يُطلب مركزيًا عند الإقلاع على الهاتف والويب معًا.
      if (!locationStore.getCentralLocationState().manual) {
        const res = await locationStore.ensureCentralLocation({ timeout: 15000 });
        if (!cancelled && res.ok) {
          const scheduler = await import('../../notifications/native-prayer-scheduler');
          scheduler.notifyNativePrefsChanged();
        }
      }
      if (cancelled) return;
      stopResume = addAppResumeListener(() => {
        if (cancelled) return;
        const current = locationStore.getCentralLocationState();
        if (current.manual || current.status === 'locating') return;
        void (async () => {
          const perm = await locationStore.syncCentralLocationPermission();
          if (cancelled || perm !== 'granted') return;
          const after = locationStore.getCentralLocationState();
          if (after.deviceCoords && after.status === 'ready') return;
          const res = await locationStore.ensureCentralLocation({ timeout: 15000 });
          if (!cancelled && res.ok) {
            const scheduler = await import('../../notifications/native-prayer-scheduler');
            scheduler.notifyNativePrefsChanged();
          }
        })();
      });
    })();
    return () => {
      cancelled = true;
      stopResume?.();
    };
  }, [user?.id]);
}
