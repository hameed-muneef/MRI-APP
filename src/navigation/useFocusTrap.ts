import {useEffect, type RefObject} from 'react';

/**
 * عناصر قابلة للتركيز داخل طبقة. نفس القائمة التي يستخدمها UnderstandingSheet،
 * مضافًا إليها عناصر النماذج القياسية، مع استثناء المعطّل والمخفي.
 */
export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * مؤشر التركيز التالي داخل حلقة من `count` عنصرًا.
 * `current` = -1 يعني أن التركيز على الحاوية نفسها (أو خارج العناصر) فنبدأ من الطرف.
 */
export function nextFocusIndex(count: number, current: number, shift: boolean): number {
  if (count <= 0) return -1;
  if (current < 0 || current >= count) return shift ? count - 1 : 0;
  return shift ? (current - 1 + count) % count : (current + 1) % count;
}

/** العناصر القابلة للتركيز داخل الحاوية، بترتيب DOM. */
export function focusableWithin(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(element => {
    if (element.hasAttribute('disabled')) return false;
    if (element.getAttribute('aria-hidden') === 'true') return false;
    if (element.closest('[hidden]')) return false;
    return true;
  });
}

/**
 * حبس التركيز داخل نافذة مفتوحة: ينقل التركيز إلى الحاوية عند الفتح (بشرط tabIndex={-1}),
 * ويعيد Tab/Shift+Tab إلى داخل النافذة عند الطرفين، ويعيد التركيز إلى ما كان عليه عند الإغلاق.
 * زر Escape يبقى مسؤولية كل نافذة على حدة.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    if (!root || typeof document === 'undefined') return;
    const previous = document.activeElement as HTMLElement | null;
    root.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const items = focusableWithin(root);
      if (items.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }
      const current = items.indexOf(document.activeElement as HTMLElement);
      const atEdge = current === -1 || (event.shiftKey ? current === 0 : current === items.length - 1);
      if (!atEdge) return;
      event.preventDefault();
      items[nextFocusIndex(items.length, current, event.shiftKey)]?.focus();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      previous?.focus?.();
    };
  }, [active, ref]);
}
