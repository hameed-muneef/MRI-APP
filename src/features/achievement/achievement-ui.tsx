// عناصر العرض المشتركة لشاشة الإنجاز: الأيقونة الدالة على الحالة، حلقة التقدم،
// الشريط، شريط الحضور المصغّر، بلوك الحضور، الكارت، البلوك، السطر، ومربع المؤشر.
// مستخرجة من AchievementView (البند 35) بلا أي تغيير في السلوك أو الأنماط.
import type {ReactNode} from 'react';
import {AlertCircle, BookOpen, CheckCircle2, ChevronLeft, Clock, MinusCircle} from 'lucide-react';
import {attendanceStripFor, type DayKind, type PresenceCell, type Stat, type Tone} from '../../achievement/selectors';
import type {PeriodId} from '../../achievement/dates';

export type Category = 'quran' | 'sunnah' | 'goals' | 'adhkar' | 'prayer' | 'tasks';

export const ar = (n: number) => n.toLocaleString('ar-EG-u-nu-latn');
export const PRESENCE_LABEL: Record<PresenceCell['state'], string> = {
  done: 'يوم حضور وإنجاز',
  empty: 'لم يُسجَّل نشاط',
  today: 'اليوم — لم يُسجَّل بعد',
  future: 'قادم',
};
export const weekdayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {weekday: 'short'});
export const shortDayMonthFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {day: 'numeric', month: 'short'});
export const dayNum = (key: string) => ar(Number(key.slice(8)));

export function ToneIcon({tone, size = 14}: {tone: Tone; size?: number}) {
  if (tone === 'good') return <CheckCircle2 size={size} aria-hidden="true" />;
  if (tone === 'steady') return <Clock size={size} aria-hidden="true" />;
  if (tone === 'behind') return <AlertCircle size={size} aria-hidden="true" />;
  return <MinusCircle size={size} aria-hidden="true" />;
}

export function ProgressRing({ratio, tone, size = 46}: {ratio?: number; tone: Tone; size?: number}) {
  if (ratio === undefined) return null;
  const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  const stroke = 3.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);
  return (
    <span className="ach-ring" data-tone={tone} style={{width: size, height: size}} aria-hidden="true">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle className="ach-ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle
          className="ach-ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="ach-ring-val">{ar(pct)}٪</span>
    </span>
  );
}

export function Bar({ratio, tone, label}: {ratio?: number; tone: Tone; label: string}) {
  if (ratio === undefined) return null;
  const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  return (
    <div
      className="ach-bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      data-tone={tone}
    >
      <i style={{width: `${pct}%`}} />
    </div>
  );
}

export function MiniPresenceStrip({days, activeSet, todayStr}: {days: string[]; activeSet: Set<string>; todayStr: string}) {
  const count = days.filter(d => activeSet.has(d)).length;
  return (
    <span className="ach-mini-presence" aria-label={`حضرت ${ar(count)} من ${ar(days.length)} أيام في آخر أسبوع`}>
      <span className="ach-mini-bars" aria-hidden="true">
        {days.map(d => {
          const active = activeSet.has(d);
          const isToday = d === todayStr;
          return (
            <i
              key={d}
              className="ach-mini-bar"
              data-active={active ? '1' : '0'}
              data-today={isToday ? '1' : '0'}
              title={`${shortDayMonthFmt.format(new Date(`${d}T12:00:00`))} · ${active ? 'حضور' : 'بلا تسجيل'}`}
            />
          );
        })}
      </span>
      <span className="ach-mini-caption">
        {count > 0 ? `حضرت ${ar(count)} من ٧ أيام` : 'آخر ٧ أيام'}
      </span>
    </span>
  );
}

export function PresenceBlock({
  title,
  activeDays,
  period,
  now,
}: {
  title: string;
  activeDays: Set<string>;
  period: PeriodId;
  now: Date;
}) {
  const strip = attendanceStripFor(activeDays, period, now);
  const stripPeriod = period === 'today' ? 'week' : period;
  const tone: Tone = strip.activeCount === 0 ? 'none' : strip.elapsedCount > 0 && strip.activeCount / strip.elapsedCount >= 0.7 ? 'good' : 'steady';
  const chipLabel =
    period === 'today'
      ? `آخر ٧ أيام: ${ar(strip.activeCount)} من ٧`
      : `أيام الحضور: ${ar(strip.activeCount)} من ${ar(strip.elapsedCount)}`;

  return (
    <Block title={title} tone={tone} chip={chipLabel}>
      <div className="ach-strip" data-period={stripPeriod} role="list">
        {strip.cells.map(c => {
          const wd = weekdayFmt.format(new Date(`${c.date}T12:00:00`));
          const dn = dayNum(c.date);
          const kind: DayKind = c.state === 'done' ? 'done' : c.state === 'today' ? 'pending' : c.state === 'future' ? 'future' : 'missed';
          return (
            <span
              key={c.date}
              role="listitem"
              className="ach-day"
              data-kind={kind}
              title={`${c.date} · ${PRESENCE_LABEL[c.state]}`}
              aria-label={`${wd} ${dn}: ${PRESENCE_LABEL[c.state]}`}
            >
              {stripPeriod === 'week' ? (
                <>
                  <span className="ach-day-wd">{wd}</span>
                  <span className="ach-day-num">{dn}</span>
                </>
              ) : stripPeriod === 'month' ? (
                <span className="ach-day-num">{dn}</span>
              ) : (
                <span className="sr-only">{dn}</span>
              )}
            </span>
          );
        })}
      </div>
      <p className="ach-legend">
        <span><i data-kind="done" />يوم حضور</span>
        <span><i data-kind="missed" />بلا تسجيل</span>
      </p>
    </Block>
  );
}

export function Card({
  icon: Icon,
  title,
  stat,
  days7,
  activeSet,
  todayStr,
  onClick,
  id,
}: {
  icon: typeof BookOpen;
  title: string;
  stat: Stat;
  days7: string[];
  activeSet: Set<string>;
  todayStr: string;
  onClick: () => void;
  id: Category;
}) {
  return (
    <button type="button" className="ach-card" data-tone={stat.tone} data-ach-card={id} onClick={onClick}>
      <span className="ach-card-head">
        <span className="ach-ico">
          <Icon size={18} aria-hidden="true" />
        </span>
        <strong className="ach-card-title">{title}</strong>
        <ChevronLeft size={16} className="ach-chev" aria-hidden="true" />
      </span>

      <span className="ach-card-body">
        <span className="ach-card-copy">
          <span className="ach-headline">{stat.headline}</span>
          <span className="ach-detail">{stat.detail}</span>
        </span>
        <ProgressRing ratio={stat.ratio} tone={stat.tone} />
      </span>

      <Bar ratio={stat.ratio} tone={stat.tone} label={`${title}: ${stat.detail}`} />

      <span className="ach-card-foot">
        <span className="ach-status" data-tone={stat.tone}>
          <ToneIcon tone={stat.tone} size={13} />
          <span>{stat.status}</span>
        </span>
        <MiniPresenceStrip days={days7} activeSet={activeSet} todayStr={todayStr} />
      </span>
    </button>
  );
}

export function Block({
  title,
  children,
  tone,
  chip,
}: {
  title: string;
  children: ReactNode;
  tone?: Tone;
  chip?: string;
}) {
  const resolvedTone = tone ?? 'none';
  return (
    <section className="ach-block" data-tone={resolvedTone}>
      <header className="ach-block-head">
        <h3>{title}</h3>
        {chip && (
          <span className="ach-chip" data-tone={resolvedTone}>
            <ToneIcon tone={resolvedTone} size={13} />
            <span>{chip}</span>
          </span>
        )}
      </header>
      <div className="ach-block-body">{children}</div>
    </section>
  );
}

export const Row = ({k, v, emphasis}: {k: string; v: string; emphasis?: Tone}) => (
  <div className="ach-row" data-emphasis={emphasis}>
    <span>{k}</span>
    <b>{v === '٠' || v === '0' ? 'صفر' : v}</b>
  </div>
);

export function KpiTile({label, value, tone}: {label: string; value: string; tone?: Tone}) {
  return (
    <div className="ach-kpi-tile" data-tone={tone ?? 'none'}>
      <strong>{value === '٠' || value === '0' ? 'صفر' : value}</strong>
      <span>{label}</span>
    </div>
  );
}
