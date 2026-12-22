import {useEffect, useRef, useState} from 'react';
import {
  Archive,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {uid} from '../../id';
import {useLocale} from '../../i18n/locale';
import BottomSheet from '../../components/BottomSheet';
import {
  type MuhasabahTrack,
  type TrackDayMark,
  type TrackDuration,
  type TrackKind,
  computeTrackStats,
  formatShortDayAr,
} from './muhasabah-store';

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
  {days: 7, label: '٧ أيام', sub: 'بداية خفيفة'},
  {days: 21, label: '٢١ يومًا', sub: 'تأسيس عادة'},
  {days: 40, label: '٤٠ يومًا', sub: 'رسوخ وإخلاص'},
];

const DURATIONS_EN: readonly {days: TrackDuration; label: string; sub: string}[] = [
  {days: 7, label: '7 days', sub: 'Gentle start'},
  {days: 21, label: '21 days', sub: 'Build a habit'},
  {days: 40, label: '40 days', sub: 'Deep consistency'},
];

function ProgressRing({percent, kind, isEn}: {percent: number; kind: TrackKind; isEn: boolean}) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className={`refl-ring is-${kind}`} aria-hidden="true">
      <svg viewBox="0 0 54 54" width="54" height="54">
        <circle className="refl-ring-track" cx="27" cy="27" r={radius} strokeWidth="4.5" fill="none"/>
        <circle
          className="refl-ring-fill"
          cx="27"
          cy="27"
          r={radius}
          strokeWidth="4.5"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="refl-ring-val">
        {isEn ? `${clamped.toLocaleString('en-US')}%` : `${clamped.toLocaleString('ar')}٪`}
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
  const n = (v: number) => v.toLocaleString(isEn ? 'en-US' : 'ar');
  const pct = (v: number) => (isEn ? `${n(v)}%` : `${n(v)}٪`);

  const [composerOpen, setComposerOpen] = useState(Boolean(initialDraft));
  const [kind, setKind] = useState<TrackKind>(initialDraft?.kind ?? 'qurbah');
  const [title, setTitle] = useState(initialDraft?.title ?? '');
  const [targetDays, setTargetDays] = useState<TrackDuration>(21);
  const [intention, setIntention] = useState('');
  const [fallbackPlan, setFallbackPlan] = useState('');
  const [showOptional, setShowOptional] = useState(initialDraft?.kind === 'takhliyah');
  const [titleError, setTitleError] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [expandedGridIds, setExpandedGridIds] = useState<Record<string, boolean>>({});
  const [showArchived, setShowArchived] = useState(false);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!initialDraft) return;
    setComposerOpen(true);
    setKind(initialDraft.kind);
    setTitle(initialDraft.title);
    setTitleError(false);
    setShowOptional(initialDraft.kind === 'takhliyah');
    onDraftConsumed?.();
  }, [initialDraft, onDraftConsumed]);

  const activeTracks = tracks.filter(t => !t.archived);
  const archivedTracks = tracks.filter(t => t.archived);
  const hasTakhliyah = tracks.some(t => t.kind === 'takhliyah');
  const durations = isEn ? DURATIONS_EN : DURATIONS_AR;

  const isGridExpanded = (trackId: string) => {
    if (trackId in expandedGridIds) return expandedGridIds[trackId];
    return activeTracks.length <= 2;
  };

  const toggleGrid = (trackId: string) => {
    setExpandedGridIds(prev => ({...prev, [trackId]: !isGridExpanded(trackId)}));
  };

  const submitTrack = () => {
    const clean = title.trim();
    if (!clean) {
      setTitleError(true);
      titleInputRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
      titleInputRef.current?.focus();
      return;
    }
    onCreateTrack({
      id: uid(),
      kind,
      title: clean,
      targetDays,
      startDate: todayKey,
      intention: intention.trim() || undefined,
      fallbackPlan: fallbackPlan.trim() || undefined,
      marks: {},
      archived: false,
    });
    setTitle('');
    setIntention('');
    setFallbackPlan('');
    setTitleError(false);
    setComposerOpen(false);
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
    const gridOpen = isGridExpanded(track.id);

    return (
      <article
        key={track.id}
        className={`panel refl-track-card is-${track.kind}${stats.isCompleted ? ' is-completed' : ''}`}
      >
        <div className="refl-track-head">
          <div className="refl-track-identity">
            <ProgressRing percent={stats.percent} kind={track.kind} isEn={isEn}/>
            <div className="refl-track-title-wrap">
              <div className={`refl-track-kicker is-${track.kind}`}>
                {track.kind === 'qurbah'
                  ? (isEn ? 'Qurbah Track' : 'بناء قُربة')
                  : (isEn ? 'Takhliyah Track' : 'تخلّي ومجاهدة')}
                <span aria-hidden="true"> · </span>
                {isEn
                  ? `Day ${n(stats.elapsedDay)} of ${n(track.targetDays)}`
                  : `اليوم ${n(stats.elapsedDay)} من ${n(track.targetDays)}`}
              </div>
              <h3>{masked ? (isEn ? 'Private Takhliyah Track •••' : 'مسار تخلّي خاص •••') : track.title}</h3>
              <div className="refl-track-sub">
                {isEn ? `Started ${formatShortDayAr(track.startDate, locale)}` : `بدأ ${formatShortDayAr(track.startDate, locale)}`}
                {stats.currentStreak > 0 && (
                  isEn
                    ? ` · ${n(stats.currentStreak)}-day streak`
                    : ` · سلسلة ${n(stats.currentStreak)} متتالية`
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

        <div className="refl-track-metrics" aria-label={isEn ? 'Commitment statistics for this track' : 'إحصاءات الالتزام في هذا المسار'}>
          <div className="refl-metric-item">
            <strong>{n(stats.doneCount)} / {n(track.targetDays)}</strong>
            <span>{isEn ? 'Days kept' : 'أيام الالتزام'}</span>
          </div>
          <div className="refl-metric-item">
            <strong>{n(stats.remainingDays)}</strong>
            <span>{isEn ? 'Days left' : 'متبقٍ للهدف'}</span>
          </div>
          <div className="refl-metric-item">
            <strong>{n(stats.longestStreak)}</strong>
            <span>{isEn ? 'Best streak' : 'أطول سلسلة'}</span>
          </div>
        </div>

        <div
          className={`refl-pillar-bar is-${track.kind}`}
          role="progressbar"
          aria-valuenow={stats.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={
            isEn
              ? `Completion percentage for ${masked ? 'private track' : track.title}`
              : `نسبة إتمام ${masked ? 'المسار الخاص' : track.title}`
          }
        >
          <span style={{width: `${stats.percent}%`}}/>
        </div>

        {!masked && (track.intention || track.fallbackPlan) && (
          <div className="refl-track-notes">
            {track.intention && <p><strong>{isEn ? 'Intention:' : 'النية:'}</strong> {track.intention}</p>}
            {track.fallbackPlan && <p><strong>{isEn ? 'In moments of weakness:' : 'عند لحظة الضعف:'}</strong> {track.fallbackPlan}</p>}
          </div>
        )}

        {!track.archived && (
          <div className="refl-track-today-actions" role="group" aria-label={isEn ? 'Log today’s status' : 'تسجيل حالة اليوم'}>
            <button
              type="button"
              className={`refl-mark-btn is-done${todayMark === 'done' ? ' is-active' : ''}`}
              aria-pressed={todayMark === 'done'}
              onClick={() => onMarkDay(track.id, todayKey, todayMark === 'done' ? null : 'done')}
            >
              <Check size={16} aria-hidden="true"/>{' '}
              {todayMark === 'done'
                ? (isEn ? 'Done Today, Alhamdulillah' : 'تم بحمد الله')
                : (isEn ? 'Done, Alhamdulillah' : 'تم بحمد الله')}
            </button>
            <button
              type="button"
              className={`refl-mark-btn is-repented${todayMark === 'repented' ? ' is-active' : ''}`}
              aria-pressed={todayMark === 'repented'}
              onClick={() => onMarkDay(track.id, todayKey, todayMark === 'repented' ? null : 'repented')}
            >
              <RotateCcw size={15} aria-hidden="true"/> {isEn ? 'Slipped & Renewing' : 'تعثرت وأستعين بالله'}
            </button>
          </div>
        )}

        {todayMark === 'done' && !stats.isCompleted && (
          <p className="refl-done-note">
            {isEn
              ? `May Allah accept it from you! You’ve kept ${n(stats.doneCount)} days (${pct(stats.percent)} of your goal).`
              : `تقبّل الله منك! التزمت ${n(stats.doneCount)} يومًا بنسبة ${pct(stats.percent)} من هدفك.`}
          </p>
        )}

        {todayMark === 'repented' && (
          <p className="refl-mercy-note">
            {isEn
              ? '“Every son of Adam makes mistakes, and the best of those who err are those who repent.” — Your repentance is logged, and your past consistency is never lost.'
              : '«كل ابن آدم خطّاء، وخير الخطّائين التوّابون» — توبتك مسجّلة، ولم يضِع ما سبق من التزامك.'}
          </p>
        )}

        {stats.isCompleted && (
          <div className="refl-completed-banner">
            {isEn
              ? `Mubarak! You completed your ${n(track.targetDays)}-day track by Allah’s grace.`
              : `مبارك! أتممت هدف ${n(track.targetDays)} يومًا بفضل الله وثبتّ عليها.`}
          </div>
        )}

        <div className="refl-track-grid-wrap">
          <button
            type="button"
            className="refl-grid-toggle"
            aria-expanded={gridOpen}
            onClick={() => toggleGrid(track.id)}
          >
            <span>{isEn ? `Journey Map (${n(track.targetDays)} days)` : `خريطة الرحلة (${n(track.targetDays)} يومًا)`}</span>
            <span className="refl-grid-toggle-meta">
              {stats.repentedCount > 0
                ? (isEn ? `${n(stats.repentedCount)} renewed · ` : `${n(stats.repentedCount)} توبة · `)
                : ''}
              {gridOpen ? (isEn ? 'Hide' : 'إخفاء') : (isEn ? 'View days' : 'عرض الأيام')}
              {gridOpen ? <ChevronUp size={15} aria-hidden="true"/> : <ChevronDown size={15} aria-hidden="true"/>}
            </span>
          </button>

          {gridOpen && (
            <>
              <div className={`refl-track-grid days-${track.targetDays}`}>
                {stats.dayRange.map((dateKey, idx) => {
                  const mark = track.marks[dateKey];
                  const isFuture = dateKey > todayKey;
                  const isToday = dateKey === todayKey;
                  const statusLabel = mark === 'done'
                    ? (isEn ? 'Kept' : 'التزام')
                    : mark === 'repented'
                      ? (isEn ? 'Repented & renewed' : 'توبة وتجديد')
                      : isFuture
                        ? (isEn ? 'Upcoming day' : 'يوم قادم')
                        : (isEn ? 'Not logged' : 'غير مسجل');
                  const shortDate = formatShortDayAr(dateKey, locale);
                  return (
                    <button
                      key={dateKey}
                      type="button"
                      disabled={isFuture}
                      className={`refl-track-cell${mark ? ` is-${mark} on` : ''}${isToday ? ' is-today' : ''}${isFuture ? ' is-future' : ''}`}
                      title={isEn ? `Day ${idx + 1} (${shortDate}) — ${statusLabel}` : `اليوم ${idx + 1} (${shortDate}) — ${statusLabel}`}
                      aria-label={isEn ? `Day ${idx + 1}, ${shortDate}, ${statusLabel}` : `اليوم ${idx + 1}، ${shortDate}، ${statusLabel}`}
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
              <small className="muted refl-grid-hint">
                {isEn
                  ? 'Tap any past day to cycle between Committed / Renewed / Unrecorded.'
                  : 'اضغط على أي يوم سابق للتبديل بين ملتزم / مجدّد / غير مسجل.'}
              </small>
            </>
          )}
        </div>

        {confirmDeleteId === track.id && (
          <div className="refl-confirm-delete" role="alert">
            <span>{isEn ? 'Permanently delete this track and its history?' : 'هل تريد حذف هذا المسار وسجله نهائيًا؟'}</span>
            <div className="refl-confirm-btns">
              <button type="button" className="soft-btn" onClick={() => setConfirmDeleteId(null)}>{isEn ? 'Cancel' : 'إلغاء'}</button>
              <button
                type="button"
                className="selected refl-danger-btn"
                onClick={() => { onDeleteTrack(track.id); setConfirmDeleteId(null); }}
              >
                {isEn ? 'Confirm Delete' : 'تأكيد الحذف'}
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="refl-tracks-view">
      <section className="panel">
        <div className="refl-list-head">
          <div>
            <h3>{isEn ? 'Qurbah & Takhliyah Tracks' : 'مسارات التخلية والتحلية'}</h3>
          </div>
          <div className="refl-tracks-toolbar">
            {hasTakhliyah && (
              <button
                type="button"
                className="soft-btn refl-privacy-btn"
                aria-pressed={hidePrivateTracks}
                onClick={onTogglePrivacy}
              >
                {hidePrivateTracks
                  ? <><Eye size={15}/> {isEn ? 'Show Takhliyah' : 'إظهار التخلّي'}</>
                  : <><EyeOff size={15}/> {isEn ? 'Hide Takhliyah' : 'إخفاء التخلّي'}</>}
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
                setComposerOpen(true);
              }}
            >
              <Plus size={16}/> {isEn ? 'New Track' : 'مسار جديد'}
            </button>
          </div>
        </div>

        {confirmClearAll && tracks.length > 0 && onClearAllTracks && (
          <div className="refl-confirm-delete" role="alert">
            <span>
              {isEn
                ? 'Clear all tracks and start from scratch?'
                : 'هل تريد مسح جميع المسارات والبدء من البداية؟'}
            </span>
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
                {isEn ? 'Confirm Clear' : 'تأكيد المسح'}
              </button>
            </div>
          </div>
        )}

        {activeTracks.length >= 3 && (
          <p className="refl-focus-tip">
            {isEn
              ? `Pacing tip: You have ${n(activeTracks.length)} active tracks — focusing on 2 or 3 improves long-term consistency.`
              : `نصيحة التدرّج: لديك ${n(activeTracks.length)} مسارات نشطة — التركيز على مسارين أو ثلاثة يرفع نسبة الثبات والنجاح.`}
          </p>
        )}

        <BottomSheet
          open={composerOpen}
          title={isEn ? 'New Growth Track' : 'مسار جديد'}
          onClose={() => setComposerOpen(false)}
        >
          <div className="refl-track-composer">
            <div className="refl-mode-switch" role="tablist" aria-label={isEn ? 'Track type' : 'نوع المسار'}>
              <button
                type="button"
                role="tab"
                aria-selected={kind === 'qurbah'}
                className={kind === 'qurbah' ? 'is-active' : ''}
                onClick={() => setKind('qurbah')}
              >
                {isEn ? 'Build a Deed (Qurbah)' : 'بناء قُربة (تحلية)'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={kind === 'takhliyah'}
                className={kind === 'takhliyah' ? 'is-active' : ''}
                onClick={() => {
                  setKind('takhliyah');
                  setShowOptional(true);
                }}
              >
                {isEn ? 'Leave a Habit (Takhliyah)' : 'تخلّي عن عادة/معصية (تخلية)'}
              </button>
            </div>

            <div className="refl-structured-form">
              <label className={`refl-field${titleError ? ' has-error' : ''}`}>
                <span>
                  {kind === 'qurbah'
                    ? (isEn ? 'Good deed title' : 'عنوان القُربة')
                    : (isEn ? 'Habit or sin you want to leave' : 'العادة أو المعصية التي تريد تركها')}{' '}
                  <em className="refl-required-tag">{isEn ? '(Required)' : '(مطلوب)'}</em>
                </span>
                <input
                  ref={titleInputRef}
                  value={title}
                  aria-invalid={titleError}
                  onChange={e => {
                    setTitle(e.target.value);
                    if (titleError && e.target.value.trim()) setTitleError(false);
                  }}
                  placeholder={
                    kind === 'qurbah'
                      ? (isEn ? 'Write your good deed title…' : 'اكتب عنوان القُربة…')
                      : (isEn ? 'Write the habit you want to leave…' : 'اكتب العادة أو المعصية…')
                  }
                />
                {titleError && (
                  <small className="refl-field-error" role="alert">
                    {isEn
                      ? 'Please enter a track title.'
                      : 'يرجى كتابة عنوان المسار.'}
                  </small>
                )}
              </label>

              <div className="refl-field">
                <span>{isEn ? 'Target Duration' : 'المدة المستهدفة'}</span>
                <div className="refl-duration-grid" role="group" aria-label={isEn ? 'Choose track duration' : 'اختيار مدة المسار'}>
                  {durations.map(opt => (
                    <button
                      key={opt.days}
                      type="button"
                      className={`refl-duration-btn${targetDays === opt.days ? ' is-active' : ''}`}
                      aria-pressed={targetDays === opt.days}
                      onClick={() => setTargetDays(opt.days)}
                    >
                      <strong>{opt.label}</strong>
                      <small>{opt.sub}</small>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="refl-optional-toggle"
                aria-expanded={showOptional}
                onClick={() => setShowOptional(v => !v)}
              >
                <span>
                  {showOptional
                    ? (isEn ? 'Hide intention & fallback plan' : 'إخفاء النية وخطة لحظة الضعف')
                    : (isEn ? '+ Add intention & fallback plan (optional)' : '+ إضافة النية وخطة لحظة الضعف (اختياري)')}
                </span>
                {showOptional ? <ChevronUp size={15} aria-hidden="true"/> : <ChevronDown size={15} aria-hidden="true"/>}
              </button>

              {showOptional && (
                <div className="refl-optional-fields">
                  <label className="refl-field">
                    <span>{isEn ? 'My intention — why do I want this change?' : 'نيّتي ولماذا أريد هذا التغيير؟'}</span>
                    <input
                      value={intention}
                      onChange={e => setIntention(e.target.value)}
                      placeholder={isEn ? 'Write your intention…' : 'اكتب نيتك…'}
                    />
                  </label>

                  <label className="refl-field">
                    <span>
                      {kind === 'takhliyah'
                        ? (isEn ? 'My practical plan in moments of weakness' : 'خطتي العملية عند لحظة الضعف')
                        : (isEn ? 'Time or cue that makes it easy to keep' : 'الوقت أو التذكير الذي يسهل الالتزام')}
                    </span>
                    <input
                      value={fallbackPlan}
                      onChange={e => setFallbackPlan(e.target.value)}
                      placeholder={
                        kind === 'takhliyah'
                          ? (isEn ? 'Write your plan…' : 'اكتب خطتك…')
                          : (isEn ? 'Write your preferred time or cue…' : 'اكتب الوقت أو التذكير المناسب…')
                      }
                    />
                  </label>
                </div>
              )}
            </div>

            {titleError && (
              <p className="refl-field-error" role="alert">
                {isEn
                  ? 'Enter a track title above, then tap “Start Track Today”.'
                  : 'اكتب عنوان المسار في الحقل بالأعلى ثم اضغط «ابدأ المسار اليوم».'}
              </p>
            )}

            <div className="panel-actions">
              <button type="button" className="primary refl-submit-wide" onClick={submitTrack}>
                <Check size={16} aria-hidden="true"/> {isEn ? 'Start Track Today' : 'ابدأ المسار اليوم'}
              </button>
            </div>
          </div>
        </BottomSheet>
      </section>

      {activeTracks.length === 0 && !composerOpen && (
        <section className="panel refl-tracks-empty">
          <strong>{isEn ? 'No active tracks yet' : 'لا توجد مسارات نشطة بعد'}</strong>
          <p className="muted">
            {isEn
              ? 'Start from scratch and write any 7-, 21-, or 40-day track you want to commit to.'
              : 'ابدأ من البداية واكتب المسار الذي تريد الالتزام به لمدة ٧ أو ٢١ أو ٤٠ يومًا.'}
          </p>
          <button type="button" className="primary refl-empty-cta" onClick={() => setComposerOpen(true)}>
            <Plus size={16} aria-hidden="true"/> {isEn ? 'New Track' : 'إضافة مسار جديد'}
          </button>
        </section>
      )}

      <div className="refl-tracks-list">
        {activeTracks.map(renderTrackCard)}
      </div>

      {archivedTracks.length > 0 && (
        <section className="panel">
          <div className="refl-list-head">
            <h3>{isEn ? `Archived Tracks (${n(archivedTracks.length)})` : `مسارات مؤرشفة (${n(archivedTracks.length)})`}</h3>
            <button type="button" className="soft-btn" onClick={() => setShowArchived(v => !v)}>
              {showArchived ? (isEn ? 'Hide' : 'إخفاء') : (isEn ? 'Show Archived' : 'عرض المؤرشفة')}
            </button>
          </div>
          {showArchived && <div className="refl-archived-list">{archivedTracks.map(renderTrackCard)}</div>}
        </section>
      )}
    </div>
  );
}
