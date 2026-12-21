import { ExternalLink, Star } from 'lucide-react';
import { formatCardDistance, formatTravelEstimate, type TravelMode } from '../../lib/geo';
import { useLocale } from '../../i18n/locale';
import { cleanMosqueAddress } from './mosques-helpers';
import type { NearbyMosque } from './types';

interface MosqueCardProps {
  mosque: NearbyMosque;
  rank: number;
  travelMode: TravelMode;
  online: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: (mosqueId: string) => void;
  onOpenMaps: (mosque: NearbyMosque) => void;
}

export default function MosqueCard({
  mosque,
  rank,
  travelMode,
  isFavorite = false,
  onToggleFavorite,
  onOpenMaps,
}: MosqueCardProps) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const displayName = mosque.name.trim() || (isEn ? 'Mosque' : 'مسجد');
  const cleanLoc = cleanMosqueAddress(mosque.locationText);
  const distanceLabel = formatCardDistance(mosque.distanceMeters, locale);
  const timeLabel = formatTravelEstimate(mosque.distanceMeters, travelMode, locale);
  const isClosest = rank === 1;
  const modeText = travelMode === 'walking' ? (isEn ? 'walk' : 'مشيًا') : (isEn ? 'drive' : 'سيارة');

  return (
    <article
      className={`mq-card${isClosest ? ' is-closest' : ''}`}
      aria-label={`${rank}. ${displayName}`}
    >
      <div className="mq-card-main">
        <span className={`mq-rank${isClosest ? ' is-closest' : ''}`} aria-hidden="true">
          {rank}
        </span>
        <div className="mq-card-info">
          {isClosest && (
            <span className="mq-closest-badge">
              {isEn ? 'Closest to you' : 'الأقرب إليك'}
            </span>
          )}
          <h3>{displayName}</h3>
          {cleanLoc && <p className="mq-card-addr">{cleanLoc}</p>}
          <span className="mq-card-stats">
            {distanceLabel} • {timeLabel} {modeText}
          </span>
        </div>
      </div>

      <div className="mq-card-side">
        {onToggleFavorite && (
          <button
            type="button"
            className={`mosque-fav-btn${isFavorite ? ' is-fav' : ''}`}
            aria-pressed={isFavorite}
            aria-label={
              isFavorite
                ? (isEn ? `Remove ${displayName} from favorites` : `إزالة ${displayName} من المفضلة`)
                : (isEn ? `Save ${displayName} to favorites` : `إضافة ${displayName} إلى المفضلة`)
            }
            onClick={() => onToggleFavorite(mosque.id)}
          >
            <Star size={15} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className={`mq-dir-btn${isClosest ? ' is-primary' : ''}`}
          onClick={() => onOpenMaps(mosque)}
          aria-label={isEn ? `Directions to ${displayName}` : `الاتجاهات إلى ${displayName}`}
        >
          <ExternalLink size={13} aria-hidden="true" />
          <span>{isEn ? 'Directions' : 'الاتجاهات'}</span>
        </button>
      </div>
    </article>
  );
}
