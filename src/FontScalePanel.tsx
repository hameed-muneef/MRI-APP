// لوحة اختيار حجم الخط العام في الإعدادات (عادي / كبير / كبير جدًا).
import {useEffect, useState, type JSX} from 'react';
import {Type} from 'lucide-react';
import {
  FONT_SCALE_EVENT,
  FONT_SCALE_OPTIONS,
  currentFontScale,
  setFontScale,
  type FontScale,
} from './font-scale';

function subscribe(callback: () => void): () => void {
  window.addEventListener(FONT_SCALE_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(FONT_SCALE_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

export function useFontScale(): [FontScale, (next: FontScale) => void] {
  const [scale, setScale] = useState<FontScale>(() => currentFontScale());
  useEffect(() => subscribe(() => setScale(currentFontScale())), []);
  const change = (next: FontScale) => {
    setFontScale(next);
    setScale(next);
  };
  return [scale, change];
}

export function FontScalePanel(): JSX.Element {
  const [scale, change] = useFontScale();
  return (
    <section className="panel font-scale-panel" aria-label="حجم الخط">
      <h3><Type size={18}/> حجم الخط</h3>
      <p className="muted small">
        اختر الحجم الأنسب لقراءة النصوص في التطبيق. لا يؤثر هذا الإعداد على حجم خط المصحف الشريف المستقل.
      </p>
      <div className="appearance-seg font-scale-seg" role="radiogroup" aria-label="اختيار حجم الخط">
        {FONT_SCALE_OPTIONS.map(option => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={scale === option.value}
            className={scale === option.value ? 'selected' : ''}
            onClick={() => change(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="font-scale-preview" aria-live="polite">
        <span className="typo-caption">معاينة النصوص</span>
        <p className="typo-body">واجهة واضحة ومتزنة تساعدك على التنظيم والذكر بهدوء وخشوع.</p>
        <p className="typo-adhkar" lang="ar">سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ</p>
      </div>
    </section>
  );
}
