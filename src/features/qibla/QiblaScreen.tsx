// src/features/qibla/QiblaScreen.tsx
import { useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Compass, MapPin, RotateCcw, Settings2, X } from 'lucide-react';
import { useGeolocation, type GeoStatus } from '../../hooks/useGeolocation';
import { useCentralLocation } from '../../hooks/useCentralLocation';
import { useBackHandler } from '../../navigation/useBackHandler';
import { useCompassHeading } from '../../hooks/useCompassHeading';
import { qiblaBearing, distanceToKaabaKm, turnInstruction, bearingToCardinal } from '../../lib/qibla';
import { findNearestCity, searchCities, type QiblaCity } from '../../lib/qibla-cities';
import { describeLocationSource } from '../../lib/location-source';
import CompassDial from './CompassDial';

interface Props { notify?: (t: string) => void; }

const QIBLA_STEPS_KEY = 'rabbani-qibla-steps-dismissed-v1';

export default function QiblaScreen({ notify }: Props) {
  const geo = useGeolocation(true);
  const central = useCentralLocation();
  // المدينة اليدوية مشتركة مركزيًا: تنعكس على المواقيت والمساجد وتبقى بعد إعادة الفتح.
  const manualCity = central.manual ? { name: central.manual.label, lat: central.manual.latitude, lon: central.manual.longitude } : null;
  const [query, setQuery] = useState('');
  const [showPicker, setShowPicker] = useState(false);
  const [digitalOnly, setDigitalOnly] = useState(false);
  // بطاقة الخطوات تظهر أول مرة فقط: إخفاؤها يُحفظ محليًا فلا تتكرر مع كل زيارة،
  // بينما تبقى إرشادات الإذن السياقية (لوحة إذن الموقع) ظاهرة عند الحاجة.
  const [showSteps, setShowSteps] = useState(() => {
    try { return localStorage.getItem(QIBLA_STEPS_KEY) !== '1'; } catch { return true; }
  });
  const dismissSteps = () => {
    try { localStorage.setItem(QIBLA_STEPS_KEY, '1'); } catch { /* التخزين غير متاح */ }
    setShowSteps(false);
  };
  useBackHandler(() => setShowPicker(false), showPicker);

  // Effective coordinates: manual overrides GPS
  const coords = manualCity
    ? { latitude: manualCity.lat, longitude: manualCity.lon }
    : geo.coords;

  const compass = useCompassHeading(true, coords);

  const qibla = useMemo(() => (coords ? qiblaBearing(coords.latitude, coords.longitude) : 0), [coords]);
  const distance = useMemo(() => (coords ? distanceToKaabaKm(coords.latitude, coords.longitude) : 0), [coords]);
  const nearest = useMemo(() => (coords && !manualCity ? findNearestCity(coords.latitude, coords.longitude) : null), [coords, manualCity]);
  // بدون موقع مفيش زاوية قبلة أصلًا: ما نعرضش 0° ولا نسيب المؤشر يقف على الشمال.
  const hasLocation = coords !== null;
  const turn = useMemo(
    () => (compass.heading === null || !hasLocation ? null : turnInstruction(compass.heading, qibla)),
    [compass.heading, qibla, hasLocation],
  );
  const aligned = turn?.direction === 'aligned';

  useEffect(() => {
    if (!compass.hasSensor) setDigitalOnly(true);
  }, [compass.hasSensor]);

  // Haptic feedback on alignment
  useEffect(() => {
    if (!aligned) return;
    try { navigator.vibrate?.([90, 60, 160]); } catch { /* ignore */ }
  }, [aligned]);

  const headingSourceLabel = (source: typeof compass.source, accuracy: number | null): string => {
    if (source === null) return '—';
    if (source === 'native') {
      if (accuracy !== null && accuracy <= 1) return 'مستشعر الجهاز · يحتاج معايرة';
      if (accuracy === 2) return 'مستشعر الجهاز · دقة متوسطة';
      return 'مستشعر الجهاز · دقة عالية';
    }
    if (source === 'webkit') return 'بوصلة النظام';
    if (source === 'absolute') return 'اتجاه مطلق (شمال حقيقي)';
    return 'اتجاه نسبي (مش مطلق)';
  };

  const statusText = (s: GeoStatus): string => {
    switch (s) {
      case 'loading': return 'جارٍ تحديد موقعك…';
      case 'denied': return 'لم يُسمح بالوصول للموقع.';
      case 'unsupported': return 'تحديد الموقع غير مدعوم.';
      case 'error': return geo.error ?? 'تعذر تحديد الموقع.';
      default: return '';
    }
  };

  const handleSelectCity = (c: QiblaCity) => {
    central.setManual(c.lat, c.lon, `${c.name}، ${c.country}`);
    setShowPicker(false);
    setQuery('');
    notify?.(`تم اختيار ${c.name}، ${c.country} — ستُستخدم في كل أجزاء التطبيق`);
  };

  const handleUseGps = () => {
    central.clearManual();
    geo.request();
  };

  const filtered = searchCities(query);

  return (
    <div className="qibla-page" dir="rtl">
      {aligned && !digitalOnly && (
        <div className="qibla-white-screen" role="status" aria-live="polite">
          <span aria-hidden="true">✓</span>
          <strong>أنت الآن باتجاه القبلة</strong>
          <small>{Math.round(qibla)}° · {bearingToCardinal(qibla)}</small>
        </div>
      )}
      <div className="qibla-header">
        <h1><Compass size={22} /> اتجاه القبلة</h1>
      </div>

      {showSteps && (
        <div className="qibla-steps" role="note">
          <div className="qibla-steps-head">
            <strong>3 خطوات سريعة</strong>
            <button className="qibla-steps-close" onClick={dismissSteps} aria-label="إخفاء"><X size={16} aria-hidden="true" /></button>
          </div>
          <ol>
            <li>فعّل الموقع (أو اختر مدينتك).</li>
            <li>ضع الهاتف مسطحًا (أفقيًا) قدر الإمكان.</li>
            <li>دُر حتى يصير المؤشر أخضر.</li>
          </ol>
        </div>
      )}

      <div className="qibla-card">
        {hasLocation ? (
          <CompassDial heading={compass.heading} qibla={qibla} digitalOnly={digitalOnly} />
        ) : (
          <div className="qibla-nolocation" role="status">
            <MapPin size={24} aria-hidden="true" />
            <strong>مفيش موقع بعد</strong>
            <span>فعّل الموقع أو اختر مدينتك، وبعدها نحسب اتجاه القبلة من مكانك.</span>
          </div>
        )}

        <div className={`qibla-status ${aligned ? 'aligned' : ''}`}>
          {aligned ? (
            <span className="qibla-aligned">أنت الآن باتجاه القبلة ✓</span>
          ) : !hasLocation ? (
            <span>بانتظار الموقع…</span>
          ) : !compass.hasSensor ? (
            <span>لا يوجد مستشعر بوصلة، فاتبع زاوية القبلة أدناه.</span>
          ) : compass.heading === null ? (
            <span>في انتظار اتجاه الجهاز…</span>
          ) : turn ? (
            <span>
              دُر {turn.direction === 'right' ? 'يمينًا' : 'يسارًا'} {turn.degrees}°
            </span>
          ) : null}
        </div>

        <div className="qibla-info">
          <div className="qibla-info-row">
            <span>زاوية القبلة</span>
            <strong>{hasLocation ? `${Math.round(qibla)}° · ${bearingToCardinal(qibla)}` : '—'}</strong>
          </div>
          <div className="qibla-info-row">
            <span>اتجاه جهازك</span>
            <strong>{compass.heading === null ? '—' : `${Math.round(compass.heading)}°`}</strong>
          </div>
          <div className="qibla-info-row">
            <span>مصدر الاتجاه</span>
            <strong>{headingSourceLabel(compass.source, compass.sensorAccuracy)}</strong>
          </div>
          <div className="qibla-info-row">
            <span>المسافة إلى الكعبة</span>
            <strong>{hasLocation ? `${Math.round(distance).toLocaleString('ar-EG-u-nu-latn')} كم` : '—'}</strong>
          </div>
          {coords && (
            <div className="qibla-info-row">
              <span>الموقع</span>
              <strong>
                {describeLocationSource({
                  source: manualCity ? 'manual' : 'device',
                  accuracy: manualCity ? null : geo.coords?.accuracy,
                  label: manualCity?.name,
                })}
                <small> ({coords.latitude.toFixed(3)}°, {coords.longitude.toFixed(3)}°{!manualCity && nearest ? ` · ${nearest.name}` : ''})</small>
              </strong>
            </div>
          )}
        </div>
      </div>

      {compass.tooTilted && !digitalOnly && (
        <div className="qibla-banner warn">ضع الهاتف مسطحًا (أفقيًا) للحصول على دقة أفضل.</div>
      )}
      {!compass.hasSensor && (
        <div className="qibla-banner info">
          لا يوجد مستشعر بوصلة في هذا الجهاز أو المتصفح، فعُرضت زاوية القبلة رقميًا. وجّه الهاتف من الشمال بمقدار الزاوية أدناه.
        </div>
      )}
      {compass.source === 'relative' && (
        <div className="qibla-banner warn">
          المتصفح بيبعت اتجاه نسبي مش مطلق، فالتوجيه تقديري وممكن يكون مائل. استخدم تطبيق أندرويد لدقة أعلى.
        </div>
      )}
      {compass.status === 'needs-calibration' && (
        <div className="qibla-banner warn">
          حرّك الهاتف على شكل ∞ (رقم 8) لمعايرة البوصلة.
          <div className="qibla-calib-anim" aria-hidden="true" />
        </div>
      )}

      {(geo.status !== 'ready' || geo.error) && !manualCity && (
        <div className="qibla-banner info">
          {statusText(geo.status)}
          {geo.error && geo.status !== 'loading' && geo.status !== 'error' && geo.error !== statusText(geo.status)
            ? ` ${geo.error}`
            : ''}
        </div>
      )}

      <div className="qibla-actions">
        {geo.status === 'denied' && Capacitor.isNativePlatform() && (
          <button className="soft-btn" onClick={() => void geo.openSettings()}>
            <Settings2 size={16} /> فتح إعدادات التطبيق
          </button>
        )}
        <button className="soft-btn" onClick={handleUseGps} disabled={geo.status === 'loading'}>
          <MapPin size={16} /> استخدام موقعي (GPS)
        </button>
        <button className="soft-btn" onClick={() => setShowPicker((v) => !v)}>
          <Settings2 size={16} /> اختيار مدينة
        </button>
        <button className="soft-btn" onClick={() => setDigitalOnly((v) => !v)}>
          {digitalOnly ? 'إظهار البوصلة' : 'عرض رقمي فقط'}
        </button>
      </div>

      {geo.status === 'denied' || geo.status === 'unsupported' || geo.status === 'error' ? (
        <p className="muted small qibla-hint">
          على أندرويد: تأكد من تفعيل صلاحيات الموقع من إعدادات الهاتف ← التطبيقات ← الربانيون ← الأذونات ← الموقع.
        </p>
      ) : null}

      {showPicker && (
        <div className="qibla-picker">
          <input
            type="search"
            className="qibla-picker-input"
            placeholder="ابحث عن مدينة…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <ul className="qibla-picker-list">
            {filtered.map((c) => (
              <li key={`${c.name}-${c.country}`}>
                <button onClick={() => handleSelectCity(c)}>
                  {c.name} <small>{c.country}</small>
                </button>
              </li>
            ))}
            {filtered.length === 0 && <li className="muted">لا نتائج.</li>}
          </ul>
        </div>
      )}

      {manualCity && (
        <button className="soft-btn qibla-reset" onClick={handleUseGps}>
          <RotateCcw size={16} /> العودة إلى GPS
        </button>
      )}

      <p className="muted small qibla-note">
        ابتعد عن المعادن، وحرّك الهاتف على شكل ∞ للمعايرة.</p>
    </div>
  );
}
