// إعداد حجم الخط العام للتطبيق: عادي / كبير / كبير جدًا.
// يُطبّق السمة `data-font-scale` على عنصر <html> ويحفظ الاختيار محليًا عبر الجلسات
// دون التأثير على أداة التحكم المستقلة في حجم خط المصحف الشريف.

import {safeLocalStorage} from './appearance';

export type FontScale = 'normal' | 'large' | 'xlarge';

export const FONT_SCALE_STORAGE_KEY = 'rabbani-font-scale-v1';
export const FONT_SCALE_EVENT = 'rabbani-font-scale';

export const FONT_SCALE_OPTIONS: ReadonlyArray<{
  value: FontScale;
  label: string;
  description: string;
}> = [
  {value: 'normal', label: 'عادي', description: 'الحجم الافتراضي المتوازن'},
  {value: 'large', label: 'كبير', description: 'مريح أكثر للقراءة الطويلة'},
  {value: 'xlarge', label: 'كبير جدًا', description: 'وضوح عالٍ وسهولة قراءة قصوى'},
];

export function isFontScale(value: unknown): value is FontScale {
  return value === 'normal' || value === 'large' || value === 'xlarge';
}

export function readFontScale(storage: Pick<Storage, 'getItem'> | null): FontScale {
  try {
    const value = storage?.getItem(FONT_SCALE_STORAGE_KEY);
    if (isFontScale(value)) return value;
  } catch {
    /* التخزين قد يكون مقفولًا */
  }
  return 'normal';
}

export function saveFontScale(storage: Pick<Storage, 'setItem'> | null, value: FontScale): void {
  try {
    storage?.setItem(FONT_SCALE_STORAGE_KEY, value);
  } catch {
    /* تجاهل */
  }
}

export function applyFontScale(scale: FontScale, doc: Document = document): void {
  doc.documentElement.setAttribute('data-font-scale', scale);
}

export function installFontScale(doc: Document = document, win: Window = window): void {
  const storage = safeLocalStorage(win);
  applyFontScale(readFontScale(storage), doc);
  win.addEventListener('storage', event => {
    if (event.key === FONT_SCALE_STORAGE_KEY) {
      applyFontScale(readFontScale(safeLocalStorage(win)), doc);
    }
  });
}

export function setFontScale(value: FontScale, doc: Document = document, win: Window = window): void {
  const storage = safeLocalStorage(win);
  saveFontScale(storage, value);
  applyFontScale(value, doc);
  win.dispatchEvent(new CustomEvent(FONT_SCALE_EVENT, {detail: value}));
}

export function currentFontScale(win: Window = window): FontScale {
  return readFontScale(safeLocalStorage(win));
}
