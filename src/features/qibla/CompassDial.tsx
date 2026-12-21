// src/features/qibla/CompassDial.tsx
import { useEffect, useRef } from 'react';
import { continuousRotationAngle } from '../../lib/compass-math';
import { useLocale } from '../../i18n/locale';

interface Props {
  heading: number | null; // device heading (true north), degrees — null for static North-up reference
  qibla: number; // qibla bearing (true north), degrees
  digitalOnly?: boolean;
  aligned?: boolean;
  live?: boolean;
}

const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);

export default function CompassDial({
  heading,
  qibla,
  digitalOnly = false,
  aligned = false,
  live = true,
}: Props) {
  const isEn = useLocale() === 'en';
  const dialRef = useRef<HTMLDivElement>(null);
  const renderedAngleRef = useRef<number | null>(null);

  useEffect(() => {
    if (digitalOnly || !dialRef.current) return;
    if (!live || heading === null) {
      renderedAngleRef.current = 0;
      dialRef.current.style.transform = 'rotate(0deg)';
      return;
    }
    const next = continuousRotationAngle(renderedAngleRef.current, -heading);
    renderedAngleRef.current = next;
    dialRef.current.style.transform = `rotate(${next}deg)`;
  }, [heading, digitalOnly, live]);

  if (digitalOnly) {
    return (
      <div className="qibla-digital" aria-label={isEn ? 'Digital Qibla readout' : 'عرض رقمي'}>
        <div className="qibla-digital-row">
          <span>{isEn ? 'Qibla' : 'القبلة'}</span>
          <strong>{Math.round(qibla)}°</strong>
        </div>
        <div className="qibla-digital-row">
          <span>{isEn ? 'Your Device' : 'جهازك'}</span>
          <strong>{live && heading !== null ? `${Math.round(heading)}°` : '—'}</strong>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`qibla-compass ${aligned ? 'is-aligned' : ''} ${!live ? 'is-static' : ''}`}
      dir="ltr"
      aria-label={
        live
          ? (isEn ? 'Live Qibla compass' : 'بوصلة القبلة المباشرة')
          : (isEn ? 'Qibla bearing from true north' : 'مؤشر زاوية القبلة من الشمال الحقيقي')
      }
    >
      <div className="qibla-marker-top" aria-hidden="true" />
      <div className="qibla-dial" ref={dialRef}>
        <svg
          className="qibla-dial-svg"
          viewBox="0 0 260 260"
          width="260"
          height="260"
          aria-hidden="true"
          focusable="false"
        >
          {/* حلقة الدرجات */}
          <circle className="qibla-ring-outer" cx="130" cy="130" r="124" />
          <circle className="qibla-ring-inner" cx="130" cy="130" r="88" />

          {/* شرطات 5° و 30° متمركزة بدقة هندسية مهما كان عرض الشاشة */}
          {TICKS.map((deg) => {
            const major = deg % 30 === 0;
            return (
              <line
                key={deg}
                x1="130"
                y1="6"
                x2="130"
                y2={major ? '20' : '13'}
                className={major ? 'qibla-svg-tick major' : 'qibla-svg-tick'}
                transform={`rotate(${deg} 130 130)`}
              />
            );
          })}

          {/* الاتجاهات الأصلية الأربعة */}
          <text x="130" y="38" textAnchor="middle" className="qibla-svg-cardinal n">N</text>
          <text x="224" y="135" textAnchor="middle" className="qibla-svg-cardinal">E</text>
          <text x="130" y="232" textAnchor="middle" className="qibla-svg-cardinal">S</text>
          <text x="36" y="135" textAnchor="middle" className="qibla-svg-cardinal">W</text>

          {/* سهم اتجاه القبلة وأيقونة الكعبة المشرفة */}
          <g transform={`rotate(${qibla} 130 130)`}>
            <line
              x1="130"
              y1="130"
              x2="130"
              y2="52"
              className="qibla-needle-shaft"
            />
            <polygon
              points="130,38 122,56 138,56"
              className="qibla-needle-head"
            />
            <g transform="translate(117, 10)">
              <rect x="3" y="4" width="20" height="18" rx="2.5" fill="#1F1B16" stroke="#D8BD79" strokeWidth="1.2" />
              <rect x="3" y="8.8" width="20" height="3.2" fill="#D8BD79" />
            </g>
          </g>

          {/* محور المنتصف */}
          <circle cx="130" cy="130" r="6" className="qibla-pivot-outer" />
          <circle cx="130" cy="130" r="2.5" className="qibla-pivot-inner" />
        </svg>
      </div>
    </div>
  );
}
