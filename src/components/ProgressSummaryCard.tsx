import {useLocale} from '../i18n/locale';

export interface ProgressSummaryCardProps {
  title: string;
  subtitle: string;
  done: number;
  total: number;
  metaLeft?: string;
  metaRight?: string;
}

export default function ProgressSummaryCard({
  title,
  subtitle,
  done,
  total,
  metaLeft,
  metaRight,
}: ProgressSummaryCardProps) {
  const isEn = useLocale() === 'en';
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const fmt = (n: number) => (isEn ? String(n) : n.toLocaleString('ar-EG-u-nu-latn'));

  return (
    <section className="ux-progress-summary" aria-label={title}>
      <div className="ux-progress-summary-top">
        <div className="ux-progress-summary-title">
          <strong>{title}</strong>
          <small>{subtitle}</small>
        </div>
        <span className="ux-progress-ratio" dir="ltr">
          {fmt(done)} / {fmt(total)}
        </span>
      </div>
      <div
        className="ux-progress-bar"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={title}
      >
        <span style={{width: `${pct}%`}} />
      </div>
      {(metaLeft || metaRight) && (
        <div className="ux-progress-meta">
          <span>{metaLeft ?? ''}</span>
          <span>{metaRight ?? `${fmt(pct)}${isEn ? '%' : '٪'}`}</span>
        </div>
      )}
    </section>
  );
}
