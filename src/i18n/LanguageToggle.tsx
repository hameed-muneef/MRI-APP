import { Languages } from 'lucide-react';
import { setLocale, toggleLocale, useT, type Locale } from './locale';

/**
 * Compact header language toggle placed right beside AppearanceToggle inside .top-actions-pill.
 * Displays "EN" when Arabic is active (tap to switch to English) and "ع" when English is active.
 */
export function LanguageToggle() {
  const { locale, t } = useT();
  const isAr = locale === 'ar';
  const label = isAr ? t('lang.switchToEn') : t('lang.switchToAr');
  const badge = isAr ? t('lang.shortEn') : t('lang.shortAr');

  return (
    <button
      type="button"
      className="icon-btn language-toggle"
      onClick={() => toggleLocale()}
      aria-label={label}
      title={label}
      data-testid="language-toggle"
      data-locale={locale}
    >
      <b className="language-toggle-code" aria-hidden="true">
        {badge}
      </b>
    </button>
  );
}

/**
 * Full language selection panel for SettingsView.
 */
export function LanguagePanel() {
  const { locale, t } = useT();
  const options: ReadonlyArray<{ value: Locale; label: string; native: string }> = [
    { value: 'ar', label: t('lang.ar'), native: 'RTL · العربية' },
    { value: 'en', label: t('lang.en'), native: 'LTR · English' },
  ];

  return (
    <section className="card language-panel" aria-labelledby="language-panel-heading">
      <div className="language-panel-head">
        <span className="language-panel-icon" aria-hidden="true">
          <Languages size={18} strokeWidth={1.9} />
        </span>
        <div>
          <h3 id="language-panel-heading" className="language-panel-title">
            {t('lang.title')}
          </h3>
          <p className="language-panel-desc">{t('lang.desc')}</p>
        </div>
      </div>

      <div className="language-panel-options" role="radiogroup" aria-label={t('lang.title')}>
        {options.map((opt) => {
          const selected = locale === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`language-option-btn${selected ? ' active' : ''}`}
              onClick={() => setLocale(opt.value)}
              data-testid={`lang-option-${opt.value}`}
            >
              <span className="language-option-name">{opt.label}</span>
              <span className="language-option-meta">{opt.native}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
