import { Car, ExternalLink, Footprints } from 'lucide-react';
import { formatCardDistance, formatTravelEstimate, type TravelMode } from '../../lib/geo';
import type { NearbyMosque } from './types';

interface MosqueCardProps {
  mosque: NearbyMosque;
  rank: number;
  travelMode: TravelMode;
  online: boolean;
  onOpenMaps: (mosque: NearbyMosque) => void;
}

export default function MosqueCard({ mosque, rank, travelMode, online, onOpenMaps }: MosqueCardProps) {
  const displayName = mosque.name.trim() || 'مسجد';
  const distanceLabel = formatCardDistance(mosque.distanceMeters);
  const timeLabel = formatTravelEstimate(mosque.distanceMeters, travelMode);
  const isClosest = rank === 1;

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

        <div className={`mosque-distance-badge ${isClosest ? 'is-closest' : ''}`} title="مسافة تقريبية في خط مستقيم من موقعك">
          <strong>{distanceLabel}</strong>
          <small>{isClosest ? 'الأقرب إليك' : 'خط مستقيم'}</small>
        </div>
      </div>

      <div className="mosque-card-actions">
        <div className="mosque-eta" aria-label="تقدير الزمن، وليس زمن الطريق الفعلي">
          {travelMode === 'walking' ? <Footprints size={15} aria-hidden="true" /> : <Car size={15} aria-hidden="true" />}
          <span>
            {timeLabel.startsWith('أقل') ? '' : '≈ '}
            {timeLabel} {travelMode === 'walking' ? 'مشيًا' : 'بالسيارة'}
          </span>
          <span className="mosque-eta-sep" aria-hidden="true">·</span>
          <small>تقدير</small>
        </div>
        <button
          type="button"
          className="primary mosque-maps-btn"
          onClick={() => onOpenMaps(mosque)}
          aria-label={`افتح ${displayName} في خرائط Google (${travelMode === 'walking' ? 'مشي' : 'سيارة'})`}
        >
          <ExternalLink size={14} aria-hidden="true" />
          <span>فتح في الخريطة</span>
        </button>
        {!online && (
          <span className="mosque-offline-hint">يتطلب خرائط Google اتصالًا بالإنترنت</span>
        )}
      </div>
    </article>
  );
}
