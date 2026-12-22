import { AlertTriangle, Globe2, MapPin, Navigation, RefreshCw, Settings2 } from 'lucide-react';
import { QIBLA_CITIES, type QiblaCity } from '../../lib/qibla-cities';
import type { CountryMeta } from './types';
import { useLocale } from '../../i18n/locale';
import { translateUiPhrase } from '../../i18n/phrase-map';

const COVERED_ARAB_COUNTRIES = new Set([
  'السعودية', 'مصر', 'العراق', 'سوريا', 'لبنان', 'الأردن', 'فلسطين',
  'الكويت', 'قطر', 'الإمارات', 'عمان', 'عُمان', 'اليمن', 'البحرين',
  'السودان', 'موريتانيا', 'المغرب', 'الجزائر', 'تونس', 'ليبيا',
  'الصومال', 'جيبوتي', 'جزر القمر',
]);

const ARAB_CITIES_UNIQUE: QiblaCity[] = (() => {
  const seen = new Set<string>();
  const out: QiblaCity[] = [];
  for (const c of QIBLA_CITIES) {
    if (!COVERED_ARAB_COUNTRIES.has(c.country)) continue;
    const key = `${c.name}|${c.country}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
})();

interface ManualPickerProps {
  countries: CountryMeta[];
  cityQuery: string;
  onCityQueryChange: (q: string) => void;
  onSelectCity: (city: QiblaCity) => void;
  onSelectCountry: (country: CountryMeta) => void;
}

export function ManualRegionPicker({
  countries,
  cityQuery,
  onCityQueryChange,
  onSelectCity,
  onSelectCountry,
}: ManualPickerProps) {
  const isEn = useLocale() === 'en';
  const q = cityQuery.trim().toLowerCase();
  const cities = q
    ? ARAB_CITIES_UNIQUE.filter((c) => {
        const nameEn = (translateUiPhrase(c.name) ?? c.name).toLowerCase();
        const countryEn = (translateUiPhrase(c.country) ?? c.country).toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          nameEn.includes(q) ||
          countryEn.includes(q)
        );
      })
    : ARAB_CITIES_UNIQUE;

  return (
    <div className="mosque-manual-picker">
      <div className="mosque-manual-block">
        <label htmlFor="mosque-city-search">{isEn ? 'Choose a nearby city' : 'اختر مدينة قريبة'}</label>
        <input
          id="mosque-city-search"
          type="search"
          value={cityQuery}
          onChange={(e) => onCityQueryChange(e.target.value)}
          placeholder={isEn ? 'Search for a city (e.g., Riyadh, Cairo, Amman)…' : 'ابحث عن مدينة (مثل: الرياض، القاهرة، عمّان)…'}
        />
        <ul className="mosque-city-list" aria-label={isEn ? 'City list' : 'قائمة المدن'}>
          {cities.slice(0, 12).map((c) => (
            <li key={`${c.name}-${c.country}`}>
              <button type="button" className="soft-btn" onClick={() => onSelectCity(c)}>
                <span>{isEn ? (translateUiPhrase(c.name) ?? c.name) : c.name}</span>
                <small>{isEn ? (translateUiPhrase(c.country) ?? c.country) : c.country}</small>
              </button>
            </li>
          ))}
          {cities.length === 0 && <li className="muted small">{isEn ? 'No matching city found.' : 'لا توجد مدينة مطابقة.'}</li>}
        </ul>
      </div>

      {countries.length > 0 && (
        <div className="mosque-manual-block">
          <label htmlFor="mosque-country-select">{isEn ? 'Or choose a country directly' : 'أو اختر الدولة مباشرة'}</label>
          <select
            id="mosque-country-select"
            defaultValue=""
            onChange={(e) => {
              const found = countries.find((c) => c.code === e.target.value);
              if (found) onSelectCountry(found);
            }}
          >
            <option value="" disabled>
              {isEn ? 'Select a country from the list…' : 'اختر دولة من القائمة…'}
            </option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {isEn
                  ? `${translateUiPhrase(c.nameAr) ?? c.nameAr} (${c.count.toLocaleString('en-US')} mosques)`
                  : `${c.nameAr} (${c.count.toLocaleString('ar-EG-u-nu-latn')} مسجد)`}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

export function PermissionPromptCard({
  onAllowLocation,
  onToggleManual,
}: {
  onAllowLocation: () => void;
  onToggleManual: () => void;
}) {
  const isEn = useLocale() === 'en';
  return (
    <section className="panel mosque-state-card" aria-labelledby="mosque-consent-title">
      <div className="mosque-state-icon">
        <Navigation size={24} aria-hidden="true" />
      </div>
      <h2 id="mosque-consent-title">{isEn ? 'Find Mosques Near Your Location' : 'تحديد المساجد القريبة من موقعك'}</h2>
      <p>
        {isEn ? (
          <>
            We need your location to calculate distances.{' '}
            <strong>Your location stays strictly on your device</strong> and is never sent to any server or stored in a history log.
          </>
        ) : (
          <>
            نحتاج الموقع لعرض المسافات.{' '}
            <strong>موقعك يبقى على جهازك فقط</strong> ولا يُرسَل إلى أي خادم ولا يُحفظ في سجل.
          </>
        )}
      </p>
      <div className="mosque-state-actions">
        <button type="button" className="primary" onClick={onAllowLocation}>
          <MapPin size={17} aria-hidden="true" />
          <span>{isEn ? 'Detect My Location' : 'تحديد موقعي الآن'}</span>
        </button>
        <button type="button" className="soft-btn" onClick={onToggleManual}>
          {isEn ? 'Choose Country or City Manually' : 'اختيار دولة أو مدينة يدويًا'}
        </button>
      </div>
    </section>
  );
}

export function PermissionDeniedCard({
  title,
  message,
  canOpenSettings,
  settingsLabel,
  onOpenSettings,
  onRetry,
  onToggleManual,
}: {
  title?: string;
  message: string;
  canOpenSettings: boolean;
  settingsLabel?: string;
  onOpenSettings: () => void;
  onRetry: () => void;
  onToggleManual: () => void;
}) {
  const isEn = useLocale() === 'en';
  return (
    <section className="panel mosque-state-card warn" role="alert">
      <div className="mosque-state-icon">
        <AlertTriangle size={24} aria-hidden="true" />
      </div>
      <h2>{title ?? (isEn ? 'Location Access Unavailable' : 'تعذر الوصول إلى الموقع')}</h2>
      <p>{message}</p>
      <div className="mosque-state-actions">
        {canOpenSettings && (
          <button type="button" className="primary" onClick={onOpenSettings}>
            <Settings2 size={17} aria-hidden="true" />
            <span>{settingsLabel ?? (isEn ? 'Open App Settings' : 'فتح إعدادات التطبيق')}</span>
          </button>
        )}
        <button type="button" className="soft-btn" onClick={onRetry}>
          <RefreshCw size={16} aria-hidden="true" />
          <span>{isEn ? 'Try Again' : 'إعادة المحاولة'}</span>
        </button>
        <button type="button" className="soft-btn" onClick={onToggleManual}>
          {isEn ? 'Choose Country or City Manually' : 'اختيار دولة أو مدينة يدويًا'}
        </button>
      </div>
    </section>
  );
}

export function OutsideRegionCard({
  onToggleManual,
  onRetryGps,
}: {
  onToggleManual: () => void;
  onRetryGps: () => void;
}) {
  const isEn = useLocale() === 'en';
  return (
    <section className="panel mosque-state-card" role="status">
      <div className="mosque-state-icon">
        <Globe2 size={24} aria-hidden="true" />
      </div>
      <h2>{isEn ? 'Location Outside Currently Covered Regions' : 'موقعك خارج نطاق الدول المشمولة حاليًا'}</h2>
      <p>{isEn ? 'Select a country or city to browse its mosques.' : 'اختر بلدك أو مدينتك لعرض مساجدها.'}</p>
      <div className="mosque-state-actions">
        <button type="button" className="primary" onClick={onToggleManual}>
          {isEn ? 'Choose Country or City' : 'اختيار دولة أو مدينة'}
        </button>
        <button type="button" className="soft-btn" onClick={onRetryGps}>
          <RefreshCw size={16} aria-hidden="true" />
          <span>{isEn ? 'Refresh GPS' : 'تحديث GPS'}</span>
        </button>
      </div>
    </section>
  );
}

export function MosquesSkeleton() {
  const isEn = useLocale() === 'en';
  return (
    <div className="mosque-skeleton-list" aria-busy="true" aria-label={isEn ? 'Searching for nearby mosques' : 'جارٍ البحث عن المساجد القريبة'}>
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="mosque-skeleton-card">
          <div className="mosque-skel-line wide" />
          <div className="mosque-skel-line short" />
          <div className="mosque-skel-btn" />
        </div>
      ))}
    </div>
  );
}
