import { useEffect, useState } from 'react';
import { Check, Crown, RefreshCw, ShieldCheck, Sparkles, X } from 'lucide-react';
import {
  loadPlans,
  refreshEntitlement,
  startPurchase,
  type BasePlanId,
  type BillingPlan,
  type PurchaseOutcome,
} from './billing';
import type { SubscriptionReason } from './gates';
import { useLocale } from '../i18n/locale';
import './subscription.css';

// أسعار العرض الاحتياطية؛ المرجع الحقيقي هو Google Play Console ويظهر سعر Play بعملة المستخدم تلقائيًا.
const FALLBACK_AR: Record<BasePlanId, string> = {
  monthly: '100 ج.م / شهر',
  yearly: '500 ج.م / سنة',
  lifetime: '1,250 ج.م مرة واحدة',
};
const FALLBACK_EN: Record<BasePlanId, string> = {
  monthly: 'EGP 100 / month',
  yearly: 'EGP 500 / year',
  lifetime: 'EGP 1,250 one-time',
};

const REASON_COPY_AR: Record<SubscriptionReason, { title: string; subtitle: string }> = {
  general: {
    title: 'باقة الربانيون بلس',
    subtitle: 'ادعم استمرار التطبيق وافتح أدوات التخطيط طويل المدى والحفظ والصوتيات بلا اتصال.',
  },
  goals: {
    title: 'أهداف وخطط بلا حدود',
    subtitle: 'الهدفان الأولان مجانيان دائمًا. اشترك في الربانيون بلس لإضافة أهداف غير محدودة ومتابعة خططك.',
  },
  mosques: {
    title: 'دليل المساجد القريبة بالكامل',
    subtitle: 'أقرب مسجد مجاني دائمًا. اشترك لعرض القائمة الكاملة والبحث وتغيير المدينة أو الدولة.',
  },
  planners: {
    title: 'التخطيط الأسبوعي والشهري والأجندة',
    subtitle: 'التخطيط اليومي ومهام اليوم مجانية دائمًا. اشترك لترتيب أسبوعك وشهرك وجدولة مهامك المستقبلية.',
  },
  hifz_audio: {
    title: 'تسميع الحفظ الصوتي المحلي',
    subtitle: 'تمارين الحفظ والاسترجاع مجانية دائمًا. اشترك لتسجيل تلاوتك محليًا ومراجعتها في مصحف الحفظ.',
  },
  offline_audio: {
    title: 'تنزيل التلاوات والمكتبة بدون إنترنت',
    subtitle: 'القراءة والاستماع المباشر مجانيان. اشترك لتنزيل السور كاملة والتفاسير للاستخدام أوفلاين.',
  },
  muhasabah: {
    title: 'مسارات التغيير ومرآة النفس',
    subtitle: 'وقفة اليوم ومحاسبة النفس اليومية مجانية دائمًا. اشترك لفتح مسارات التزكية ومرآة الأسابيع.',
  },
  adhan_voices: {
    title: 'كل أصوات المؤذنين والنغمات المخصصة',
    subtitle: 'الأذان الأساسي مجاني دائمًا. اشترك لفتح جميع أصوات المؤذنين واستيراد نغماتك الخاصة.',
  },
  digest: {
    title: 'ملخص الإنجاز الشهري وحصاد رمضان',
    subtitle: 'تقرير هادئ يجمع قراءتك وأورادك ومساراتك شهريًا وفي رمضان مع بطاقة إنجاز أنيقة قابلة للحفظ.',
  },
};

const REASON_COPY_EN: Record<SubscriptionReason, { title: string; subtitle: string }> = {
  general: {
    title: 'الربانيون بلس',
    subtitle: 'Support ongoing development and unlock long-term planners, Hifz audio tools, and offline recitations.',
  },
  goals: {
    title: 'Unlimited Goals & Plans',
    subtitle: 'Your first two goals are free forever. Upgrade to Plus for unlimited goals and long-term progress tracking.',
  },
  mosques: {
    title: 'Full Nearby Mosques Directory',
    subtitle: 'The nearest mosque is always free. Upgrade to browse all nearby mosques, search, and switch cities.',
  },
  planners: {
    title: 'Weekly, Monthly & Future Planners',
    subtitle: 'Daily planning and today’s tasks are always free. Upgrade to organize your weeks, months, and future agenda.',
  },
  hifz_audio: {
    title: 'Local Hifz Voice Practice',
    subtitle: 'Memorization and recall drills are always free. Upgrade to record and review your recitation locally.',
  },
  offline_audio: {
    title: 'Offline Quran & Tafsir Downloads',
    subtitle: 'Reading and online streaming are always free. Upgrade to download complete Surahs and Tafsir for offline use.',
  },
  muhasabah: {
    title: 'Growth Paths & Weekly Mirror',
    subtitle: 'Daily self-reflection is always free. Upgrade to unlock spiritual growth paths and weekly insights.',
  },
  adhan_voices: {
    title: 'All Muezzin Voices & Custom Tones',
    subtitle: 'Default Adhan is always free. Upgrade to unlock every Muezzin voice and import custom alert tones.',
  },
  digest: {
    title: 'Monthly Digest & Ramadan Harvest',
    subtitle: 'A calm monthly and Ramadan report covering your Quran, wirds, and growth tracks with a shareable summary card.',
  },
};

const PLUS_BENEFITS_AR: readonly string[] = [
  'ملخص الإنجاز الشهري وحصاد رمضان وبطاقة الإنجاز',
  'التخطيط الأسبوعي والشهري والأجندة المستقبلية',
  'أهداف وخطط غير محدودة ومتابعة التقدم',
  'تسميع الحفظ الصوتي وتنزيل التلاوات بدون إنترنت',
  'دليل المساجد القريبة بالكامل وتغيير المدينة والدولة',
  'مسارات التغيير ومرآة النفس في «حاسب نفسك»',
  'جميع أصوات المؤذنين واستيراد النغمات الخاصة',
];

const PLUS_BENEFITS_EN: readonly string[] = [
  'Monthly Digest, Ramadan Harvest & shareable card',
  'Weekly & Monthly Planners and future agenda scheduling',
  'Unlimited goals and detailed progress tracking',
  'Local Hifz voice practice & offline Quran audio downloads',
  'Full Nearby Mosques directory with city & country search',
  'Growth paths & weekly reflection mirror in Muhasabah',
  'All Muezzin voices and custom alert tones',
];

const MESSAGE_AR: Partial<Record<PurchaseOutcome, string>> = {
  purchased: 'تم تفعيل «الربانيون بلس» بنجاح على حسابك في Google Play.',
  pending: 'عملية الدفع قيد التأكيد من Google Play. ستتفعّل المزايا تلقائيًا فور اكتمالها.',
  canceled: 'تم إلغاء عملية الشراء.',
  unavailable: 'الاشتراك متاح عبر تطبيق Android المرتبط بمتجر Google Play.',
  error: 'تعذر إتمام العملية حاليًا. تحقق من الاتصال وحاول مجددًا.',
};

const MESSAGE_EN: Partial<Record<PurchaseOutcome, string>> = {
  purchased: 'الربانيون بلس is now active on your Google Play account.',
  pending: 'Your Google Play payment is pending confirmation. Plus features will unlock automatically once complete.',
  canceled: 'Purchase canceled.',
  unavailable: 'Subscriptions are available through the Android app on Google Play.',
  error: 'Unable to complete the purchase right now. Please check your connection and try again.',
};

export default function SubscriptionPrompt({
  reason = 'general',
  onClose,
}: {
  reason?: SubscriptionReason;
  onClose?: () => void;
}) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<BasePlanId>('yearly');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let live = true;
    void loadPlans().then((loaded) => {
      if (live) setPlans(loaded);
    });
    return () => {
      live = false;
    };
  }, []);

  const fallbackPrices = isEn ? FALLBACK_EN : FALLBACK_AR;
  const price = (id: BasePlanId) => plans.find((p) => p.basePlanId === id)?.price ?? fallbackPrices[id];
  const hasTrial = plans.some((p) => p.basePlanId === 'yearly' && p.hasTrial) || plans.some((p) => p.hasTrial);
  const copyMap = isEn ? REASON_COPY_EN : REASON_COPY_AR;
  const copy = copyMap[reason] ?? copyMap.general;
  const benefits = isEn ? PLUS_BENEFITS_EN : PLUS_BENEFITS_AR;
  const messages = isEn ? MESSAGE_EN : MESSAGE_AR;

  const buy = async (id: BasePlanId) => {
    setBusy(true);
    setMsg('');
    const outcome = await startPurchase(id);
    setMsg(messages[outcome] ?? '');
    setBusy(false);
  };

  const restore = async () => {
    setBusy(true);
    setMsg('');
    const ent = await refreshEntitlement();
    setMsg(
      ent === null
        ? (messages.error ?? '')
        : ent.tier === 'premium'
          ? (isEn ? 'Your Google Play subscription has been restored.' : 'تمت استعادة اشتراكك من حساب Google Play بنجاح.')
          : (isEn ? 'No active subscription was found for this Google Play account.' : 'لا يوجد اشتراك فعّال مرتبط بحساب Google Play الحالي.'),
    );
    setBusy(false);
  };

  return (
    <section className="panel sub-prompt" role="region" aria-label={isEn ? 'الربانيون بلس' : 'باقة الربانيون بلس'}>
      <header className="sub-head">
        <div className="sub-head-main">
          <span className="sub-badge">
            <Crown size={15} aria-hidden="true" />
            {isEn ? 'الربانيون بلس' : 'الربانيون بلس'}
          </span>
          <h2>{copy.title}</h2>
          <p className="sub-subtitle">{copy.subtitle}</p>
        </div>
        {onClose && (
          <button
            type="button"
            className="icon-btn sub-close"
            aria-label={isEn ? 'Close subscription prompt' : 'إغلاق عرض الاشتراك'}
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </header>

      <ul className="sub-benefits" aria-label={isEn ? 'الربانيون بلس benefits' : 'مزايا الربانيون بلس'}>
        {benefits.map((item) => (
          <li key={item}>
            <Check size={16} aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <div className="sub-plan-grid" role="radiogroup" aria-label={isEn ? 'Choose a plan' : 'اختر الباقة المناسبة'}>
        <button
          type="button"
          role="radio"
          aria-checked={selectedPlan === 'yearly'}
          className={`sub-plan-card is-recommended${selectedPlan === 'yearly' ? ' is-selected' : ''}`}
          disabled={busy}
          onClick={() => setSelectedPlan('yearly')}
        >
          <span className="sub-plan-tag">
            <Sparkles size={13} aria-hidden="true" /> {isEn ? 'Best Value (Save 50%)' : 'الأكثر توفيرًا (وفّر 50٪)'}
          </span>
          <strong className="sub-plan-name">{isEn ? 'Yearly' : 'سنوي'}</strong>
          <span className="sub-plan-price">{price('yearly')}</span>
          <span className="sub-plan-note">
            {hasTrial
              ? (isEn ? 'Includes 7-day free trial' : 'يشمل تجربة مجانية 7 أيام')
              : (isEn ? 'Renews yearly · Cancel anytime' : 'يتجدد سنويًا · إلغاء في أي وقت')}
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={selectedPlan === 'monthly'}
          className={`sub-plan-card${selectedPlan === 'monthly' ? ' is-selected' : ''}`}
          disabled={busy}
          onClick={() => setSelectedPlan('monthly')}
        >
          <strong className="sub-plan-name">{isEn ? 'Monthly' : 'شهري'}</strong>
          <span className="sub-plan-price">{price('monthly')}</span>
          <span className="sub-plan-note">{isEn ? 'Flexible monthly billing · Cancel anytime' : 'دفع شهري مرن · إلغاء في أي وقت'}</span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={selectedPlan === 'lifetime'}
          className={`sub-plan-card${selectedPlan === 'lifetime' ? ' is-selected' : ''}`}
          disabled={busy}
          onClick={() => setSelectedPlan('lifetime')}
        >
          <strong className="sub-plan-name">{isEn ? 'Lifetime' : 'مدى الحياة'}</strong>
          <span className="sub-plan-price">{price('lifetime')}</span>
          <span className="sub-plan-note">{isEn ? 'One-time payment · No recurring fees' : 'دفعة واحدة بدون تجديد تلقائي'}</span>
        </button>
      </div>

      <div className="sub-cta-stack">
        <button
          type="button"
          className="primary sub-buy-btn"
          disabled={busy}
          onClick={() => void buy(selectedPlan)}
        >
          <Crown size={17} aria-hidden="true" />
          {busy
            ? (isEn ? 'Connecting to Google Play…' : 'جارٍ الاتصال بـ Google Play…')
            : selectedPlan === 'lifetime'
              ? (isEn ? `Buy Lifetime · ${price('lifetime')}` : `شراء مدى الحياة · ${price('lifetime')}`)
              : selectedPlan === 'yearly' && hasTrial
                ? (isEn ? `Start 7-Day Free Trial · then ${price('yearly')}` : `ابدأ التجربة المجانية 7 أيام · ثم ${price('yearly')}`)
                : (isEn ? `Subscribe via Google Play · ${price(selectedPlan)}` : `اشترك الآن عبر Google Play · ${price(selectedPlan)}`)}
        </button>

        <div className="sub-actions">
          <button type="button" className="soft-btn" disabled={busy} onClick={() => void restore()}>
            <RefreshCw size={15} aria-hidden="true" /> {isEn ? 'Restore Purchases' : 'استعادة الاشتراك'}
          </button>
          {onClose && (
            <button type="button" className="soft-btn" onClick={onClose}>
              {isEn ? 'Not now' : 'لاحقًا'}
            </button>
          )}
        </div>
      </div>

      <p className="sub-trust-note">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>
          {isEn
            ? 'Managed securely through your Google Play account with no extra login required. Cancel anytime in Google Play settings. Works offline for up to 14 days.'
            : 'يُدار الاشتراك بالكامل عبر حسابك في Google Play بدون إنشاء حساب إضافي، ويمكنك إلغاؤه في أي وقت من إعدادات متجر Google Play. تعمل الصلاحية أوفلاين حتى 14 يومًا.'}
        </span>
      </p>

      {msg && (
        <p role="status" className="sub-status">
          {msg}
        </p>
      )}
    </section>
  );
}
