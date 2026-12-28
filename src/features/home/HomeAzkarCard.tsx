import {useEffect, useMemo, useState} from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flower2,
  Moon,
  Sparkles,
  Sun,
  Sunrise,
} from 'lucide-react';
import {
  ESSENTIAL_AZKAR,
  getEssentialCategoryProgress,
  loadDailyAzkarState,
  recommendedAzkarForHour,
  subscribeDailyAzkarState,
  type AzkarDailyState,
  type EssentialAzkarDef,
} from '../../azkar/azkar-store';
import {useLocale} from '../../i18n/locale';
import {toLatinDigits} from '../../lib/ui-numbers';
import './home-azkar.css';

type Props = {
  todayKey: string;
  now: Date;
  onOpenAzkar: (categoryId?: number) => void;
};

function renderEssentialIcon(icon: EssentialAzkarDef['icon']) {
  switch (icon) {
    case 'sun':
      return <Sun size={17} aria-hidden="true" />;
    case 'prayer':
      return <Sparkles size={17} aria-hidden="true" />;
    case 'moon':
      return <Moon size={17} aria-hidden="true" />;
    case 'sunrise':
      return <Sunrise size={17} aria-hidden="true" />;
  }
}

export default function HomeAzkarCard({todayKey, now, onOpenAzkar}: Props) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const DirChevron = isEn ? ChevronRight : ChevronLeft;

  const [dailyState, setDailyState] = useState<AzkarDailyState>(() =>
    loadDailyAzkarState(todayKey),
  );

  useEffect(() => {
    setDailyState(loadDailyAzkarState(todayKey));
    return subscribeDailyAzkarState(todayKey, setDailyState);
  }, [todayKey]);

  const recommendation = useMemo(
    () => recommendedAzkarForHour(now.getHours()),
    [now],
  );

  const completedEssentials = useMemo(
    () =>
      ESSENTIAL_AZKAR.filter(
        def => getEssentialCategoryProgress(dailyState, def.id, def.itemCount).isComplete,
      ).length,
    [dailyState],
  );

  return (
    <section
      className="home-azkar-card"
      aria-label={isEn ? 'Daily Adhkar quick access' : 'أذكار اليوم للوصول السريع'}
      data-home-azkar=""
    >
      <header className="home-azkar-head">
        <div className="home-azkar-title-group">
          <span className="home-azkar-icon" aria-hidden="true">
            <Flower2 size={18} />
          </span>
          <div className="home-azkar-heading">
            <strong>{isEn ? 'Daily Adhkar' : 'أذكار اليوم'}</strong>
            <span className="home-azkar-sub">
              {isEn ? recommendation.labelEn : recommendation.labelAr}
              {completedEssentials > 0 && (
                <>
                  {' '}
                  <span aria-hidden="true">·</span>{' '}
                  {isEn
                    ? `${completedEssentials}/${ESSENTIAL_AZKAR.length} done`
                    : `${toLatinDigits(completedEssentials)}/${toLatinDigits(ESSENTIAL_AZKAR.length)} مكتملة`}
                </>
              )}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="home-azkar-all-btn"
          data-home-azkar-all=""
          onClick={() => onOpenAzkar(undefined)}
        >
          <span>{isEn ? 'All Adhkar' : 'كل الأذكار'}</span>
          <DirChevron size={15} aria-hidden="true" />
        </button>
      </header>

      <div className="home-azkar-grid">
        {ESSENTIAL_AZKAR.map(def => {
          const progress = getEssentialCategoryProgress(dailyState, def.id, def.itemCount);
          const isRecommended = recommendation.categoryId === def.id && !progress.isComplete;

          return (
            <button
              key={def.id}
              type="button"
              className={`home-azkar-tile${isRecommended ? ' is-recommended' : ''}${progress.isComplete ? ' is-complete' : ''}`}
              data-home-azkar-cat={def.id}
              onClick={() => onOpenAzkar(def.id)}
            >
              <div className="home-azkar-tile-top">
                <span className={`home-azkar-tile-ico is-${def.icon}`}>
                  {progress.isComplete ? <Check size={16} aria-hidden="true" /> : renderEssentialIcon(def.icon)}
                </span>
                <span className="home-azkar-tile-count">
                  {progress.isComplete
                    ? (isEn ? 'Done' : 'تم ✓')
                    : `${toLatinDigits(progress.doneItems)}/${toLatinDigits(progress.totalItems)}`}
                </span>
              </div>
              <strong className="home-azkar-tile-label">
                {isEn ? def.shortEn : def.shortAr}
              </strong>
              <span className="home-azkar-tile-bar" aria-hidden="true">
                <span style={{width: `${progress.percent}%`}} />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
