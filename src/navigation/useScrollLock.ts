import {useEffect} from 'react';

/**
 * يقفل تمرير الصفحة خلف أي لوحة/ورقة مفتوحة (مشترك بعدّاد، فتتداخل الطبقات بأمان).
 * يُرفع القفل عند الإغلاق أو إزالة المكوّن. التمرير داخل اللوحة نفسها يبقى متاحًا.
 */
let locks = 0;
let saved: {htmlOverflow: string; htmlOverscroll: string} | null = null;

export function lockPageScroll(): () => void {
  if (typeof document === 'undefined') return () => {};
  if (locks === 0) {
    const html = document.documentElement;
    saved = {htmlOverflow: html.style.overflow, htmlOverscroll: html.style.overscrollBehavior};
    // Lock only <html> (never <body>): setting overflow:hidden on <body> creates a
    // nested scroll container that breaks position:sticky on header.topbar and flings
    // the topbar + notification panel off-screen by -scrollY whenever the page is scrolled.
    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    html.setAttribute('data-scroll-locked', 'true');
  }
  locks += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks = Math.max(0, locks - 1);
    if (locks === 0 && saved) {
      const html = document.documentElement;
      html.style.overflow = saved.htmlOverflow;
      html.style.overscrollBehavior = saved.htmlOverscroll;
      html.removeAttribute('data-scroll-locked');
      saved = null;
    }
  };
}

export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    return lockPageScroll();
  }, [active]);
}
