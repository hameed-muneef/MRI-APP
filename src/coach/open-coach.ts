// طلب فتح شاشة المدرّب من أي مكان (زي «خططي» جوّه مصحف الحفظ) بدون تمرير navigate
// في كل الطبقات. عدّاد بسيط + مستمعين؛ ViewRouter هو اللي بيقرأه ويحوّل لشاشة المدرّب.

type Listener = () => void;
let pending = 0;
const listeners = new Set<Listener>();

export function requestCoachScreen(): void {
  pending += 1;
  listeners.forEach((listener) => listener());
}

export function coachScreenRequest(): number {
  return pending;
}

export function subscribeCoachScreen(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
