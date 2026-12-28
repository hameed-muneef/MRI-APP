export type SettingsTab = 'general' | 'alarms' | 'adhan' | 'quiet' | 'sound';

/** ترتيب التبويبات كما تظهر في شريط الإعدادات (من اليمين لليسار في العربية). */
export const SETTINGS_TABS: readonly SettingsTab[] = ['general', 'alarms', 'adhan', 'quiet', 'sound'];

export const settingsTabId = (tab: SettingsTab): string => `settings-tab-${tab}`;
export const settingsPanelId = (tab: SettingsTab): string => `settings-panel-${tab}`;

/**
 * مؤشر التبويب الذي يستقبله مفتاح لوحة المفاتيح داخل tablist أفقي.
 * في RTL ينعكس اتجاه السهمين كي يتبع الاتجاه البصري، مثل شريط أجندة المهام.
 * يعيد null للمفاتيح التي لا تعنينا.
 */
export function nextSettingsTabIndex(index: number, count: number, key: string, isRtl: boolean): number | null {
  if (count <= 0) return null;
  switch (key) {
    case 'ArrowRight':
      return isRtl ? (index - 1 + count) % count : (index + 1) % count;
    case 'ArrowLeft':
      return isRtl ? (index + 1) % count : (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
