import { describe, expect, it } from 'vitest';
import type { BillingPlan } from './billing';
import {
  computeSavingsPercent,
  formatPlanName,
  formatPlanPrice,
  formatTrialPhrase,
  parseIsoPeriod,
  sortPlansForDisplay,
} from './plan-format';

describe('dynamic Play Console plan formatting', () => {
  it('parses ISO-8601 Play Console billing and trial periods', () => {
    expect(parseIsoPeriod('P7D')).toEqual({ count: 7, unit: 'D' });
    expect(parseIsoPeriod('P14D')).toEqual({ count: 14, unit: 'D' });
    expect(parseIsoPeriod('P1M')).toEqual({ count: 1, unit: 'M' });
    expect(parseIsoPeriod('P3M')).toEqual({ count: 3, unit: 'M' });
    expect(parseIsoPeriod('P1Y')).toEqual({ count: 1, unit: 'Y' });
    expect(parseIsoPeriod('')).toBeNull();
    expect(parseIsoPeriod('invalid')).toBeNull();
  });

  it('computes dynamic savings percent directly from Google Play priceMicros', () => {
    const plans: BillingPlan[] = [
      {
        basePlanId: 'monthly',
        price: '10.00 ر.س.',
        priceMicros: 10_000_000,
        currencyCode: 'SAR',
        billingPeriod: 'P1M',
        hasTrial: false,
      },
      {
        basePlanId: 'yearlypro',
        price: '72.00 ر.س.',
        priceMicros: 72_000_000,
        currencyCode: 'SAR',
        billingPeriod: 'P1Y',
        hasTrial: true,
        trialPeriod: 'P14D',
      },
    ];
    // 72 / 12 = 6/mo vs 10/mo => 40% savings!
    expect(computeSavingsPercent(plans[1], plans)).toBe(40);
    expect(computeSavingsPercent(plans[0], plans)).toBeNull();

    // If Play Console price changes to no discount (120/yr vs 10/mo), savings badge hides
    const noDiscountYearly: BillingPlan = { ...plans[1], price: '120.00 ر.س.', priceMicros: 120_000_000 };
    expect(computeSavingsPercent(noDiscountYearly, [plans[0], noDiscountYearly])).toBeNull();
  });

  it('formats dynamic trial durations in Arabic and English', () => {
    expect(formatTrialPhrase('P3D', false)).toBe('تجربة مجانية 3 أيام');
    expect(formatTrialPhrase('P7D', false)).toBe('تجربة مجانية 7 أيام');
    expect(formatTrialPhrase('P14D', false)).toBe('تجربة مجانية 14 يومًا');
    expect(formatTrialPhrase('P1M', false)).toBe('تجربة مجانية شهر');
    expect(formatTrialPhrase('P14D', true)).toBe('14-day free trial');
    expect(formatTrialPhrase('P1W', true)).toBe('1-week free trial');
    expect(formatTrialPhrase(undefined, false)).toBe('تجربة مجانية');
  });

  it('formats plan names, prices, and sorts longest recurring plan first', () => {
    const monthly: BillingPlan = {
      basePlanId: 'monthly',
      price: '14.99 ر.س.',
      priceMicros: 14_990_000,
      billingPeriod: 'P1M',
      hasTrial: false,
    };
    const quarterly: BillingPlan = {
      basePlanId: 'quarterly',
      price: '39.99 ر.س.',
      priceMicros: 39_990_000,
      billingPeriod: 'P3M',
      hasTrial: false,
    };
    const yearly: BillingPlan = {
      basePlanId: 'yearlypro',
      price: '99.99 ر.س.',
      priceMicros: 99_990_000,
      billingPeriod: 'P1Y',
      hasTrial: true,
      trialPeriod: 'P7D',
    };

    const sorted = sortPlansForDisplay([monthly, quarterly, yearly]);
    expect(sorted.map((p) => p.basePlanId)).toEqual(['yearlypro', 'quarterly', 'monthly']);
    expect(formatPlanName(quarterly, false)).toBe('ربع سنوي');
    expect(formatPlanName(quarterly, true)).toBe('Quarterly');
    expect(formatPlanPrice(yearly, false)).toBe('99.99 ر.س. / سنة');
    expect(formatPlanPrice(monthly, true)).toBe('14.99 ر.س. / month');
  });
});
