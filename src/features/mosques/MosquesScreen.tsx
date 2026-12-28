import { useEffect, useState, type CSSProperties } from 'react';
import { Capacitor } from '@capacitor/core';
import { Car, ChevronDown, ChevronUp, Footprints, LocateFixed, RefreshCw, Search, SlidersHorizontal, WifiOff } from 'lucide-react';
import './mosques-refined-cards.css';
import './mosques-compact.css';
import { formatArabicDistance, formatMosqueCount } from '../../lib/geo';
import { describeLocationSource } from '../../lib/location-source';
import { openAppSettings, openLocationSourceSettings } from '../../lib/settings-opener';
import { useCentralLocation } from '../../hooks/useCentralLocation';
import { MAX_RADIUS_METERS, MIN_RADIUS_METERS, RADIUS_OPTIONS, radiusFromSlider, sliderFromRadius, useNearbyMosques } from '../../hooks/useNearbyMosques';
import { useOnline } from '../../online';
import { useBackHandler } from '../../navigation/useBackHandler';
import { useEntitlement } from '../../subscription/useEntitlement';
import { canChangeMosqueLocation, visibleMosques } from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import type { QiblaCity } from '../../lib/qibla-cities';
import { useLocale } from '../../i18n/locale';
import { cityLabel, countryLabel, localizedPlaceName } from '../../i18n/display-names';
import { localizeLocationMessage } from '../../i18n/location-messages';
import MosqueCard from './MosqueCard';
import { openMosqueDirections } from './maps-launcher';
import {
  dedupeNearbyMosques,
  loadFavoriteMosqueIds,
  saveFavoriteMosqueIds,
} from './mosques-helpers';
import {
  ManualRegionPicker,
  MosquesSkeleton,
  OutsideRegionCard,
  PermissionDeniedCard,
  PermissionPromptCard,
} from './MosquesStates';
import type { NearbyMosque } from './types';

interface MosquesScreenProps {
  notify?: (message: string) => void;
  onOpenLicenses?: () => void;
}

export default function MosquesScreen({ notify, onOpenLicenses }: MosquesScreenProps) {
  const isEn = useLocale() === 'en';
  const formatDist = (meters: number) => {
    if (!isEn) return formatArabicDistance(meters);
    if (meters < 1000) return `${Math.round(meters)} m`;
    const km = meters / 1000;
    return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
  };
  const online = useOnline();
  const [visibleCount, setVisibleCount] = useState(20);
  const {
    stage,
    geoError,
    coords,
    coarseAccuracy,
    radiusMeters,
    setRadiusMeters,
    widenRadius,
    travelMode,
    setTravelMode,
    mosques,
    totalWithinRadius,
    farthestMeters,
    meta,
    countriesList,
    outsideRegion,
    loadingData,
    dataError,
    requestGps,
    refresh,
    selectManualLocation,
    selectCountryFallback,
    retrySearch,
  } = useNearbyMosques();

  const entitlement = useEntitlement();
  const canChangeLocation = canChangeMosqueLocation(entitlement.premium, entitlement.enforced);
  const [showPlans, setShowPlans] = useState(false);
  const [showManualPicker, setShowManualPicker] = useState(false);
  const [showCustomRadius, setShowCustomRadius] = useState(false);
  const [mosqueQuery, setMosqueQuery] = useState('');
  const [favIds, setFavIds] = useState<Set<string>>(() => loadFavoriteMosqueIds());

  const toggleFavorite = (mosqueId: string) => {
    setFavIds((prev) => {
      const next = new Set(prev);
      if (next.has(mosqueId)) next.delete(mosqueId);
      else next.add(mosqueId);
      saveFavoriteMosqueIds(next);
      return next;
    });
  };

  useEffect(() => {
    setVisibleCount(20);
    setMosqueQuery('');
  }, [coords?.latitude, coords?.longitude, radiusMeters]);

  const openManualPicker = () => {
    if (!canChangeLocation) {
      setShowPlans(true);
      return;
    }
    setShowManualPicker(true);
  };
  const toggleManualPicker = () => {
    if (!canChangeLocation) {
      setShowPlans(true);
      return;
    }
    setShowManualPicker((v) => !v);
  };
  useBackHandler(() => setShowManualPicker(false), showManualPicker);
  const [cityQuery, setCityQuery] = useState('');
  const central = useCentralLocation();
  const isNative = Capacitor.isNativePlatform();

  const handleOpenSettings = async () => {
    const res = await openAppSettings();
    if (!res.opened) {
      notify?.(isEn
        ? 'Open Settings → Apps → Al-Rabbaniyyun → Permissions → Location.'
        : 'افتح إعدادات الهاتف ← التطبيقات ← الربانيون ← الأذونات ← الموقع.');
    }
  };

  const handleOpenGpsSettings = async () => {
    const res = await openLocationSourceSettings();
    if (!res.opened) {
      notify?.(isEn
        ? 'Turn on Location (GPS) from your phone Quick Settings, then retry.'
        : 'فعّل الموقع (GPS) من إعدادات هاتفك، ثم أعد المحاولة.');
    }
  };

  const handleSelectCity = (city: QiblaCity) => {
    selectManualLocation(city.lat, city.lon, `${city.name}، ${city.country}`);
    setShowManualPicker(false);
    setCityQuery('');
    notify?.(isEn ? `Selected ${cityLabel(city.name, true)}` : `تم اختيار ${city.name}`);
  };

  const handleOpenMaps = async (mosque: NearbyMosque) => {
    if (!online) {
      notify?.(isEn
        ? 'Google Maps requires an internet connection for routing, while the mosques list works offline.'
        : 'خرائط Google تحتاج اتصالًا بالإنترنت لفتح المسار، بينما قائمة المساجد تعمل بلا اتصال.');
    }
    const res = await openMosqueDirections(mosque.lat, mosque.lng, travelMode);
    if (!res.opened) {
      notify?.(isEn
        ? 'Unable to open Google Maps on this device. Please ensure a Maps app or browser is installed.'
        : 'تعذر فتح خرائط Google على هذا الجهاز. تأكد من تثبيت تطبيق الخريطة أو المتصفح.');
    }
  };

  const dedupedMosques = dedupeNearbyMosques(mosques);
  const shownMosques = visibleMosques(dedupedMosques, entitlement.premium, entitlement.enforced);
  const normalizedQuery = mosqueQuery.trim().toLowerCase();
  const filteredMosques = normalizedQuery
    ? shownMosques.filter((m) =>
        `${m.name} ${m.locationText ?? ''}`.toLowerCase().includes(normalizedQuery)
      )
    : shownMosques;
  // أبعد مسافة داخل النطاق المطلوب نفسه، لا أبعد عنصر معروض، حتى يصدق سطر الملخص مع النطاق المختار.
  const farthestShown = farthestMeters || (mosques.length > 0 ? mosques[mosques.length - 1].distanceMeters : 0);
  // القائمة تُقطع عند سقف الأمان فقط (مناطق كثيفة جدًا)، فنقول ذلك صراحة بدل رقم مضلِّل.
  const resultsTruncated = totalWithinRadius > mosques.length;
  const radiusKm = Number((radiusMeters / 1000).toFixed(1));

  // حقل المسافة: نص مسودّة يُثبَّت عند الخروج من الحقل أو Enter، فلا يُعاد تنسيقه مع كل ضغطة
  // (كان value رقمًا محسوبًا يمحو العلامة العشرية ويحوّل 12.5 إلى 125 أثناء الكتابة).
  const [radiusDraft, setRadiusDraft] = useState(() => String(radiusKm));
  useEffect(() => {
    setRadiusDraft(String(radiusKm));
  }, [radiusKm]);
  const commitRadiusDraft = () => {
    const km = Number(radiusDraft.replace(',', '.'));
    if (Number.isFinite(km) && km > 0) setRadiusMeters(Math.round(km * 1000));
    else setRadiusDraft(String(radiusKm));
  };

  return (
    <div className="mosques-page">
      <h1 className="sr-only">{isEn ? 'Nearby Mosques' : 'المساجد القريبة'}</h1>

      {!online && (
        <div className="mosques-offline-banner" role="status">
          <WifiOff size={18} aria-hidden="true" />
          <span>{isEn
            ? 'You are offline: mosque listings and distances work locally, while Google Maps directions require internet.'
            : 'أنت غير متصل بالإنترنت: قائمة المساجد والمسافات تعمل محليًا، لكن خرائط Google تحتاج اتصالًا لعرض المسار.'}</span>
        </div>
      )}

      {stage === 'prompt-explain' && !coords && (
        <PermissionPromptCard
          onAllowLocation={requestGps}
          onToggleManual={toggleManualPicker}
        />
      )}

      {stage === 'denied' && !coords && (
        <PermissionDeniedCard
          title={isEn ? 'Location Permission Disabled' : 'إذن الموقع غير مفعّل'}
          message={geoError ? localizeLocationMessage(geoError, isEn) : (isEn ? 'Location permission was not granted. Enable it in App Settings or select your city manually.' : 'لم يُمنح إذن الموقع للتطبيق. فعّله من إعدادات التطبيق أو اختر مدينتك يدويًا.')}
          canOpenSettings={isNative}
          settingsLabel={isEn ? 'Open App Settings' : 'فتح إعدادات التطبيق'}
          onOpenSettings={handleOpenSettings}
          onRetry={requestGps}
          onToggleManual={toggleManualPicker}
        />
      )}

      {(stage === 'unsupported' || stage === 'geo-error') && !coords && (
        <PermissionDeniedCard
          title={
            stage === 'geo-error' && central.servicesDisabled
              ? (isEn ? 'Location Services (GPS) Off' : 'خدمة الموقع (GPS) متوقفة')
              : (isEn ? 'Unable to Detect Location' : 'تعذر تحديد الموقع')
          }
          message={
            stage === 'geo-error' && central.servicesDisabled
              ? (isEn
                ? 'Location (GPS) is turned off on your device. Turn it on to see exact distances to the nearest mosques, or choose your city manually.'
                : 'خدمة الموقع (GPS) متوقفة على جهازك. فعّلها لعرض المساجد الأقرب لموقعك بدقة، أو اختر مدينتك يدويًا.')
              : (geoError ? localizeLocationMessage(geoError, isEn) : (isEn ? 'Unable to detect location.' : 'تعذر تحديد الموقع.'))
          }
          canOpenSettings={stage === 'geo-error' && Boolean(central.servicesDisabled) && isNative}
          settingsLabel={isEn ? 'Open Location (GPS) Settings' : 'فتح إعدادات الموقع (GPS)'}
          onOpenSettings={handleOpenGpsSettings}
          onRetry={requestGps}
          onToggleManual={toggleManualPicker}
        />
      )}

      {stage === 'locating' && !coords && (
        <section className="panel mosque-locating-card" role="status">
          <p className="muted">{isEn ? 'Detecting your device location…' : 'جارٍ تحديد موقعك من الجهاز…'}</p>
        </section>
      )}

      {!canChangeLocation && showPlans && (
        <SubscriptionPrompt reason="mosques" onClose={() => setShowPlans(false)} />
      )}

      {showManualPicker && (
        <ManualRegionPicker
          countries={countriesList}
          cityQuery={cityQuery}
          onCityQueryChange={setCityQuery}
          onSelectCity={handleSelectCity}
          onSelectCountry={(country) => {
            selectCountryFallback(country);
            setShowManualPicker(false);
            notify?.(isEn ? `Selected ${countryLabel(country.nameAr, true)}` : `تم اختيار ${country.nameAr}`);
          }}
        />
      )}

      {coords && (
        <>
          <section className="mq-controls" aria-label={isEn ? 'Mosque Search Settings' : 'إعدادات البحث عن المساجد'}>
            <div className="mq-status-row">
              <div className="mq-status-lead">
                <LocateFixed size={14} aria-hidden="true" />
                {coords.source === 'gps' && typeof coords.accuracy === 'number' && coords.accuracy > 100 ? (
                  <button
                    type="button"
                    className="mosque-gps-pill is-warn"
                    onClick={openManualPicker}
                  >
                    {isEn ? `Approx (±${Math.round(coords.accuracy)}m)` : `دقة تقريبية (±${Math.round(coords.accuracy)} م)`}
                  </button>
                ) : (
                  <span className="mq-status-label">
                    {isEn
                      ? (coords.source === 'gps'
                        ? (typeof coords.accuracy === 'number' && coords.accuracy > 0 ? `GPS ±${Math.round(coords.accuracy)}m` : 'GPS Location')
                        : (coords.label ? localizedPlaceName(coords.label, true) : 'Selected Location'))
                      : describeLocationSource({
                          source: coords.source === 'gps' ? 'device' : 'manual',
                          label: coords.label,
                        })}
                  </span>
                )}
              </div>

              <div className="mq-status-actions">
                <button
                  type="button"
                  className="mq-action-btn"
                  onClick={coords.source === 'manual' ? () => requestGps() : refresh}
                  disabled={loadingData || stage === 'locating'}
                >
                  {coords.source === 'manual' ? <LocateFixed size={13} aria-hidden="true" /> : <RefreshCw size={13} aria-hidden="true" />}
                  <span>{coords.source === 'manual' ? (isEn ? 'Use GPS' : 'موقعي (GPS)') : (isEn ? 'Refresh' : 'تحديث')}</span>
                </button>
                <button
                  type="button"
                  className="mq-action-btn"
                  onClick={toggleManualPicker}
                >
                  <SlidersHorizontal size={13} aria-hidden="true" />
                  <span>{isEn ? 'Region' : 'تغيير المنطقة'}</span>
                </button>
              </div>
            </div>

            <div className="mq-filter-row" role="group" aria-label={isEn ? 'Search radius and travel mode' : 'نطاق البحث ووسيلة التنقل'}>
              {RADIUS_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`mq-chip${radiusMeters === r ? ' is-active' : ''}`}
                  aria-pressed={radiusMeters === r}
                  onClick={() => setRadiusMeters(r)}
                >
                  {formatDist(r)}
                </button>
              ))}
              <button
                type="button"
                className={`mq-chip${showCustomRadius ? ' is-active' : ''}`}
                aria-expanded={showCustomRadius}
                onClick={() => setShowCustomRadius((v) => !v)}
              >
                <span>{isEn ? 'Custom' : 'تخصيص'}</span>
                {showCustomRadius ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
              </button>

              <div className="mq-mode-seg" role="group" aria-label={isEn ? 'Travel mode' : 'وسيلة التنقل'}>
                <button
                  type="button"
                  className={travelMode === 'walking' ? 'is-active' : ''}
                  onClick={() => setTravelMode('walking')}
                  aria-pressed={travelMode === 'walking'}
                >
                  <Footprints size={13} aria-hidden="true" />
                  <span>{isEn ? 'Walk' : 'مشي'}</span>
                </button>
                <button
                  type="button"
                  className={travelMode === 'driving' ? 'is-active' : ''}
                  onClick={() => setTravelMode('driving')}
                  aria-pressed={travelMode === 'driving'}
                >
                  <Car size={13} aria-hidden="true" />
                  <span>{isEn ? 'Drive' : 'سيارة'}</span>
                </button>
              </div>
            </div>

            {showCustomRadius && (
              <div className="mosques-custom-drawer">
                <div className="mosques-radius-custom">
                  <input
                    id="mosque-radius-km"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={sliderFromRadius(radiusMeters)}
                    style={{ '--mq-fill': `${sliderFromRadius(radiusMeters)}%` } as CSSProperties}
                    aria-valuetext={formatDist(radiusMeters)}
                    onChange={(e) => setRadiusMeters(radiusFromSlider(Number(e.target.value)))}
                  />
                  <div className="mosques-radius-num-wrap">
                    <input
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={radiusDraft}
                      aria-label={
                        isEn
                          ? `Distance in kilometers, from ${MIN_RADIUS_METERS / 1000} to ${MAX_RADIUS_METERS / 1000} km`
                          : `المسافة بالكيلومتر من ${MIN_RADIUS_METERS / 1000} إلى ${MAX_RADIUS_METERS / 1000} كم`
                      }
                      onChange={(e) => setRadiusDraft(e.target.value)}
                      onBlur={commitRadiusDraft}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                      }}
                    />
                    <span>{isEn ? 'km' : 'كم'}</span>
                  </div>
                </div>
              </div>
            )}

            {coords.source === 'manual' && (
              <p className="mosques-notice" role="status">
                {isEn
                  ? 'Distances are measured from the selected city center (approximate). Tap “Use GPS” for exact distances from your current spot.'
                  : 'المسافات محسوبة من مركز المدينة المختارة (تقريبية). اضغط «موقعي (GPS)» للترتيب الأقرب بدقة من موقعك الفعلي.'}
              </p>
            )}
            {coarseAccuracy && (
              <p className="mosques-notice warn" role="status">
                {isEn
                  ? 'Current location accuracy is low, so distances may be approximate; tap “Refresh Location” outdoors for better accuracy.'
                  : 'دقة تحديد الموقع حاليًا منخفضة، لذا قد تكون المسافات وترتيب الأقرب تقريبية؛ اضغط «تحديث موقعي» في مكان مفتوح لتحسين الدقة.'}
              </p>
            )}
            {!loadingData && resultsTruncated && (
              <p className="mosques-notice" role="status">
                {isEn
                  ? `This area is very dense: showing the nearest ${formatMosqueCount(mosques.length, 'en')}, up to ${formatDist(farthestShown)} away.`
                  : `منطقتك غنية بالمساجد: نعرض أقرب ${formatMosqueCount(mosques.length)}، وأبعدها على بُعد ${formatDist(farthestShown)}.`}
              </p>
            )}
          </section>

          {loadingData && <MosquesSkeleton />}

          {!loadingData && dataError && (
            <section className="panel mosque-state-card warn" role="alert">
              <h2>{isEn ? 'Unable to load mosque data' : 'تعذر تحميل بيانات المساجد'}</h2>
              <p>{localizeLocationMessage(dataError, isEn)}</p>
              <div className="mosque-state-actions">
                <button type="button" className="primary" onClick={retrySearch}>
                  <RefreshCw size={16} aria-hidden="true" />
                  <span>{isEn ? 'Retry' : 'إعادة المحاولة'}</span>
                </button>
              </div>
            </section>
          )}

          {!loadingData && !dataError && outsideRegion && (
            <OutsideRegionCard
              onToggleManual={openManualPicker}
              onRetryGps={requestGps}
            />
          )}

          {!loadingData && !dataError && !outsideRegion && mosques.length === 0 && (
            <section className="panel mosque-state-card" role="status">
              <h2>{isEn ? `No recorded mosques within ${formatDist(radiusMeters)}` : `لا توجد مساجد مسجّلة ضمن ${formatDist(radiusMeters)}`}</h2>
              <p>{isEn ? 'Try widening the search radius or choosing a nearby city.' : 'جرّب توسيع نطاق البحث إلى مسافة أكبر أو اختيار مدينة قريبة.'}</p>
              <div className="mosque-state-actions">
                {radiusMeters < MAX_RADIUS_METERS && (
                  <button
                    type="button"
                    className="primary"
                    onClick={() => (radiusMeters < 5000 ? setRadiusMeters(5000) : widenRadius())}
                  >
                    {radiusMeters < 5000
                      ? (isEn ? 'Expand to 5 km' : 'توسيع النطاق إلى 5 كم')
                      : (isEn ? 'Widen Radius' : 'توسيع النطاق')}
                  </button>
                )}
                <button type="button" className="soft-btn" onClick={openManualPicker}>
                  {isEn ? 'Select City or Country' : 'اختيار مدينة أو دولة'}
                </button>
              </div>
            </section>
          )}

          {!loadingData && !dataError && !outsideRegion && mosques.length > 0 && (
            <section className="mq-list" aria-label={isEn ? 'Nearest Mosques List' : 'قائمة المساجد الأقرب'}>
              {canChangeLocation && (
                <div className="mq-meta-row">
                  <strong>
                    {isEn
                      ? `${formatMosqueCount(totalWithinRadius, 'en')} • nearest first`
                      : `${formatMosqueCount(totalWithinRadius)} • مرتبة بالأقرب`}
                  </strong>
                  <span>{isEn ? '✓ Works offline' : '✓ يعمل بدون إنترنت'}</span>
                </div>
              )}

              {canChangeLocation && shownMosques.length > 5 && (
                <div className="mq-search-wrap">
                  <Search className="mq-search-icon" size={15} aria-hidden="true" />
                  <input
                    type="search"
                    className="mq-search-input"
                    value={mosqueQuery}
                    onChange={(e) => setMosqueQuery(e.target.value)}
                    placeholder={isEn ? 'Search mosque name or area…' : 'ابحث باسم المسجد أو الحي…'}
                    aria-label={isEn ? 'Filter mosques by name' : 'تصفية المساجد بالاسم'}
                  />
                </div>
              )}

              {filteredMosques.length === 0 ? (
                <section className="panel mosque-state-card" role="status">
                  <h2>{isEn ? 'No matching mosques' : 'لا توجد مساجد مطابقة'}</h2>
                  <p>{isEn ? 'Try a different keyword or clear the filter.' : 'جرّب كلمة أخرى أو امسح البحث لعرض كل المساجد القريبة.'}</p>
                </section>
              ) : (
                filteredMosques.slice(0, visibleCount).map((mosque) => {
                  const rank = shownMosques.findIndex((m) => m.id === mosque.id) + 1;
                  return (
                    <MosqueCard
                      key={mosque.id}
                      mosque={mosque}
                      rank={rank}
                      travelMode={travelMode}
                      online={online}
                      isFavorite={favIds.has(mosque.id)}
                      onToggleFavorite={toggleFavorite}
                      onOpenMaps={handleOpenMaps}
                    />
                  );
                })
              )}
              {canChangeLocation && filteredMosques.length > visibleCount && (
                <button type="button" className="soft-btn mosques-load-more" onClick={() => setVisibleCount((n) => n + 20)}>
                  {isEn
                    ? `Show more · ${formatMosqueCount(filteredMosques.length - visibleCount, 'en')} left`
                    : `عرض المزيد · باقي ${formatMosqueCount(filteredMosques.length - visibleCount)}`}
                </button>
              )}
            </section>
          )}

          {!showPlans && !canChangeLocation && !loadingData && !dataError && !outsideRegion && mosques.length > 0 && (
            <SubscriptionPrompt reason="mosques" />
          )}
        </>
      )}

      <footer className="mosques-attribution">
        <span>{isEn ? '© OpenStreetMap contributors — data may be incomplete' : (meta?.attribution ?? '© مساهمو OpenStreetMap — قد تكون البيانات غير مكتملة')}</span>
        {meta?.dataDate && <span>{isEn ? `Data date: ${meta.dataDate}` : `تاريخ البيانات: ${meta.dataDate}`}</span>}
        {onOpenLicenses && (
          <button type="button" className="link-btn" onClick={onOpenLicenses}>{isEn ? 'Licenses & Sources' : 'التراخيص والمصادر'}</button>
        )}
      </footer>
    </div>
  );
}
