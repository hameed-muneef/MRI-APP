// تشخيص إشعارات المستخدم.
// الغرض: فشل الجدولة أو حفظ التذكيرات لا يبقى في console؛ يُسجَّل في مكان
// محدود يراه المستخدم في إعدادات الإشعارات، وفي النسخة الاحتياطية.
// لا يحمل تفاصيل تقنية ولا رسائل نظام: نوع الفشل + وقته فقط.

export type NotifFailureKind = 'schedule' | 'reminders-save' | 'prefs-read' | 'reminders-read' | 'sound-preview';

export interface NotifFailure {
  kind: NotifFailureKind;
  /** وقت الفشل (ISO) */
  at: string;
}

const STORAGE_KEY = 'rabbani-notif-diagnostics-v1';
/** حلقة محدودة: آخر خمسين حدثًا تكفي للتشخيص ولا تُثقل التخزين. */
const MAX_ENTRIES = 50;

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function isKind(value: unknown): value is NotifFailureKind {
  return value === 'schedule' || value === 'reminders-save' || value === 'prefs-read'
    || value === 'reminders-read' || value === 'sound-preview';
}

/** كل الأحداث المسجّلة، الأحدث أولًا. */
export function readNotifFailures(): NotifFailure[] {
  const raw = storage()?.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is NotifFailure => {
        const candidate = item as Partial<NotifFailure> | null;
        return !!candidate && isKind(candidate.kind) && typeof candidate.at === 'string';
      })
      .sort((a, b) => (a.at < b.at ? 1 : -1));
  } catch {
    return [];
  }
}

/** يسجّل فشلًا. لا يرمي أبدًا: التشخيص نفسه لا يجوز أن يعطّل المسار. */
export function noteNotifFailure(kind: NotifFailureKind): void {
  try {
    const next = [{kind, at: new Date().toISOString()}, ...readNotifFailures()].slice(0, MAX_ENTRIES);
    storage()?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch { /* التخزين قد يكون ممتلئًا أو محجوبًا؛ لا شيء نفعله هنا */ }
}

/** أحدث فشل، أو null إن لم يُسجَّل شيء. */
export function latestNotifFailure(): NotifFailure | null {
  return readNotifFailures()[0] ?? null;
}

export function clearNotifFailures(): void {
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch { /* تجاهل */ }
}

function timeLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {hour: 'numeric', minute: '2-digit'}).format(date);
  } catch {
    const h = date.getHours();
    const m = String(date.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }
}

/** جملة عربية واحدة يفهمها المستخدم، بلا مصطلحات تقنية. */
export function notifFailureText(failure: NotifFailure): string {
  const at = timeLabel(failure.at);
  const suffix = at ? ` — ${at}` : '';
  switch (failure.kind) {
    case 'schedule':
      return `آخر مرة ما قدرناش نجدول منبه${suffix}`;
    case 'reminders-save':
      return `آخر مرة ما قدرناش نحفظ تذكيراتك على الجهاز${suffix}`;
    case 'prefs-read':
      return `آخر مرة ما قدرناش نقرأ إعدادات التنبيهات${suffix}`;
    case 'reminders-read':
      return `آخر مرة ما قدرناش نقرأ التذكيرات المحفوظة${suffix}`;
    case 'sound-preview':
      return `آخر مرة ما قدرناش نشغّل معاينة الصوت${suffix}`;
    default:
      return '';
  }
}
