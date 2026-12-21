// مبدّل المظهر: زر أيقونة (نهاري ⇄ ليلي) مع سبانكت إعدادات مفصّل في الإعدادات.
import {useEffect, useState, type JSX} from 'react';
import {Moon, Sun} from 'lucide-react';
import {
  APPEARANCE_EVENT, setAppearance, currentAppearance,
  type Appearance,
} from './appearance';
import {useT} from './i18n/locale';

const ORDER: Appearance[] = ['light', 'dark'];

function subscribe(callback: () => void): () => void {
  window.addEventListener(APPEARANCE_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(APPEARANCE_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

export function useAppearance(): [Appearance, (next: Appearance) => void] {
  const [mode, setMode] = useState<Appearance>(() => currentAppearance());
  useEffect(() => subscribe(() => setMode(currentAppearance())), []);
  const change = (next: Appearance) => {
    setAppearance(next);
    setMode(next);
  };
  return [mode, change];
}

export function AppearanceToggle(): JSX.Element {
  const [mode, change] = useAppearance();
  const {locale, t} = useT();
  const cycle = () => change(ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]);
  const Icon = mode === 'dark' ? Moon : Sun;
  const modeLabel = mode === 'light' ? t('theme.light') : t('theme.dark');
  const ariaLabel = locale === 'en'
    ? `Theme: ${modeLabel} — tap to switch`
    : `المظهر: ${modeLabel} — اضغط للتغيير`;
  const titleText = locale === 'en' ? `Theme: ${modeLabel}` : `المظهر: ${modeLabel}`;
  return (
    <button
      type="button"
      className="icon-btn appearance-toggle"
      aria-label={ariaLabel}
      title={titleText}
      data-appearance-mode={mode}
      onClick={cycle}
    >
      <Icon size={18}/>
    </button>
  );
}

export function AppearancePanel(): JSX.Element {
  const [mode, change] = useAppearance();
  const {locale, t} = useT();
  return (
    <section className="panel" aria-label={locale === 'en' ? 'App Appearance' : 'مظهر المنصة'}>
      <h3>{locale === 'en' ? 'App Appearance' : 'مظهر المنصة'}</h3>
      <p className="muted small">{locale === 'en' ? 'Choose Light or Dark mode.' : 'اختر النمط النهاري أو الليلي.'}</p>
      <div className="appearance-seg" role="radiogroup" aria-label={locale === 'en' ? 'Select theme' : 'اختيار المظهر'}>
        {ORDER.map(option => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={mode === option}
            className={mode === option ? 'selected' : ''}
            onClick={() => change(option)}
          >
            {option === 'light' ? <Sun size={16}/> : <Moon size={16}/>}
            {option === 'light' ? t('theme.light') : t('theme.dark')}
          </button>
        ))}
      </div>
    </section>
  );
}
