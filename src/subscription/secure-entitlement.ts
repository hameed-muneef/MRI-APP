import { Capacitor, registerPlugin } from '@capacitor/core';
import type { SubState } from './entitlement';

// مسار الصلاحية على أندرويد: القرار يُتخذ في الطبقة الأصلية (توقيع الشراء + ملكية Play + سلامة التخزين
// + فحص توقيع الحزمة)، ولا تقرأ الواجهة localStorage كدليل. هذا الملف يغلّف الجسر فقط ويحوّل القرار
// إلى شكل صالح للاستخدام في React. القرار لا يُعدَّل هنا: أي حقل غير صالح يعني «مجاني».

/** قرار الطبقة الأصلية كما يصل من EntitlementStore.read(). */
export interface NativeDecision {
  premium: boolean;
  state: SubState;
  productId?: string;
  checkedAt?: number;
  /** سبب القرار: no_record · tampered · other_install · state_none · unsigned · stale · ok ... */
  reason: string;
  signatureVerified: boolean;
  tampered: boolean;
  integrityOk: boolean;
}

export const FREE_DECISION: NativeDecision = {
  premium: false,
  state: 'none',
  reason: 'no_record',
  signatureVerified: false,
  tampered: false,
  integrityOk: true,
};

const STATES: SubState[] = ['none', 'active', 'canceled', 'pending'];

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
}

/**
 * يتحقق من قرار أصلي قبل استخدامه. القاعدة: premium لا يُقبل إلا مع حالة سارية، وتوقيع متحقق منه،
 * وتخزين غير معدّل. أي شك ⇒ مجاني. هذا هو الخط الثاني بعد قرار Java، وليس بديلًا عنه.
 */
export function parseNativeDecision(raw: unknown): NativeDecision {
  if (!raw || typeof raw !== 'object') return FREE_DECISION;
  const v = raw as Record<string, unknown>;
  const state = STATES.includes(v.state as SubState) ? (v.state as SubState) : 'none';
  const signatureVerified = v.signatureVerified === true;
  const tampered = v.tampered === true;
  const integrityOk = v.integrityOk !== false;
  const claimed = v.premium === true;
  const premium = claimed && signatureVerified && !tampered && (state === 'active' || state === 'canceled');
  return {
    premium,
    state: premium || state === 'pending' ? state : 'none',
    productId: typeof v.productId === 'string' ? v.productId.slice(0, 80) : undefined,
    checkedAt: num(v.checkedAt),
    reason: typeof v.reason === 'string' ? v.reason.slice(0, 64) : claimed ? 'invalid_claim' : 'none',
    signatureVerified,
    tampered,
    integrityOk,
  };
}

/** جسر القراءة فقط: الواجهة لا تكتب الصلاحية أبدًا. */
export interface EntitlementStoreBridge {
  read(): Promise<{ decision?: unknown; configured?: { playKey?: boolean; apkHash?: boolean } }>;
  clear(): Promise<void>;
}

const bridge = registerPlugin<EntitlementStoreBridge>('EntitlementStore');

/** هل نحن داخل غلاف أندرويد؟ على الويب لا يوجد مسار أصلي ولا قيود. */
export function isAndroidNative(): boolean {
  try {
    return Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

let current: NativeDecision | null = null;
const listeners = new Set<() => void>();

export function getNativeDecision(): NativeDecision | null {
  return current;
}

export function setNativeDecision(next: NativeDecision | null): void {
  current = next;
  listeners.forEach((l) => l());
}

export function subscribeNativeDecision(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** يقرأ القرار من الطبقة الأصلية ويحدّث الحالة في الذاكرة. لا يكتب أي شيء. */
export async function loadSecureDecision(): Promise<NativeDecision | null> {
  if (!isAndroidNative()) return null;
  try {
    const res = await bridge.read();
    const decision = parseNativeDecision(res?.decision);
    setNativeDecision(decision);
    return decision;
  } catch {
    // فشل القراءة لا يفتح الوصول: نُبقي آخر قرار معروف، وإن لم يوجد فمجاني.
    return current;
  }
}

/** يُستخدم عند حذف بيانات الحساب أو إعادة الضبط. */
export async function clearSecureEntitlement(): Promise<void> {
  setNativeDecision(null);
  if (!isAndroidNative()) return;
  try {
    await bridge.clear();
  } catch {
    /* أفضل جهد: القرار التالي من Play يصحّح الحالة */
  }
}

/** للاختبارات فقط. */
export function resetNativeDecisionForTests(): void {
  current = null;
  listeners.clear();
}
