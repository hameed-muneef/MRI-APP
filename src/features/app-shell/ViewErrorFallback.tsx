import {useLocale} from '../../i18n/locale';
// نص احتياطي لمكوّن الحماية (PR-21): يظهر حين يفشل عرض قسم.
export function ViewErrorFallback({onRetry}: {onRetry: () => void}) {
  const isEn = useLocale() === 'en';
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  return (
    <section className="panel feature-access-required" dir={isEn ? 'ltr' : 'rtl'} role="alert">
      <h2>{offline ? (isEn ? 'This section is unavailable offline' : 'هذا القسم غير متاح دون اتصال بالإنترنت') : (isEn ? 'Unable to open this section' : 'تعذر فتح هذا القسم')}</h2>
      <p>{offline ? (isEn ? 'Check your internet connection and try again; your data is safe and all offline features remain available.' : 'تحقق من اتصالك بالإنترنت ثم أعد المحاولة؛ بيانات حسابك محفوظة وبقية الأقسام المحلية تعمل بلا اتصال.') : (isEn ? 'An unexpected error occurred while rendering this page. Your data is safe; try reopening it.' : 'حدث خلل أثناء عرض الصفحة. بيانات حسابك محفوظة؛ جرّب إعادة فتح القسم.')}</p>
      <button className="soft-btn" onClick={onRetry}>{isEn ? 'Try Again' : 'إعادة المحاولة'}</button>
    </section>
  );
}
