import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react';
import {
  AlertTriangle,
  Clock3,
  Globe,
  Loader2,
  MapPin,
  MapPinOff,
  MoonStar,
  RefreshCw,
  Search,
  Settings2,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import {
  isNativePlatform,
  openDeviceLocationSourceSettings,
  openLocationSettings,
} from '../../lib/device-location';
import {
  resolveApproximateWebLocation,
  shouldAutoFallbackOnWeb,
} from '../../lib/approx-location';
import {
  clearManualLocation,
  refreshDeviceLocation,
  setManualLocation,
} from '../../lib/location-store';
import {addAppResumeListener} from '../../lib/settings-opener';
import {QIBLA_CITIES, searchCities} from '../../lib/qibla-cities';
import {
  parseGeocodingResults,
  sanitizePrayerLocation,
  type PrayerLocation,
} from '../../prayer-location';
import {PRAYER_NAMES, type PrayerName} from '../../notifications/types';
import {useLocale} from '../../i18n/locale';
import {localizeLocationMessage} from '../../i18n/location-messages';
import '../../styles/prayer-gps-prompt.css';

const QUICK_CITY_NAMES_AR = ['صنعاء', 'القاهرة', 'الرياض', 'مكة المكرمة'] as const;

const PRAYER_NAME_EN: Record<PrayerName, string> = {
  'الفجر': 'Fajr',
  'الظهر': 'Dhuhr',
  'العصر': 'Asr',
  'المغرب': 'Maghrib',
  'العشاء': 'Isha',
};

const PRAYER_ICONS: Record<PrayerName, typeof Sun> = {
  'الفجر': Sunrise,
  'الظهر': Sun,
  'العصر': Clock3,
  'المغرب': Sunset,
  'العشاء': MoonStar,
};

type IssueKind = 'gps-off' | 'denied' | 'error' | null;

export interface PrayerGpsPromptProps {
  currentLocation?: PrayerLocation;
  onChange: (location?: PrayerLocation) => void;
  prayerTimes?: Record<string, string>;
  notify?: (message: string) => void;
}

export default function PrayerGpsPrompt({
  currentLocation,
  onChange,
  prayerTimes,
  notify,
}: PrayerGpsPromptProps) {
  const isEn = useLocale() === 'en';
  const native = isNativePlatform();

  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PrayerLocation[]>([]);
  const [searchMsg, setSearchMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [issueKind, setIssueKind] = useState<IssueKind>(null);
  const [waitingReturn, setWaitingReturn] = useState(false);
  const waitingReturnRef = useRef(false);
  const statusBoxRef = useRef<HTMLDivElement>(null);

  const quickCities = QUICK_CITY_NAMES_AR.map(name =>
    QIBLA_CITIES.find(city => city.name === name),
  )
    .filter((city): city is NonNullable<typeof city> => Boolean(city))
    .map<PrayerLocation>(city => ({
      name: isEn ? city.nameEn : city.name,
      country: isEn ? city.countryEn : city.country,
      latitude: city.lat,
      longitude: city.lon,
      timezone: city.tz,
    }));

  const applyApproximateWebFallback = useCallback(async (): Promise<boolean> => {
    const approx = await resolveApproximateWebLocation(isEn, currentLocation);
    if (!approx) return false;
    setManualLocation(approx.location.latitude, approx.location.longitude, approx.label);
    setStatusMsg('');
    setIssueKind(null);
    onChange(approx.location);
    notify?.(
      isEn
        ? `Approximate location set to ${approx.label} — you can change your city anytime.`
        : `تم تحديد موقعك التقريبي (${approx.label}) تلقائيًا — يمكنك تعديل المدينة في أي وقت.`,
    );
    return true;
  }, [currentLocation, isEn, notify, onChange]);

  const handleApproximateFallback = useCallback(async () => {
    setBusy(true);
    setIssueKind(null);
    setStatusMsg(isEn ? 'Detecting approximate location…' : 'جارٍ تحديد الموقع التقريبي…');
    try {
      const ok = await applyApproximateWebFallback();
      if (!ok) {
        setIssueKind('error');
        setStatusMsg(
          isEn
            ? 'Unable to detect your location automatically. Please choose your city below.'
            : 'تعذر تحديد موقعك تلقائيًا. اختر مدينتك يدويًا بالأسفل.',
        );
      }
    } finally {
      setBusy(false);
    }
  }, [applyApproximateWebFallback, isEn]);

  const handleDetect = useCallback(async () => {
    setBusy(true);
    setIssueKind(null);
    setWaitingReturn(false);
    waitingReturnRef.current = false;
    setStatusMsg(isEn ? 'Detecting your location…' : 'جارٍ تحديد موقعك…');
    try {
      clearManualLocation();
      const res = await refreshDeviceLocation({timeout: 12000, maximumAge: 600000});
      if (!res.ok) {
        if (!native && shouldAutoFallbackOnWeb(res)) {
          const applied = await applyApproximateWebFallback();
          if (applied) return;
        }
        if (res.servicesDisabled) {
          setIssueKind('gps-off');
          if (native) {
            waitingReturnRef.current = true;
            setWaitingReturn(true);
            const opened = await openDeviceLocationSourceSettings();
            if (opened) {
              setStatusMsg('');
              return;
            }
            waitingReturnRef.current = false;
            setWaitingReturn(false);
          }
          setStatusMsg(
            isEn
              ? 'Location Services (GPS) are turned off. Enable GPS in your phone settings, then return here.'
              : 'خدمة الموقع (GPS) متوقفة على جهازك. فعّلها من إعدادات الهاتف ثم عُد للتطبيق.',
          );
        } else if (res.reason === 'denied' || res.reason === 'permanently-denied') {
          setIssueKind('denied');
          if (native && res.reason === 'permanently-denied') {
            waitingReturnRef.current = true;
            setWaitingReturn(true);
            const opened = await openLocationSettings();
            if (opened) {
              setStatusMsg('');
              return;
            }
            waitingReturnRef.current = false;
            setWaitingReturn(false);
          }
          setStatusMsg(
            isEn
              ? 'Location permission is required. Allow access in settings, use automatic network/timezone detection, or pick your city below.'
              : 'يلزم السماح بالوصول للموقع، أو يمكنك التحديد التلقائي حسب الشبكة أو اختيار مدينتك يدويًا بالأسفل.',
          );
        } else {
          setIssueKind('error');
          setStatusMsg(res.message);
        }
        return;
      }
      const next = sanitizePrayerLocation({
        name: isEn ? 'Current Location' : 'موقعي الحالي',
        country: '',
        latitude: res.coords.latitude,
        longitude: res.coords.longitude,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        method: currentLocation?.method,
        school: currentLocation?.school,
        highLatitude: currentLocation?.highLatitude,
      });
      if (next) {
        setStatusMsg('');
        onChange(next);
        notify?.(
          isEn
            ? 'Location enabled — prayer times updated.'
            : 'تم تفعيل الموقع — تم تحديث مواقيت الصلاة بدقة.',
        );
      } else {
        setIssueKind('error');
        setStatusMsg(
          isEn
            ? 'Unable to detect your location. Please choose your city below.'
            : 'تعذر تحديد موقعك. اختر مدينتك يدويًا بالأسفل.',
        );
      }
    } finally {
      setBusy(false);
    }
  }, [applyApproximateWebFallback, currentLocation, isEn, native, notify, onChange]);

  useEffect(() => {
    if (!statusMsg && !waitingReturn) return;
    statusBoxRef.current?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  }, [statusMsg, waitingReturn]);

  useEffect(() => {
    return addAppResumeListener(() => {
      if (!waitingReturnRef.current) return;
      waitingReturnRef.current = false;
      setWaitingReturn(false);
      void handleDetect();
    });
  }, [handleDetect]);

  const handleOpenGpsSettings = async () => {
    waitingReturnRef.current = true;
    setWaitingReturn(true);
    const opened = await openDeviceLocationSourceSettings();
    if (!opened) {
      waitingReturnRef.current = false;
      setWaitingReturn(false);
      setStatusMsg(
        isEn
          ? 'Turn on Location (GPS) from Quick Settings, then tap Try Again.'
          : 'فعّل الموقع (GPS) من الإعدادات السريعة في هاتفك، ثم اضغط إعادة المحاولة.',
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
      setStatusMsg(
        isEn
          ? 'Open Phone Settings → Apps → Al-Rabbaniyyun → Permissions → Location.'
          : 'افتح إعدادات الهاتف ← التطبيقات ← الربانيون ← الأذونات ← الموقع.',
      );
    }
  };

  const chooseCity = (item: PrayerLocation) => {
    const next = sanitizePrayerLocation({
      ...item,
      method: currentLocation?.method,
      school: currentLocation?.school,
      highLatitude: currentLocation?.highLatitude,
    });
    if (!next) return;
    const label = next.country
      ? `${next.name}${isEn ? ', ' : '، '}${next.country}`
      : next.name;
    setManualLocation(next.latitude, next.longitude, label);
    onChange(next);
    setQuery('');
    setResults([]);
    setSearchMsg('');
    notify?.(
      isEn
        ? `Location set to ${label} — prayer times updated.`
        : `تم ضبط المدينة على ${label} — تم تحديث مواقيت الصلاة.`,
    );
  };

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchMsg(
        isEn ? 'Enter at least 2 characters of the city name.' : 'اكتب حرفين على الأقل من اسم المدينة.',
      );
      return;
    }
    setSearching(true);
    setSearchMsg('');
    const offlineFound: PrayerLocation[] = searchCities(trimmed)
      .slice(0, 8)
      .map(c => ({
        name: isEn ? c.nameEn : c.name,
        country: isEn ? c.countryEn : c.country,
        latitude: c.lat,
        longitude: c.lon,
        timezone: c.tz,
      }));
    if (offlineFound.length > 0) setResults(offlineFound);
    else setResults([]);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSearching(false);
      if (!offlineFound.length) {
        setSearchMsg(
          isEn
            ? 'No matching offline city found. Connect to search smaller towns.'
            : 'لم نجد المدينة في القائمة المحلية. اتصل بالإنترنت للبحث عن المدن الأصغر.',
        );
      }
      return;
    }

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
        ctrl ? {signal: ctrl.signal} : undefined,
      );
      if (!response.ok) throw new Error('Request failed');
      const found = parseGeocodingResults(await response.json());
      const merged = found.length > 0 ? found : offlineFound;
      setResults(merged);
      if (!merged.length) {
        setSearchMsg(
          isEn
            ? 'City not found. Try another spelling.'
            : 'لم نجد هذه المدينة. جرّب كتابتها بطريقة أخرى أو بالإنجليزية.',
        );
      }
    } catch {
      if (offlineFound.length > 0) {
        setResults(offlineFound);
        setSearchMsg('');
      } else {
        setSearchMsg(
          isEn
            ? 'Search unavailable right now. Check your connection.'
            : 'تعذر البحث الآن. تحقق من الاتصال بالإنترنت.',
        );
      }
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
      setSearching(false);
    }
  };

  return (
    <div className="pgp-root" data-testid="prayer-gps-prompt">
      {/* Section 1: Hero Location Enable Callout Card */}
      <section className="pgp-hero-card" aria-labelledby="pgp-hero-title">
        <div className="pgp-hero-badge-wrap" aria-hidden="true">
          <span className="pgp-hero-ring pgp-hero-ring-outer" />
          <span className="pgp-hero-ring pgp-hero-ring-inner" />
          <span className="pgp-hero-badge">
            <MapPinOff size={27} strokeWidth={2.1} />
          </span>
        </div>

        <h4 id="pgp-hero-title" className="pgp-hero-title">
          {isEn ? 'Enable Location (GPS)' : 'تفعيل تحديد الموقع (GPS)'}
        </h4>
        <p className="pgp-hero-desc">
          {isEn
            ? 'Please enable location services to update prayer times and Adhan accurately for your current location.'
            : 'يرجى تفعيل الموقع لتحديث مواقيت الصلاة والأذان بدقة حسب مكانك الحالي.'}
        </p>

        <button
          type="button"
          className="pgp-primary-btn"
          onClick={() => void handleDetect()}
          disabled={busy}
        >
          {busy ? (
            <>
              <Loader2 size={18} className="pgp-spin" aria-hidden="true" />
              <span>{isEn ? 'Detecting location…' : 'جارٍ تحديد الموقع…'}</span>
            </>
          ) : (
            <>
              <MapPin size={18} aria-hidden="true" />
              <span>{isEn ? 'Enable Location Now' : 'تفعيل الموقع الآن'}</span>
            </>
          )}
        </button>

        <p className="pgp-hero-caption">
          {isEn
            ? 'Helps calibrate prayer times accurately automatically'
            : 'يساعد في ضبط مواقيت الصلاة بدقة تلقائيًا'}
        </p>

        {waitingReturn && (
          <div ref={statusBoxRef} className="pgp-status-box is-waiting" role="status">
            {isEn
              ? 'Once you enable Location and return to the app, prayer times will update automatically.'
              : 'بمجرد تفعيل الموقع والعودة للتطبيق سيتم تحديث المواقيت تلقائيًا.'}
          </div>
        )}

        {statusMsg && !waitingReturn && (
          <div ref={statusBoxRef} className="pgp-status-box" role="status">
            <div>{localizeLocationMessage(statusMsg, isEn)}</div>
            {(issueKind === 'gps-off' || issueKind === 'denied' || issueKind === 'error') && (
              <div className="pgp-status-actions">
                {issueKind === 'gps-off' && native && (
                  <button
                    type="button"
                    className="pgp-status-btn is-primary"
                    onClick={() => void handleOpenGpsSettings()}
                  >
                    <Settings2 size={14} aria-hidden="true" />
                    <span>{isEn ? 'Open GPS Settings' : 'فتح إعدادات الموقع'}</span>
                  </button>
                )}
                {issueKind === 'denied' && native && (
                  <button
                    type="button"
                    className="pgp-status-btn is-primary"
                    onClick={() => void handleOpenAppSettings()}
                  >
                    <Settings2 size={14} aria-hidden="true" />
                    <span>{isEn ? 'Open App Permissions' : 'فتح أذونات التطبيق'}</span>
                  </button>
                )}
                {!native && (issueKind === 'denied' || issueKind === 'error') && (
                  <button
                    type="button"
                    className="pgp-status-btn is-primary"
                    onClick={() => void handleApproximateFallback()}
                    disabled={busy}
                  >
                    <Globe size={14} aria-hidden="true" />
                    <span>{isEn ? 'Auto-detect by Network' : 'تحديد تلقائي حسب الشبكة'}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="pgp-status-btn"
                  onClick={() => void handleDetect()}
                  disabled={busy}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>{isEn ? 'Try Again' : 'إعادة المحاولة'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section 2: Manual City Selection Alternative */}
      <section className="pgp-manual-section" aria-labelledby="pgp-manual-title">
        <div className="pgp-section-head">
          <h4 id="pgp-manual-title" className="pgp-section-title">
            {isEn ? 'Or select your city manually' : 'أو حدد مدينتك يدويًا'}
          </h4>
          <p className="pgp-section-subtitle">
            {isEn ? 'Or search and choose your city manually' : 'أو ابحث واختر مدينتك يدويًا'}
          </p>
        </div>

        <form
          className="pgp-search-form"
          onSubmit={event => void handleSearch(event)}
          role="search"
          aria-label={isEn ? 'Search city for prayer times' : 'البحث عن مدينة لمواقيت الصلاة'}
        >
          <div className="pgp-search-input-wrap">
            <Search size={16} className="pgp-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="pgp-search-input"
              value={query}
              maxLength={80}
              onChange={event => {
                setQuery(event.target.value);
                if (!event.target.value.trim()) {
                  setResults([]);
                  setSearchMsg('');
                }
              }}
              placeholder={
                isEn
                  ? 'Search your city… (e.g., Sanaa, Cairo, Riyadh)'
                  : 'ابحث عن مدينتك... (مثال: صنعاء، القاهرة، الرياض)'
              }
            />
          </div>
          <button type="submit" className="pgp-search-btn" disabled={searching}>
            {searching ? <Loader2 size={15} className="pgp-spin" aria-hidden="true" /> : (isEn ? 'Search' : 'بحث')}
          </button>
        </form>

        {searchMsg && (
          <p className="pgp-search-msg" role="status">
            {searchMsg}
          </p>
        )}

        <div className="pgp-chips-row" role="group" aria-label={isEn ? 'Popular cities' : 'مدن شائعة'}>
          {quickCities.map(city => (
            <button
              key={`${city.latitude},${city.longitude}`}
              type="button"
              className="pgp-chip"
              onClick={() => chooseCity(city)}
            >
              {city.name}
            </button>
          ))}
        </div>

        {results.length > 0 && (
          <ul className="pgp-results-list" aria-label={isEn ? 'Search results' : 'نتائج البحث'}>
            {results.map(item => (
              <li key={`${item.latitude},${item.longitude}`}>
                <button
                  type="button"
                  className="pgp-result-btn"
                  onClick={() => chooseCity(item)}
                >
                  <MapPin size={15} aria-hidden="true" />
                  <span>
                    {item.name}
                    {item.country ? `${isEn ? ', ' : '، '}${item.country}` : ''}
                  </span>
                  <small>{item.timezone}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Section 3: Current Approximate Times Preview */}
      <section className="pgp-times-section" aria-labelledby="pgp-times-title">
        <h4 id="pgp-times-title" className="pgp-section-title">
          {isEn ? 'Current times (automatic / approximate)' : 'المواقيت الحالية (تلقائية / تقريبية)'}
        </h4>
        <div className="pgp-times-card">
          <ul className="pgp-times-grid" aria-label={isEn ? "Today's approximate prayer times" : 'مواقيت الصلوات التقريبية اليوم'}>
            {PRAYER_NAMES.map(name => {
              const Icon = PRAYER_ICONS[name];
              const isGold = name === 'الظهر' || name === 'العصر' || name === 'المغرب';
              const value = prayerTimes?.[name] || '—';
              return (
                <li key={name} className="pgp-time-col">
                  <Icon
                    size={18}
                    className={`pgp-time-icon${isGold ? ' is-gold' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="pgp-time-label">{isEn ? (PRAYER_NAME_EN[name] ?? name) : name}</span>
                  <strong className="pgp-time-value" dir="ltr">{value}</strong>
                </li>
              );
            })}
          </ul>
          <div className="pgp-warning-pill" role="note">
            <AlertTriangle size={14} aria-hidden="true" />
            <span>
              {isEn
                ? 'Times may differ if location services are not enabled'
                : 'قد تختلف المواقيت إذا لم يتم تفعيل الموقع'}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
