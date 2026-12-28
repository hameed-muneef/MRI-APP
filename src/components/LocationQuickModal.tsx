import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Compass,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import { useBackHandler } from '../navigation/useBackHandler';
import { useFocusTrap } from '../navigation/useFocusTrap';
import {
  isNativePlatform,
  openDeviceLocationSourceSettings,
  openLocationSettings,
  type LocationResult,
} from '../lib/device-location';
import {
  clearManualLocation,
  refreshDeviceLocation,
  setManualLocation,
} from '../lib/location-store';
import { addAppResumeListener } from '../lib/settings-opener';
import { searchCities } from '../lib/qibla-cities';
import {
  parseGeocodingResults,
  sanitizePrayerLocation,
  type PrayerLocation,
} from '../prayer-location';
import { useLocale } from '../i18n/locale';
import { localizeLocationMessage } from '../i18n/location-messages';

export type LocationModalIssue =
  | { kind: 'gps-off'; message?: string }
  | { kind: 'denied'; message?: string }
  | { kind: 'error'; message?: string }
  | null;

export function locationResultToIssue(res: LocationResult): LocationModalIssue {
  if (res.ok) return null;
  if (res.servicesDisabled) {
    return { kind: 'gps-off', message: res.message };
  }
  if (res.reason === 'denied' || res.reason === 'permanently-denied') {
    return { kind: 'denied', message: res.message };
  }
  return { kind: 'error', message: res.message };
}

export interface LocationQuickModalProps {
  open: boolean;
  onClose: () => void;
  currentPrayerLocation?: PrayerLocation;
  onPrayerLocation?: (location?: PrayerLocation) => void;
  notify?: (message: string) => void;
  initialIssue?: LocationModalIssue;
}

function offlineCitiesToLocations(query: string, isEn: boolean): PrayerLocation[] {
  return searchCities(query)
    .slice(0, query.trim() ? 8 : 6)
    .map((c) => ({
      name: isEn ? c.nameEn : c.name,
      country: isEn ? c.countryEn : c.country,
      latitude: c.lat,
      longitude: c.lon,
      timezone: c.tz,
    }));
}

export default function LocationQuickModal({
  open,
  onClose,
  currentPrayerLocation,
  onPrayerLocation,
  notify,
  initialIssue = null,
}: LocationQuickModalProps) {
  const isEn = useLocale() === 'en';
  const native = isNativePlatform();

  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<LocationModalIssue>(initialIssue);
  const [query, setQuery] = useState('');
  const [onlineResults, setOnlineResults] = useState<PrayerLocation[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [waitingReturn, setWaitingReturn] = useState(false);
  const waitingReturnRef = useRef(false);

  useBackHandler(onClose, open);
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, open);

  useEffect(() => {
    if (open) {
      setIssue(initialIssue ?? null);
      setSearchError('');
    } else {
      setQuery('');
      setOnlineResults(null);
      setSearchError('');
      setBusy(false);
      setWaitingReturn(false);
      waitingReturnRef.current = false;
    }
  }, [open, initialIssue]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleAutoDetect = useCallback(async () => {
    setBusy(true);
    setWaitingReturn(false);
    waitingReturnRef.current = false;
    setIssue(null);
    try {
      clearManualLocation();
      const res = await refreshDeviceLocation({ timeout: 15000 });
      if (!res.ok) {
        if (!native) {
          const { resolveApproximateWebLocation, shouldAutoFallbackOnWeb } = await import('../lib/approx-location');
          if (shouldAutoFallbackOnWeb(res)) {
            const approx = await resolveApproximateWebLocation(isEn, currentPrayerLocation);
            if (approx) {
              setManualLocation(approx.location.latitude, approx.location.longitude, approx.label);
              onPrayerLocation?.(approx.location);
              notify?.(
                isEn
                  ? `Approximate location set to ${approx.label} — you can change your city anytime.`
                  : `تم تحديد موقعك التقريبي (${approx.label}) تلقائيًا — يمكنك تعديل المدينة في أي وقت.`,
              );
              onClose();
              return;
            }
          }
        }
        setIssue(locationResultToIssue(res));
        return;
      }
      const next = sanitizePrayerLocation({
        name: isEn ? 'Current Location' : 'موقعي الحالي',
        country: '',
        latitude: res.coords.latitude,
        longitude: res.coords.longitude,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        method: currentPrayerLocation?.method,
        school: currentPrayerLocation?.school,
        highLatitude: currentPrayerLocation?.highLatitude,
      });
      if (next && onPrayerLocation) {
        onPrayerLocation(next);
      }
      notify?.(
        isEn
          ? 'Location enabled — prayer times, Qibla, and nearby mosques are ready.'
          : 'تم تفعيل الموقع — مواقيت الصلاة والقبلة والمساجد جاهزة الآن.',
      );
      onClose();
    } finally {
      setBusy(false);
    }
  }, [currentPrayerLocation, isEn, native, notify, onClose, onPrayerLocation]);

  useEffect(() => {
    if (!open) return;
    return addAppResumeListener(() => {
      if (!waitingReturnRef.current) return;
      waitingReturnRef.current = false;
      setWaitingReturn(false);
      void handleAutoDetect();
    });
  }, [open, handleAutoDetect]);

  const handleOpenGpsSettings = async () => {
    waitingReturnRef.current = true;
    setWaitingReturn(true);
    const opened = await openDeviceLocationSourceSettings();
    if (!opened) {
      waitingReturnRef.current = false;
      setWaitingReturn(false);
      notify?.(
        isEn
          ? 'Turn on Location (GPS) from your phone Quick Settings, then tap Retry.'
          : 'فعّل الموقع (GPS) من شريط الإعدادات السريعة في هاتفك، ثم اضغط إعادة المحاولة.',
      );
    }
  };

  const handleOpenAppSettings = async () => {
    waitingReturnRef.current = true;
    setWaitingReturn(true);
    const opened = await openLocationSettings();
    if (!opened) {
      waitingReturnRef.current = false;
      setWaitingReturn(false);
      notify?.(
        isEn
          ? 'Open Phone Settings → Apps → Al-Rabbaniyyun → Permissions → Location.'
          : 'افتح إعدادات الهاتف ← التطبيقات ← الربانيون ← الأذونات ← الموقع.',
      );
    }
  };

  const offlineMatches = useMemo(
    () => offlineCitiesToLocations(query, isEn),
    [query, isEn],
  );

  const visibleCities = onlineResults ?? offlineMatches;

  const handleSearchSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setOnlineResults(null);
      setSearchError(
        isEn ? 'Type at least 2 letters of your city.' : 'اكتب حرفين على الأقل من اسم مدينتك.',
      );
      return;
    }
    setSearchError('');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setOnlineResults(null);
      if (offlineMatches.length === 0) {
        setSearchError(
          isEn
            ? 'No offline match found. Connect to search smaller towns.'
            : 'لم نجد المدينة في القائمة المحلية. اتصل بالإنترنت للبحث عن المدن الأصغر.',
        );
      }
      return;
    }
    setSearching(true);
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 4500) : undefined;
    try {
      const params = new URLSearchParams({
        name: trimmed,
        count: '8',
        language: isEn ? 'en' : 'ar',
        format: 'json',
      });
      const response = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?${params}`,
        ctrl ? { signal: ctrl.signal } : undefined,
      );
      if (!response.ok) throw new Error('Request failed');
      const found = parseGeocodingResults(await response.json());
      if (found.length > 0) {
        setOnlineResults(found);
      } else if (offlineMatches.length > 0) {
        setOnlineResults(null);
      } else {
        setOnlineResults([]);
        setSearchError(
          isEn
            ? 'City not found. Try another spelling.'
            : 'لم نجد هذه المدينة. جرّب كتابتها بطريقة أخرى.',
        );
      }
    } catch {
      setOnlineResults(null);
      if (offlineMatches.length === 0) {
        setSearchError(
          isEn
            ? 'Could not search online right now.'
            : 'تعذر البحث عبر الإنترنت الآن.',
        );
      }
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
      setSearching(false);
    }
  };

  const handleSelectCity = (city: PrayerLocation) => {
    const next = sanitizePrayerLocation({
      ...city,
      method: currentPrayerLocation?.method,
      school: currentPrayerLocation?.school,
      highLatitude: currentPrayerLocation?.highLatitude,
    });
    if (!next) return;
    const label = next.country
      ? `${next.name}${isEn ? ', ' : '، '}${next.country}`
      : next.name;
    setManualLocation(next.latitude, next.longitude, label);
    onPrayerLocation?.(next);
    notify?.(
      isEn
        ? `Location set to ${label} — prayer times updated.`
        : `تم ضبط الموقع على ${label} — تم تحديث مواقيت الصلاة.`,
    );
    onClose();
  };

  if (!open) return null;

  const modalContent = (
    <div
      className="loc-modal-backdrop"
      onClick={onClose}
      data-testid="location-quick-modal-backdrop"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="loc-modal-card"
        dir={isEn ? 'ltr' : 'rtl'}
        role="dialog"
        aria-modal="true"
        aria-labelledby="loc-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="loc-modal-head">
          <div className="loc-modal-title-wrap">
            <span className="loc-modal-badge" aria-hidden="true">
              <MapPin size={20} />
            </span>
            <div>
              <h2 id="loc-modal-title">
                {isEn ? 'Set Location for Prayer Times' : 'ضبط الموقع لمواقيت الصلاة'}
              </h2>
              <p className="loc-modal-subtitle">
                {isEn
                  ? 'Prayer times, Adhan, Qibla, and nearby mosques'
                  : 'لمواقيت الصلاة والأذان والقبلة والمساجد القريبة'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="loc-modal-close"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'إغلاق'}
          >
            <X size={18} />
          </button>
        </div>

        <button
          type="button"
          className="loc-modal-primary"
          onClick={() => void handleAutoDetect()}
          disabled={busy}
        >
          {busy ? (
            <>
              <Loader2 size={18} className="loc-modal-spin" aria-hidden="true" />
              <span>{isEn ? 'Detecting your location…' : 'جارٍ تحديد موقعك…'}</span>
            </>
          ) : (
            <>
              <Navigation size={18} aria-hidden="true" />
              <span>{isEn ? 'Enable Location Automatically' : 'تفعيل الموقع تلقائيًا'}</span>
            </>
          )}
        </button>

        {waitingReturn && (
          <div className="loc-modal-waiting" role="status">
            <Compass size={15} aria-hidden="true" />
            <span>
              {isEn
                ? 'Once you enable Location and return here, prayer times will update automatically.'
                : 'بمجرد تفعيل الموقع والعودة للتطبيق سيتم ضبط المواقيت تلقائيًا.'}
            </span>
          </div>
        )}

        {issue && (
          <div className={`loc-modal-issue is-${issue.kind}`} role="alert">
            <div className="loc-modal-issue-head">
              <AlertTriangle size={17} aria-hidden="true" />
              <strong>
                {issue.kind === 'gps-off'
                  ? (isEn ? 'Location Services (GPS) are off' : 'خدمة الموقع (GPS) متوقفة')
                  : issue.kind === 'denied'
                    ? (isEn ? 'Location permission is required' : 'يلزم السماح بالوصول للموقع')
                    : (isEn ? 'Could not detect location' : 'تعذر تحديد الموقع')}
              </strong>
            </div>
            <p className="loc-modal-issue-body">
              {issue.kind === 'gps-off'
                ? (isEn
                    ? 'Turn on Location (GPS) in your phone settings, then return here and we will detect your city automatically.'
                    : 'فعّل خدمة الموقع (GPS) في هاتفك ثم عُد للتطبيق وسنضبط مواقيت الصلاة تلقائيًا.')
                : issue.kind === 'denied'
                  ? native
                    ? (isEn
                        ? 'Tap below to open app permissions and allow Location, or pick your city from the list below.'
                        : 'اضغط أدناه لفتح أذونات التطبيق والسماح بالموقع، أو اختر مدينتك يدويًا من الأسفل.')
                    : (isEn
                        ? 'Allow Location from your browser address bar, or pick your city from the list below.'
                        : 'اسمح بالموقع من أيقونة القفل في شريط المتصفح، أو اختر مدينتك يدويًا من الأسفل.')
                  : localizeLocationMessage(
                      issue.message ?? (isEn ? 'Unable to detect your location.' : 'تعذر تحديد موقعك.'),
                      isEn,
                    )}
            </p>
            <div className="loc-modal-issue-actions">
              {issue.kind === 'gps-off' && native && (
                <button
                  type="button"
                  className="loc-modal-issue-btn primary"
                  onClick={() => void handleOpenGpsSettings()}
                >
                  <Settings2 size={15} aria-hidden="true" />
                  <span>{isEn ? 'Open Location (GPS) Settings' : 'فتح إعدادات الموقع (GPS)'}</span>
                </button>
              )}
              {issue.kind === 'denied' && native && (
                <button
                  type="button"
                  className="loc-modal-issue-btn primary"
                  onClick={() => void handleOpenAppSettings()}
                >
                  <Settings2 size={15} aria-hidden="true" />
                  <span>{isEn ? 'Open App Permissions' : 'فتح أذونات التطبيق'}</span>
                </button>
              )}
              <button
                type="button"
                className="loc-modal-issue-btn"
                onClick={() => void handleAutoDetect()}
                disabled={busy}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>{isEn ? 'Try Again' : 'المحاولة مرة أخرى'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="loc-modal-divider" aria-hidden="true">
          <span>{isEn ? 'Or choose your city manually' : 'أو اختر مدينتك يدويًا'}</span>
        </div>

        <form className="loc-modal-search" onSubmit={(e) => void handleSearchSubmit(e)} role="search">
          <div className="loc-modal-input-wrap">
            <Search size={16} className="loc-modal-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={query}
              maxLength={80}
              onChange={(event) => {
                setQuery(event.target.value);
                setOnlineResults(null);
                setSearchError('');
              }}
              placeholder={isEn ? 'Search city (e.g., Makkah, Cairo, London)' : 'ابحث عن مدينتك (مثل: الرياض، القاهرة، صنعاء)'}
              aria-label={isEn ? 'Search for your city' : 'ابحث عن مدينتك'}
            />
          </div>
          {query.trim().length >= 2 && (
            <button type="submit" className="loc-modal-search-btn" disabled={searching}>
              {searching ? <Loader2 size={15} className="loc-modal-spin" /> : (isEn ? 'Search' : 'بحث')}
            </button>
          )}
        </form>

        {searchError && (
          <p className="loc-modal-search-msg" role="status">
            {searchError}
          </p>
        )}

        <ul className="loc-modal-results" aria-label={isEn ? 'Cities' : 'المدن'}>
          {visibleCities.map((city) => (
            <li key={`${city.name}-${city.country}-${city.latitude}-${city.longitude}`}>
              <button
                type="button"
                className="loc-modal-city-btn"
                onClick={() => handleSelectCity(city)}
              >
                <MapPin size={15} className="loc-modal-city-pin" aria-hidden="true" />
                <span className="loc-modal-city-name">{city.name}</span>
                {city.country && <small className="loc-modal-city-country">{city.country}</small>}
              </button>
            </li>
          ))}
          {visibleCities.length === 0 && !searching && !searchError && (
            <li className="loc-modal-empty">
              {isEn ? 'Press Search to look up smaller towns online.' : 'اضغط «بحث» للبحث عن المدن الأصغر عبر الإنترنت.'}
            </li>
          )}
        </ul>
      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalContent, document.body)
    : modalContent;
}
