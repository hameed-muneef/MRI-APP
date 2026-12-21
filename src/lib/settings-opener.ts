import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import {localSnoozeMinutes} from '../notifications/prefs-store';

export interface OpenSettingsResult {
  opened: boolean;
  error?: string;
  fallback?: string;
}

export interface AndroidEnvironmentStatus {
  sdkInt: number;
  canScheduleExactAlarms: boolean;
  ignoringBatteryOptimizations?: boolean;
  notificationsEnabled: boolean;
  hasAdhanRawSound: boolean;
  hasAllAdhanRawSounds?: boolean;
  isAdhanPlaying?: boolean;
  scheduledAdhanCount?: number;
}

/** حالة قناة إشعارات على الجهاز: اللي بيحدّد هل الإشعار هيوصل بصوت ولا لأ. */
export interface NotificationChannelState {
  channelId: string;
  supported?: boolean;
  exists?: boolean;
  importance?: number;
  hasSound?: boolean;
  sound?: string | null;
  vibration?: boolean;
  notificationsEnabled?: boolean;
}

export interface NativeRecomputeState {
  result: 'never_run' | 'no_spec' | 'ok' | 'unsupported' | 'invalid_spec' | 'failed' | string;
  lastRunMs: number;
  added: number;
  detail?: string;
}

export interface NativeAdhanAlarmInput {
  id: number;
  triggerAtMs: number;
  title: string;
  body: string;
  rawSound: string;
  soundTitle: string;
  adhanType: 'full' | 'short' | 'silent';
  prayerKey: string;
}

interface SettingsOpenerPlugin {
  openAppSettings(): Promise<OpenSettingsResult>;
  openLocationSourceSettings(): Promise<OpenSettingsResult>;
  openBatterySettings(): Promise<OpenSettingsResult>;
  openExactAlarmSettings(): Promise<OpenSettingsResult>;
  getEnvironmentStatus(): Promise<AndroidEnvironmentStatus>;
  ensureNativeAdhanChannel(opts: { rawSound: string; soundTitle: string }): Promise<{ channelId: string }>;
  getNotificationChannelState(opts: { channelId: string }): Promise<NotificationChannelState>;
  postTestNotification(opts: { channelId: string; title: string; body: string }): Promise<{ posted: boolean; error?: string }>;
  openNotificationChannelSettings(opts: { channelId: string }): Promise<{ opened: boolean; error?: string }>;
  scheduleNativeAdhanAlarms(opts: { alarms: NativeAdhanAlarmInput[] }): Promise<{ scheduled: number; exact: boolean }>;
  cancelNativeAdhanAlarms(): Promise<{ cancelled: number }>;
  setNativeRecomputeSpec(opts: { spec: string }): Promise<void>;
  clearNativeRecomputeSpec(): Promise<void>;
  setNativeReminderQueue(opts: { kind: string; items: string }): Promise<{ armed: number }>;
  saveNativeCustomSound(opts: { key: string; base64: string; ext: string }): Promise<{ saved: boolean }>;
  pruneNativeCustomSounds(opts: { keep: string[] }): Promise<{ removed: number }>;
  rebalanceNativeReminderQueue(): Promise<{ armed: number }>;
  setNativeReminderRules(opts: { rules: string }): Promise<void>;
  clearNativeReminderQueue(): Promise<void>;
  getNativeRecomputeState(): Promise<NativeRecomputeState>;
  runNativeRecomputeNow(): Promise<{ result: string }>;
  stopNativeAdhan(): Promise<{ stopped: boolean }>;
  addListener(eventName: 'appResumed', listenerFunc: () => void): Promise<PluginListenerHandle>;
}

const SettingsOpener = registerPlugin<SettingsOpenerPlugin>('SettingsOpener');

function isNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return typeof cap?.isNativePlatform === 'function' && Boolean(cap.isNativePlatform());
}

export async function openAppSettings(): Promise<OpenSettingsResult> {
  if (!isNative()) return { opened: false, error: 'not-native' };
  try {
    return await SettingsOpener.openAppSettings();
  } catch (e) {
    return { opened: false, error: e instanceof Error ? e.message : 'plugin-error' };
  }
}

export async function openLocationSourceSettings(): Promise<OpenSettingsResult> {
  if (!isNative()) return { opened: false, error: 'not-native' };
  try {
    return await SettingsOpener.openLocationSourceSettings();
  } catch (e) {
    return { opened: false, error: e instanceof Error ? e.message : 'plugin-error' };
  }
}

export async function openBatterySettings(): Promise<OpenSettingsResult> {
  if (!isNative()) return { opened: false, error: 'not-native' };
  try {
    return await SettingsOpener.openBatterySettings();
  } catch (e) {
    return { opened: false, error: e instanceof Error ? e.message : 'plugin-error' };
  }
}

export async function openExactAlarmSettings(): Promise<OpenSettingsResult> {
  if (!isNative()) return { opened: false, error: 'not-native' };
  try {
    return await SettingsOpener.openExactAlarmSettings();
  } catch (e) {
    return { opened: false, error: e instanceof Error ? e.message : 'plugin-error' };
  }
}

export async function getAndroidEnvironmentStatus(): Promise<AndroidEnvironmentStatus | null> {
  if (!isNative()) return null;
  try {
    return await SettingsOpener.getEnvironmentStatus();
  } catch {
    return null;
  }
}

export async function ensureNativeAdhanChannel(rawSound: string, soundTitle: string): Promise<string | null> {
  if (!isNative()) return null;
  try {
    const res = await SettingsOpener.ensureNativeAdhanChannel({ rawSound, soundTitle });
    return res.channelId;
  } catch {
    return null;
  }
}

export async function getNotificationChannelState(channelId: string): Promise<NotificationChannelState | null> {
  if (!isNative()) return null;
  try {
    return await SettingsOpener.getNotificationChannelState({ channelId });
  } catch {
    return null;
  }
}

export async function postTestNotification(channelId: string, title: string, body: string): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const res = await SettingsOpener.postTestNotification({ channelId, title, body });
    return res.posted === true;
  } catch {
    return false;
  }
}

export async function openNotificationChannelSettings(channelId: string): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const res = await SettingsOpener.openNotificationChannelSettings({ channelId });
    return res.opened === true;
  } catch {
    return false;
  }
}

export async function scheduleNativeAdhanAlarms(alarms: NativeAdhanAlarmInput[]): Promise<{ scheduled: number; exact: boolean } | null> {
  if (!isNative()) return null;
  try {
    return await SettingsOpener.scheduleNativeAdhanAlarms({ alarms });
  } catch {
    return null;
  }
}

export async function cancelNativeAdhanAlarms(): Promise<number> {
  if (!isNative()) return 0;
  try {
    const res = await SettingsOpener.cancelNativeAdhanAlarms();
    return res.cancelled ?? 0;
  } catch {
    return 0;
  }
}

export async function setNativeRecomputeSpec(spec: object | null): Promise<boolean> {
  if (!isNative()) return false;
  try {
    if (spec) await SettingsOpener.setNativeRecomputeSpec({ spec: JSON.stringify(spec) });
    else await SettingsOpener.clearNativeRecomputeSpec();
    return true;
  } catch {
    return false;
  }
}

/**
 * Each row carries the user's snooze minutes so the native notification writes the same delay on
 * its «تأجيل» button that the settings screen promises, instead of a fixed ten minutes.
 */
export function withSnoozeMinutes<T extends object>(items: ReadonlyArray<T>, minutes: number): Array<T & { snoozeMinutes: number }> {
  const safe = Math.max(1, Math.min(120, Math.round(Number.isFinite(minutes) ? minutes : 10)));
  return items.map(item => ({...item, snoozeMinutes: safe}));
}

/** Stores reminders beyond the LocalNotifications window; native arms them as they come due (see NativeReminderQueue). */
export async function setNativeReminderQueue(
  kind: 'reminder' | 'task' | 'review' | 'prayer',
  items: ReadonlyArray<{ id: number; at: number; title: string; body: string; channelId: string; snoozeMinutes?: number; alarmMode?: boolean; soundKey?: string; rawSound?: string }>,
  snoozeMinutes?: number,
): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const rows = withSnoozeMinutes(items, snoozeMinutes ?? localSnoozeMinutes());
    await SettingsOpener.setNativeReminderQueue({ kind, items: JSON.stringify(rows) });
    return true;
  } catch {
    return false;
  }
}

/** Copies an imported audio file to the phone so a reminder or alarm can play it. False when not native or the phone refuses it. */
export async function saveNativeCustomSound(key: string, base64: string, ext: string): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const res = await SettingsOpener.saveNativeCustomSound({ key, base64, ext });
    return res?.saved === true;
  } catch {
    return false;
  }
}

/** Removes phone copies of imported sounds that are no longer in the library (not tied to "delete local data"). */
export async function pruneNativeCustomSounds(keep: string[]): Promise<boolean> {
  if (!isNative()) return false;
  try {
    await SettingsOpener.pruneNativeCustomSounds({ keep });
    return true;
  } catch {
    return false;
  }
}

/** Daily and weekly custom reminders the device keeps expanding after the app's planning window (see NativeReminderRules). An empty list removes them. */
export async function setNativeReminderRules(rules: ReadonlyArray<object>): Promise<boolean> {
  if (!isNative()) return false;
  try {
    await SettingsOpener.setNativeReminderRules({ rules: JSON.stringify(rules) });
    return true;
  } catch {
    return false;
  }
}

/** Re-applies the shared alarm budget after other alarms (prayer reminders) were registered. */
export async function rebalanceNativeReminderQueue(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    await SettingsOpener.rebalanceNativeReminderQueue();
    return true;
  } catch {
    return false;
  }
}

export async function clearNativeReminderQueue(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    await SettingsOpener.clearNativeReminderQueue();
    return true;
  } catch {
    return false;
  }
}

export async function getNativeRecomputeState(): Promise<NativeRecomputeState | null> {
  if (!isNative()) return null;
  try {
    return await SettingsOpener.getNativeRecomputeState();
  } catch {
    return null;
  }
}

export async function stopNativeAdhan(): Promise<void> {
  if (!isNative()) return;
  try {
    await SettingsOpener.stopNativeAdhan();
  } catch { /* ignore */ }
}

export function addAppResumeListener(cb: () => void): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  let active = true;
  let handle: PluginListenerHandle | null = null;
  const invoke = () => {
    if (active) cb();
  };
  const onVis = () => {
    if (document.visibilityState === 'visible') invoke();
  };
  document.addEventListener('visibilitychange', onVis);
  document.addEventListener('resume', invoke);
  if (isNative()) {
    void SettingsOpener.addListener('appResumed', invoke)
      .then((h) => {
        if (!active) void h.remove();
        else handle = h;
      })
      .catch(() => { /* ignore */ });
  }
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', onVis);
    document.removeEventListener('resume', invoke);
    if (handle) void handle.remove();
  };
}
