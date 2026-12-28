import type {Period, Wird} from './app-state';
import {weekStart} from './goal-plan';

export function periodKey(period: Period, now = new Date()): string {
  if (period === 'daily') return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (period === 'monthly') return `${now.getFullYear()}-${now.getMonth() + 1}`;
  // أسبوع الورد يبدأ السبت كأسبوع الخطة تمامًا: نفس دالة البداية، ثم رقم الأسبوع
  // من الثلاثاء الذي يلي ذلك السبت (نفس صيغة المفتاح السابقة، فلا تُمسّ بيانات قائمة).
  const start = weekStart(now);
  const anchor = new Date(Date.UTC(start.getFullYear(), start.getMonth(), start.getDate() + 3));
  const firstAnchor = new Date(Date.UTC(anchor.getUTCFullYear(), 0, 4));
  firstAnchor.setUTCDate(firstAnchor.getUTCDate() + 3 - ((firstAnchor.getUTCDay() + 1) % 7));
  return `${anchor.getUTCFullYear()}-W${Math.round((anchor.getTime() - firstAnchor.getTime()) / 604800000) + 1}`;
}

export function normalizeWird(wird: Wird, now = new Date()): Wird {
  const key = periodKey(wird.period, now);
  return wird.periodKey === key ? wird : {...wird, count: 0, periodKey: key};
}

export function normalizeWirds(wirds: Wird[], now = new Date()): Wird[] {
  let changed = false;
  const next = wirds.map(wird => {
    const normalized = normalizeWird(wird, now);
    if (normalized !== wird) changed = true;
    return normalized;
  });
  return changed ? next : wirds;
}

export function changeWirdCount(wirds: Wird[], id: string, delta: number, now = new Date()): Wird[] {
  return normalizeWirds(wirds, now).map(wird => wird.id === id
    ? {...wird, count: Math.max(0, wird.count + delta)}
    : wird);
}
