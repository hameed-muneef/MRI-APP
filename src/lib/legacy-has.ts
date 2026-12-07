// بديل :has() على WebView قديم (Chrome 69 على أندرويد 9): لا يمكن التعبير عن :has في CSS
// نفسه، فحوّلناه وقت البناء إلى صنف (scripts/legacy-has.mjs) وهذا الملف يضيف الصنف
// لأي عنصر يحتوي العنصر المطلوب — نفس معنى :has تمامًا.
//
// الأصناف المطلوبة تُولَّد من ملفات CSS نفسها:
//   node scripts/generate-has-markers.mjs
// واختبار tests/legacy-has.test.mjs يفشل لو الملف ابتعد عن الـCSS.

import {HAS_MARKERS} from './legacy-has-markers';

/** يشيل الأصناف القديمة كلها ثم يحسبها من جديد حسب الـDOM الحالي. */
export function applyHasMarkers(markers: Record<string, string> = HAS_MARKERS) {
  for (const [cls, rawArg] of Object.entries(markers)) {
    const arg = rawArg.trim();
    const direct = arg.startsWith('>');
    const childSelector = direct ? arg.slice(1).trim() : arg;
    let found: Element[] = [];
    try {
      found = Array.from(document.querySelectorAll(childSelector));
    } catch {
      continue;
    }
    const next = new Set<Element>();
    for (const node of found) {
      if (direct) {
        const parent = node.parentElement;
        if (parent) next.add(parent);
        continue;
      }
      let parent = node.parentElement;
      while (parent) {
        next.add(parent);
        parent = parent.parentElement;
      }
    }
    // إزالة الصنف من العناصر اللي بقت مش مطابقة
    for (const el of Array.from(document.querySelectorAll(`.${cls}`))) {
      if (!next.has(el)) el.classList.remove(cls);
    }
    for (const el of next) el.classList.add(cls);
  }
}

/**
 * يشغّل الحساب بعد أول رسم، ثم يعيده عند أي تغيير في الشجرة (تبديل الشاشات)
 * أو تغيير المسار. مؤجّل حتى لا يكلّف شيئًا على أجهزة قديمة.
 */
export function installHasMarkers() {
  let timer: number | undefined;
  const schedule = () => {
    if (timer !== undefined) return;
    timer = window.setTimeout(() => {
      timer = undefined;
      if (document.visibilityState === 'hidden') return;
      applyHasMarkers();
    }, 250);
  };
  // أول حساب بعد أول رسم (وقت الخمول) حتى ما نضيفش شغل على بداية التشغيل: بعض اختبارات
  // E2E بتتفاعل مع الصفحة فورًا بعد التحميل.
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => {
      if (document.visibilityState !== 'hidden') applyHasMarkers();
    }, {timeout: 800});
  } else {
    window.setTimeout(() => {
      if (document.visibilityState !== 'hidden') applyHasMarkers();
    }, 0);
  }
  window.addEventListener('hashchange', schedule);
  window.addEventListener('popstate', schedule);
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, {childList: true, subtree: true});
}
