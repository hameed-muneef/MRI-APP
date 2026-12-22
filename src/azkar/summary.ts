// src/azkar/summary.ts
// عدد الفئات والأذكار بيتحسب من بيانات الأصل نفسه، مش مكتوب بالإيد،
// عشان الجملة ما تكدبش لو الأصل اتحدّث.
import {toLatinDigits} from '../lib/ui-numbers';
import type {AzkarCategory} from './types';

export type AzkarTotals = {categories: number; items: number};

export function azkarTotals(categories: AzkarCategory[]): AzkarTotals {
  return {
    categories: categories.length,
    items: categories.reduce((total, category) => total + (category.array?.length ?? 0), 0),
  };
}

export function azkarSummaryText(totals: AzkarTotals, isEn: boolean): string {
  const categories = toLatinDigits(totals.categories);
  const items = toLatinDigits(totals.items);
  return isEn
    ? `${categories} categories, ${items} authentic adhkar & duas. Audio plays in the background and continues automatically through each category.`
    : `${categories} فئة، ${items} ذكرًا ودعاءً. الصوت يعمل في الخلفية وينتقل تلقائيًا عبر أذكار الفئة.`;
}
