// نوع استحقاق الميزة (PR-21): مشترك بين App ولوحات الاستحقاق.
import type {View} from '../../app-state';

export type FeatureAccess = {
  view: View;
  status: 'checking' | 'allowed' | 'denied' | 'error';
  title?: string;
  enabled?: boolean;
  price_amount: number | null;
  currency_code: string | null;
  billing_interval: string | null;
};
