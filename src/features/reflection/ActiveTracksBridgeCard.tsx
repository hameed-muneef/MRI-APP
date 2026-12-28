import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Lock,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import {
  type MuhasabahLocalData,
  type TrackDayMark,
  computeTrackStats,
  getActiveTracksForDate,
  getTrackDisplayTitle,
  loadMuhasabahData,
  subscribeMuhasabahData,
  toggleMuhasabahTrackDay,
} from './muhasabah-store';
import {partitionBridgeTracks, type TracksBridgeVariant} from './tracks-bridge-model';
import {useLocale} from '../../i18n/locale';
import {toLatinDigits} from '../../lib/ui-numbers';
import './tracks-bridge.css';

type Props = {
  todayKey: string;
  variant?: TracksBridgeVariant;
  onOpenReflection?: () => void;
  notify?: (message: string) => void;
};

export default function ActiveTracksBridgeCard({
  todayKey,
  variant = 'home',
  onOpenReflection,
  notify,
}: Props) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const DirChevron = isEn ? ChevronRight : ChevronLeft;
  const DirArrow = isEn ? ArrowRight : ArrowLeft;

  const [data, setData] = useState<MuhasabahLocalData>(() => loadMuhasabahData());
  const [showLogged, setShowLogged] = useState(false);

  useEffect(() => {
    setData(loadMuhasabahData());
    return subscribeMuhasabahData(incoming => {
      setData(incoming);
    });
  }, []);

  // Collapse the "logged today" drawer automatically when a new day starts
  useEffect(() => {
    setShowLogged(false);
  }, [todayKey]);

  const activeTracks = useMemo(
    () => getActiveTracksForDate(data, todayKey),
    [data, todayKey],
  );

  const partition = useMemo(
    () => partitionBridgeTracks(activeTracks, todayKey, variant),
    [activeTracks, todayKey, variant],
  );

  useEffect(() => {
    if (partition.loggedTracks.length === 0 && showLogged) {
      setShowLogged(false);
    }
  }, [partition.loggedTracks.length, showLogged]);

  useEffect(() => {
    if (partition.allLogged) {
      setShowLogged(false);
    }
  }, [partition.allLogged]);

  if (activeTracks.length === 0) return null;

  const loggedTodayCount = partition.loggedTracks.length;

  const openTracksDays = (expandTarget: string = 'all') => {
    if (!onOpenReflection) return;
    try {
      window.sessionStorage.setItem('rb_reflect_initial_tab', 'tracks');
      window.sessionStorage.setItem('rb_reflect_expand_days', expandTarget);
    } catch { /* ignore */ }
    onOpenReflection();
  };

  const handleToggle = (trackId: string, mark: TrackDayMark) => {
    const result = toggleMuhasabahTrackDay(trackId, todayKey, mark);
    setData(result.data);
    if (!notify || !result.track) return;

    const displayTitle = getTrackDisplayTitle(result.track, result.data.hidePrivateTracks, locale);
    if (result.nextMark === 'done') {
      const stats = computeTrackStats(result.track, todayKey);
      if (stats.isCompleted) {
        notify(
          isEn
            ? `Masha’Allah! Completed "${displayTitle}" (${stats.doneCount}/${result.track.targetDays})`
            : `ما شاء الله! أتممت «${displayTitle}» (${toLatinDigits(stats.doneCount)}/${toLatinDigits(result.track.targetDays)})`,
        );
      } else {
        notify(
          isEn
            ? `Logged "${displayTitle}" — saved in your days`
            : `تم تسجيل التزامك في «${displayTitle}» — حُفظ في الأيام`,
        );
      }
    } else if (result.nextMark === 'repented') {
      notify(
        isEn
          ? 'Logged repentance & renewal — saved in your days'
          : 'تم تسجيل التوبة والتجديد — حُفظ في الأيام',
      );
    } else {
      notify(isEn ? 'Returned track to today’s list' : 'أُعيد المسار لقائمة اليوم');
    }
  };

  const renderLoggedDrawerList = () => (
    <ul className="tracks-bridge-logged-list" data-tracks-logged-list="">
      {partition.loggedTracks.map(track => {
        const stats = computeTrackStats(track, todayKey);
        const todayMark = track.marks[todayKey] ?? 'done';
        const isMasked = data.hidePrivateTracks && track.kind === 'takhliyah';
        const displayTitle = getTrackDisplayTitle(track, data.hidePrivateTracks, locale);
        const statusText =
          todayMark === 'done'
            ? (isEn ? 'Kept it' : 'التزمت')
            : (isEn ? 'Repented' : 'تُبت');

        return (
          <li
            key={track.id}
            className={`tracks-bridge-logged-item is-mark-${todayMark}`}
            data-track-id={track.id}
            data-track-mark={todayMark}
          >
            <div className="tracks-bridge-logged-main">
              <span className={`tracks-bridge-logged-mark is-${todayMark}`} aria-hidden="true">
                {todayMark === 'done' ? <Check size={14} /> : <RotateCcw size={13} />}
              </span>
              <div className="tracks-bridge-logged-text">
                <div className="tracks-bridge-logged-title">
                  {isMasked && <Lock size={12} className="tracks-bridge-lock" aria-hidden="true" />}
                  <span data-no-translate="true">{displayTitle}</span>
                </div>
                <div className="tracks-bridge-logged-meta">
                  <span className={`tracks-bridge-logged-status is-${todayMark}`}>{statusText}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {toLatinDigits(stats.doneCount)}/{toLatinDigits(track.targetDays)} ({toLatinDigits(stats.percent)}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="tracks-bridge-logged-actions">
              {onOpenReflection && (
                <button
                  type="button"
                  className="tracks-bridge-days-btn"
                  onClick={() => openTracksDays(track.id)}
                  aria-label={isEn ? `View days for ${displayTitle}` : `عرض أيام «${displayTitle}»`}
                >
                  <CalendarDays size={13} aria-hidden="true" />
                  <span>{isEn ? 'Days' : 'الأيام'}</span>
                </button>
              )}
              <button
                type="button"
                className="tracks-bridge-undo-btn"
                data-track-action="undo"
                onClick={() => handleToggle(track.id, todayMark)}
                aria-label={isEn ? `Undo today’s mark for ${displayTitle}` : `تراجع عن تسجيل اليوم لمسار «${displayTitle}»`}
              >
                <Undo2 size={13} aria-hidden="true" />
                <span>{isEn ? 'Undo' : 'تراجع'}</span>
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );

  if (partition.allLogged) {
    return (
      <section
        className={`tracks-bridge-card is-${variant} is-all-logged`}
        aria-label={isEn ? 'Today’s growth tracks completed' : 'أُنجزت مسارات التغيير اليوم'}
        data-tracks-bridge={variant}
        data-tracks-all-logged="true"
      >
        <header className="tracks-bridge-head">
          <div className="tracks-bridge-title-group">
            <span className="tracks-bridge-icon is-complete" aria-hidden="true">
              <CheckCircle2 size={19} />
            </span>
            <div className="tracks-bridge-heading">
              <strong>
                {partition.allDone
                  ? (isEn ? 'All tracks kept today, Alhamdulillah' : 'أتممت مساراتك اليوم بحمد الله')
                  : (isEn ? 'All tracks logged today' : 'سجّلت جميع مساراتك اليوم')}
              </strong>
              <span className="tracks-bridge-tally">
                {isEn
                  ? `${loggedTodayCount}/${activeTracks.length} · Saved in your days`
                  : `${toLatinDigits(loggedTodayCount)}/${toLatinDigits(activeTracks.length)} · محفوظة في سجل الأيام`}
              </span>
            </div>
          </div>
        </header>

        <div className="tracks-bridge-done-actions">
          {onOpenReflection && (
            <button
              type="button"
              className="tracks-bridge-done-link"
              data-track-action="open-days"
              onClick={() => openTracksDays('all')}
            >
              <CalendarDays size={15} aria-hidden="true" />
              <span>{isEn ? 'View in days' : 'عرض في الأيام'}</span>
            </button>
          )}
          <button
            type="button"
            className="tracks-bridge-done-toggle"
            data-track-action="toggle-logged"
            aria-expanded={showLogged}
            onClick={() => setShowLogged(prev => !prev)}
          >
            <span>{showLogged ? (isEn ? 'Hide' : 'إخفاء') : (isEn ? 'Review / Undo' : 'تعديل / تراجع')}</span>
            {showLogged ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
          </button>
        </div>

        {showLogged && renderLoggedDrawerList()}
      </section>
    );
  }

  return (
    <section
      className={`tracks-bridge-card is-${variant}`}
      aria-label={isEn ? 'Today’s growth tracks' : 'مسارات التغيير اليوم'}
      data-tracks-bridge={variant}
      data-tracks-all-logged="false"
    >
      <header className="tracks-bridge-head">
        <div className="tracks-bridge-title-group">
          <span className="tracks-bridge-icon" aria-hidden="true">
            <Compass size={18} />
          </span>
          <div className="tracks-bridge-heading">
            <strong>{isEn ? 'Today’s Tracks' : 'مساراتك اليوم'}</strong>
            <span className="tracks-bridge-tally">
              {isEn
                ? `${loggedTodayCount}/${activeTracks.length} logged today`
                : `${toLatinDigits(loggedTodayCount)}/${toLatinDigits(activeTracks.length)} مسجّل اليوم`}
            </span>
          </div>
        </div>
        {onOpenReflection && (
          <button
            type="button"
            className="tracks-bridge-open-btn"
            onClick={() => openTracksDays('all')}
          >
            <span>{isEn ? 'Days & Tracks' : 'الأيام والمسارات'}</span>
            <DirChevron size={15} aria-hidden="true" />
          </button>
        )}
      </header>

      <ul className="tracks-bridge-list">
        {partition.visiblePendingTracks.map(track => {
          const stats = computeTrackStats(track, todayKey);
          const isMasked = data.hidePrivateTracks && track.kind === 'takhliyah';
          const displayTitle = getTrackDisplayTitle(track, data.hidePrivateTracks, locale);
          const kindLabel =
            track.kind === 'qurbah'
              ? isEn
                ? 'Qurbah'
                : 'بناء قُربة'
              : isEn
                ? 'Takhliyah'
                : 'تخلّي';

          return (
            <li
              key={track.id}
              className={`tracks-bridge-row is-${track.kind}`}
              data-track-id={track.id}
              data-track-mark="none"
            >
              <div className="tracks-bridge-info">
                <div className="tracks-bridge-row-title">
                  {isMasked && <Lock size={13} className="tracks-bridge-lock" aria-hidden="true" />}
                  <span data-no-translate="true">{displayTitle}</span>
                </div>
                <div className="tracks-bridge-meta">
                  <span className={`tracks-bridge-kind is-${track.kind}`}>{kindLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {toLatinDigits(stats.doneCount)}/{toLatinDigits(track.targetDays)} ({toLatinDigits(stats.percent)}%)
                  </span>
                  {stats.currentStreak >= 2 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {isEn
                          ? `${stats.currentStreak}d streak`
                          : `سلسلة ${toLatinDigits(stats.currentStreak)} أيام`}
                      </span>
                    </>
                  )}
                  {stats.isCompleted && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tracks-bridge-complete">
                        {isEn ? 'Completed' : 'أتممت المسار بحمد الله'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className={`tracks-bridge-bar is-${track.kind}`} aria-hidden="true">
                <span style={{width: `${stats.percent}%`}} />
              </div>

              <div className="tracks-bridge-actions">
                <button
                  type="button"
                  className="tracks-bridge-btn is-done"
                  aria-pressed={false}
                  data-track-action="done"
                  onClick={() => handleToggle(track.id, 'done')}
                >
                  <Check size={15} aria-hidden="true" />
                  <span>{isEn ? 'Kept it' : 'التزمت'}</span>
                </button>
                <button
                  type="button"
                  className="tracks-bridge-btn is-repented"
                  aria-pressed={false}
                  data-track-action="repented"
                  onClick={() => handleToggle(track.id, 'repented')}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>{isEn ? 'Repented' : 'تُبت'}</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {partition.remainingPendingCount > 0 && onOpenReflection && (
        <button
          type="button"
          className="tracks-bridge-more-btn"
          onClick={() => openTracksDays('all')}
        >
          <span>
            {isEn
              ? `More tracks (+${partition.remainingPendingCount})`
              : `بقية المسارات (+${toLatinDigits(partition.remainingPendingCount)})`}
          </span>
          <DirArrow size={15} aria-hidden="true" />
        </button>
      )}

      {loggedTodayCount > 0 && (
        <div className="tracks-bridge-logged-section">
          <button
            type="button"
            className="tracks-bridge-logged-toggle"
            data-track-action="toggle-logged"
            aria-expanded={showLogged}
            onClick={() => setShowLogged(prev => !prev)}
          >
            <span className="tracks-bridge-logged-toggle-lead">
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>
                {partition.allDone
                  ? (isEn
                    ? `Done today (${loggedTodayCount})`
                    : `تم اليوم (${toLatinDigits(loggedTodayCount)})`)
                  : (isEn
                    ? `Logged today (${loggedTodayCount})`
                    : `سُجّل اليوم (${toLatinDigits(loggedTodayCount)})`)}
              </span>
            </span>
            <span className="tracks-bridge-logged-toggle-tail">
              <span>{showLogged ? (isEn ? 'Hide' : 'إخفاء') : (isEn ? 'Show / Undo' : 'عرض / تراجع')}</span>
              {showLogged ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
            </span>
          </button>

          {showLogged && renderLoggedDrawerList()}
        </div>
      )}
    </section>
  );
}
