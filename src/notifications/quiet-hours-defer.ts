// ساعات الهدوء لا تحذف أي تذكير: كل ما يقع داخل النافذة يُزاح إلى أول دقيقة بعدها،
// ويظهر التأجيل في موعد التذكير القادم نفسه. الأذان ومنبهات الصلاة مستثناة تمامًا،
// فتواريخها لا تمر من هنا أصلًا.
import {isQuietHoursActive} from './types';

type QuietSettings = {
  quiet_hours?: {enabled: boolean; start: string; end: string};
};

const MINUTE_MS = 60 * 1000;
const DAY_MINUTES = 24 * 60;
/** نافذة تغطي اليوم كله (00:00–23:59) بلا نهاية عملية، فلا نلفّ حولها بلا حد. */
const MAX_DAYS_AHEAD = 3;

function parseHM(value: string | undefined): [number, number] | null {
  if (typeof value !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2])];
}

/** طول نافذة ساعات الهدوء بالدقائق (0 إن كانت معطلة أو غير صالحة). */
export function quietHoursSpanMinutes(prefs: QuietSettings): number {
  if (!prefs.quiet_hours?.enabled) return 0;
  const start = parseHM(prefs.quiet_hours.start);
  const end = parseHM(prefs.quiet_hours.end);
  if (!start || !end) return 0;
  const startMinutes = start[0] * 60 + start[1];
  const endMinutes = end[0] * 60 + end[1];
  const span = endMinutes >= startMinutes
    ? endMinutes - startMinutes + 1 // النهاية نفسها داخل النافذة
    : DAY_MINUTES - startMinutes + endMinutes + 1;
  return Math.max(0, Math.min(DAY_MINUTES, span));
}

/**
 * أول لحظة خارج ساعات الهدوء بعد `at`. النهاية نفسها تُحسب داخل النافذة، فنبدأ من
 * الدقيقة التالية لها. إن لم يكن `at` داخل النافذة يُعاد كما هو بلا تغيير.
 */
export function deferPastQuietHours<T extends QuietSettings>(prefs: T, at: Date): Date {
  if (!isQuietHoursActive(prefs, at)) return at;
  const end = parseHM(prefs.quiet_hours?.end);
  if (!end) return at;
  let candidate = new Date(at.getTime());
  candidate.setHours(end[0], end[1], 0, 0);
  candidate = new Date(candidate.getTime() + MINUTE_MS);
  for (let day = 0; day < MAX_DAYS_AHEAD; day += 1) {
    if (candidate.getTime() > at.getTime() && !isQuietHoursActive(prefs, candidate)) return candidate;
    const moved = new Date(candidate.getTime());
    moved.setDate(moved.getDate() + 1);
    candidate = moved;
  }
  return candidate;
}
