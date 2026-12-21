import {useEffect, useMemo, useState} from 'react';
import {ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Compass, Lock, RotateCcw} from 'lucide-react';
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
import {useLocale} from '../../i18n/locale';
import {toLatinDigits} from '../../lib/ui-numbers';
import './tracks-bridge.css';

type Props = {
  todayKey: string;
  variant?: 'home' | 'agenda';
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

  useEffect(() => {
    setData(loadMuhasabahData());
    return subscribeMuhasabahData(incoming => {
      setData(incoming);
    });
  }, []);

  const activeTracks = useMemo(
    () => getActiveTracksForDate(data, todayKey),
    [data, todayKey],
  );

  if (activeTracks.length === 0) return null;

  const loggedTodayCount = activeTracks.filter(t => Boolean(t.marks[todayKey])).length;
  const visibleTracks = variant === 'home' ? activeTracks.slice(0, 2) : activeTracks;
  const remainingCount = activeTracks.length - visibleTracks.length;

  const openTracksTab = () => {
    if (!onOpenReflection) return;
    try {
      window.sessionStorage.setItem('rb_reflect_initial_tab', 'tracks');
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
            ? `Logged today’s commitment for "${displayTitle}"`
            : `تم تسجيل التزامك اليوم في «${displayTitle}»`,
        );
      }
    } else if (result.nextMark === 'repented') {
      notify(
        isEn
          ? 'Logged repentance & renewal — keep going gently'
          : 'تم تسجيل التوبة والتجديد — واصل المسير برفق',
      );
    } else {
      notify(isEn ? 'Cleared today’s mark' : 'تم إلغاء تسجيل اليوم');
    }
  };

  return (
    <section
      className={`tracks-bridge-card is-${variant}`}
      aria-label={isEn ? 'Today’s growth tracks' : 'مسارات التغيير اليوم'}
      data-tracks-bridge={variant}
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
            onClick={onOpenReflection}
          >
            <span>{isEn ? 'Self-Reflection' : 'حاسب نفسك'}</span>
            <DirChevron size={15} aria-hidden="true" />
          </button>
        )}
      </header>

      <ul className="tracks-bridge-list">
        {visibleTracks.map(track => {
          const stats = computeTrackStats(track, todayKey);
          const todayMark = track.marks[todayKey] ?? null;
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
              className={`tracks-bridge-row is-${track.kind}${todayMark ? ` is-marked-${todayMark}` : ''}`}
              data-track-id={track.id}
              data-track-mark={todayMark ?? 'none'}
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
                  className={`tracks-bridge-btn is-done${todayMark === 'done' ? ' is-active' : ''}`}
                  aria-pressed={todayMark === 'done'}
                  data-track-action="done"
                  onClick={() => handleToggle(track.id, 'done')}
                >
                  <Check size={15} aria-hidden="true" />
                  <span>{isEn ? 'Kept it' : 'التزمت'}</span>
                </button>
                <button
                  type="button"
                  className={`tracks-bridge-btn is-repented${todayMark === 'repented' ? ' is-active' : ''}`}
                  aria-pressed={todayMark === 'repented'}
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

      {remainingCount > 0 && onOpenReflection && (
        <button
          type="button"
          className="tracks-bridge-more-btn"
          onClick={openTracksTab}
        >
          <span>
            {isEn
              ? `More tracks (+${remainingCount})`
              : `بقية المسارات (+${toLatinDigits(remainingCount)})`}
          </span>
          <DirArrow size={15} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}
