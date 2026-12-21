// لوحة «الميزة مدفوعة» (PR-21): تُعرض حين يرفض الخادم استحقاق الميزة.
import type {User} from '@supabase/supabase-js';
import type {View} from '../../app-state';
import type {FeatureAccess} from './feature-access-types';
import {useLocale} from '../../i18n/locale';

export function FeatureDeniedPanel({featureAccess, requiredFeature, navigate, setPaymentFeature, user}: {
  featureAccess: FeatureAccess;
  requiredFeature: string | undefined;
  navigate: (v: View) => void;
  setPaymentFeature: (feature: string | null) => void;
  user: User | null;
}) {
  const isEn = useLocale() === 'en';
  const numLocale = isEn ? 'en-US' : 'ar-EG-u-nu-latn';
  return (
    <section className="panel feature-access-required" dir={isEn ? 'ltr' : 'rtl'}>
      <h1>{featureAccess.title || (isEn ? 'Premium Feature' : 'هذه الميزة مدفوعة')}</h1>
      {featureAccess.enabled === false ? (
        <p>{isEn ? 'This feature is currently unavailable. Please contact support for details.' : 'هذه الميزة معطلة حاليًا من الإدارة. لا يمكن الاشتراك فيها حتى تُفعّل. تواصل مع إدارة المنصة.'}</p>
      ) : (
        <>
          <p>
            {isEn ? 'This feature is not included in your current plan.' : 'هذه الميزة غير مشمولة باستحقاق حسابك.'}{' '}
            {featureAccess.price_amount && featureAccess.currency_code
              ? (isEn
                  ? `Price: ${new Intl.NumberFormat(numLocale, {style: 'currency', currency: featureAccess.currency_code, maximumFractionDigits: 3}).format(featureAccess.price_amount)} ${featureAccess.billing_interval === 'monthly' ? '/ month' : featureAccess.billing_interval === 'yearly' ? '/ year' : ''}.`
                  : `السعر: ${new Intl.NumberFormat(numLocale, {style: 'currency', currency: featureAccess.currency_code, maximumFractionDigits: 3}).format(featureAccess.price_amount)} ${featureAccess.billing_interval === 'monthly' ? 'شهريًا' : featureAccess.billing_interval === 'yearly' ? 'سنويًا' : ''}.`)
              : ''}
          </p>
          <p>{isEn ? 'Upgrade your subscription to unlock access once payment is confirmed.' : 'للوصول، اشترك عبر الدفع (الدفع (sandbox) حتى اعتماد المزود). تفعيل الوصول يتم بعد تحقق المزود (webhook)، وليس بمجرد إعادة التوجيه.'}</p>
        </>
      )}
      <div className="feature-access-actions">
        <button className="soft-btn" onClick={() => navigate('home')}>{isEn ? 'Back to Home' : 'العودة إلى الرئيسية'}</button>
        {featureAccess.enabled !== false && requiredFeature && (
          <button className="primary" onClick={() => { setPaymentFeature(requiredFeature); navigate('payment'); }}>{isEn ? 'Subscribe Now' : 'اشترك الآن'}</button>
        )}
        {user && <button className="soft-btn" onClick={() => navigate('paymentHistory')}>{isEn ? 'Billing History' : 'سجل الدفع'}</button>}
      </div>
    </section>
  );
}
