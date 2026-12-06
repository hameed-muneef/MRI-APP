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
  X,
} from 'lucide-react';
import {uid} from '../../id';
import {
  type MuhasabahTrack,
  QURBAH_PRESETS,
  TAKHLIYAH_PRESETS,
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
};

const DURATIONS: readonly {days: TrackDuration; label: string; sub: string}[] = [
  {days: 7, label: '٧ أيام', sub: 'بداية خفيفة'},
  {days: 21, label: '٢١ يومًا', sub: 'تأسيس عادة'},
  {days: 40, label: '٤٠ يومًا', sub: 'رسوخ وإخلاص'},
];

function ProgressRing({percent, kind}: {percent: number; kind: TrackKind}) {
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
      <div className="refl-ring-val">{clamped.toLocaleString('ar')}٪</div>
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
}: Props) {
  const [composerOpen, setComposerOpen] = useState(tracks.length === 0 || Boolean(initialDraft));
  const [kind, setKind] = useState<TrackKind>(initialDraft?.kind ?? 'qurbah');
  const [title, setTitle] = useState(initialDraft?.title ?? '');
  const [targetDays, setTargetDays] = useState<TrackDuration>(21);
  const [intention, setIntention] = useState('');
  const [fallbackPlan, setFallbackPlan] = useState('');
  const [showOptional, setShowOptional] = useState(initialDraft?.kind === 'takhliyah');
  const [titleError, setTitleError] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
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
  const presets = kind === 'qurbah' ? QURBAH_PRESETS : TAKHLIYAH_PRESETS;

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
            <ProgressRing percent={stats.percent} kind={track.kind}/>
            <div className="refl-track-title-wrap">
              <div className={`refl-track-kicker is-${track.kind}`}>
                {track.kind === 'qurbah' ? 'بناء قُربة' : 'تخلّي ومجاهدة'}
                <span aria-hidden="true"> · </span>
                اليوم {stats.elapsedDay.toLocaleString('ar')} من {track.targetDays.toLocaleString('ar')}
              </div>
              <h3>{masked ? 'مسار تخلّي خاص •••' : track.title}</h3>
              <div className="refl-track-sub">
                بدأ {formatShortDayAr(track.startDate)}
                {stats.currentStreak > 0 && ` · سلسلة ${stats.currentStreak.toLocaleString('ar')} متتالية`}
              </div>
            </div>
          </div>

          <div className="refl-entry-actions">
            <button
              type="button"
              className="icon-btn"
              aria-label={track.archived ? 'استعادة المسار' : 'أرشفة المسار'}
              title={track.archived ? 'استعادة' : 'أرشفة'}
              onClick={() => onArchiveTrack(track.id, !track.archived)}
            >
              <Archive size={16}/>
            </button>
            <button
              type="button"
              className="icon-btn danger"
              aria-label="حذف المسار"
              onClick={() => setConfirmDeleteId(confirmDeleteId === track.id ? null : track.id)}
            >
              <Trash2 size={16}/>
            </button>
          </div>
        </div>

        <div className="refl-track-metrics" aria-label="إحصاءات الالتزام في هذا المسار">
          <div className="refl-metric-item">
            <strong>{stats.doneCount.toLocaleString('ar')} / {track.targetDays.toLocaleString('ar')}</strong>
            <span>أيام الالتزام</span>
          </div>
          <div className="refl-metric-item">
            <strong>{stats.elapsedCommitmentRate.toLocaleString('ar')}٪</strong>
            <span>نسبة الثبات</span>
          </div>
          <div className="refl-metric-item">
            <strong>{stats.remainingDays.toLocaleString('ar')}</strong>
            <span>متبقٍ للهدف</span>
          </div>
          <div className="refl-metric-item">
            <strong>{stats.longestStreak.toLocaleString('ar')}</strong>
            <span>أطول سلسلة</span>
          </div>
        </div>

        <div
          className={`refl-pillar-bar is-${track.kind}`}
          role="progressbar"
          aria-valuenow={stats.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`نسبة إتمام ${masked ? 'المسار الخاص' : track.title}`}
        >
          <span style={{width: `${stats.percent}%`}}/>
        </div>

        {!masked && (track.intention || track.fallbackPlan) && (
          <div className="refl-track-notes">
            {track.intention && <p><strong>النية:</strong> {track.intention}</p>}
            {track.fallbackPlan && <p><strong>عند لحظة الضعف:</strong> {track.fallbackPlan}</p>}
          </div>
        )}

        {!track.archived && (
          <div className="refl-track-today-actions" role="group" aria-label="تسجيل حالة اليوم">
            <button
              type="button"
              className={`refl-mark-btn is-done${todayMark === 'done' ? ' is-active' : ''}`}
              aria-pressed={todayMark === 'done'}
              onClick={() => onMarkDay(track.id, todayKey, todayMark === 'done' ? null : 'done')}
            >
              <Check size={16} aria-hidden="true"/> {todayMark === 'done' ? 'تم تسجيل التزام اليوم' : 'التزمت اليوم'}
            </button>
            <button
              type="button"
              className={`refl-mark-btn is-repented${todayMark === 'repented' ? ' is-active' : ''}`}
              aria-pressed={todayMark === 'repented'}
              onClick={() => onMarkDay(track.id, todayKey, todayMark === 'repented' ? null : 'repented')}
            >
              <RotateCcw size={15} aria-hidden="true"/> تعثّرت وتُبت
            </button>
          </div>
        )}

        {todayMark === 'done' && !stats.isCompleted && (
          <p className="refl-done-note">تقبّل الله منك! التزمت {stats.doneCount.toLocaleString('ar')} يومًا بنسبة {stats.percent.toLocaleString('ar')}٪ من هدفك.</p>
        )}

        {todayMark === 'repented' && (
          <p className="refl-mercy-note">«كل ابن آدم خطّاء، وخير الخطّائين التوّابون» — توبتك مسجّلة، ولم يضِع ما سبق من التزامك.</p>
        )}

        {stats.isCompleted && (
          <div className="refl-completed-banner">
            مبارك! أتممت هدف {track.targetDays.toLocaleString('ar')} يومًا بفضل الله وثبتّ عليها.
          </div>
        )}

        <div className="refl-track-grid-wrap">
          <button
            type="button"
            className="refl-grid-toggle"
            aria-expanded={gridOpen}
            onClick={() => toggleGrid(track.id)}
          >
            <span>خريطة الرحلة ({track.targetDays.toLocaleString('ar')} يومًا)</span>
            <span className="refl-grid-toggle-meta">
              {stats.repentedCount > 0 ? `${stats.repentedCount.toLocaleString('ar')} توبة · ` : ''}
              {gridOpen ? 'إخفاء' : 'عرض الأيام'}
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
                  const statusLabel = mark === 'done' ? 'التزام' : mark === 'repented' ? 'توبة وتجديد' : isFuture ? 'يوم قادم' : 'غير مسجل';
                  return (
                    <button
                      key={dateKey}
                      type="button"
                      disabled={isFuture}
                      className={`refl-track-cell${mark ? ` is-${mark} on` : ''}${isToday ? ' is-today' : ''}${isFuture ? ' is-future' : ''}`}
                      title={`اليوم ${idx + 1} (${formatShortDayAr(dateKey)}) — ${statusLabel}`}
                      aria-label={`اليوم ${idx + 1}، ${formatShortDayAr(dateKey)}، ${statusLabel}`}
                      onClick={() => cycleDayCell(track, dateKey)}
                    >
                      {mark === 'done' ? <Check size={12}/> : mark === 'repented' ? <RotateCcw size={11}/> : (idx + 1).toLocaleString('ar')}
                    </button>
                  );
                })}
              </div>
              <small className="muted refl-grid-hint">اضغط على أي يوم سابق للتبديل بين التزام / توبة وتجديد / غير مسجل.</small>
            </>
          )}
        </div>

        {confirmDeleteId === track.id && (
          <div className="refl-confirm-delete" role="alert">
            <span>هل تريد حذف هذا المسار وسجله نهائيًا؟</span>
            <div className="refl-confirm-btns">
              <button type="button" className="soft-btn" onClick={() => setConfirmDeleteId(null)}>إلغاء</button>
              <button
                type="button"
                className="selected refl-danger-btn"
                onClick={() => { onDeleteTrack(track.id); setConfirmDeleteId(null); }}
              >
                تأكيد الحذف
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
            <h3>مسارات التخلية والتحلية</h3>
            <p className="small muted">اختر قُربة تبنيها أو عادة تتركها لمدة ٧ أو ٢١ أو ٤٠ يومًا وتابع التزامك يومًا بيوم.</p>
          </div>
          <div className="refl-tracks-toolbar">
            {hasTakhliyah && (
              <button
                type="button"
                className="soft-btn refl-privacy-btn"
                aria-pressed={hidePrivateTracks}
                onClick={onTogglePrivacy}
              >
                {hidePrivateTracks ? <><Eye size={15}/> إظهار التخلّي</> : <><EyeOff size={15}/> إخفاء التخلّي</>}
              </button>
            )}
            <button
              type="button"
              className="primary refl-add-track-btn"
              onClick={() => setComposerOpen(v => !v)}
            >
              {composerOpen ? <><X size={16}/> إغلاق</> : <><Plus size={16}/> مسار جديد</>}
            </button>
          </div>
        </div>

        {activeTracks.length >= 3 && (
          <p className="refl-focus-tip">
            نصيحة التدرّج: لديك {activeTracks.length.toLocaleString('ar')} مسارات نشطة — التركيز على مسارين أو ثلاثة يرفع نسبة الثبات والنجاح.
          </p>
        )}

        {composerOpen && (
          <div className="refl-track-composer">
            <div className="refl-mode-switch" role="tablist" aria-label="نوع المسار">
              <button
                type="button"
                role="tab"
                aria-selected={kind === 'qurbah'}
                className={kind === 'qurbah' ? 'is-active' : ''}
                onClick={() => setKind('qurbah')}
              >
                بناء قُربة (تحلية)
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
                تخلّي عن عادة/معصية (تخلية)
              </button>
            </div>

            <div className="refl-field">
              <span>أمثلة سريعة (اضغط للاختيار الفوري)</span>
              <div className="refl-prompts" role="group" aria-label="أمثلة جاهزة">
                {presets.map(preset => {
                  const selected = title.trim() === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={selected}
                      className={`refl-prompt-chip${selected ? ' is-active' : ''}`}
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

            <div className="refl-structured-form">
              <label className={`refl-field${titleError ? ' has-error' : ''}`}>
                <span>
                  {kind === 'qurbah' ? 'عنوان القُربة' : 'العادة أو المعصية التي تريد تركها'}{' '}
                  <em className="refl-required-tag">(مطلوب)</em>
                </span>
                <input
                  ref={titleInputRef}
                  value={title}
                  aria-invalid={titleError}
                  onChange={e => {
                    setTitle(e.target.value);
                    if (titleError && e.target.value.trim()) setTitleError(false);
                  }}
                  placeholder={kind === 'qurbah' ? 'مثال: صلاة ركعتي الضحى يوميًا…' : 'مثال: ترك الغيبة أو تقليل السهر…'}
                />
                {titleError && (
                  <small className="refl-field-error" role="alert">
                    يرجى كتابة عنوان المسار أو الضغط على أحد الأمثلة بالأعلى.
                  </small>
                )}
              </label>

              <div className="refl-field">
                <span>المدة المستهدفة</span>
                <div className="refl-duration-grid" role="group" aria-label="اختيار مدة المسار">
                  {DURATIONS.map(opt => (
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
                <span>{showOptional ? 'إخفاء النية وخطة لحظة الضعف' : '+ إضافة النية وخطة لحظة الضعف (اختياري)'}</span>
                {showOptional ? <ChevronUp size={15} aria-hidden="true"/> : <ChevronDown size={15} aria-hidden="true"/>}
              </button>

              {showOptional && (
                <div className="refl-optional-fields">
                  <label className="refl-field">
                    <span>نيّتي ولماذا أريد هذا التغيير؟</span>
                    <input
                      value={intention}
                      onChange={e => setIntention(e.target.value)}
                      placeholder="مثال: أريد صفاء قلبي والخشوع في صلاتي…"
                    />
                  </label>

                  <label className="refl-field">
                    <span>{kind === 'takhliyah' ? 'خطتي العملية عند لحظة الضعف' : 'الوقت أو التذكير الذي يسهل الالتزام'}</span>
                    <input
                      value={fallbackPlan}
                      onChange={e => setFallbackPlan(e.target.value)}
                      placeholder={kind === 'takhliyah' ? 'مثال: أستغفر ١٠ مرات، أترك الهاتف، وأتوضأ…' : 'مثال: بعد العشاء بنصف ساعة…'}
                    />
                  </label>
                </div>
              )}
            </div>

            {titleError && (
              <p className="refl-field-error" role="alert">
                اكتب عنوان المسار في الحقل الأول (أو اضغط على أحد الأمثلة) ثم اضغط «ابدأ المسار اليوم».
              </p>
            )}

            <div className="panel-actions">
              <button type="button" className="primary refl-submit-wide" onClick={submitTrack}>
                <Check size={16} aria-hidden="true"/> ابدأ المسار اليوم
              </button>
            </div>
          </div>
        )}
      </section>

      {activeTracks.length === 0 && !composerOpen && (
        <section className="panel">
          <p className="muted">لا توجد مسارات نشطة الآن. اضغط «مسار جديد» لتبدأ أول رحلة لمدة ٧ أو ٢١ أو ٤٠ يومًا.</p>
        </section>
      )}

      <div className="refl-tracks-list">
        {activeTracks.map(renderTrackCard)}
      </div>

      {archivedTracks.length > 0 && (
        <section className="panel">
          <div className="refl-list-head">
            <h3>مسارات مؤرشفة ({archivedTracks.length.toLocaleString('ar')})</h3>
            <button type="button" className="soft-btn" onClick={() => setShowArchived(v => !v)}>
              {showArchived ? 'إخفاء' : 'عرض المؤرشفة'}
            </button>
          </div>
          {showArchived && <div className="refl-archived-list">{archivedTracks.map(renderTrackCard)}</div>}
        </section>
      )}
    </div>
  );
}
