// شاشة رفض صلاحية الإدارة (PR-21): تُعرض حين يفتح حسابٌ غير مشرف مسار /admin.
import type {User} from '@supabase/supabase-js';
import type {AdminAccess} from '../../admin-access';

export function AdminAccessDenied({adminAccess, user, onRetry, onSignOut}: {
  adminAccess: AdminAccess;
  user: User | null;
  onRetry: () => void;
  onSignOut: () => void;
}) {
  return (<main className="auth-loading" dir="rtl"><section className="admin-access-card" aria-labelledby="admin-access-title"><h1 id="admin-access-title">{adminAccess==='error'?'تعذّر التحقق من صلاحية الإدارة':'هذا الحساب لا يملك صلاحية الإدارة'}</h1><p>الحساب الحالي: <bdi>{user?.email}</bdi></p>{adminAccess==='error'?<p role="alert">لم نتمكن من الحصول على نتيجة من خدمة الصلاحيات. تحقق من الاتصال ثم أعد المحاولة؛ لا يعني هذا أن حسابك غير معتمد.</p>:<p>تسجيل الدخول وحده لا يمنح صلاحية الإدارة. يجب اعتماد هذا البريد في قائمة المشرفين وربطه بحساب الإدارة في قاعدة البيانات. تأكيد البريد وحده لا يكفي.</p>}<div className="admin-access-actions"><button className="primary" onClick={onRetry}>إعادة التحقق</button><a className="soft-btn" href="/">العودة إلى المنصة</a><button className="soft-btn" onClick={onSignOut}>تسجيل الخروج</button></div></section></main>);
}
