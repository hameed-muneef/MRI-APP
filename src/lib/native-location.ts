// src/lib/native-location.ts
// قراءة الموقع الحالي من إضافة أندرويد الأصلية (NativeLocationPlugin).
// سبب وجودها: مسار الاحتياطي في @capacitor/geolocation يرمي
// IllegalStateException "Already resumed" على الأجهزة بلا Fused Location Provider
// (شوهد على API 28) لأنه يستدعي resume مرتين. الإضافة الأصلية عندنا تضمن تسليمًا واحدًا.
import { registerPlugin } from '@capacitor/core';

export interface NativeLocationFix {
  latitude: number;
  longitude: number;
  /** نصف قطر الدقة بالمتر (0 إذا لم تُبلغ المنصة عنه). */
  accuracy: number;
  /** زمن القياس (epoch ms). */
  time: number;
  provider: string;
  source: 'cache' | 'sensor';
}

export interface NativeLocationOptions {
  timeout?: number;
  maximumAge?: number;
  enableHighAccuracy?: boolean;
}

export interface NativeLocationPlugin {
  getCurrentLocation(options?: NativeLocationOptions): Promise<NativeLocationFix>;
}

export const NativeLocation = registerPlugin<NativeLocationPlugin>('NativeLocation');

/**
 * هل الخطأ يعني أن الإضافة غير موجودة في هذه النسخة من التطبيق
 * (بناء ويب أو APK قديم) فلا يصح اعتباره فشل قراءة موقع؟
 */
export function isPluginMissing(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();
  return (
    msg.includes('not implemented') ||
    msg.includes('not available') ||
    msg.includes('"nativelocation" plugin is not implemented')
  );
}
