import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Archive,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Flame,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {uid} from '../../id';
import {useLocale} from '../../i18n/locale';
import {toLatinDigits} from '../../lib/ui-numbers';
import BottomSheet from '../../components/BottomSheet';
import {
  type MuhasabahTrack,
  type TrackDayMark,
  type TrackDuration,
  type TrackKind,
  TRACK_DEFAULT_DURATION_DAYS,
  TRACK_MAX_DURATION_DAYS,
  TRACK_MIN_DURATION_DAYS,
  computeTrackStats,
  formatShortDayAr,
  getQurbahPresets,
  getTakhliyahPresets,
} from './muhasabah-store';
import {
  type TrackDashboardFilter,
  computeTracksDashboardSummary,
  filterActiveTracks,
  getTrackCurrentWeekSlots,
} from './tracks-dashboard-model';

export interface TrackDraft {
  kind: TrackKind;
  title: string;
}

type Props = {
  tracks: MuhasabahTrack[];
  todayKey: string;
  hidePrivateTracks: boolean;
  initialDraft?: TrackDraft | null;
  onDraftConsumed?: () => void;
  onTogglePrivacy: () => void;
  onCreateTrack: (track: MuhasabahTrack) => void;
  onMarkDay: (trackId: string, dateKey: string, mark: TrackDayMark | null) => void;
  onArchiveTrack: (trackId: string, archived: boolean) => void;
  onDeleteTrack: (trackId: string) => void;
  onClearAllTracks?: () => void;
};

const DURATIONS_AR: readonly {days: TrackDuration; label: string; sub: string}[] = [
  {days: 7, label: '7 أيام', sub: 'بداية'},
  {days: 21, label: '21 يومًا', sub: 'تأسيس'},
  {days: 40, label: '40 يومًا', sub: 'ثبات'},
];

const DURATIONS_EN: readonly {days: TrackDuration; label: string; sub: string}[] = [
  {days: 7, label: '7 days', sub: 'Start'},
  {days: 21, label: '21 days', sub: 'Habit'},
  {days: 40, label: '40 days', sub: 'Mastery'},
];

const CUSTOM_DURATION = 'custom' as const;
type DurationChoice = TrackDuration | typeof CUSTOM_DURATION;

function ProgressRing({
  percent,
  kind,
  size = 48,
}: {
  percent: number;
  kind: TrackKind | 'dashboard';
  size?: number;
}) {
  const strokeWidth = size >= 58 ? 5 : 4.2;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className={`refl-ring is-${kind}${size >= 58 ? ' is-hero' : ' is-compact'}`}
      aria-hidden="true"
    >
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
        <circle
          className="refl-ring-track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <circle
          className="refl-ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="refl-ring-val" dir="ltr">
        {toLatinDigits(clamped)}%
      </div>
    </div>
  );
}

export default function TracksPanel({
  tracks,
  todayKey,
  hidePrivateTracks,
  initialDraft,
  onDraftConsumed,
  onTogglePrivacy,
  onCreateTrack,
  onMarkDay,
  onArchiveTrack,
  onDeleteTrack,
  onClearAllTracks,
}: Props) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const n = (v: number) => toLatinDigits(v);

  const [composerOpen, setComposerOpen] = useState(Boolean(initialDraft));
  const [kind, setKind] = useState<TrackKind>(initialDraft?.kind ?? 'qurbah');
  const [title, setTitle] = useState(initialDraft?.title ?? '');
  const [durationChoice, setDurationChoice] = useState<DurationChoice>(TRACK_DEFAULT_DURATION_DAYS);
  const [customDays, setCustomDays] = useState('30');
  const [titleError, setTitleError] = useState(false);
  const [durationError, setDurationError] = useState(false);

  const [filter, setFilter] = useState<TrackDashboardFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [expandedGridIds, setExpandedGridIds] = useState<Record<string, boolean>>({});
  const [showArchived, setShowArchived] = useState(false);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const customDaysInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (durationChoice === CUSTOM_DURATION) {
      customDaysInputRef.current?.focus();
    }
  }, [durationChoice]);

  useEffect(() => {
    if (!initialDraft) return;
    setComposerOpen(true);
    setKind(initialDraft.kind);
    setTitle(initialDraft.title);
    setTitleError(false);
    onDraftConsumed?.();
  }, [initialDraft, onDraftConsumed]);

  useEffect(() => {
    try {
      const expandTarget = window.sessionStorage.getItem('rb_reflect_expand_days');
      if (!expandTarget) return;
      window.sessionStorage.removeItem('rb_reflect_expand_days');
      if (expandTarget === 'all') {
        const next: Record<string, boolean> = {};
        for (const t of tracks) {
          if (!t.archived && t.targetDays > 7) next[t.id] = true;
        }
        setExpandedGridIds(prev => ({...prev, ...next}));
      } else {
        setExpandedGridIds(prev => ({...prev, [expandTarget]: true}));
      }
    } catch { /* ignore */ }
  }, [tracks]);

  const activeTracks = useMemo(() => tracks.filter(t => !t.archived), [tracks]);
  const archivedTracks = useMemo(() => tracks.filter(t => t.archived), [tracks]);
  const hasTakhliyah = useMemo(() => tracks.some(t => t.kind === 'takhliyah'), [tracks]);
  const durations = isEn ? DURATIONS_EN : DURATIONS_AR;

  const presets = useMemo(
    () => (kind === 'qurbah' ? getQurbahPresets(locale) : getTakhliyahPresets(locale)),
    [kind, locale],
  );

  const dashboard = useMemo(
    () => computeTracksDashboardSummary(activeTracks, todayKey, locale),
    [activeTracks, todayKey, locale],
  );

  const visibleActiveTracks = useMemo(
    () => filterActiveTracks(activeTracks, filter, todayKey),
    [activeTracks, filter, todayKey],
  );

  const hasMixedKinds = dashboard.qurbahCount > 0 && dashboard.takhliyahCount > 0;
  const showFilterRow =
    activeTracks.length > 1 &&
    (hasMixedKinds || (dashboard.todayPendingCount > 0 && dashboard.todayDoneCount > 0));

  useEffect(() => {
    if (filter === 'qurbah' && dashboard.qurbahCount === 0) setFilter('all');
    if (filter === 'takhliyah' && dashboard.takhliyahCount === 0) setFilter('all');
  }, [filter, dashboard.qurbahCount, dashboard.takhliyahCount]);

  const isGridExpanded = (trackId: string) => Boolean(expandedGridIds[trackId]);

  const toggleGrid = (trackId: string) => {
    setExpandedGridIds(prev => ({...prev, [trackId]: !prev[trackId]}));
  };

  const submitTrack = () => {
    const clean = title.trim();
    if (!clean) {
      setTitleError(true);
      titleInputRef.current?.focus();
      return;
    }
    let targetDays: TrackDuration;
    if (durationChoice === CUSTOM_DURATION) {
      const parsed = Number(customDays.trim());
      if (
        !Number.isInteger(parsed)
        || parsed < TRACK_MIN_DURATION_DAYS
        || parsed > TRACK_MAX_DURATION_DAYS
      ) {
        setDurationError(true);
        customDaysInputRef.current?.focus();
        return;
      }
      targetDays = parsed;
    } else {
      targetDays = durationChoice;
    }
    onCreateTrack({
      id: uid(),
      kind,
      title: clean,
      targetDays,
      startDate: todayKey,
      marks: {},
      archived: false,
    });
    setTitle('');
    setTitleError(false);
    setDurationError(false);
    setComposerOpen(false);
    setFilter('all');
  };

  const cycleDayCell = (track: MuhasabahTrack, dateKey: string) => {
    if (dateKey > todayKey) return;
    const current = track.marks[dateKey];
    if (!current) onMarkDay(track.id, dateKey, 'done');
    else if (current === 'done') onMarkDay(track.id, dateKey, 'repented');
    else onMarkDay(track.id, dateKey, null);
  };

  const renderTrackCard = (track: MuhasabahTrack) => {
    const stats = computeTrackStats(track, todayKey);
    const todayMark = track.marks[todayKey];
    const masked = hidePrivateTracks && track.kind === 'takhliyah';
    const weekWindow = getTrackCurrentWeekSlots(track, todayKey);
    const hasFullMap = track.targetDays > 7;
    const gridOpen = hasFullMap && isGridExpanded(track.id);

    return (
      <article
        key={track.id}
        className={`panel refl-track-card is-${track.kind}${stats.isCompleted ? ' is-completed' : ''}`}
      >
        <div className="refl-track-head">
          <div className="refl-track-identity">
            <ProgressRing percent={stats.percent} kind={track.kind} size={48}/>
            <div className="refl-track-title-wrap">
              <h3>{masked ? (isEn ? 'Private Track •••' : 'مسار خاص •••') : track.title}</h3>
              <div className={`refl-track-meta-line is-${track.kind}`}>
                <span className="refl-track-kind-text">
                  {track.kind === 'qurbah'
                    ? (isEn ? 'Qurbah' : 'قُربة')
                    : (isEn ? 'Takhliyah' : 'ترك عادة')}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {isEn
                    ? `Day ${n(stats.elapsedDay)}/${n(track.targetDays)}`
                    : `اليوم ${n(stats.elapsedDay)} / ${n(track.targetDays)}`}
                </span>
                {stats.currentStreak > 0 && (
                  <span className="refl-track-streak-inline">
                    <Flame size={12} aria-hidden="true"/>
                    {isEn ? `${n(stats.currentStreak)}d` : `سلسلة ${n(stats.currentStreak)}`}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="refl-entry-actions">
            <button
              type="button"
              className="icon-btn"
              aria-label={track.archived ? (isEn ? 'Restore track' : 'استعادة المسار') : (isEn ? 'Archive track' : 'أرشفة المسار')}
              title={track.archived ? (isEn ? 'Restore' : 'استعادة') : (isEn ? 'Archive' : 'أرشفة')}
              onClick={() => onArchiveTrack(track.id, !track.archived)}
            >
              <Archive size={16}/>
            </button>
            <button
              type="button"
              className="icon-btn danger"
              aria-label={isEn ? 'Delete track' : 'حذف المسار'}
              onClick={() => setConfirmDeleteId(confirmDeleteId === track.id ? null : track.id)}
            >
              <Trash2 size={16}/>
            </button>
          </div>
        </div>

        {!track.archived && (
          <div className="refl-track-today-actions" role="group" aria-label={isEn ? 'Log today’s status' : 'تسجيل حالة اليوم'}>
            <button
              type="button"
              className={`refl-mark-btn is-done${todayMark === 'done' ? ' is-active' : ''}`}
              aria-pressed={todayMark === 'done'}
              onClick={() => onMarkDay(track.id, todayKey, todayMark === 'done' ? null : 'done')}
            >
              <Check size={16} aria-hidden="true"/>
              <span>{isEn ? 'Committed Today' : 'التزمت اليوم'}</span>
            </button>
            <button
              type="button"
              className={`refl-mark-btn is-repented${todayMark === 'repented' ? ' is-active' : ''}`}
              aria-pressed={todayMark === 'repented'}
              onClick={() => onMarkDay(track.id, todayKey, todayMark === 'repented' ? null : 'repented')}
            >
              <RotateCcw size={15} aria-hidden="true"/>
              <span>{isEn ? 'Renewed' : 'تُبت وجدّدت'}</span>
            </button>
          </div>
        )}

        {stats.isCompleted && (
          <div className="refl-completed-banner">
            {isEn
              ? `Completed ${n(track.targetDays)} days — Alhamdulillah.`
              : `أتممت ${n(track.targetDays)} يومًا بحمد الله.`}
          </div>
        )}

        {/* Interactive current 7-day strip always visible for instant follow-up */}
        <div className="refl-track-week-wrap">
          <div className="refl-track-week-head">
            <span className="refl-track-week-label">
              {hasFullMap
                ? (isEn
                  ? `Week ${n(weekWindow.weekNumber)} of ${n(weekWindow.totalWeeks)}`
                  : `الأسبوع ${n(weekWindow.weekNumber)} من ${n(weekWindow.totalWeeks)}`)
                : (isEn ? '7-Day Progress' : 'متابعة الأيام (7)')}
            </span>
            {hasFullMap && (
              <button
                type="button"
                className="refl-map-expand-btn"
                aria-expanded={gridOpen}
                onClick={() => toggleGrid(track.id)}
              >
                <span>
                  {gridOpen
                    ? (isEn ? 'Hide full map' : 'إخفاء الكل')
                    : (isEn ? `All ${n(track.targetDays)} days` : `كل الأيام (${n(track.targetDays)})`)}
                </span>
                {gridOpen ? <ChevronUp size={14} aria-hidden="true"/> : <ChevronDown size={14} aria-hidden="true"/>}
              </button>
            )}
          </div>

          {!gridOpen ? (
            <div className="refl-track-week-strip" role="group" aria-label={isEn ? 'Current week days' : 'أيام الأسبوع الحالي'}>
              {weekWindow.slots.map(slot => {
                const mark = track.marks[slot.dateKey];
                const shortDate = toLatinDigits(formatShortDayAr(slot.dateKey, locale));
                const statusLabel = mark === 'done'
                  ? (isEn ? 'Committed' : 'ملتزم')
                  : mark === 'repented'
                    ? (isEn ? 'Renewed' : 'مجدّد')
                    : slot.isFuture
                      ? (isEn ? 'Upcoming' : 'قادم')
                      : (isEn ? 'Unrecorded' : 'غير مسجل');
                return (
                  <button
                    key={slot.dateKey}
                    type="button"
                    disabled={slot.isFuture}
                    className={`refl-track-cell is-week-slot${mark ? ` is-${mark} on` : ''}${slot.isToday ? ' is-today' : ''}${slot.isFuture ? ' is-future' : ''}`}
                    title={isEn ? `Day ${slot.dayIndex} (${shortDate}) — ${statusLabel}` : `اليوم ${n(slot.dayIndex)} (${shortDate}) — ${statusLabel}`}
                    aria-label={isEn ? `Day ${slot.dayIndex}, ${shortDate}, ${statusLabel}` : `اليوم ${n(slot.dayIndex)}، ${shortDate}، ${statusLabel}`}
                    onClick={() => cycleDayCell(track, slot.dateKey)}
                  >
                    {mark === 'done' ? <Check size={13}/> : mark === 'repented' ? <RotateCcw size={12}/> : n(slot.dayIndex)}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="refl-track-grid-expanded">
              <div className={`refl-track-grid days-${track.targetDays}`}>
                {stats.dayRange.map((dateKey, idx) => {
                  const mark = track.marks[dateKey];
                  const isFuture = dateKey > todayKey;
                  const isToday = dateKey === todayKey;
                  const shortDate = toLatinDigits(formatShortDayAr(dateKey, locale));
                  const statusLabel = mark === 'done'
                    ? (isEn ? 'Committed' : 'ملتزم')
                    : mark === 'repented'
                      ? (isEn ? 'Renewed' : 'مجدّد')
                      : isFuture
                        ? (isEn ? 'Upcoming' : 'قادم')
                        : (isEn ? 'Unrecorded' : 'غير مسجل');
                  return (
                    <button
                      key={dateKey}
                      type="button"
                      disabled={isFuture}
                      className={`refl-track-cell${mark ? ` is-${mark} on` : ''}${isToday ? ' is-today' : ''}${isFuture ? ' is-future' : ''}`}
                      title={isEn ? `Day ${idx + 1} (${shortDate}) — ${statusLabel}` : `اليوم ${n(idx + 1)} (${shortDate}) — ${statusLabel}`}
                      aria-label={isEn ? `Day ${idx + 1}, ${shortDate}, ${statusLabel}` : `اليوم ${n(idx + 1)}، ${shortDate}، ${statusLabel}`}
                      onClick={() => cycleDayCell(track, dateKey)}
                    >
                      {mark === 'done' ? <Check size={12}/> : mark === 'repented' ? <RotateCcw size={11}/> : n(idx + 1)}
                    </button>
                  );
                })}
              </div>
              <div className="refl-dot-legend" aria-hidden="true">
                <span className="refl-dot-legend-item">
                  <span className="refl-dot-swatch is-done"/> {isEn ? 'Committed' : 'ملتزم'}
                </span>
                <span className="refl-dot-legend-item">
                  <span className="refl-dot-swatch is-repented"/> {isEn ? 'Renewed' : 'مجدّد'}
                </span>
                <span className="refl-dot-legend-item">
                  <span className="refl-dot-swatch is-empty"/> {isEn ? 'Unrecorded' : 'غير مسجل'}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="refl-track-metrics is-three" aria-label={isEn ? 'Track metrics' : 'إحصاءات المسار'}>
          <div className="refl-metric-item">
            <strong dir="ltr">{n(stats.doneCount)} / {n(track.targetDays)}</strong>
            <span>{isEn ? 'Kept' : 'أيام الالتزام'}</span>
          </div>
          <div className="refl-metric-item">
            <strong>{n(stats.remainingDays)}</strong>
            <span>{isEn ? 'Remaining' : 'المتبقي'}</span>
          </div>
          <div className="refl-metric-item">
            <strong>{n(stats.longestStreak)}</strong>
            <span>{isEn ? 'Best streak' : 'أطول سلسلة'}</span>
          </div>
        </div>

        {confirmDeleteId === track.id && (
          <div className="refl-confirm-delete" role="alert">
            <span>{isEn ? 'Delete this track permanently?' : 'حذف هذا المسار نهائيًا؟'}</span>
            <div className="refl-confirm-btns">
              <button type="button" className="soft-btn" onClick={() => setConfirmDeleteId(null)}>{isEn ? 'Cancel' : 'إلغاء'}</button>
              <button
                type="button"
                className="selected refl-danger-btn"
                onClick={() => { onDeleteTrack(track.id); setConfirmDeleteId(null); }}
              >
                {isEn ? 'Delete' : 'حذف'}
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="refl-tracks-view">
      {/* Tracking Dashboard Overview Panel */}
      <section className="panel refl-tracks-dashboard" aria-label={isEn ? 'Tracks follow-up dashboard' : 'لوحة متابعة المسارات'}>
        <div className="refl-dash-top">
          <div className="refl-dash-title-group">
            <h3>{isEn ? 'Tracks' : 'لوحة المسارات'}</h3>
            {activeTracks.length > 0 && (
              <span className="refl-dash-subtitle">
                {dashboard.todayPendingCount === 0
                  ? (isEn ? 'All logged today' : 'تم تسجيل اليوم')
                  : (isEn
                    ? `${n(dashboard.todayPendingCount)} left today`
                    : `متبقي ${n(dashboard.todayPendingCount)} اليوم`)}
              </span>
            )}
          </div>

          <div className="refl-tracks-toolbar">
            {hasTakhliyah && (
              <button
                type="button"
                className="icon-btn refl-dash-icon-btn"
                aria-pressed={hidePrivateTracks}
                aria-label={hidePrivateTracks ? (isEn ? 'Show private tracks' : 'إظهار مسارات التخلّي') : (isEn ? 'Hide private tracks' : 'إخفاء مسارات التخلّي')}
                title={hidePrivateTracks ? (isEn ? 'Show private tracks' : 'إظهار التخلّي') : (isEn ? 'Hide private tracks' : 'إخفاء التخلّي')}
                onClick={onTogglePrivacy}
              >
                {hidePrivateTracks ? <Eye size={16}/> : <EyeOff size={16}/>}
              </button>
            )}
            {tracks.length > 0 && onClearAllTracks && (
              <button
                type="button"
                className="icon-btn danger refl-dash-icon-btn"
                aria-expanded={confirmClearAll}
                aria-label={isEn ? 'Clear all tracks' : 'مسح جميع المسارات'}
                title={isEn ? 'Clear all tracks' : 'مسح المسارات'}
                onClick={() => setConfirmClearAll(v => !v)}
              >
                <Trash2 size={16} aria-hidden="true"/>
              </button>
            )}
            {tracks.length > 0 && onClearAllTracks && (
              <button
                type="button"
                className="soft-btn danger"
                aria-expanded={confirmClearAll}
                onClick={() => setConfirmClearAll(v => !v)}
              >
                <Trash2 size={15} aria-hidden="true"/> {isEn ? 'Clear Tracks' : 'مسح المسارات'}
              </button>
            )}
            <button
              type="button"
              className="primary refl-add-track-btn"
              onClick={() => {
                setConfirmClearAll(false);
                setTitleError(false);
                setComposerOpen(true);
              }}
            >
              <Plus size={16} aria-hidden="true"/> {isEn ? 'New Track' : 'مسار جديد'}
            </button>
          </div>
        </div>

        {confirmClearAll && tracks.length > 0 && onClearAllTracks && (
          <div className="refl-confirm-delete" role="alert">
            <span>{isEn ? 'Clear all tracks and start fresh?' : 'مسح جميع المسارات والبدء من جديد؟'}</span>
            <div className="refl-confirm-btns">
              <button type="button" className="soft-btn" onClick={() => setConfirmClearAll(false)}>
                {isEn ? 'Cancel' : 'إلغاء'}
              </button>
              <button
                type="button"
                className="selected refl-danger-btn"
                onClick={() => {
                  onClearAllTracks();
                  setConfirmClearAll(false);
                  setConfirmDeleteId(null);
                  setShowArchived(false);
                }}
              >
                {isEn ? 'Confirm' : 'تأكيد المسح'}
              </button>
            </div>
          </div>
        )}

        {activeTracks.length > 0 && (
          <>
            <div className="refl-dash-hero">
              <ProgressRing percent={dashboard.todayPercent} kind="dashboard" size={62}/>
              <div className="refl-dash-kpis">
                <div className="refl-dash-kpi">
                  <strong dir="ltr">{n(dashboard.todayDoneCount)} / {n(dashboard.totalActive)}</strong>
                  <span>{isEn ? 'Today' : 'إنجاز اليوم'}</span>
                </div>
                <div className="refl-dash-kpi">
                  <strong dir="ltr">{n(dashboard.overallCommitmentPercent)}%</strong>
                  <span>{isEn ? 'Commitment' : 'الالتزام العام'}</span>
                </div>
                <div className="refl-dash-kpi">
                  <strong>{n(dashboard.bestStreak)}</strong>
                  <span>{isEn ? 'Best streak' : 'أطول سلسلة'}</span>
                </div>
              </div>
            </div>

            <div className="refl-dash-week" aria-label={isEn ? 'Last 7 days consistency' : 'الالتزام خلال آخر 7 أيام'}>
              <div className="refl-dash-week-head">
                <span>{isEn ? 'Last 7 Days' : 'آخر 7 أيام'}</span>
                <span className="refl-dash-week-meta">
                  {isEn
                    ? `${n(dashboard.totalActive)} active`
                    : `${n(dashboard.totalActive)} ${dashboard.totalActive === 1 ? 'مسار نشط' : dashboard.totalActive === 2 ? 'مساران نشطان' : 'مسارات نشطة'}`}
                </span>
              </div>
              <div className="refl-dash-week-grid">
                {dashboard.last7Days.map(day => (
                  <div
                    key={day.dateKey}
                    className={`refl-dash-day lvl-${day.level}${day.isToday ? ' is-today' : ''}`}
                    title={
                      day.eligibleCount > 0
                        ? (isEn
                          ? `${day.label} ${day.dayNum}: ${day.doneCount}/${day.eligibleCount} kept`
                          : `${day.label} ${n(day.dayNum)}: ${n(day.doneCount)} من ${n(day.eligibleCount)}`)
                        : `${day.label} ${n(day.dayNum)}`
                    }
                  >
                    <span className="refl-dash-day-dot" aria-hidden="true">
                      {day.level === 3 ? (
                        <Check size={12}/>
                      ) : day.doneCount > 0 ? (
                        n(day.doneCount)
                      ) : (
                        n(day.dayNum)
                      )}
                    </span>
                    <small>{day.label}</small>
                  </div>
                ))}
              </div>
            </div>

            {showFilterRow && (
              <div className="refl-dash-filters" role="tablist" aria-label={isEn ? 'Filter tracks' : 'تصفية المسارات'}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'all'}
                  className={`refl-dash-filter-btn${filter === 'all' ? ' is-active' : ''}`}
                  onClick={() => setFilter('all')}
                >
                  {isEn ? `All (${n(dashboard.totalActive)})` : `الكل (${n(dashboard.totalActive)})`}
                </button>
                {dashboard.todayPendingCount > 0 && dashboard.todayDoneCount > 0 && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={filter === 'pending'}
                    className={`refl-dash-filter-btn${filter === 'pending' ? ' is-active' : ''}`}
                    onClick={() => setFilter('pending')}
                  >
                    {isEn ? `Pending (${n(dashboard.todayPendingCount)})` : `متبقي اليوم (${n(dashboard.todayPendingCount)})`}
                  </button>
                )}
                {hasMixedKinds && (
                  <>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={filter === 'qurbah'}
                      className={`refl-dash-filter-btn${filter === 'qurbah' ? ' is-active' : ''}`}
                      onClick={() => setFilter('qurbah')}
                    >
                      {isEn ? `Qurbah (${n(dashboard.qurbahCount)})` : `قُربة (${n(dashboard.qurbahCount)})`}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={filter === 'takhliyah'}
                      className={`refl-dash-filter-btn${filter === 'takhliyah' ? ' is-active' : ''}`}
                      onClick={() => setFilter('takhliyah')}
                    >
                      {isEn ? `Takhliyah (${n(dashboard.takhliyahCount)})` : `ترك عادة (${n(dashboard.takhliyahCount)})`}
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}

        {/* Streamlined Zero-Fluff Track Composer */}
        <BottomSheet
          open={composerOpen}
          title={isEn ? 'New Track' : 'مسار جديد'}
          onClose={() => setComposerOpen(false)}
        >
          <form
            className="refl-track-composer"
            onSubmit={e => {
              e.preventDefault();
              submitTrack();
            }}
          >
            <div className="refl-mode-switch" role="tablist" aria-label={isEn ? 'Track type' : 'نوع المسار'}>
              <button
                type="button"
                role="tab"
                aria-selected={kind === 'qurbah'}
                className={kind === 'qurbah' ? 'is-active' : ''}
                onClick={() => {
                  setKind('qurbah');
                  setTitleError(false);
                }}
              >
                {isEn ? 'Build Qurbah' : 'بناء قُربة'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={kind === 'takhliyah'}
                className={kind === 'takhliyah' ? 'is-active' : ''}
                onClick={() => {
                  setKind('takhliyah');
                  setTitleError(false);
                }}
              >
                {isEn ? 'Leave a Habit' : 'ترك عادة'}
              </button>
            </div>

            <div className="refl-structured-form">
              <label className={`refl-field${titleError ? ' has-error' : ''}`}>
                <span>
                  {kind === 'qurbah'
                    ? (isEn ? 'Deed Name' : 'اسم القُربة')
                    : (isEn ? 'Habit to Leave' : 'العادة التي تتركها')}
                </span>
                <input
                  ref={titleInputRef}
                  value={title}
                  aria-invalid={titleError}
                  autoFocus
                  onChange={e => {
                    setTitle(e.target.value);
                    if (titleError && e.target.value.trim()) setTitleError(false);
                  }}
                  placeholder={
                    kind === 'qurbah'
                      ? (isEn ? 'e.g. Duha prayer daily' : 'مثال: صلاة الضحى يوميًا')
                      : (isEn ? 'e.g. Avoid staying up late' : 'مثال: تقليل السهر')
                  }
                />
                {titleError && (
                  <small className="refl-field-error" role="alert">
                    {isEn ? 'Please enter a track name.' : 'اكتب اسم المسار أولًا.'}
                  </small>
                )}
              </label>

              <div className="refl-field">
                <span className="refl-presets-label">{isEn ? 'Quick picks' : 'اقتراحات سريعة'}</span>
                <div className="refl-preset-chips" role="group" aria-label={isEn ? 'Suggested tracks' : 'اقتراحات سريعة للمسار'}>
                  {presets.map(preset => {
                    const selected = title.trim() === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        className={`refl-preset-chip${selected ? ' is-active' : ''}`}
                        aria-pressed={selected}
                        onClick={() => {
                          setTitle(preset);
                          setTitleError(false);
                        }}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="refl-field">
                <span>{isEn ? 'Duration' : 'المدة'}</span>
                <div className="refl-duration-grid" role="group" aria-label={isEn ? 'Choose track duration' : 'اختيار مدة المسار'}>
                  {durations.map(opt => (
                    <button
                      key={opt.days}
                      type="button"
                      className={`refl-duration-btn${durationChoice === opt.days ? ' is-active' : ''}`}
                      aria-pressed={durationChoice === opt.days}
                      onClick={() => {
                        setDurationChoice(opt.days);
                        setDurationError(false);
                      }}
                    >
                      <strong>{opt.label}</strong>
                      <small>{opt.sub}</small>
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`refl-duration-btn${durationChoice === CUSTOM_DURATION ? ' is-active' : ''}`}
                    aria-pressed={durationChoice === CUSTOM_DURATION}
                    onClick={() => {
                      setDurationChoice(CUSTOM_DURATION);
                      setDurationError(false);
                    }}
                  >
                    <strong>{isEn ? 'Custom' : 'مخصص'}</strong>
                    <small>{isEn ? 'Your choice' : 'مدتك'}</small>
                  </button>
                </div>
                {durationChoice === CUSTOM_DURATION && (
                  <label className={`refl-field refl-custom-duration${durationError ? ' has-error' : ''}`}>
                    <span>
                      {isEn
                        ? `Number of days (${TRACK_MIN_DURATION_DAYS}–${TRACK_MAX_DURATION_DAYS})`
                        : `عدد الأيام (${TRACK_MIN_DURATION_DAYS}–${TRACK_MAX_DURATION_DAYS})`}
                    </span>
                    <input
                      ref={customDaysInputRef}
                      type="number"
                      inputMode="numeric"
                      min={TRACK_MIN_DURATION_DAYS}
                      max={TRACK_MAX_DURATION_DAYS}
                      step={1}
                      value={customDays}
                      aria-invalid={durationError}
                      placeholder={isEn ? 'e.g. 30' : 'مثال: 30'}
                      onChange={e => {
                        setCustomDays(e.target.value);
                        setDurationError(false);
                      }}
                    />
                    {durationError && (
                      <small className="refl-field-error" role="alert">
                        {isEn
                          ? `Enter a whole number from ${TRACK_MIN_DURATION_DAYS} to ${TRACK_MAX_DURATION_DAYS}.`
                          : `أدخل عددًا صحيحًا من ${TRACK_MIN_DURATION_DAYS} إلى ${TRACK_MAX_DURATION_DAYS} يومًا.`}
                      </small>
                    )}
                  </label>
                )}
              </div>
            </div>

            <div className="refl-composer-submit">
              <button type="submit" className="primary refl-submit-wide">
                <Check size={16} aria-hidden="true"/> {isEn ? 'Start Track' : 'ابدأ المسار'}
              </button>
            </div>
          </form>
        </BottomSheet>
      </section>

      {activeTracks.length === 0 && !composerOpen && (
        <section className="panel refl-tracks-empty">
          <strong>{isEn ? 'No active tracks yet' : 'لا توجد مسارات نشطة بعد'}</strong>
          <p className="muted">
            {isEn
              ? 'Pick a good deed to build or a habit to leave for 7, 21, 40, or a custom number of days.'
              : 'اختر قُربة تداوم عليها أو عادة تتركها لمدة 7 أو 21 أو 40 يومًا أو مدة تختارها بنفسك.'}
          </p>
          <button type="button" className="primary refl-empty-cta" onClick={() => setComposerOpen(true)}>
            <Plus size={16} aria-hidden="true"/> {isEn ? 'New Track' : 'إضافة مسار جديد'}
          </button>
        </section>
      )}

      {activeTracks.length > 0 && visibleActiveTracks.length === 0 && (
        <section className="panel refl-filter-done-card">
          <p>
            {filter === 'pending'
              ? (isEn ? 'You logged all your tracks for today.' : 'أتممت تسجيل جميع مساراتك لليوم بحمد الله.')
              : (isEn ? 'No tracks in this category.' : 'لا توجد مسارات في هذا التصنيف.')}
          </p>
          <button type="button" className="soft-btn" onClick={() => setFilter('all')}>
            {isEn ? 'Show all tracks' : 'عرض جميع المسارات'}
          </button>
        </section>
      )}

      <div className="refl-tracks-list">
        {visibleActiveTracks.map(renderTrackCard)}
      </div>

      {archivedTracks.length > 0 && (
        <section className="panel">
          <div className="refl-list-head">
            <h3>{isEn ? `Archived (${n(archivedTracks.length)})` : `المسارات المؤرشفة (${n(archivedTracks.length)})`}</h3>
            <button type="button" className="soft-btn" onClick={() => setShowArchived(v => !v)}>
              {showArchived ? (isEn ? 'Hide' : 'إخفاء') : (isEn ? 'Show' : 'عرض')}
            </button>
          </div>
          {showArchived && <div className="refl-archived-list">{archivedTracks.map(renderTrackCard)}</div>}
        </section>
      )}
    </div>
  );
}
