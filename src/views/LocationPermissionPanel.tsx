// لوحة الموقع المركزية في الإعدادات: مكان واحد يعرض حالة إذن الموقع ويطلبه،
// وتقرأ منه مواقيت الصلاة والقبلة والمساجد القريبة — لا طلب إذن منفصل لكل جزء.

import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { CheckCircle2, MapPin, RotateCcw, Search, Settings2 } from 'lucide-react';
import { useCentralLocation } from '../hooks/useCentralLocation';
import { searchCities } from '../lib/qibla-cities';
import { resolveOfflinePlace, isGenericPlaceName } from '../lib/place-resolution';
import { shouldShowLocationError } from '../lib/location-status';
import { cityLabel, countryLabel, localizedPlaceName } from '../i18n/display-names';
import { useLocale } from '../i18n/locale';
import { sanitizePrayerLocation, type PrayerLocation } from '../prayer-location';
import LocationQuickModal, {
  locationResultToIssue,
  type LocationModalIssue,
} from '../components/LocationQuickModal';

const STATUS_TEXT_AR: Record<string, string> = {
  idle: 'لم يُطلب الموقع بعد.',
  locating: 'جارٍ تحديد موقعك…',
  ready: 'الموقع متاح ويُستخدم في كل أجزاء التطبيق.',
  denied: 'إذن الموقع مرفوض. فعّله من الإعدادات أو اختر مدينتك يدويًا.',
  error: 'تعذر تحديد الموقع. أعد المحاولة أو اختر مدينتك يدويًا.',
  unsupported: 'تحديد الموقع غير مدعوم على هذا الجهاز.',
};

const STATUS_TEXT_EN: Record<string, string> = {
  idle: 'Location has not been requested yet.',
  locating: 'Detecting your location…',
  ready: 'Location is active and shared across the app.',
  denied: 'Location permission was denied. Enable it in Settings or choose your city manually.',
  error: 'Unable to detect location. Try again or choose your city manually.',
  unsupported: 'Location detection is not supported on this device.',
};

export default function LocationPermissionPanel({
  notify,
  prayerLocation,
  onPrayerLocation,
}: {
  notify?: (message: string) => void;
  prayerLocation?: PrayerLocation;
  onPrayerLocation?: (location?: PrayerLocation) => void;
}) {
  const isEn = useLocale() === 'en';
  const STATUS_TEXT = isEn ? STATUS_TEXT_EN : STATUS_TEXT_AR;
  const central = useCentralLocation();
  const [query, setQuery] = useState('');
  const [showPicker, setShowPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modalIssue, setModalIssue] = useState<LocationModalIssue>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const handleLocate = async () => {
    setBusy(true);
    try {
      central.clearManual();
      const res = await central.refresh({ timeout: 15000 });
      if (!res.ok) {
        setModalIssue(locationResultToIssue(res));
        setModalOpen(true);
        return;
      }
      if (onPrayerLocation) {
        const next = resolveOfflinePlace(res.coords.latitude, res.coords.longitude, {
          isEn,
          origin: 'device',
          prefs: {
            method: prayerLocation?.method,
            school: prayerLocation?.school,
            highLatitude: prayerLocation?.highLatitude,
          },
        });
        if (next) onPrayerLocation(next);
      }
      notify?.(isEn ? 'Your location was detected and will be used for Prayer Times, Qibla, and Mosques.' : 'تم تحديد موقعك وسيُستخدم في المواقيت والقبلة والمساجد.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenSettings = async () => {
    const opened = await central.openSettings();
    if (!opened) notify?.(isEn ? 'Open Phone Settings → Apps → الربانيون → Permissions → Location.' : 'افتح إعدادات الهاتف ← التطبيقات ← الربانيون ← الأذونات ← الموقع.');
  };

  const filtered = searchCities(query);

  return (
    <div className="location-central-panel">
      <div className={`task-push-permission-bar perm-${central.permission === 'granted' || central.status === 'ready' ? 'granted' : central.status === 'denied' ? 'denied' : 'default'}`}>
        <div>
          <strong>{isEn ? 'Location Status:' : 'حالة الموقع:'}</strong>{' '}
          <span role="status">
            {STATUS_TEXT[central.status]}
            {central.source === 'manual' && central.manual ? (isEn ? ` Selected city: ${localizedPlaceName(central.manual.label, isEn)}.` : ` المدينة المختارة: ${localizedPlaceName(central.manual.label, isEn)}.`) : ''}
            {central.source === 'device' && central.coords ? ` (${central.coords.latitude.toFixed(3)}°, ${central.coords.longitude.toFixed(3)}°)` : ''}
            {central.source === 'device' && prayerLocation && !isGenericPlaceName(prayerLocation.name)
              ? (isEn
                  ? ` · Saved city: ${localizedPlaceName(prayerLocation.country ? `${prayerLocation.name}, ${prayerLocation.country}` : prayerLocation.name, isEn)} (${prayerLocation.timezone})`
                  : ` · المدينة المحفوظة: ${localizedPlaceName(prayerLocation.country ? `${prayerLocation.name}، ${prayerLocation.country}` : prayerLocation.name, isEn)} (${prayerLocation.timezone})`)
              : ''}
          </span>
          {shouldShowLocationError(central.status, central.error) && <span className="muted small"> {central.error}</span>}
        </div>
        {central.status === 'ready' && <span className="task-push-ok"><CheckCircle2 size={15}/> {isEn ? 'Active' : 'نشط'}</span>}
      </div>
      <div className="qibla-actions">
        <button type="button" className="soft-btn" onClick={() => void handleLocate()} disabled={busy || central.status === 'locating'}>
          <MapPin size={16}/> {central.status === 'locating' || busy ? (isEn ? 'Detecting…' : 'جارٍ التحديد…') : (isEn ? 'Detect My Location' : 'تحديد موقعي الآن')}
        </button>
        {central.status === 'denied' && Capacitor.isNativePlatform() && (
          <button type="button" className="soft-btn" onClick={() => void handleOpenSettings()}>
            <Settings2 size={16}/> {isEn ? 'Open App Settings' : 'فتح إعدادات التطبيق'}
          </button>
        )}
        <button type="button" className="soft-btn" onClick={() => setShowPicker((v) => !v)}>
          <Search size={16}/> {isEn ? 'Choose City Manually' : 'اختيار مدينة يدويًا'}
        </button>
        {central.manual && (
          <button type="button" className="soft-btn" onClick={() => { central.clearManual(); notify?.(isEn ? 'Switched back to device location.' : 'عُدت إلى موقع الجهاز.'); }}>
            <RotateCcw size={16}/> {isEn ? 'Clear Manual City' : 'إلغاء المدينة اليدوية'}
          </button>
        )}
      </div>
      {showPicker && (
        <div className="qibla-picker">
          <input
            type="search"
            className="qibla-picker-input"
            placeholder={isEn ? 'Search for a city…' : 'ابحث عن مدينة…'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul className="qibla-picker-list">
            {filtered.map((c) => (
              <li key={`${c.name}-${c.country}`}>
                <button
                  type="button"
                  onClick={() => {
                    central.setManual(c.lat, c.lon, `${c.name}، ${c.country}`);
                    if (onPrayerLocation) {
                      const next = sanitizePrayerLocation({
                        name: isEn ? c.nameEn : c.name,
                        country: isEn ? c.countryEn : c.country,
                        latitude: c.lat,
                        longitude: c.lon,
                        timezone: c.tz,
                        method: prayerLocation?.method,
                        school: prayerLocation?.school,
                        highLatitude: prayerLocation?.highLatitude,
                        origin: 'manual',
                      });
                      if (next) onPrayerLocation(next);
                    }
                    setShowPicker(false);
                    setQuery('');
                    notify?.(isEn ? `Selected ${cityLabel(c.name, isEn)}, ${countryLabel(c.country, isEn)} — applied across the app.` : `تم اختيار ${c.name}، ${c.country} — ستُستخدم في كل أجزاء التطبيق`);
                  }}
                >
                  {cityLabel(c.name, isEn)} <small>{countryLabel(c.country, isEn)}</small>
                </button>
              </li>
            ))}
            {filtered.length === 0 && <li className="muted">{isEn ? 'No results.' : 'لا نتائج.'}</li>}
          </ul>
        </div>
      )}
      <LocationQuickModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        currentPrayerLocation={prayerLocation}
        onPrayerLocation={onPrayerLocation}
        notify={notify}
        initialIssue={modalIssue}
      />
    </div>
  );
}
