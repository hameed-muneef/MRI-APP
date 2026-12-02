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
  useEffect(() => {
    if (!LOCAL_ONLY && !user) return;
    let cancelled = false;
    void (async () => {
      const [{ isNativePlatform: isNative }, locationStore, delivery] = await Promise.all([
        import('../../lib/device-location'),
        import('../../lib/location-store'),
        import('../../notifications/delivery'),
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
        await locationStore.ensureCentralLocation({ timeout: 15000 });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);
}
