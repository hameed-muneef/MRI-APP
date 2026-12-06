// شاشة رفض صلاحية الإدارة (PR-21): تُعرض حين يفتح حسابٌ غير مشرف مسار /admin.
import type {User} from '@supabase/supabase-js';
import type {AdminAccess} from '../../admin-access';
import {useLocale} from '../../i18n/locale';

export function AdminAccessDenied({adminAccess, user, onRetry, onSignOut}: {
  adminAccess: AdminAccess;
  user: User | null;
  onRetry: () => void;
  onSignOut: () => void;
}) {
  const isEn = useLocale() === 'en';
  return (
    <main className="auth-loading" dir={isEn ? 'ltr' : 'rtl'}>
      <section className="admin-access-card" aria-labelledby="admin-access-title">
        <h1 id="admin-access-title">
          {adminAccess === 'error'
            ? (isEn ? 'Unable to verify admin access' : 'تعذّر التحقق من صلاحية الإدارة')
            : (isEn ? 'This account does not have admin access' : 'هذا الحساب لا يملك صلاحية الإدارة')}
        </h1>
        <p>{isEn ? 'Signed in as: ' : 'الحساب الحالي: '}<bdi>{user?.email}</bdi></p>
        {adminAccess === 'error' ? (
          <p role="alert">{isEn ? 'Could not reach the permissions service. Check your connection and try again.' : 'لم نتمكن من الحصول على نتيجة من خدمة الصلاحيات. تحقق من الاتصال ثم أعد المحاولة؛ لا يعني هذا أن حسابك غير معتمد.'}</p>
        ) : (
          <p>{isEn ? 'Signing in alone does not grant admin access. Your email must be approved in the administrators list.' : 'تسجيل الدخول وحده لا يمنح صلاحية الإدارة. يجب اعتماد هذا البريد في قائمة المشرفين وربطه بحساب الإدارة في قاعدة البيانات. تأكيد البريد وحده لا يكفي.'}</p>
        )}
        <div className="admin-access-actions">
          <button className="primary" onClick={onRetry}>{isEn ? 'Retry Verification' : 'إعادة التحقق'}</button>
          <a className="soft-btn" href="/">{isEn ? 'Back to App' : 'العودة إلى المنصة'}</a>
          <button className="soft-btn" onClick={onSignOut}>{isEn ? 'Sign Out' : 'تسجيل الخروج'}</button>
        </div>
      </section>
    </main>
  );
}
