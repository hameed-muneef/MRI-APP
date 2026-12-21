// رصد الأخطاء محليًا: بلا خدمة خارجية وبلا نصوص مستخدم.
// ما يُسجَّل: نوع الخطأ + أول إطار في المكدس (ملف:سطر) + الوقت.
// ما لا يُسجَّل أبدًا: رسالة الخطأ، نص أي عنصر، أي بيانات من حالة المستخدم.
// الحلقة محدودة (آخر 30) والمفتاح داخل النسخة الاحتياطية عبر USER_DATA_KEYS.

export type JsErrorKind = 'boundary' | 'uncaught' | 'unhandled-rejection';

export interface JsErrorRecord {
  kind: JsErrorKind;
  /** موضع الفشل: مسار ملف وسطر فقط، بلا أي نص. */
  where: string;
  at: string;
}

const STORAGE_KEY = 'rabbani-js-errors-v1';
const MAX_ENTRIES = 30;
const WHERE_LIMIT = 80;

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * يستخرج أول إطار (ملف:سطر) من مكدس، ويحذف أي شيء آخر:
 * أصل الموقع، والاستعلامات، والهاش — فلا يبقى في السجل إلا مسار.
 */
export function frameOf(stack: string | undefined | null): string {
  if (!stack) return 'unknown';
  // نحذف الأصل (scheme + host) قبل المطابقة، وإلا التقطنا «//host/path» كأنه مسار.
  const cleaned = String(stack).replace(/https?:\/\/[^/\s)]+/g, '');
  const match = cleaned.match(/([\w./-]+\.(?:tsx?|jsx?|mjs|cjs)):(\d+)(?::\d+)?/);
  if (!match) return 'unknown';
  const path = match[1].split('?')[0].split('#')[0].replace(/^\/+/, '');
  const where = `${path}:${match[2]}`;
  return where.length > WHERE_LIMIT ? `${where.slice(0, WHERE_LIMIT - 1)}…` : where;
}

export function readJsErrors(): JsErrorRecord[] {
  const raw = storage()?.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is JsErrorRecord => {
      const candidate = item as Partial<JsErrorRecord> | null;
      return !!candidate
        && (candidate.kind === 'boundary' || candidate.kind === 'uncaught' || candidate.kind === 'unhandled-rejection')
        && typeof candidate.where === 'string'
        && typeof candidate.at === 'string';
    });
  } catch {
    return [];
  }
}

/** يسجّل خطأ. لا يرمي أبدًا: الرصد نفسه لا يجوز أن يعطّل التطبيق. */
export function noteJsError(kind: JsErrorKind, where: string): void {
  try {
    const next = [{kind, where: where || 'unknown', at: new Date().toISOString()}, ...readJsErrors()].slice(0, MAX_ENTRIES);
    storage()?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch { /* التخزين ممتلئ أو محجوب: لا شيء نفعله هنا */ }
}

export function clearJsErrors(): void {
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch { /* تجاهل */ }
}

/** جملة عربية واحدة تصلح للعرض للمستخدم إن احتاج الأمر. */
export function jsErrorSummary(): string {
  const latest = readJsErrors()[0];
  if (!latest) return '';
  return 'آخر مرة حصل خلل غير متوقع في التطبيق، وسجّلناه على جهازك';
}

/**
 * يثبّت التقاط أخطاء النافذة والوعود المرفوضة. يُستدعى مرة واحدة عند الإقلاع.
 * يعيد دالة إزالة (تُستعمل في الاختبارات).
 */
export function installGlobalErrorCapture(): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => {};
  const onError = (event: ErrorEvent) => {
    const stack = (event.error as {stack?: string} | undefined)?.stack;
    const fromStack = frameOf(stack);
    // لو المكدس بلا إطار ملف (كود مُقيَّم مثلًا) نرجع لموضع الحدث نفسه.
    const where = fromStack !== 'unknown' ? fromStack : frameOf(`${event.filename ?? ''}:${event.lineno ?? 0}`);
    noteJsError('uncaught', where);
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason as {stack?: string} | undefined;
    noteJsError('unhandled-rejection', frameOf(typeof reason?.stack === 'string' ? reason.stack : ''));
  };
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
