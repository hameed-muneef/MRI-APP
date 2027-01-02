// مزامنة الإشعارات الأصلية (PR-21): كل ما يتعلق بجدولة الأذان والتنبيهات على الجهاز
// خارج App.tsx. يُنادى مرة واحدة من Workspace، ويعيد الجدولة عند تغيّر الموقع أو
// المواقيت أو المهام أو عند عودة التطبيق من الخلفية.
import {useEffect, useRef} from 'react';
import type {User} from '@supabase/supabase-js';
import type {State} from '../../app-state';
import type {Goal} from '../../goal-plan';
import {LOCAL_ONLY} from '../../config';
import {subscribeCentralLocation} from '../../lib/location-store';
import {resolveSchedulingLocation} from '../../notifications/scheduling-location';

export function useNativeNotificationSync({user, state, goals, locatedPrayers, mergedTaskPrayers}: {
  user: User | null;
  state: State;
  goals: Goal[];
  locatedPrayers: {prayers: Record<string, string>};
  mergedTaskPrayers: Record<string, string>;
}) {
  const latestPrayerLocationRef = useRef(state.prayerLocation);
  latestPrayerLocationRef.current = state.prayerLocation;
  const latestPassagesRef = useRef(state.quran?.passages ?? []);
  latestPassagesRef.current = state.quran?.passages ?? [];
  const latestCoachSettingsRef = useRef(state.coachSettings);
  latestCoachSettingsRef.current = state.coachSettings;
  const latestTaskContextRef = useRef({
    tasks: state.tasks,
    goals,
    taskSchedules: state.taskSchedules ?? {},
    dayPlan: state.dayPlan,
    prayers: mergedTaskPrayers,
  });
  latestTaskContextRef.current = {
    tasks: state.tasks,
    goals,
    taskSchedules: state.taskSchedules ?? {},
    dayPlan: state.dayPlan,
    prayers: mergedTaskPrayers,
  };
  const lastSyncContextRef = useRef<{ signature: string; atMs: number } | null>(null);

  useEffect(() => {
    if (!LOCAL_ONLY && !user) return;
    let disposed = false;
    let cleanupResume: (() => void) | undefined;

    const currentSignature = () => {
      const d = new Date();
      const dayKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      const loc = resolveSchedulingLocation(latestPrayerLocationRef.current);
      const tz = loc?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
      const cs = latestCoachSettingsRef.current;
      const seasonSig = `${cs?.hijriOffsetDays ?? 0},${cs?.preferences?.sunnahFasting ?? true},${cs?.preferences?.majorSeasons ?? true}`;
      return `${dayKey}|${tz}|${seasonSig}|${loc ? `${loc.latitude.toFixed(3)},${loc.longitude.toFixed(3)},${loc.method},${loc.school},${loc.highLatitude ?? 'auto'}` : 'none'}`;
    };

    const runNativeSync = async (always = false) => {
      if (disposed) return;
      try {
        const [scheduler, store] = await Promise.all([
          import('../../notifications/native-prayer-scheduler'),
          import('../../notifications/prefs-store'),
        ]);
        if (disposed || !scheduler.isNativePlatform()) return;

        const perms = await scheduler.checkPermissions();
        const sig = `${currentSignature()}|${perms.display}|${perms.exact}`;
        const prev = lastSyncContextRef.current;
        const stale = !prev || prev.signature !== sig || (Date.now() - prev.atMs) > 30 * 60000;
        if (!always && !stale) return;

        const [{ prefs }, { reminders }] = await Promise.all([
          store.loadPrefs(),
          store.loadReminders(),
        ]);
        if (disposed) return;

        await scheduler.syncAllNativeNotifications({
          location: resolveSchedulingLocation(latestPrayerLocationRef.current),
          prefs,
          reminders,
          taskContext: latestTaskContextRef.current,
          passages: latestPassagesRef.current,
          coachSettings: latestCoachSettingsRef.current,
        });
        lastSyncContextRef.current = { signature: sig, atMs: Date.now() };
      } catch { /* ignore */ }
    };

    void runNativeSync(true);

    const onChanged = () => { void runNativeSync(true); };
    window.addEventListener('rabbani:notifications-changed', onChanged);
    // وصول موقع الجهاز لاحقًا (بعد منح الإذن) يجب أن يجدول الأذان فورًا.
    const unsubscribeLocation = subscribeCentralLocation(() => { void runNativeSync(false); });

    void import('../../lib/settings-opener').then(({ addAppResumeListener }) => {
      if (disposed) return;
      cleanupResume = addAppResumeListener(() => { void runNativeSync(false); });
    });

    const rolloverCheck = window.setInterval(() => {
      void runNativeSync(false);
    }, 60000);

    return () => {
      disposed = true;
      window.removeEventListener('rabbani:notifications-changed', onChanged);
      unsubscribeLocation();
      window.clearInterval(rolloverCheck);
      cleanupResume?.();
    };
  }, [state.prayerLocation, state.prayers, locatedPrayers.prayers, state.taskSchedules, state.tasks, goals, state.dayPlan, state.quran?.passages, state.coachSettings, user?.id]);
}
