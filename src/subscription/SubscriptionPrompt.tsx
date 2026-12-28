import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Crown, Loader2, RefreshCw, ShieldCheck, Sparkles, X } from 'lucide-react';
import {
  isSubscriptionEnforced,
  loadPlans,
  refreshEntitlement,
  startPurchase,
  type BasePlanId,
  type BillingFailure,
  type BillingPlan,
  type PurchaseOutcome,
} from './billing';
import {
  computeSavingsPercent,
  formatPlanName,
  formatPlanPrice,
  formatRenewalNote,
  formatTrialPhrase,
  sortPlansForDisplay,
} from './plan-format';
import { isAndroidNative } from './secure-entitlement';
import type { SubscriptionReason } from './gates';
import { useLocale } from '../i18n/locale';
import { toLatinDigits } from '../lib/ui-numbers';
import './subscription.css';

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
    title: 'Al-Rabbaniyyun Plus',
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
  purchased: 'Al-Rabbaniyyun Plus is now active on your Google Play account.',
  pending: 'Your Google Play payment is pending confirmation. Plus features will unlock automatically once complete.',
  canceled: 'Purchase canceled.',
  unavailable: 'Subscriptions are available through the Android app on Google Play.',
  error: 'Unable to complete the purchase right now. Please check your connection and try again.',
};

// رسائل الفشل منفصلة عن الشراء نفسه: «لا توجد باقة» ليست «تحقق من الاتصال»، و«لم يُخصم شيء» صريحة.
const FAILURE_AR: Record<BillingFailure, string> = {
  no_products: 'الاشتراك غير متاح لحسابك في Google Play حاليًا، ولم يُخصم منك أي مبلغ.',
  unavailable: 'متجر Google Play غير متاح على هذا الجهاز الآن. لم يُخصم منك أي مبلغ.',
  error: 'تعذّر الوصول إلى Google Play. لم يُخصم منك أي مبلغ، ويمكنك المحاولة لاحقًا.',
};

const FAILURE_EN: Record<BillingFailure, string> = {
  no_products: 'This subscription is not available for your Google Play account yet. You have not been charged.',
  unavailable: 'Google Play is not available on this device right now. You have not been charged.',
  error: 'Could not reach Google Play. You have not been charged, and you can try again later.',
};

const CONFIRMING_AR = 'سُجّل الشراء، وجارٍ تأكيده من Google Play. تُفتح المزايا تلقائيًا عند التأكيد.';
const CONFIRMING_EN = 'Your purchase was recorded and is being confirmed by Google Play. Features unlock automatically once it is confirmed.';

const RESTORE_AR = {
  restored: 'تمت استعادة اشتراكك من حساب Google Play بنجاح.',
  none: 'لا يوجد اشتراك فعّال مرتبط بحساب Google Play الحالي. لم يتغيّر شيء.',
};
const RESTORE_EN = {
  restored: 'Your Google Play subscription has been restored.',
  none: 'No active subscription was found for this Google Play account. Nothing changed.',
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
  const nativeAndroid = isAndroidNative();
  const enforced = isSubscriptionEnforced();
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [plansFailure, setPlansFailure] = useState<BillingFailure | null>(null);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [selectedPlanId, setSelectedPlanId] = useState<BasePlanId | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const fetchPlans = useCallback(async () => {
    setLoadingPlans(true);
    const result = await loadPlans();
    const loaded = result.status === 'ok' ? result.plans : [];
    const valid = loaded.filter((p) => Boolean(p.basePlanId && p.price?.trim()));
    const sorted = sortPlansForDisplay(valid);
    setPlans(sorted);
    setPlansFailure(result.status === 'ok' ? (sorted.length ? null : 'no_products') : result.status);
    setSelectedPlanId((current) => {
      if (current && sorted.some((p) => p.basePlanId === current)) return current;
      return sorted[0]?.basePlanId ?? null;
    });
    setLoadingPlans(false);
  }, []);

  useEffect(() => {
    if (!enforced) return;
    let live = true;
    setLoadingPlans(true);
    void loadPlans().then((result) => {
      if (!live) return;
      const loaded = result.status === 'ok' ? result.plans : [];
      const valid = loaded.filter((p) => Boolean(p.basePlanId && p.price?.trim()));
      const sorted = sortPlansForDisplay(valid);
      setPlans(sorted);
      setPlansFailure(result.status === 'ok' ? (sorted.length ? null : 'no_products') : result.status);
      setSelectedPlanId((current) => {
        if (current && sorted.some((p) => p.basePlanId === current)) return current;
        return sorted[0]?.basePlanId ?? null;
      });
      setLoadingPlans(false);
    });
    return () => {
      live = false;
    };
  }, [enforced]);

  const selectedPlan = useMemo(
    () => plans.find((p) => p.basePlanId === selectedPlanId) ?? plans[0] ?? null,
    [plans, selectedPlanId],
  );

  // لا بيع ولا استعادة حين لا يكون الاشتراك مفعّلًا في هذا البناء (مرحلة التجربة أو الويب).
  // الحارس الثاني في startPurchase يمنع أي نداء إلى Play، وهذا يمنع ظهور الواجهة أصلًا.
  if (!enforced) return null;

  const copyMap = isEn ? REASON_COPY_EN : REASON_COPY_AR;
  const copy = copyMap[reason] ?? copyMap.general;
  const benefits = isEn ? PLUS_BENEFITS_EN : PLUS_BENEFITS_AR;
  const messages = isEn ? MESSAGE_EN : MESSAGE_AR;

  const buy = async (id: BasePlanId) => {
    setBusy(true);
    setMsg('');
    const outcome = await startPurchase(id);
    if (outcome === 'purchased') {
      // الدفع وحده ليس دليلًا: نعرض «مفعّل» فقط بعد أن يؤكد التحقق أن الصلاحية سارية فعلًا.
      const confirmed = await refreshEntitlement();
      const premium = confirmed.status === 'ok' && confirmed.entitlement.tier === 'premium';
      setMsg(premium ? (messages.purchased ?? '') : (isEn ? CONFIRMING_EN : CONFIRMING_AR));
    } else {
      setMsg(messages[outcome] ?? '');
    }
    setBusy(false);
  };

  const restore = async () => {
    setBusy(true);
    setMsg('');
    const result = await refreshEntitlement();
    if (result.status === 'ok') {
      setMsg(result.entitlement.tier === 'premium'
        ? (isEn ? RESTORE_EN.restored : RESTORE_AR.restored)
        : (isEn ? RESTORE_EN.none : RESTORE_AR.none));
    } else {
      setMsg(isEn ? FAILURE_EN[result.status] : FAILURE_AR[result.status]);
    }
    setBusy(false);
  };

  const selectedPriceLabel = selectedPlan ? formatPlanPrice(selectedPlan, isEn) : '';
  const selectedTrialLabel = selectedPlan?.hasTrial ? formatTrialPhrase(selectedPlan.trialPeriod, isEn) : '';

  return (
    <section className="panel sub-prompt" role="region" aria-label={isEn ? 'Al-Rabbaniyyun Plus' : 'باقة الربانيون بلس'}>
      <header className="sub-head">
        <div className="sub-head-main">
          <span className="sub-badge">
            <Crown size={15} aria-hidden="true" />
            {isEn ? 'Al-Rabbaniyyun Plus' : 'الربانيون بلس'}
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

      <ul className="sub-benefits" aria-label={isEn ? 'Al-Rabbaniyyun Plus benefits' : 'مزايا الربانيون بلس'}>
        {benefits.map((item) => (
          <li key={item}>
            <Check size={16} aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      {loadingPlans ? (
        <div className="sub-plans-state" role="status" aria-live="polite">
          <Loader2 size={18} className="spin" aria-hidden="true" />
          <span>{isEn ? 'Loading current prices from Google Play…' : 'جارٍ تحميل الأسعار الحالية من Google Play…'}</span>
        </div>
      ) : plans.length > 0 ? (
        <div className="sub-plan-grid" role="radiogroup" aria-label={isEn ? 'Choose a plan' : 'اختر الباقة المناسبة'}>
          {plans.map((plan, index) => {
            const isSelected = selectedPlan?.basePlanId === plan.basePlanId;
            const savingsPct = computeSavingsPercent(plan, plans);
            const isRecommended = savingsPct !== null || (index === 0 && plans.length > 1);
            const priceLabel = formatPlanPrice(plan, isEn);
            const noteLabel = plan.hasTrial
              ? (isEn ? `Includes ${formatTrialPhrase(plan.trialPeriod, true)}` : `يشمل ${formatTrialPhrase(plan.trialPeriod, false)}`)
              : formatRenewalNote(plan, isEn);

            return (
              <button
                key={plan.basePlanId}
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={`sub-plan-card${isRecommended ? ' is-recommended' : ''}${isSelected ? ' is-selected' : ''}`}
                disabled={busy}
                onClick={() => setSelectedPlanId(plan.basePlanId)}
              >
                {savingsPct !== null ? (
                  <span className="sub-plan-tag">
                    <Sparkles size={13} aria-hidden="true" />{' '}
                    {isEn ? `Best Value (Save ${savingsPct}%)` : `الأكثر توفيرًا (وفّر ${toLatinDigits(savingsPct)}٪)`}
                  </span>
                ) : isRecommended ? (
                  <span className="sub-plan-tag">
                    <Sparkles size={13} aria-hidden="true" /> {isEn ? 'Best Value' : 'الأكثر توفيرًا'}
                  </span>
                ) : null}
                <strong className="sub-plan-name">{formatPlanName(plan, isEn)}</strong>
                <span className="sub-plan-price">{priceLabel}</span>
                <span className="sub-plan-note">{noteLabel}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="sub-plans-state is-empty" role="status">
          <span>
            {nativeAndroid
              ? (isEn ? FAILURE_EN[plansFailure ?? 'error'] : FAILURE_AR[plansFailure ?? 'error'])
              : (isEn
                  ? 'Live plans and local-currency pricing are loaded directly from Google Play inside the Android app.'
                  : 'تُعرض الباقات والأسعار تلقائيًا بعملتك المحلية من Google Play داخل تطبيق الأندرويد.')}
          </span>
          {nativeAndroid && (
            <button type="button" className="soft-btn" disabled={loadingPlans || busy} onClick={() => void fetchPlans()}>
              <RefreshCw size={14} aria-hidden="true" /> {isEn ? 'Retry' : 'إعادة المحاولة'}
            </button>
          )}
        </div>
      )}

      <div className="sub-cta-stack">
        {selectedPlan && (
          <button
            type="button"
            className="primary sub-buy-btn"
            disabled={busy || loadingPlans}
            onClick={() => void buy(selectedPlan.basePlanId)}
          >
            <Crown size={17} aria-hidden="true" />
            {busy
              ? (isEn ? 'Connecting to Google Play…' : 'جارٍ الاتصال بـ Google Play…')
              : selectedPlan.hasTrial
                ? (isEn ? `Start ${selectedTrialLabel} · then ${selectedPriceLabel}` : `ابدأ ${selectedTrialLabel} · ثم ${selectedPriceLabel}`)
                : (isEn ? `Subscribe via Google Play · ${selectedPriceLabel}` : `اشترك الآن عبر Google Play · ${selectedPriceLabel}`)}
          </button>
        )}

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
            ? 'Prices and offers are fetched live from Google Play in your local currency with no extra login required. Cancel anytime in Google Play settings. Works offline for up to 14 days.'
            : 'تُجلب الأسعار والعروض مباشرةً من Google Play بعملتك المحلية بدون إنشاء حساب إضافي، ويمكنك الإلغاء في أي وقت من إعدادات متجر Google Play. تعمل الصلاحية أوفلاين حتى 14 يومًا.'}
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
