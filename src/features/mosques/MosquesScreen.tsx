import { useEffect, useState, type CSSProperties } from 'react';
import { Capacitor } from '@capacitor/core';
import { Car, Footprints, LocateFixed, MapPin, RefreshCw, ShieldCheck, SlidersHorizontal, WifiOff } from 'lucide-react';
import { formatArabicDistance } from '../../lib/geo';
import { describeLocationSource } from '../../lib/location-source';
import { openAppSettings } from '../../lib/settings-opener';
import { MAX_RADIUS_METERS, MIN_RADIUS_METERS, RADIUS_OPTIONS, radiusFromSlider, sliderFromRadius, useNearbyMosques } from '../../hooks/useNearbyMosques';
import { useOnline } from '../../online';
import { useBackHandler } from '../../navigation/useBackHandler';
import { useEntitlement } from '../../subscription/useEntitlement';
import { canChangeMosqueLocation, visibleMosques } from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import type { QiblaCity } from '../../lib/qibla-cities';
import MosqueCard from './MosqueCard';
import { openMosqueDirections } from './maps-launcher';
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
  // بلا اشتراك: أقرب مسجد وحده، وتغيير الدولة أو المدينة يحتاج اشتراكًا.
  const canChangeLocation = canChangeMosqueLocation(entitlement.premium, entitlement.enforced);
  const [showPlans, setShowPlans] = useState(false);
  const [showManualPicker, setShowManualPicker] = useState(false);

  // إعادة ضبط عدد النتائج المعروضة عند تغيّر الموقع أو نطاق البحث كي يبدأ العرض دائمًا من المسجد الأقرب (#1)
  useEffect(() => {
    setVisibleCount(20);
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
  const isNative = Capacitor.isNativePlatform();

  const handleOpenSettings = async () => {
    const res = await openAppSettings();
    if (!res.opened) {
      notify?.('افتح إعدادات الهاتف ← التطبيقات ← الربانيون ← الأذونات ← الموقع.');
    }
  };

  const handleSelectCity = (city: QiblaCity) => {
    selectManualLocation(city.lat, city.lon, `${city.name}، ${city.country}`);
    setShowManualPicker(false);
    setCityQuery('');
    notify?.(`تم اختيار ${city.name}`);
  };

  const handleOpenMaps = async (mosque: NearbyMosque) => {
    if (!online) {
      notify?.('خرائط Google تحتاج اتصالًا بالإنترنت لفتح المسار، بينما قائمة المساجد تعمل بلا اتصال.');
    }
    const res = await openMosqueDirections(mosque.lat, mosque.lng, travelMode);
    if (!res.opened) {
      notify?.('تعذر فتح خرائط Google على هذا الجهاز. تأكد من تثبيت تطبيق الخريطة أو المتصفح.');
    }
  };

  const shownMosques = visibleMosques(mosques, entitlement.premium, entitlement.enforced);
  const farthestMeters = mosques.length > 0 ? mosques[mosques.length - 1].distanceMeters : 0;

  return (
    <div className="mosques-page" dir="rtl">
      <header className="mosques-header">
        <div className="mosques-header-lead">
          <span className="mosques-header-icon" aria-hidden="true">
            <MapPin size={19} />
          </span>
          <div className="mosques-header-main">
            <h1>المساجد القريبة</h1>
            <p>أقرب المساجد حسب موقعك مع المسافة والاتجاهات</p>
          </div>
        </div>
        <div className="mosques-privacy-note">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>موقعك على جهازك فقط</span>
        </div>
      </header>

      {!online && (
        <div className="mosques-offline-banner" role="status">
          <WifiOff size={18} aria-hidden="true" />
          <span>أنت غير متصل بالإنترنت: قائمة المساجد والمسافات تعمل محليًا، لكن خرائط Google تحتاج اتصالًا لعرض المسار.</span>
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
          message={geoError ?? 'لم يُسمح بالوصول إلى الموقع.'}
          canOpenSettings={isNative}
          onOpenSettings={handleOpenSettings}
          onRetry={requestGps}
          onToggleManual={toggleManualPicker}
        />
      )}

      {(stage === 'unsupported' || stage === 'geo-error') && !coords && (
        <PermissionDeniedCard
          message={geoError ?? 'تعذر تحديد الموقع.'}
          canOpenSettings={false}
          onOpenSettings={handleOpenSettings}
          onRetry={requestGps}
          onToggleManual={toggleManualPicker}
        />
      )}

      {stage === 'locating' && !coords && (
        <section className="panel mosque-locating-card" role="status">
          <p className="muted">جارٍ تحديد موقعك من الجهاز…</p>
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
            notify?.(`تم اختيار ${country.nameAr}`);
          }}
        />
      )}

      {coords && (
        <>
          <section className="mosques-controls" aria-label="إعدادات البحث عن المساجد">
            {/* 1. شريط الموقع النشط والإجراءات */}
            <div className="mosques-location-bar">
              <div className="mosques-location-info">
                <span className="mosques-location-source">
                  <LocateFixed size={15} aria-hidden="true" />
                  <strong>
                    {describeLocationSource({
                      source: coords.source === 'gps' ? 'device' : 'manual',
                      accuracy: coords.accuracy,
                      label: coords.label,
                    })}
                  </strong>
                </span>
                {coords.source === 'gps' && typeof coords.accuracy === 'number' && coords.accuracy > 0 && (
                  <span className="mosques-accuracy-meta">
                    دقة الموقع ±{formatArabicDistance(coords.accuracy)}
                  </span>
                )}
              </div>

              <div className="mosques-action-row">
                {coords.source === 'manual' ? (
                  <button
                    type="button"
                    className="soft-btn is-primary-soft"
                    onClick={() => requestGps()}
                    disabled={stage === 'locating'}
                  >
                    <LocateFixed size={15} aria-hidden="true" />
                    <span>استخدم موقعي</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="soft-btn is-primary-soft"
                    onClick={refresh}
                    disabled={loadingData || stage === 'locating'}
                  >
                    <RefreshCw size={15} aria-hidden="true" />
                    <span>تحديث موقعي</span>
                  </button>
                )}
                <button
                  type="button"
                  className="soft-btn"
                  onClick={toggleManualPicker}
                >
                  <SlidersHorizontal size={15} aria-hidden="true" />
                  <span>{showManualPicker ? 'إخفاء المدن' : 'تغيير المنطقة'}</span>
                </button>
              </div>
            </div>

            {/* 2. نطاق البحث */}
            <div className="mosques-control-section">
              <div className="mosques-section-head">
                <label htmlFor="mosque-radius-km">نطاق البحث</label>
                <span className="mosques-radius-readout">{formatArabicDistance(radiusMeters)}</span>
              </div>

              <div className="mosques-radius-group" role="group" aria-label="نطاق البحث السريع">
                {RADIUS_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`mosques-chip-btn ${radiusMeters === r ? 'active' : ''}`}
                    aria-pressed={radiusMeters === r}
                    onClick={() => setRadiusMeters(r)}
                  >
                    {formatArabicDistance(r)}
                  </button>
                ))}
              </div>

              <div className="mosques-radius-custom">
                <input
                  id="mosque-radius-km"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={sliderFromRadius(radiusMeters)}
                  style={{ '--mq-fill': `${sliderFromRadius(radiusMeters)}%` } as CSSProperties}
                  aria-valuetext={formatArabicDistance(radiusMeters)}
                  onChange={(e) => setRadiusMeters(radiusFromSlider(Number(e.target.value)))}
                />
                <div className="mosques-radius-num-wrap">
                  <input
                    type="number"
                    inputMode="decimal"
                    dir="ltr"
                    min={MIN_RADIUS_METERS / 1000}
                    max={MAX_RADIUS_METERS / 1000}
                    step={0.1}
                    value={Number((radiusMeters / 1000).toFixed(1))}
                    aria-label="المسافة بالكيلومتر، حتى 40 كم"
                    onChange={(e) => setRadiusMeters(Number(e.target.value) * 1000)}
                  />
                  <span>كم</span>
                </div>
              </div>
            </div>

            {/* 3. وسيلة التنقل وملخص النتائج */}
            <div className="mosques-footer-bar">
              <div className="mosques-mode-group" role="group" aria-label="وسيلة التنقل في خرائط Google">
                <button
                  type="button"
                  className={`mosques-chip-btn ${travelMode === 'walking' ? 'active' : ''}`}
                  onClick={() => setTravelMode('walking')}
                  aria-pressed={travelMode === 'walking'}
                >
                  <Footprints size={15} aria-hidden="true" />
                  <span>مشي</span>
                </button>
                <button
                  type="button"
                  className={`mosques-chip-btn ${travelMode === 'driving' ? 'active' : ''}`}
                  onClick={() => setTravelMode('driving')}
                  aria-pressed={travelMode === 'driving'}
                >
                  <Car size={15} aria-hidden="true" />
                  <span>سيارة</span>
                </button>
              </div>

              {!loadingData && !outsideRegion && !dataError && canChangeLocation && (
                <p className="mosques-results-summary">
                  {mosques.length > 0
                    ? `عُثر على ${mosques.length.toLocaleString('ar-EG-u-nu-latn')} مسجدًا · مرتّبة من الأقرب حتى ${formatArabicDistance(farthestMeters)}`
                    : `لا توجد نتائج ضمن ${formatArabicDistance(radiusMeters)}`}
                </p>
              )}
            </div>

            {coarseAccuracy && (
              <p className="mosques-notice warn" role="status">
                دقة تحديد الموقع حاليًا منخفضة، لذا قد تكون المسافات وترتيب الأقرب تقريبية؛ اضغط «تحديث موقعي» في مكان مفتوح لتحسين الدقة.
              </p>
            )}
            {!loadingData && mosques.length >= 1500 && (
              <p className="mosques-notice" role="status">
                منطقتك غنية بالمساجد: نعرض أقرب {mosques.length.toLocaleString('ar-EG-u-nu-latn')} مسجدًا، وأبعدها على بُعد {formatArabicDistance(farthestMeters)}.
              </p>
            )}
          </section>

          {loadingData && <MosquesSkeleton />}

          {!loadingData && dataError && (
            <section className="panel mosque-state-card warn" role="alert">
              <h2>تعذر تحميل بيانات المساجد</h2>
              <p>{dataError}</p>
              <div className="mosque-state-actions">
                <button type="button" className="primary" onClick={retrySearch}>
                  <RefreshCw size={16} aria-hidden="true" />
                  <span>إعادة المحاولة</span>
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
              <h2>لا توجد مساجد مسجّلة ضمن {formatArabicDistance(radiusMeters)}</h2>
              <p>جرّب توسيع نطاق البحث إلى مسافة أكبر أو اختيار مدينة قريبة.</p>
              <div className="mosque-state-actions">
                {radiusMeters < MAX_RADIUS_METERS && (
                  <button type="button" className="primary" onClick={widenRadius}>
                    توسيع النطاق
                  </button>
                )}
                <button type="button" className="soft-btn" onClick={openManualPicker}>
                  اختيار مدينة أو دولة
                </button>
              </div>
            </section>
          )}

          {!loadingData && !dataError && !outsideRegion && mosques.length > 0 && (
            <section className="mosques-list" aria-label="قائمة المساجد الأقرب">
              {shownMosques.slice(0, visibleCount).map((mosque, idx) => (
                <MosqueCard
                  key={mosque.id}
                  mosque={mosque}
                  rank={idx + 1}
                  travelMode={travelMode}
                  online={online}
                  onOpenMaps={handleOpenMaps}
                />
              ))}
              {canChangeLocation && shownMosques.length > visibleCount && (
                <button type="button" className="soft-btn mosques-load-more" onClick={() => setVisibleCount((n) => n + 20)}>
                  عرض المزيد ({(shownMosques.length - visibleCount).toLocaleString('ar-EG-u-nu-latn')} مسجدًا متبقيًا)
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
        <span>{meta?.attribution ?? '© مساهمو OpenStreetMap — قد تكون البيانات غير مكتملة'}</span>
        {meta?.dataDate && <span>تاريخ البيانات: {meta.dataDate}</span>}
        {onOpenLicenses && (
          <button type="button" className="link-btn" onClick={onOpenLicenses}>التراخيص والمصادر</button>
        )}
      </footer>
    </div>
  );
}
