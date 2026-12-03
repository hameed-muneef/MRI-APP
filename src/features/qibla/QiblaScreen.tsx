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
    try { localStorage.setItem(QIBLA_STEPS_KEY, '1'); } catch { /* التخزين غير متاح */ }
    setShowSteps(false);
  };
  useBackHandler(() => setShowPicker(false), showPicker);

  // الإحداثيات الفعالة (مُثبّتة بالـ useMemo لتفادي إعادة الحساب غير الضرورية)
  const effectiveLat = manualCity ? manualCity.lat : (geo.coords?.latitude ?? null);
  const effectiveLon = manualCity ? manualCity.lon : (geo.coords?.longitude ?? null);
  const coords = useMemo(
    () => (effectiveLat !== null && effectiveLon !== null ? { latitude: effectiveLat, longitude: effectiveLon } : null),
    [effectiveLat, effectiveLon],
  );

  const compass = useCompassHeading(true, coords);

  const qibla = useMemo(() => (coords ? qiblaBearing(coords.latitude, coords.longitude) : 0), [coords]);
  const distance = useMemo(() => (coords ? distanceToKaabaKm(coords.latitude, coords.longitude) : 0), [coords]);
  const nearest = useMemo(
    () => (coords && !manualCity ? findNearestCity(coords.latitude, coords.longitude) : null),
    [coords, manualCity],
  );

  const hasLocation = coords !== null;
  // لا نعتمد القراءة النسبية كاتجاه شمال حقيقي حتى لا نضلّل المستخدم باتجاه خاطئ
  const liveReliableHeading = compass.isReliable ? compass.heading : null;
  const turn = useMemo(
    () => (liveReliableHeading === null || !hasLocation ? null : turnInstruction(liveReliableHeading, qibla)),
    [liveReliableHeading, qibla, hasLocation],
  );
  const aligned = turn?.direction === 'aligned' && compass.status === 'ready';

  // اهتزاز خفيف عند المحاذاة الحقيقية فقط
  useEffect(() => {
    if (!aligned) return;
    try { navigator.vibrate?.([90, 60, 160]); } catch { /* ignore */ }
  }, [aligned]);

  const headingSourceLabel = (source: typeof compass.source, accuracy: number | null): string => {
    if (compass.permissionState === 'prompt') return 'بانتظار تفعيل البوصلة';
    if (source === null) return '—';
    if (source === 'native') {
      if (accuracy !== null && accuracy <= 1) return 'مستشعر الجهاز · يحتاج معايرة';
      if (accuracy === 2) return 'مستشعر الجهاز · دقة متوسطة';
      return 'مستشعر الجهاز · دقة عالية';
    }
    if (source === 'webkit') {
      return compass.status === 'needs-calibration'
        ? 'بوصلة النظام · تحتاج معايرة'
        : 'بوصلة النظام (شمال حقيقي)';
    }
    if (source === 'absolute') return 'اتجاه مطلق (شمال حقيقي)';
    return 'اتجاه نسبي (لا يعتمد الشمال)';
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

  const handleEnableCompass = async () => {
    const granted = await compass.requestPermission();
    if (granted) {
      setDigitalOnly(false);
      notify?.('تم تفعيل البوصلة');
    } else {
      notify?.('لم يُمنح إذن البوصلة — تظهر زاوية القبلة الثابتة من الشمال');
    }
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
            <button className="qibla-steps-close" onClick={dismissSteps} aria-label="إخفاء">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <ol>
            <li>فعّل الموقع (أو اختر مدينتك) لحساب الزاوية بدقة.</li>
            <li>أمسك الهاتف أفقيًا أو بزاوية مريحة بعيدًا عن المعادن.</li>
            <li>دُر حتى يصبح سهم الكعبة تحت المؤشر العلوي مباشرة.</li>
          </ol>
        </div>
      )}

      <div className="qibla-card">
        {hasLocation ? (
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
            <strong>لم يُحدَّد الموقع بعد</strong>
            <span>فعّل الموقع أو اختر مدينتك، وبعدها نحسب اتجاه القبلة بدقة من مكانك.</span>
          </div>
        )}

        {compass.permissionState === 'prompt' && (
          <button className="soft-btn qibla-enable-btn" onClick={() => void handleEnableCompass()}>
            <Compass size={16} /> تفعيل البوصلة المباشرة
          </button>
        )}

        <div className={`qibla-status ${aligned ? 'aligned' : ''}`}>
          {aligned ? (
            <span className="qibla-aligned">أنت الآن باتجاه القبلة ✓</span>
          ) : !hasLocation ? (
            <span>بانتظار الموقع…</span>
          ) : compass.permissionState === 'prompt' ? (
            <span>اضغط «تفعيل البوصلة المباشرة» أو اتبع الزاوية {Math.round(qibla)}° من الشمال.</span>
          ) : compass.source === 'relative' ? (
            <span>زاوية القبلة {Math.round(qibla)}° ({bearingToCardinal(qibla)}) من الشمال الحقيقي</span>
          ) : !compass.hasSensor ? (
            <span>زاوية القبلة {Math.round(qibla)}° ({bearingToCardinal(qibla)}) من الشمال الحقيقي</span>
          ) : liveReliableHeading === null ? (
            <span>جارٍ قراءة مستشعر البوصلة…</span>
          ) : turn ? (
            <span>
              {turn.direction === 'aligned'
                ? 'أنت باتجاه القبلة (يُرجى معايرة البوصلة للتأكيد)'
                : `دُر ${turn.direction === 'right' ? 'يمينًا' : 'يسارًا'} ${turn.degrees}°`}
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
            <strong>{liveReliableHeading === null ? '—' : `${Math.round(liveReliableHeading)}° · ${bearingToCardinal(liveReliableHeading)}`}</strong>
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
                <small>
                  {' '}({coords.latitude.toFixed(3)}°, {coords.longitude.toFixed(3)}°
                  {!manualCity && nearest ? ` · ${nearest.name}` : ''})
                </small>
              </strong>
            </div>
          )}
        </div>
      </div>

      {compass.tooTilted && !digitalOnly && liveReliableHeading !== null && (
        <div className="qibla-banner warn">أمسك الهاتف باعتدال (أفقيًا أو قائمًا) دون ميل جانبي شديد للحصول على أدق قراءة.</div>
      )}
      {!compass.hasSensor && compass.permissionState !== 'prompt' && (
        <div className="qibla-banner info">
          لا يتوفر مستشعر بوصلة حي في هذا الجهاز أو المتصفح؛ القرص أعلاه ثابت على الشمال الحقيقي (N) ويُظهر سهم القبلة بزاوية {Math.round(qibla)}°.
        </div>
      )}
      {compass.source === 'relative' && (
        <div className="qibla-banner warn">
          المتصفح يرسل اتجاهًا نسبيًا لا يشير للشمال الحقيقي، لذلك ثبّتنا القرص على الشمال (N) لتفادي أي اتجاه خاطئ. وجّه نفسك بزاوية {Math.round(qibla)}° ({bearingToCardinal(qibla)}) من الشمال أو استخدم تطبيق الهاتف للبوصلة المباشرة.
        </div>
      )}
      {compass.status === 'needs-calibration' && (
        <div className="qibla-banner warn">
          دقة المستشعر منخفضة — حرّك الهاتف على شكل ∞ (رقم 8) عدة مرات بعيدًا عن المعادن والمغناطيس لمعايرة البوصلة.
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
        ابتعد عن المعادن والأغطية المغناطيسية، وحرّك الهاتف على شكل ∞ للمعايرة.
      </p>
    </div>
  );
}
