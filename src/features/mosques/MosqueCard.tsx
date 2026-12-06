import { Car, ExternalLink, Footprints } from 'lucide-react';
import { formatCardDistance, formatTravelEstimate, type TravelMode } from '../../lib/geo';
import { useLocale } from '../../i18n/locale';
import type { NearbyMosque } from './types';

interface MosqueCardProps {
  mosque: NearbyMosque;
  rank: number;
  travelMode: TravelMode;
  online: boolean;
  onOpenMaps: (mosque: NearbyMosque) => void;
}

export default function MosqueCard({ mosque, rank, travelMode, online, onOpenMaps }: MosqueCardProps) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const displayName = mosque.name.trim() || (isEn ? 'Mosque' : 'مسجد');
  const distanceLabel = formatCardDistance(mosque.distanceMeters, locale);
  const timeLabel = formatTravelEstimate(mosque.distanceMeters, travelMode, locale);
  const isClosest = rank === 1;
  const isLessThan = timeLabel.startsWith('أقل') || timeLabel.startsWith('<');

  return (
    <article className={`mosque-card ${isClosest ? 'is-closest' : ''}`} aria-label={`${rank}. ${displayName}`}>
      <div className="mosque-card-top">
        <div className="mosque-card-title-wrap">
          <span className={`mosque-rank-badge ${isClosest ? 'is-closest' : ''}`} aria-hidden="true">
            {rank}
          </span>
          <div className="mosque-card-text">
            <h3>{displayName}</h3>
            {mosque.locationText && <p className="mosque-card-loc">{mosque.locationText}</p>}
          </div>
        </div>

        <div
          className={`mosque-distance-badge ${isClosest ? 'is-closest' : ''}`}
          title={isEn ? 'Approximate straight-line distance from your location' : 'مسافة تقريبية في خط مستقيم من موقعك'}
        >
          <strong>{distanceLabel}</strong>
          <small>{isClosest ? (isEn ? 'Closest to you' : 'الأقرب إليك') : (isEn ? 'Straight line' : 'خط مستقيم')}</small>
        </div>
      </div>

      <div className="mosque-card-actions">
        <div
          className="mosque-eta"
          aria-label={isEn ? 'Estimated travel time, not live road time' : 'تقدير الزمن، وليس زمن الطريق الفعلي'}
        >
          {travelMode === 'walking' ? <Footprints size={15} aria-hidden="true" /> : <Car size={15} aria-hidden="true" />}
          <span>
            {isLessThan ? '' : '≈ '}
            {timeLabel}{' '}
            {travelMode === 'walking' ? (isEn ? 'walking' : 'مشيًا') : (isEn ? 'driving' : 'بالسيارة')}
          </span>
          <span className="mosque-eta-sep" aria-hidden="true">·</span>
          <small>{isEn ? 'Est.' : 'تقدير'}</small>
        </div>
        <button
          type="button"
          className="primary mosque-maps-btn"
          onClick={() => onOpenMaps(mosque)}
          aria-label={
            isEn
              ? `Open ${displayName} in Google Maps (${travelMode === 'walking' ? 'walking' : 'driving'})`
              : `افتح ${displayName} في خرائط Google (${travelMode === 'walking' ? 'مشي' : 'سيارة'})`
          }
        >
          <ExternalLink size={14} aria-hidden="true" />
          <span>{isEn ? 'Open in Maps' : 'فتح في الخريطة'}</span>
        </button>
        {!online && (
          <span className="mosque-offline-hint">
            {isEn ? 'Google Maps requires an internet connection' : 'يتطلب خرائط Google اتصالًا بالإنترنت'}
          </span>
        )}
      </div>
    </article>
  );
}
