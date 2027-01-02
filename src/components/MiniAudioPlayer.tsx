import { useEffect } from 'react';
import { BookOpen, Flower2, Loader2, Moon, Pause, Play, Radio, SkipBack, SkipForward, X } from 'lucide-react';
import { backgroundAudio, formatAudioClock } from '../audio/background-player';
import { useBackgroundAudio } from '../audio/useBackgroundAudio';
import type { AudioCategory } from '../audio/types';
import { useLocale } from '../i18n/locale';

interface MiniAudioPlayerProps {
  onOpenCategory: (category: AudioCategory) => void;
}

function CategoryIcon({ category }: { category: AudioCategory }) {
  if (category === 'azkar') return <Flower2 size={18} aria-hidden="true" />;
  if (category === 'haramain') return <Radio size={18} aria-hidden="true" />;
  return <BookOpen size={18} aria-hidden="true" />;
}

export default function MiniAudioPlayer({ onOpenCategory }: MiniAudioPlayerProps) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const { status, category, queue, currentIndex, currentTrack, currentTime, duration, error, sleepTimer } = useBackgroundAudio();
  const visible = status !== 'idle' && Boolean(currentTrack);
  const sleepActive = Boolean(sleepTimer && sleepTimer.mode !== 'off');
  const sleepPaused = sleepTimer?.mode === 'timed' && sleepTimer.paused === true;

  useEffect(() => {
    document.body.classList.toggle('has-mini-player', visible);
    return () => {
      document.body.classList.remove('has-mini-player');
    };
  }, [visible]);

  if (!visible || !currentTrack) return null;

  const isLive = Boolean(currentTrack.isLive);
  const hasPrev = !isLive && currentIndex > 0;
  const hasNext = !isLive && currentIndex >= 0 && currentIndex + 1 < queue.length;
  const isPlayingOrLoading = status === 'playing' || status === 'loading';
  const progressPct = !isLive && duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const PrevIcon = isEn ? SkipBack : SkipForward;
  const NextIcon = isEn ? SkipForward : SkipBack;

  return (
    <aside className="mini-audio-player" aria-label={isEn ? 'Background audio player' : 'مشغّل الصوت في الخلفية'}>
      {!isLive && duration > 0 && (
        <div className="mini-audio-progress" aria-hidden="true">
          <span style={{ width: `${progressPct}%` }} />
        </div>
      )}
      <div className="mini-audio-row">
        <button
          type="button"
          className="mini-audio-meta"
          onClick={() => category && onOpenCategory(category)}
          title={isEn ? 'Go to section' : 'الانتقال إلى القسم'}
        >
          <span className={`mini-audio-badge ${currentTrack.category}`}>
            <CategoryIcon category={currentTrack.category} />
          </span>
          <span className="mini-audio-text">
            <strong>{currentTrack.title}</strong>
            <small>
              {status === 'error' && error
                ? error
                : status === 'loading'
                  ? (isEn ? 'Loading…' : 'جارٍ التحميل…')
                  : isLive
                    ? `${isEn ? 'Live' : 'بث مباشر'} • ${currentTrack.subtitle ?? ''}`
                    : currentTrack.subtitle ?? ''}
            </small>
          </span>
          {sleepActive && sleepTimer && (
            <span
              className={`mini-audio-sleep${sleepPaused ? ' is-paused' : ''}`}
              title={sleepPaused
                ? (isEn ? 'Sleep timer paused' : 'مؤقّت النوم متوقف مؤقتًا')
                : (isEn ? 'Sleep timer active' : 'مؤقّت النوم مفعّل')}
              aria-label={sleepPaused
                ? (isEn ? `Sleep timer paused: ${formatAudioClock(sleepTimer.remainingSec)} remaining` : `مؤقّت النوم متوقف مؤقتًا: متبقي ${formatAudioClock(sleepTimer.remainingSec)}`)
                : sleepTimer.mode === 'timed'
                  ? (isEn ? `Sleep timer: ${formatAudioClock(sleepTimer.remainingSec)} remaining` : `مؤقّت النوم: متبقي ${formatAudioClock(sleepTimer.remainingSec)}`)
                  : (isEn ? 'Stops after current Surah' : 'يتوقف عند نهاية السورة')}
            >
              <Moon size={12} aria-hidden="true" />
              <span dir="ltr">
                {sleepTimer.mode === 'timed'
                  ? formatAudioClock(sleepTimer.remainingSec)
                  : (isEn ? 'End' : 'نهاية السورة')}
              </span>
            </span>
          )}
          {!isLive && status !== 'error' && status !== 'loading' && duration > 0 && (
            // الساعة عنصر مستقل مش جوه السطر المقطوع: السطر بيلف/بيتقص، والوقت بيفضل ظاهر كامل.
            <span className="mini-audio-clock" dir="ltr">{formatAudioClock(Math.min(currentTime, duration))} / {formatAudioClock(duration)}</span>
          )}
        </button>

        <div className="mini-audio-controls">
          {!isLive && queue.length > 1 && (
            <button
              type="button"
              className="mini-audio-btn"
              onClick={() => void backgroundAudio.previous()}
              disabled={!hasPrev}
              aria-label={isEn ? 'Previous track' : 'المقطع السابق'}
              title={isEn ? 'Previous' : 'السابق'}
            >
              <PrevIcon size={16} aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            className="mini-audio-btn primary"
            onClick={() => void backgroundAudio.togglePlayPause()}
            aria-label={isPlayingOrLoading ? (isEn ? 'Pause' : 'إيقاف مؤقت') : (isEn ? 'Play' : 'تشغيل')}
            title={isPlayingOrLoading ? (isEn ? 'Pause' : 'إيقاف مؤقت') : (isEn ? 'Play' : 'تشغيل')}
          >
            {status === 'loading'
              ? <Loader2 size={17} className="mini-audio-spin" aria-hidden="true" />
              : status === 'playing'
                ? <Pause size={17} aria-hidden="true" />
                : <Play size={17} aria-hidden="true" />}
          </button>

          {!isLive && queue.length > 1 && (
            <button
              type="button"
              className="mini-audio-btn"
              onClick={() => void backgroundAudio.next()}
              disabled={!hasNext}
              aria-label={isEn ? 'Next track' : 'المقطع التالي'}
              title={isEn ? 'Next' : 'التالي'}
            >
              <NextIcon size={16} aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            className="mini-audio-btn close"
            onClick={() => void backgroundAudio.stop()}
            aria-label={isEn ? 'Stop and close player' : 'إيقاف وإغلاق المشغّل'}
            title={isEn ? 'Close' : 'إغلاق'}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
