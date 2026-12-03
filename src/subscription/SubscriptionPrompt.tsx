import { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import { loadPlans, refreshEntitlement, startPurchase, type BasePlanId, type BillingPlan, type PurchaseOutcome } from './billing';
import './subscription.css';

// أسعار العرض الاحتياطية. المرجع الحقيقي هو Play Console، ويظهر سعر Play متى توفّر.
const FALLBACK: Record<BasePlanId, string> = { monthly: '100 جنيه / شهر', yearly: '500 جنيه / سنة' };

const REASON: Record<'goals' | 'mosques', string> = {
  goals: 'الهدفان الأولان مجانيان. للمزيد اشترك.',
  mosques: 'أقرب مسجد مجاني. لعرض القائمة الكاملة وتغيير الموقع اشترك.',
};

const MESSAGE: Partial<Record<PurchaseOutcome, string>> = {
  purchased: 'تم الاشتراك.',
  pending: 'الدفع معلّق. سيُفعَّل الاشتراك عند اكتماله.',
  canceled: 'أُلغيت العملية.',
  unavailable: 'الشراء غير متاح الآن على هذا الجهاز.',
  error: 'تعذر إتمام العملية. حاول لاحقًا.',
};

export default function SubscriptionPrompt({ reason, onClose }: { reason: 'goals' | 'mosques'; onClose?: () => void }) {
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true;
    void loadPlans().then((p) => live && setPlans(p));
    return () => {
      live = false;
    };
  }, []);
  const price = (id: BasePlanId) => plans.find((p) => p.basePlanId === id)?.price ?? FALLBACK[id];
  const trial = plans.some((p) => p.hasTrial);
  const buy = async (id: BasePlanId) => {
    setBusy(true);
    setMsg(MESSAGE[await startPurchase(id)] ?? '');
    setBusy(false);
  };
  const restore = async () => {
    setBusy(true);
    const ent = await refreshEntitlement();
    setMsg(ent === null ? MESSAGE.error! : ent.tier === 'premium' ? 'تمت استعادة اشتراكك.' : 'لا يوجد اشتراك على هذا الحساب.');
    setBusy(false);
  };
  return (
    <section className="panel sub-prompt" role="region" aria-label="الاشتراك">
      <h2><Crown size={20} aria-hidden="true" /> الاشتراك</h2>
      <p>{REASON[reason]}{trial ? ' تجربة مجانية 7 أيام.' : ''}</p>
      <div className="sub-plans">
        <button type="button" className="primary" disabled={busy} onClick={() => void buy('monthly')}>شهري · {price('monthly')}</button>
        <button type="button" className="primary" disabled={busy} onClick={() => void buy('yearly')}>سنوي · {price('yearly')}</button>
      </div>
      <div className="sub-actions">
        <button type="button" className="soft-btn" disabled={busy} onClick={() => void restore()}>استعادة الاشتراك</button>
        {onClose && <button type="button" className="soft-btn" onClick={onClose}>لاحقًا</button>}
      </div>
      {msg && <p role="status" className="muted small">{msg}</p>}
    </section>
  );
}
