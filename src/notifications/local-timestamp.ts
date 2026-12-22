// تحويل وقت محلي ("YYYY-MM-DDTHH:MM[:SS]") إلى طابع زمني ISO يحمل إزاحة المنطقة.
// عمود reminders.scheduled_at من نوع timestamptz: الصيغة بلا إزاحة يفهمها الخادم
// على أنها UTC، فيعود موعد 07:00 في القاهرة 09:00. الحفظ المحلي يبقى على الصيغة
// المحلية كما هو؛ التحويل يقع عند حدود الشبكة فقط.

const NAIVE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const ZONED = /(?:Z|[+-]\d{2}:\d{2})$/i;

const pad = (value: number) => String(Math.abs(Math.trunc(value))).padStart(2, '0');

/** يضيف إزاحة المنطقة إلى وقت محلي بلا إزاحة. القيم التي تحمل إزاحة أصلًا تُترك كما هي. */
export function toTimestamptz(value: string, offsetMinutes?: number): string {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (ZONED.test(trimmed)) return value;
  const match = NAIVE.exec(trimmed);
  if (!match) return value;
  const [, year, month, day, hour, minute, second = '00'] = match;
  const parts = [Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)] as const;
  const wall = new Date(Date.UTC(parts[0], parts[1], parts[2], parts[3], parts[4], parts[5]));
  // تاريخ غير موجود (مثل 31 فبراير) يُرفض بدل أن يتدحرج إلى الشهر التالي.
  if (Number.isNaN(wall.getTime())
    || wall.getUTCFullYear() !== parts[0] || wall.getUTCMonth() !== parts[1] || wall.getUTCDate() !== parts[2]
    || wall.getUTCHours() !== parts[3] || wall.getUTCMinutes() !== parts[4] || wall.getUTCSeconds() !== parts[5]) {
    return value;
  }
  // الإزاحة الافتراضية من الجهاز لنفس اللحظة المحلية، فتُراعي التوقيت الصيفي.
  const offset = offsetMinutes ?? -new Date(parts[0], parts[1], parts[2], parts[3], parts[4], parts[5]).getTimezoneOffset();
  const sign = offset < 0 ? '-' : '+';
  const hours = Math.floor(Math.abs(offset) / 60);
  const minutes = Math.abs(offset) % 60;
  return `${year}-${month}-${day}T${hour}:${minute}:${second}${sign}${pad(hours)}:${pad(minutes)}`;
}
