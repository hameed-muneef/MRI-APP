// دوال تنسيق وحساب ديناميكية لباقات الاشتراك القادمة من Google Play Console:
// تحسب نسبة التوفير ومدة التجربة المجانية وعناوين الباقات تلقائيًا من بيانات المتجر.

import type { BillingPlan } from './billing';
import { toLatinDigits } from '../lib/ui-numbers';

export type ParsedIsoPeriod = {
  count: number;
  unit: 'D' | 'W' | 'M' | 'Y';
};

/** يقرأ مدة ISO-8601 بسيطة من Google Play مثل P7D أو P1M أو P3M أو P1Y. */
export function parseIsoPeriod(iso?: string): ParsedIsoPeriod | null {
  if (!iso) return null;
  const match = /^P(\d+)([DWMY])$/i.exec(iso.trim());
  if (!match) return null;
  const count = Number(match[1]);
  const unit = match[2].toUpperCase() as ParsedIsoPeriod['unit'];
  if (!Number.isFinite(count) || count <= 0) return null;
  return { count, unit };
}

/** يحوّل مدة الباقة إلى عدد أشهر تقريبي للمقارنة العادلة بين الباقات. */
export function periodDurationMonths(plan: Pick<BillingPlan, 'billingPeriod' | 'basePlanId'>): number | null {
  const parsed = parseIsoPeriod(plan.billingPeriod);
  if (parsed) {
    if (parsed.unit === 'Y') return parsed.count * 12;
    if (parsed.unit === 'M') return parsed.count;
    if (parsed.unit === 'W') return (parsed.count * 7) / 30.4375;
    if (parsed.unit === 'D') return parsed.count / 30.4375;
  }
  const id = String(plan.basePlanId || '').toLowerCase();
  if (id.includes('year') || id.includes('annual')) return 12;
  if (id.includes('semi') || id.includes('6m')) return 6;
  if (id.includes('quarter') || id.includes('3m')) return 3;
  if (id.includes('month')) return 1;
  if (id.includes('week')) return 7 / 30.4375;
  return null;
}

/** اسم الباقة للعرض بناءً على فترة الفوترة الفعلية من Play Console. */
export function formatPlanName(plan: Pick<BillingPlan, 'billingPeriod' | 'basePlanId'>, isEn: boolean): string {
  const id = String(plan.basePlanId || '').toLowerCase();
  if (id === 'lifetime') return isEn ? 'Lifetime' : 'مدى الحياة';

  const parsed = parseIsoPeriod(plan.billingPeriod);
  if (parsed) {
    const { count, unit } = parsed;
    if (unit === 'Y') {
      if (count === 1) return isEn ? 'Yearly' : 'سنوي';
      return isEn ? `${count} Years` : `${toLatinDigits(count)} سنوات`;
    }
    if (unit === 'M') {
      if (count === 1) return isEn ? 'Monthly' : 'شهري';
      if (count === 3) return isEn ? 'Quarterly' : 'ربع سنوي';
      if (count === 6) return isEn ? '6 Months' : 'نصف سنوي';
      return isEn ? `${count} Months` : `${toLatinDigits(count)} أشهر`;
    }
    if (unit === 'W') {
      if (count === 1) return isEn ? 'Weekly' : 'أسبوعي';
      return isEn ? `${count} Weeks` : `${toLatinDigits(count)} أسابيع`;
    }
    if (unit === 'D') {
      return isEn ? `${count} Days` : `${toLatinDigits(count)} أيام`;
    }
  }

  if (id.includes('year') || id.includes('annual')) return isEn ? 'Yearly' : 'سنوي';
  if (id.includes('semi') || id.includes('6m')) return isEn ? '6 Months' : 'نصف سنوي';
  if (id.includes('quarter') || id.includes('3m')) return isEn ? 'Quarterly' : 'ربع سنوي';
  if (id.includes('week')) return isEn ? 'Weekly' : 'أسبوعي';
  return isEn ? 'Monthly' : 'شهري';
}

/** لاحقة الفترة بجانب السعر (مثل / سنة أو / شهر). */
export function formatPeriodSuffix(plan: Pick<BillingPlan, 'billingPeriod' | 'basePlanId'>, isEn: boolean): string {
  const id = String(plan.basePlanId || '').toLowerCase();
  if (id === 'lifetime') return isEn ? 'one-time' : 'مرة واحدة';

  const parsed = parseIsoPeriod(plan.billingPeriod);
  if (parsed) {
    const { count, unit } = parsed;
    if (unit === 'Y') return count === 1 ? (isEn ? '/ year' : '/ سنة') : (isEn ? `/ ${count} years` : `/ ${toLatinDigits(count)} سنوات`);
    if (unit === 'M') {
      if (count === 1) return isEn ? '/ month' : '/ شهر';
      if (count === 2) return isEn ? '/ 2 months' : '/ شهرين';
      return isEn ? `/ ${count} months` : `/ ${toLatinDigits(count)} أشهر`;
    }
    if (unit === 'W') {
      if (count === 1) return isEn ? '/ week' : '/ أسبوع';
      if (count === 2) return isEn ? '/ 2 weeks' : '/ أسبوعين';
      return isEn ? `/ ${count} weeks` : `/ ${toLatinDigits(count)} أسابيع`;
    }
    if (unit === 'D') {
      return isEn ? `/ ${count} days` : `/ ${toLatinDigits(count)} يوم`;
    }
  }

  if (id.includes('year') || id.includes('annual')) return isEn ? '/ year' : '/ سنة';
  if (id.includes('semi') || id.includes('6m')) return isEn ? '/ 6 months' : '/ 6 أشهر';
  if (id.includes('quarter') || id.includes('3m')) return isEn ? '/ 3 months' : '/ 3 أشهر';
  if (id.includes('week')) return isEn ? '/ week' : '/ أسبوع';
  return isEn ? '/ month' : '/ شهر';
}

/** ينسّق السعر النهائي المعروض من Play Console بدون تكرار لاحقة الفترة. */
export function formatPlanPrice(plan: Pick<BillingPlan, 'price' | 'billingPeriod' | 'basePlanId'>, isEn: boolean): string {
  const raw = (plan.price || '').trim();
  if (!raw) return '';
  if (raw.includes('/')) return raw;
  const suffix = formatPeriodSuffix(plan, isEn);
  return suffix ? `${raw} ${suffix}` : raw;
}

/** وصف مدة التجربة المجانية بدقة من Play Console (مثل 3 أيام، 7 أيام، 14 يومًا، أسبوع، شهر). */
export function formatTrialPhrase(trialPeriod: string | undefined, isEn: boolean): string {
  const parsed = parseIsoPeriod(trialPeriod);
  if (!parsed) {
    return isEn ? 'Free trial' : 'تجربة مجانية';
  }
  const { count, unit } = parsed;
  if (isEn) {
    if (unit === 'D') return count === 1 ? '1-day free trial' : `${count}-day free trial`;
    if (unit === 'W') return count === 1 ? '1-week free trial' : `${count}-week free trial`;
    if (unit === 'M') return count === 1 ? '1-month free trial' : `${count}-month free trial`;
    return count === 1 ? '1-year free trial' : `${count}-year free trial`;
  }
  const n = toLatinDigits(count);
  if (unit === 'D') {
    if (count === 1) return 'تجربة مجانية يوم واحد';
    if (count === 2) return 'تجربة مجانية يومين';
    if (count <= 10) return `تجربة مجانية ${n} أيام`;
    return `تجربة مجانية ${n} يومًا`;
  }
  if (unit === 'W') {
    if (count === 1) return 'تجربة مجانية أسبوع';
    if (count === 2) return 'تجربة مجانية أسبوعين';
    if (count <= 10) return `تجربة مجانية ${n} أسابيع`;
    return `تجربة مجانية ${n} أسبوعًا`;
  }
  if (unit === 'M') {
    if (count === 1) return 'تجربة مجانية شهر';
    if (count === 2) return 'تجربة مجانية شهرين';
    if (count <= 10) return `تجربة مجانية ${n} أشهر`;
    return `تجربة مجانية ${n} شهرًا`;
  }
  return count === 1 ? 'تجربة مجانية سنة' : `تجربة مجانية ${n} سنوات`;
}

/** ملاحظة التجديد للباقة عندما لا توجد تجربة مجانية. */
export function formatRenewalNote(plan: Pick<BillingPlan, 'billingPeriod' | 'basePlanId'>, isEn: boolean): string {
  const id = String(plan.basePlanId || '').toLowerCase();
  if (id === 'lifetime') {
    return isEn ? 'One-time purchase · Permanent access' : 'شراء لمرة واحدة · وصول دائم';
  }
  const months = periodDurationMonths(plan);
  if (months !== null && months >= 12) {
    return isEn ? 'Renews yearly · Cancel anytime' : 'يتجدد سنويًا · إلغاء في أي وقت';
  }
  if (months !== null && months >= 3) {
    return isEn ? 'Auto-renews · Cancel anytime' : 'يتجدد تلقائيًا · إلغاء في أي وقت';
  }
  return isEn ? 'Flexible billing · Cancel anytime' : 'دفع مرن · إلغاء في أي وقت';
}

/**
 * يحسب نسبة التوفير الحقيقية لباقة أطول مقارنةً بأقصر باقة متكررة متاحة
 * باستخدام السعر الفعلي بالميكرو القادم من Google Play Console.
 */
export function computeSavingsPercent(plan: BillingPlan, allPlans: readonly BillingPlan[]): number | null {
  const planMonths = periodDurationMonths(plan);
  const planMicros = plan.priceMicros;
  if (!planMonths || !planMicros || planMicros <= 0) return null;

  let baseline: { months: number; micros: number } | null = null;
  for (const candidate of allPlans) {
    if (candidate.basePlanId === plan.basePlanId) continue;
    if (plan.currencyCode && candidate.currencyCode && plan.currencyCode !== candidate.currencyCode) continue;
    const months = periodDurationMonths(candidate);
    const micros = candidate.priceMicros;
    if (!months || !micros || micros <= 0 || months >= planMonths) continue;
    if (!baseline || months < baseline.months) {
      baseline = { months, micros };
    }
  }
  if (!baseline) return null;

  const baseMonthlyRate = baseline.micros / baseline.months;
  const planMonthlyRate = planMicros / planMonths;
  if (baseMonthlyRate <= 0) return null;
  const pct = Math.round((1 - planMonthlyRate / baseMonthlyRate) * 100);
  if (pct < 5 || pct >= 95) return null;
  return pct;
}

/** يرتّب الباقات بحيث تظهر الأطول (الأكثر توفيرًا) أولًا مثل السنوي ثم الشهري. */
export function sortPlansForDisplay(plans: readonly BillingPlan[]): BillingPlan[] {
  return [...plans].sort((a, b) => {
    const aLifetime = String(a.basePlanId).toLowerCase() === 'lifetime';
    const bLifetime = String(b.basePlanId).toLowerCase() === 'lifetime';
    if (aLifetime !== bLifetime) return aLifetime ? -1 : 1;
    const ma = periodDurationMonths(a) ?? 0;
    const mb = periodDurationMonths(b) ?? 0;
    return mb - ma;
  });
}
