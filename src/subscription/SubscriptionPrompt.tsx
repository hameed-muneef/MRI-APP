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
import './subscription.css';

// أسعار العرض الاحتياطية؛ المرجع الحقيقي هو Google Play Console ويظهر سعر Play بعملة المستخدم تلقائيًا.
const FALLBACK: Record<BasePlanId, string> = {
  monthly: '100 ج.م / شهر',
  yearly: '500 ج.م / سنة',
  lifetime: '1,250 ج.م مرة واحدة',
};

const REASON_COPY: Record<SubscriptionReason, { title: string; subtitle: string }> = {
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
  backup: {
    title: 'النسخ الاحتياطي ونقل بياناتك',
    subtitle: 'بياناتك محفوظة محليًا دائمًا. اشترك لتصدير واستيراد نسخة احتياطية كاملة في أي وقت.',
  },
};

const PLUS_BENEFITS: readonly string[] = [
  'التخطيط الأسبوعي والشهري والأجندة المستقبلية',
  'أهداف وخطط غير محدودة ومتابعة التقدم',
  'تسميع الحفظ الصوتي وتنزيل التلاوات بدون إنترنت',
  'دليل المساجد القريبة بالكامل وتغيير المدينة والدولة',
  'مسارات التغيير ومرآة النفس في «حاسب نفسك»',
  'جميع أصوات المؤذنين والنسخ الاحتياطي المحلي (JSON)',
];

const MESSAGE: Partial<Record<PurchaseOutcome, string>> = {
  purchased: 'تم تفعيل «الربانيون بلس» بنجاح على حسابك في Google Play.',
  pending: 'عملية الدفع قيد التأكيد من Google Play. ستتفعّل المزايا تلقائيًا فور اكتمالها.',
  canceled: 'تم إلغاء عملية الشراء.',
  unavailable: 'الاشتراك متاح عبر تطبيق Android المرتبط بمتجر Google Play.',
  error: 'تعذر إتمام العملية حاليًا. تحقق من الاتصال وحاول مجددًا.',
};

export default function SubscriptionPrompt({
  reason = 'general',
  onClose,
}: {
  reason?: SubscriptionReason;
  onClose?: () => void;
}) {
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

  const price = (id: BasePlanId) => plans.find((p) => p.basePlanId === id)?.price ?? FALLBACK[id];
  const hasTrial = plans.some((p) => p.basePlanId === 'yearly' && p.hasTrial) || plans.some((p) => p.hasTrial);
  const copy = REASON_COPY[reason] ?? REASON_COPY.general;

  const buy = async (id: BasePlanId) => {
    setBusy(true);
    setMsg('');
    const outcome = await startPurchase(id);
    setMsg(MESSAGE[outcome] ?? '');
    setBusy(false);
  };

  const restore = async () => {
    setBusy(true);
    setMsg('');
    const ent = await refreshEntitlement();
    setMsg(
      ent === null
        ? (MESSAGE.error ?? '')
        : ent.tier === 'premium'
          ? 'تمت استعادة اشتراكك من حساب Google Play بنجاح.'
          : 'لا يوجد اشتراك فعّال مرتبط بحساب Google Play الحالي.',
    );
    setBusy(false);
  };

  return (
    <section className="panel sub-prompt" role="region" aria-label="باقة الربانيون بلس">
      <header className="sub-head">
        <div className="sub-head-main">
          <span className="sub-badge">
            <Crown size={15} aria-hidden="true" />
            الربانيون بلس
          </span>
          <h2>{copy.title}</h2>
          <p className="sub-subtitle">{copy.subtitle}</p>
        </div>
        {onClose && (
          <button
            type="button"
            className="icon-btn sub-close"
            aria-label="إغلاق عرض الاشتراك"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </header>

      <ul className="sub-benefits" aria-label="مزايا الربانيون بلس">
        {PLUS_BENEFITS.map((item) => (
          <li key={item}>
            <Check size={16} aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <div className="sub-plan-grid" role="radiogroup" aria-label="اختر الباقة المناسبة">
        <button
          type="button"
          role="radio"
          aria-checked={selectedPlan === 'yearly'}
          className={`sub-plan-card is-recommended${selectedPlan === 'yearly' ? ' is-selected' : ''}`}
          disabled={busy}
          onClick={() => setSelectedPlan('yearly')}
        >
          <span className="sub-plan-tag">
            <Sparkles size={13} aria-hidden="true" /> الأكثر توفيرًا (وفّر 50٪)
          </span>
          <strong className="sub-plan-name">سنوي</strong>
          <span className="sub-plan-price">{price('yearly')}</span>
          <span className="sub-plan-note">{hasTrial ? 'يشمل تجربة مجانية 7 أيام' : 'يتجدد سنويًا · إلغاء في أي وقت'}</span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={selectedPlan === 'monthly'}
          className={`sub-plan-card${selectedPlan === 'monthly' ? ' is-selected' : ''}`}
          disabled={busy}
          onClick={() => setSelectedPlan('monthly')}
        >
          <strong className="sub-plan-name">شهري</strong>
          <span className="sub-plan-price">{price('monthly')}</span>
          <span className="sub-plan-note">دفع شهري مرن · إلغاء في أي وقت</span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={selectedPlan === 'lifetime'}
          className={`sub-plan-card${selectedPlan === 'lifetime' ? ' is-selected' : ''}`}
          disabled={busy}
          onClick={() => setSelectedPlan('lifetime')}
        >
          <strong className="sub-plan-name">مدى الحياة</strong>
          <span className="sub-plan-price">{price('lifetime')}</span>
          <span className="sub-plan-note">دفعة واحدة بدون تجديد تلقائي</span>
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
            ? 'جارٍ الاتصال بـ Google Play…'
            : selectedPlan === 'lifetime'
              ? `شراء مدى الحياة · ${price('lifetime')}`
              : selectedPlan === 'yearly' && hasTrial
                ? `ابدأ التجربة المجانية 7 أيام · ثم ${price('yearly')}`
                : `اشترك الآن عبر Google Play · ${price(selectedPlan)}`}
        </button>

        <div className="sub-actions">
          <button type="button" className="soft-btn" disabled={busy} onClick={() => void restore()}>
            <RefreshCw size={15} aria-hidden="true" /> استعادة الاشتراك
          </button>
          {onClose && (
            <button type="button" className="soft-btn" onClick={onClose}>
              لاحقًا
            </button>
          )}
        </div>
      </div>

      <p className="sub-trust-note">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>
          يُدار الاشتراك بالكامل عبر حسابك في Google Play بدون إنشاء حساب إضافي، ويمكنك إلغاؤه في أي وقت من إعدادات متجر Google Play. تعمل الصلاحية أوفلاين حتى 14 يومًا.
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
