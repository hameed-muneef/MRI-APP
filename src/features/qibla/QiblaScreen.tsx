// src/features/qibla/QiblaScreen.tsx
import { useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Compass, MapPin, RotateCcw, Settings2, X } from 'lucide-react';
import { useGeolocation, type GeoStatus } from '../../hooks/useGeolocation';
import { useCentralLocation } from '../../hooks/useCentralLocation';
import { useBackHandler } from '../../navigation/useBackHandler';
import { useCompassHeading } from '../../hooks/useCompassHeading';
import { qiblaBearing, distanceToKaabaKm, turnInstruction, bearingToCardinal, qiblaAlignedSignal } from '../../lib/qibla';
import { findNearestCity, searchCities, type QiblaCity } from '../../lib/qibla-cities';
import { describeLocationSource } from '../../lib/location-source';
import { useLocale } from '../../i18n/locale';
import CompassDial from './CompassDial';
import {cityLabel, countryLabel, localizedPlaceName} from '../../i18n/display-names';
import {localizeLocationMessage} from '../../i18n/location-messages';

interface Props { notify?: (t: string) => void; }

const QIBLA_STEPS_KEY = 'rabbani-qibla-steps-dismissed-v1';

const CARDINAL_EN: Record<string, string> = {
  'شمال': 'North',
  'شمال شرق': 'Northeast',
  'شرق': 'East',
  'جنوب شرق': 'Southeast',
  'جنوب': 'South',
  'جنوب غرب': 'Southwest',
  'غرب': 'West',
  'شمال غرب': 'Northwest',
};

export default function QiblaScreen({ notify }: Props) {
  const isEn = useLocale() === 'en';
  const cardinal = (deg: number) => {
    const ar = bearingToCardinal(deg);
    return isEn ? (CARDINAL_EN[ar] ?? ar) : ar;
  };
  const geo = useGeolocation(true);
  const central = useCentralLocation();
  const manualCity = central.manual
    ? { name: central.manual.label, lat: central.manual.latitude, lon: central.manual.longitude }
    : null;
  const [query, setQuery] = useState('');
  const [showPicker, setShowPicker] = useState(false);
  const [digitalOnly, setDigitalOnly] = useState(false);
  const [showSteps, setShowSteps] = useState(() => {
    try { return localStorage.getItem(QIBLA_STEPS_KEY) !== '1'; } catch { return true; }
  });
  const dismissSteps = () => {
    try { localStorage.setItem(QIBLA_STEPS_KEY, '1'); } catch { /* ignore */ }
    setShowSteps(false);
  };
  useBackHandler(() => setShowPicker(false), showPicker);

  const effectiveLat = manualCity ? manualCity.lat : (geo.coords?.latitude ?? null);
  const effectiveLon = manualCity ? manualCity.lon : (geo.coords?.longitude ?? null);
  const coords = useMemo(
    () => (effectiveLat !== null && effectiveLon !== null ? { latitude: effectiveLat, longitude: effectiveLon } : null),
    [effectiveLat, effectiveLon],
  );

  const compass = useCompassHeading(true, coords);

  // null = إحداثيات مش صالحة: مفيش اتجاه قبلة نقدر نقوله بثقة (مش «شمال» بهدوء)
  const qibla = useMemo(() => (coords ? qiblaBearing(coords.latitude, coords.longitude) : null), [coords]);
  const distance = useMemo(() => (coords ? distanceToKaabaKm(coords.latitude, coords.longitude) : 0), [coords]);
  const nearest = useMemo(
    () => (coords && !manualCity ? findNearestCity(coords.latitude, coords.longitude) : null),
    [coords, manualCity],
  );

  const hasLocation = coords !== null;
  const liveReliableHeading = compass.isReliable ? compass.heading : null;
  const turn = useMemo(
    () => (liveReliableHeading === null || !hasLocation || qibla === null ? null : turnInstruction(liveReliableHeading, qibla)),
    [liveReliableHeading, qibla, hasLocation],
  );
  // التأكيد («أنت على القبلة» + الاهتزاز) بيتوقف على دقة المستشعر المعلنة:
  // لو الخطأ المعلن أكبر من 10° المستشعر نفسه مش متأكد، فمنقولهوش إنه على القبلة.
  const inAlignedBand = turn?.direction === 'aligned' && compass.status === 'ready';
  const aligned = inAlignedBand && qiblaAlignedSignal({accuracyDeg: compass.sensorAccuracyDeg});
  const alignedButUncertain = inAlignedBand && !aligned;

  useEffect(() => {
    if (!aligned) return;
    try { navigator.vibrate?.([90, 60, 160]); } catch { /* ignore */ }
  }, [aligned]);

  const headingSourceLabel = (
    source: typeof compass.source,
    accuracy: number | null,
    accuracyDeg: number | null,
  ): string => {
    if (compass.permissionState === 'prompt') return isEn ? 'Waiting for compass permission' : 'بانتظار تفعيل البوصلة';
    if (source === null) return '—';
    if (source === 'native') {
      if (accuracy !== null && accuracy <= 1) return isEn ? 'Device Sensor · Needs calibration' : 'مستشعر الجهاز · يحتاج معايرة';
      // تقدير المنصة نفسه أهم من تصنيف SENSOR_STATUS: كثير من الأجهزة تبقى «عالية» مع انحراف فعلي.
      if (accuracyDeg !== null && accuracyDeg > 10) {
        return isEn
          ? `Device Sensor · Uncertain (±${Math.round(accuracyDeg)}°)`
          : `مستشعر الجهاز · غير مؤكد (±${Math.round(accuracyDeg)}°)`;
      }
      if (accuracy === 2) return isEn ? 'Device Sensor · Medium accuracy' : 'مستشعر الجهاز · دقة متوسطة';
      return isEn ? 'Device Sensor · High accuracy' : 'مستشعر الجهاز · دقة عالية';
    }
    if (source === 'webkit') {
      return compass.status === 'needs-calibration'
        ? (isEn ? 'System Compass · Needs calibration' : 'بوصلة النظام · تحتاج معايرة')
        : (isEn ? 'System Compass (True North)' : 'بوصلة النظام (شمال حقيقي)');
    }
    if (source === 'absolute') return isEn ? 'Absolute Heading (True North)' : 'اتجاه مطلق (شمال حقيقي)';
    return isEn ? 'Relative Heading (No True North)' : 'اتجاه نسبي (لا يعتمد الشمال)';
  };

  const statusText = (s: GeoStatus): string => {
    switch (s) {
      case 'loading': return isEn ? 'Detecting your location…' : 'جارٍ تحديد موقعك…';
      case 'denied': return isEn ? 'Location access was not granted.' : 'لم يُسمح بالوصول للموقع.';
      case 'unsupported': return isEn ? 'Geolocation is not supported.' : 'تحديد الموقع غير مدعوم.';
      case 'error': return geo.error ? localizeLocationMessage(geo.error, isEn) : (isEn ? 'Unable to determine location.' : 'تعذر تحديد الموقع.');
      default: return '';
    }
  };

  const handleSelectCity = (c: QiblaCity) => {
    central.setManual(c.lat, c.lon, `${c.name}، ${c.country}`);
    setShowPicker(false);
    setQuery('');
    notify?.(
      isEn
        ? `Selected ${cityLabel(c.name, true)}, ${countryLabel(c.country, true)} — applied across the app`
        : `تم اختيار ${c.name}، ${c.country} — ستُستخدم في كل أجزاء التطبيق`,
    );
  };

  const handleUseGps = () => {
    central.clearManual();
    geo.request();
  };

  const handleEnableCompass = async () => {
    const granted = await compass.requestPermission();
    if (granted) {
      setDigitalOnly(false);
      notify?.(isEn ? 'Compass enabled' : 'تم تفعيل البوصلة');
    } else {
      notify?.(isEn ? 'Compass permission denied — showing fixed Qibla bearing from North' : 'لم يُمنح إذن البوصلة — تظهر زاوية القبلة الثابتة من الشمال');
    }
  };

  const filtered = searchCities(query);
  const cityPicker = (
    <div className="qibla-picker">
      <input
        type="search"
        className="qibla-picker-input"
        placeholder={isEn ? 'Search for a city…' : 'ابحث عن مدينة…'}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />
      <ul className="qibla-picker-list">
        {filtered.map((c) => (
          <li key={`${c.name}-${c.country}`}>
            <button type="button" onClick={() => handleSelectCity(c)}>
              {cityLabel(c.name, isEn)} <small>{countryLabel(c.country, isEn)}</small>
            </button>
          </li>
        ))}
        {filtered.length === 0 && <li className="muted">{isEn ? 'No results.' : 'لا نتائج.'}</li>}
      </ul>
    </div>
  );

  // إحداثيات موجودة لكنها غير صالحة: نوضح غياب الاتجاه بدل عرض «شمال» كأنه قبلة.
  if (coords !== null && qibla === null) {
    return (
      <div className="qibla-page">
        <div className="qibla-header">
          <h1><Compass size={22} /> {isEn ? 'Qibla Direction' : 'اتجاه القبلة'}</h1>
        </div>
        <div className="qibla-card">
          <div className="qibla-nolocation" role="status">
            <MapPin size={24} aria-hidden="true" />
            <strong>{isEn ? 'No usable location fix' : 'لا توجد إحداثيات موقع صالحة'}</strong>
            <span>
              {isEn
                ? 'The location reading is not valid, so we cannot calculate the Qibla direction. Pick your city or get a new location fix.'
                : 'قراءة الموقع غير صالحة، فلا يمكن حساب اتجاه القبلة حاليًا. اختر مدينتك أو حدّد موقعك من جديد.'}
            </span>
          </div>
          <div className="qibla-actions">
            <button type="button" className="soft-btn" onClick={() => setShowPicker((v) => !v)}>
              <MapPin size={16} /> {isEn ? 'Choose your city' : 'اختر مدينتك'}
            </button>
            <button type="button" className="soft-btn" onClick={handleUseGps}>
              <Compass size={16} /> {isEn ? 'Use my location' : 'استخدم موقعي'}
            </button>
          </div>
          {showPicker && cityPicker}
        </div>
      </div>
    );
  }

  // بعد فحص الإحداثيات فوق: qibla رقم في كل الفروع اللي بتحتاجه، والغياب معناه «—».
  const qiblaDeg = qibla === null ? null : Math.round(qibla);
  const qiblaCardinal = qibla === null ? '—' : cardinal(qibla);

  return (
    <div className="qibla-page">
      {aligned && !digitalOnly && (
        <div className="qibla-white-screen" role="status" aria-live="polite">
          <span aria-hidden="true">✓</span>
          <strong>{isEn ? 'You are facing the Qibla' : 'أنت الآن باتجاه القبلة'}</strong>
          <small>{qiblaDeg ?? '—'}° · {qiblaCardinal}</small>
        </div>
      )}
      <div className="qibla-header">
        <h1><Compass size={22} /> {isEn ? 'Qibla Direction' : 'اتجاه القبلة'}</h1>
      </div>

      {showSteps && (
        <div className="qibla-steps" role="note">
          <div className="qibla-steps-head">
            <strong>{isEn ? '3 Quick Steps' : '3 خطوات سريعة'}</strong>
            <button className="qibla-steps-close" onClick={dismissSteps} aria-label={isEn ? 'Dismiss' : 'إخفاء'}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <ol>
            <li>{isEn ? 'Enable Location (or pick your city) to calculate your exact bearing.' : 'فعّل الموقع (أو اختر مدينتك) لحساب الزاوية بدقة.'}</li>
            <li>{isEn ? 'Hold your phone flat or comfortably away from metal objects.' : 'أمسك الهاتف أفقيًا أو بزاوية مريحة بعيدًا عن المعادن.'}</li>
            <li>{isEn ? 'Turn until the Kaaba arrow aligns directly under the top pointer.' : 'دُر حتى يصبح سهم الكعبة تحت المؤشر العلوي مباشرة.'}</li>
          </ol>
        </div>
      )}

      <div className="qibla-card">
        {hasLocation && qibla !== null ? (
          <CompassDial
            heading={liveReliableHeading}
            qibla={qibla}
            digitalOnly={digitalOnly}
            aligned={aligned}
            live={liveReliableHeading !== null}
          />
        ) : (
          <div className="qibla-nolocation" role="status">
            <MapPin size={24} aria-hidden="true" />
            <strong>{isEn ? 'Location not set yet' : 'لم يُحدَّد الموقع بعد'}</strong>
            <span>{isEn ? 'Enable Location or select your city so we can calculate your exact Qibla direction.' : 'فعّل الموقع أو اختر مدينتك، وبعدها نحسب اتجاه القبلة بدقة من مكانك.'}</span>
          </div>
        )}

        {compass.permissionState === 'prompt' && (
          <button className="soft-btn qibla-enable-btn" onClick={() => void handleEnableCompass()}>
            <Compass size={16} /> {isEn ? 'Enable Live Compass' : 'تفعيل البوصلة المباشرة'}
          </button>
        )}

        <div className={`qibla-status ${aligned ? 'aligned' : ''}`}>
          {aligned ? (
            <span className="qibla-aligned">{isEn ? 'You are facing the Qibla ✓' : 'أنت الآن باتجاه القبلة ✓'}</span>
          ) : !hasLocation ? (
            <span>{isEn ? 'Waiting for location…' : 'بانتظار الموقع…'}</span>
          ) : compass.permissionState === 'prompt' ? (
            <span>{isEn ? `Tap “Enable Live Compass” or face ${qiblaDeg ?? '—'}° from North.` : `اضغط «تفعيل البوصلة المباشرة» أو اتبع الزاوية ${qiblaDeg ?? '—'}° من الشمال.`}</span>
          ) : compass.source === 'relative' || !compass.hasSensor ? (
            <span>{isEn ? `Qibla bearing is ${qiblaDeg ?? '—'}° (${qiblaCardinal}) from True North` : `زاوية القبلة ${qiblaDeg ?? '—'}° (${qiblaCardinal}) من الشمال الحقيقي`}</span>
          ) : liveReliableHeading === null ? (
            <span>{isEn ? 'Reading compass sensor…' : 'جارٍ قراءة مستشعر البوصلة…'}</span>
          ) : alignedButUncertain ? (
            <span>
              {isEn
                ? `Close to the Qibla, but the compass reading is uncertain (±${Math.round(compass.sensorAccuracyDeg ?? 0)}°). Recalibrate before you trust it.`
                : `قريب من القبلة، لكن قراءة البوصلة غير مؤكدة (±${Math.round(compass.sensorAccuracyDeg ?? 0)}°). أعد المعايرة قبل ما تعتمد عليها.`}
            </span>
          ) : turn ? (
            <span>
              {turn.direction === 'aligned'
                ? (isEn ? 'Facing Qibla (please calibrate compass to confirm)' : 'أنت باتجاه القبلة (يُرجى معايرة البوصلة للتأكيد)')
                : (isEn ? `Turn ${turn.direction === 'right' ? 'right' : 'left'} ${turn.degrees}°` : `دُر ${turn.direction === 'right' ? 'يمينًا' : 'يسارًا'} ${turn.degrees}°`)}
            </span>
          ) : null}
        </div>

        <div className="qibla-info">
          <div className="qibla-info-row">
            <span>{isEn ? 'Qibla Bearing' : 'زاوية القبلة'}</span>
            <strong>{hasLocation ? `${qiblaDeg ?? '—'}° · ${qiblaCardinal}` : '—'}</strong>
          </div>
          <div className="qibla-info-row">
            <span>{isEn ? 'Device Heading' : 'اتجاه جهازك'}</span>
            <strong>{liveReliableHeading === null ? '—' : `${Math.round(liveReliableHeading)}° · ${cardinal(liveReliableHeading)}`}</strong>
          </div>
          <div className="qibla-info-row">
            <span>{isEn ? 'Heading Source' : 'مصدر الاتجاه'}</span>
            <strong>{headingSourceLabel(compass.source, compass.sensorAccuracy, compass.sensorAccuracyDeg)}</strong>
          </div>
          <div className="qibla-info-row">
            <span>{isEn ? 'Distance to Kaaba' : 'المسافة إلى الكعبة'}</span>
            <strong>{hasLocation ? (isEn ? `${Math.round(distance).toLocaleString('en-US')} km` : `${Math.round(distance).toLocaleString('ar-EG-u-nu-latn')} كم`) : '—'}</strong>
          </div>
          {coords && (
            <div className="qibla-info-row">
              <span>{isEn ? 'Location' : 'الموقع'}</span>
              <strong>
                {manualCity
                  ? localizedPlaceName(manualCity.name, isEn)
                  : isEn
                    ? 'Device GPS'
                    : describeLocationSource({
                        source: 'device',
                        accuracy: geo.coords?.accuracy,
                        label: undefined,
                      })}
                <small>
                  {' '}({coords.latitude.toFixed(3)}°, {coords.longitude.toFixed(3)}°
                  {!manualCity && nearest ? ` · ${cityLabel(nearest.name, isEn)}` : ''})
                </small>
              </strong>
            </div>
          )}
        </div>
      </div>

      {compass.tooTilted && !digitalOnly && liveReliableHeading !== null && (
        <div className="qibla-banner warn">{isEn ? 'Hold your phone level without steep side tilt for the most accurate reading.' : 'أمسك الهاتف باعتدال (أفقيًا أو قائمًا) دون ميل جانبي شديد للحصول على أدق قراءة.'}</div>
      )}
      {!compass.hasSensor && compass.permissionState !== 'prompt' && (
        <div className="qibla-banner info">
          {isEn
            ? `No live compass sensor is available on this device or browser; the dial above is fixed to True North (N) with Qibla at ${qiblaDeg ?? '—'}°.`
            : `لا يتوفر مستشعر بوصلة حي في هذا الجهاز أو المتصفح؛ القرص أعلاه ثابت على الشمال الحقيقي (N) ويُظهر سهم القبلة بزاوية ${qiblaDeg ?? '—'}°.`}
        </div>
      )}
      {compass.source === 'relative' && (
        <div className="qibla-banner warn">
          {isEn
            ? `This browser reports a relative heading without True North, so the dial is locked to North (N). Face ${qiblaDeg ?? '—'}° (${qiblaCardinal}) from North or use the mobile app for a live compass.`
            : `المتصفح يرسل اتجاهًا نسبيًا لا يشير للشمال الحقيقي، لذلك ثبّتنا القرص على الشمال (N) لتفادي أي اتجاه خاطئ. وجّه نفسك بزاوية ${qiblaDeg ?? '—'}° (${qiblaCardinal}) من الشمال أو استخدم تطبيق الهاتف للبوصلة المباشرة.`}
        </div>
      )}
      {compass.status === 'needs-calibration' && (
        <div className="qibla-banner warn">
          {isEn
            ? 'Sensor accuracy is low — move your phone in a figure-8 (∞) motion away from metal and magnets to calibrate.'
            : 'دقة المستشعر منخفضة — حرّك الهاتف على شكل ∞ (رقم 8) عدة مرات بعيدًا عن المعادن والمغناطيس لمعايرة البوصلة.'}
          <div className="qibla-calib-anim" aria-hidden="true" />
        </div>
      )}

      {(geo.status !== 'ready' || geo.error) && !manualCity && (() => {
        if (central.servicesDisabled) {
          return (
            <div className="qibla-banner warn" role="alert">
              {isEn
                ? 'Location (GPS) is turned off on your device. Turn it on to detect your exact Qibla bearing, or choose your city manually.'
                : 'خدمة الموقع (GPS) متوقفة على جهازك. فعّلها لتحديد اتجاه القبلة من موقعك بدقة، أو اختر مدينتك يدويًا.'}
            </div>
          );
        }
        const baseStatus = statusText(geo.status);
        const localizedErr = geo.error ? localizeLocationMessage(geo.error, isEn) : '';
        const showExtraErr = Boolean(
          localizedErr
          && geo.status !== 'loading'
          && geo.status !== 'error'
          && localizedErr !== baseStatus,
        );
        const bannerText = showExtraErr && baseStatus && localizedErr.startsWith(baseStatus)
          ? localizedErr
          : `${baseStatus}${showExtraErr ? ` ${localizedErr}` : ''}`;
        return <div className="qibla-banner info">{bannerText}</div>;
      })()}

      <div className="qibla-actions">
        {central.servicesDisabled && Capacitor.isNativePlatform() && (
          <button className="soft-btn" onClick={() => void central.openLocationSourceSettings()}>
            <Settings2 size={16} /> {isEn ? 'Open Location (GPS) Settings' : 'فتح إعدادات الموقع (GPS)'}
          </button>
        )}
        {!central.servicesDisabled && geo.status === 'denied' && Capacitor.isNativePlatform() && (
          <button className="soft-btn" onClick={() => void geo.openSettings()}>
            <Settings2 size={16} /> {isEn ? 'Open App Settings' : 'فتح إعدادات التطبيق'}
          </button>
        )}
        <button className="soft-btn" onClick={handleUseGps} disabled={geo.status === 'loading'}>
          <MapPin size={16} /> {isEn ? 'Use My Location (GPS)' : 'استخدام موقعي (GPS)'}
        </button>
        <button className="soft-btn" onClick={() => setShowPicker((v) => !v)}>
          <Settings2 size={16} /> {isEn ? 'Choose City' : 'اختيار مدينة'}
        </button>
        <button className="soft-btn" onClick={() => setDigitalOnly((v) => !v)}>
          {digitalOnly ? (isEn ? 'Show Compass' : 'إظهار البوصلة') : (isEn ? 'Digital View Only' : 'عرض رقمي فقط')}
        </button>
      </div>

      {(geo.status === 'denied' || geo.status === 'unsupported' || geo.status === 'error') && !manualCity ? (
        <p className="muted small qibla-hint">
          {central.servicesDisabled
            ? (isEn
              ? 'On Android: turn on Location (GPS) from Quick Settings or Phone Settings → Location.'
              : 'على أندرويد: فعّل خدمة الموقع (GPS) من الإعدادات السريعة أو إعدادات الهاتف ← الموقع.')
            : (isEn
              ? 'On Android: enable Location permission from Settings → Apps → Al-Rabbaniyyun → Permissions → Location.'
              : 'على أندرويد: تأكد من تفعيل صلاحيات الموقع من إعدادات الهاتف ← التطبيقات ← الربانيون ← الأذونات ← الموقع.')}
        </p>
      ) : null}

      {showPicker && cityPicker}

      {manualCity && (
        <button className="soft-btn qibla-reset" onClick={handleUseGps}>
          <RotateCcw size={16} /> {isEn ? 'Switch Back to GPS' : 'العودة إلى GPS'}
        </button>
      )}

      <p className="muted small qibla-note">
        {isEn
          ? 'Keep away from metal and magnetic cases, and move your phone in a figure-8 (∞) motion to calibrate.'
          : 'ابتعد عن المعادن والأغطية المغناطيسية، وحرّك الهاتف على شكل ∞ للمعايرة.'}
      </p>
    </div>
  );
}
