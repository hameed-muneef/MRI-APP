import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crown,
  Download,
  Flower2,
  Heart,
  Lock,
  MoonStar,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {State} from '../../app-state';
import {resolveHijriOffset} from '../../coach/types';
import type {MasteryStateRoot} from '../../quran-mastery/types';
import {
  type MuhasabahLocalData,
  loadMuhasabahData,
  subscribeMuhasabahData,
} from '../reflection/muhasabah-store';
import {
  type DigestActionTarget,
  type DigestMode,
  buildMonthOptions,
  computeAchievementDigest,
  isRamadanDate,
} from '../../achievement/monthly-digest';
import {saveOrShareDigestCard} from '../../achievement/digest-card-export';
import {useEntitlement} from '../../subscription/useEntitlement';
import {canUseMonthlyDigest} from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import {useLocale} from '../../i18n/locale';
import {toLatinDigits} from '../../lib/ui-numbers';
import '../../achievement/monthly-digest.css';

type SharedProps = {
  state: State;
  root: MasteryStateRoot | null;
  now: Date;
};

export function MonthlyDigestBanner({
  state,
  root,
  now,
  onOpen,
}: SharedProps & {onOpen: (initialMode?: DigestMode) => void}) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const DirChevron = isEn ? ChevronRight : ChevronLeft;
  const hijriOffset = resolveHijriOffset(state.coachSettings);

  const [muhasabah, setMuhasabah] = useState<MuhasabahLocalData>(() => loadMuhasabahData());
  useEffect(() => {
    setMuhasabah(loadMuhasabahData());
    return subscribeMuhasabahData(setMuhasabah);
  }, []);

  const inRamadan = useMemo(() => isRamadanDate(now, hijriOffset), [now, hijriOffset]);
  const initialMode: DigestMode = inRamadan ? 'ramadan' : 'monthly';

  const preview = useMemo(
    () =>
      computeAchievementDigest({
        state,
        root,
        muhasabah,
        mode: initialMode,
        now,
        locale,
        hijriOffsetDays: hijriOffset,
      }),
    [state, root, muhasabah, initialMode, now, locale, hijriOffset],
  );

  return (
    <button
      type="button"
      className={`ach-digest-banner${inRamadan ? ' is-ramadan' : ''}`}
      data-digest-banner={initialMode}
      onClick={() => onOpen(initialMode)}
    >
      <span className="ach-digest-banner-icon" aria-hidden="true">
        {inRamadan ? <MoonStar size={20} /> : <Sparkles size={20} />}
      </span>
      <span className="ach-digest-banner-copy">
        <span className="ach-digest-banner-kicker">
          {inRamadan
            ? (isEn ? 'Ramadan Harvest · Special Digest' : 'حصاد رمضان · ملخص خاص')
            : (isEn ? 'Monthly & Ramadan Digest' : 'ملخص الشهر وحصاد رمضان')}
        </span>
        <strong>{preview.title}</strong>
        <small>
          {preview.hasAnyActivity
            ? isEn
              ? `${preview.activeDays} active ${preview.activeDays === 1 ? 'day' : 'days'} · ${preview.quranPages > 0 ? `${preview.quranPages} pages` : `${preview.wirdsCompleted + preview.adhkarCompleted} wirds & adhkar`}`
              : `${toLatinDigits(preview.activeDays)} ${preview.activeDays === 1 ? 'يوم حضور' : 'أيام حضور'} · ${preview.quranPages > 0 ? `${toLatinDigits(preview.quranPages)} صفحة قرآن` : `${toLatinDigits(preview.wirdsCompleted + preview.adhkarCompleted)} أوراد وأذكار`}`
            : (isEn ? 'Open your calm monthly & Ramadan summary' : 'استعرض ملخصك الشهري الهادئ وحصاد رمضان')}
        </small>
      </span>
      <span className="ach-digest-banner-cta" aria-hidden="true">
        <span>{isEn ? 'Open' : 'عرض'}</span>
        <DirChevron size={16} />
      </span>
    </button>
  );
}

export function MonthlyDigestView({
  state,
  root,
  now,
  initialMode,
  notify,
  onBack,
  onNavigateTarget,
}: SharedProps & {
  initialMode?: DigestMode;
  notify: (message: string) => void;
  onBack: () => void;
  onNavigateTarget: (target: DigestActionTarget) => void;
}) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const BackArrow = isEn ? ArrowLeft : ArrowRight;
  const ForwardArrow = isEn ? ArrowRight : ArrowLeft;
  const PrevIcon = isEn ? ChevronLeft : ChevronRight;
  const NextIcon = isEn ? ChevronRight : ChevronLeft;
  const num = (v: number) => toLatinDigits(v);

  const entitlement = useEntitlement();
  const canFullDigest = canUseMonthlyDigest(entitlement.premium, entitlement.enforced);
  const [showPlans, setShowPlans] = useState(false);

  const hijriOffset = resolveHijriOffset(state.coachSettings);
  const inRamadan = useMemo(() => isRamadanDate(now, hijriOffset), [now, hijriOffset]);
  const [mode, setMode] = useState<DigestMode>(() => initialMode ?? (inRamadan ? 'ramadan' : 'monthly'));
  const [detailTab, setDetailTab] = useState<'worship' | 'growth'>('worship');
  const monthOptions = useMemo(() => buildMonthOptions(now, 6, locale), [now, locale]);
  const [monthIdx, setMonthIdx] = useState(0);
  const [exporting, setExporting] = useState(false);

  const [muhasabah, setMuhasabah] = useState<MuhasabahLocalData>(() => loadMuhasabahData());
  useEffect(() => {
    setMuhasabah(loadMuhasabahData());
    return subscribeMuhasabahData(setMuhasabah);
  }, []);

  const activeMonth = monthOptions[monthIdx] ?? monthOptions[0];

  const digest = useMemo(
    () =>
      computeAchievementDigest({
        state,
        root,
        muhasabah,
        mode,
        monthKey: activeMonth?.key,
        now,
        locale,
        hijriOffsetDays: hijriOffset,
      }),
    [state, root, muhasabah, mode, activeMonth?.key, now, locale, hijriOffset],
  );

  const handleSelectMode = (nextMode: DigestMode) => {
    if (nextMode === 'ramadan' && !canFullDigest) {
      setShowPlans(true);
      return;
    }
    setMode(nextMode);
  };

  const handleStepMonth = (delta: number) => {
    if (!canFullDigest) {
      setShowPlans(true);
      return;
    }
    setMonthIdx(cur => Math.max(0, Math.min(monthOptions.length - 1, cur + delta)));
  };

  const handleExportCard = async () => {
    if (!canFullDigest) {
      setShowPlans(true);
      return;
    }
    if (exporting) return;
    setExporting(true);
    try {
      const outcome = await saveOrShareDigestCard(digest);
      notify(
        outcome === 'shared'
          ? (isEn ? 'Digest card shared' : 'تمت مشاركة بطاقة الإنجاز')
          : (isEn ? 'Digest card saved as PNG' : 'تم حفظ بطاقة الإنجاز كصورة'),
      );
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        notify(isEn ? 'Could not generate card image' : 'تعذر حفظ صورة بطاقة الإنجاز');
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className={`ach-digest-page${digest.mode === 'ramadan' ? ' is-ramadan' : ''}`}
      data-digest-view={digest.mode}
    >
      <header className="ach-head">
        <button type="button" className="ach-back" onClick={onBack}>
          <BackArrow size={16} aria-hidden="true" />
          <span>{isEn ? 'All Achievements' : 'كل الإنجاز'}</span>
        </button>
        <div className="ach-head-title">
          <span className={`ach-digest-head-ico${digest.mode === 'ramadan' ? ' is-ramadan' : ''}`} aria-hidden="true">
            {digest.mode === 'ramadan' ? <MoonStar size={20} /> : <Sparkles size={20} />}
          </span>
          <div>
            <h1>{isEn ? 'Monthly & Ramadan Digest' : 'ملخص الشهر وحصاد رمضان'}</h1>
            <span className="ach-head-sub">
              {digest.hijriSubtitle ?? digest.subtitle}
            </span>
          </div>
        </div>
      </header>

      {/* Mode Switcher */}
      <div className="ach-digest-switcher" role="tablist" aria-label={isEn ? 'Digest type' : 'نوع الملخص'}>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'monthly'}
          className={mode === 'monthly' ? 'is-active' : ''}
          onClick={() => handleSelectMode('monthly')}
        >
          <Calendar size={15} aria-hidden="true" />
          <span>{isEn ? 'Monthly Digest' : 'الملخص الشهري'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'ramadan'}
          className={mode === 'ramadan' ? 'is-active' : ''}
          onClick={() => handleSelectMode('ramadan')}
        >
          <MoonStar size={15} aria-hidden="true" />
          <span>{isEn ? 'Ramadan Harvest' : 'حصاد رمضان'}</span>
        </button>
      </div>

      {/* Month Picker (Monthly Mode) */}
      {mode === 'monthly' && (
        <div className="ach-digest-month-nav" aria-label={isEn ? 'Choose month' : 'اختيار الشهر'}>
          <button
            type="button"
            className="ach-digest-nav-btn"
            aria-label={isEn ? 'Previous month' : 'الشهر السابق'}
            disabled={monthIdx >= monthOptions.length - 1}
            onClick={() => handleStepMonth(1)}
          >
            <PrevIcon size={17} aria-hidden="true" />
          </button>
          <span className="ach-digest-month-label">{activeMonth?.label}</span>
          <button
            type="button"
            className="ach-digest-nav-btn"
            aria-label={isEn ? 'Next month' : 'الشهر التالي'}
            disabled={monthIdx <= 0}
            onClick={() => handleStepMonth(-1)}
          >
            <NextIcon size={17} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Editorial Hero Summary */}
      <section className={`ach-digest-hero${digest.mode === 'ramadan' ? ' is-ramadan' : ''}`}>
        <div className="ach-digest-hero-top">
          <span className="ach-digest-hero-kicker">
            {digest.mode === 'ramadan'
              ? (isEn ? 'RAMADAN HARVEST' : 'حصاد شهر رمضان المبارك')
              : (isEn ? 'QUIET MONTHLY SUMMARY' : 'قراءة هادئة لشهرك')}
          </span>
          {digest.deltaActiveDays !== null && (
            <span className={`ach-digest-delta${digest.deltaActiveDays >= 0 ? ' is-up' : ' is-down'}`}>
              {digest.deltaActiveDays >= 0 ? <TrendingUp size={13} aria-hidden="true" /> : <TrendingDown size={13} aria-hidden="true" />}
              <span>
                {digest.deltaActiveDays > 0
                  ? (isEn ? `+${num(digest.deltaActiveDays)} days vs last month` : `+${num(digest.deltaActiveDays)} أيام عن الشهر الماضي`)
                  : digest.deltaActiveDays < 0
                    ? (isEn ? `${num(digest.deltaActiveDays)} days vs last month` : `${num(digest.deltaActiveDays)} أيام عن الشهر الماضي`)
                    : (isEn ? 'Same presence as last month' : 'نفس حضور الشهر الماضي')}
              </span>
            </span>
          )}
        </div>

        <h2>{digest.title}</h2>
        <p className="ach-digest-headline">{digest.headline}</p>

        {/* Unboxed 4-metric KPI strip */}
        <div className="ach-digest-kpis">
          <div className="ach-digest-kpi">
            <strong>{num(digest.activeDays)}/{num(Math.max(1, digest.elapsedDays))}</strong>
            <span>{isEn ? 'Active days' : 'أيام الحضور'}</span>
          </div>
          <div className="ach-digest-kpi">
            <strong>{num(digest.bestStreakDays)}</strong>
            <span>{isEn ? 'Best streak' : 'أطول سلسلة'}</span>
          </div>
          <div className="ach-digest-kpi">
            <strong>{digest.quranPages > 0 ? num(digest.quranPages) : num(digest.quranAyahs)}</strong>
            <span>
              {digest.quranPages > 0
                ? (isEn ? 'Quran pages' : 'صفحة قرآن')
                : (isEn ? 'Quran ayahs' : 'آية قرآن')}
            </span>
          </div>
          <div className="ach-digest-kpi">
            <strong>{num(digest.wirdsCompleted + digest.adhkarCompleted)}</strong>
            <span>{isEn ? 'Wirds & Adhkar' : 'أوراد وأذكار'}</span>
          </div>
        </div>
      </section>

      {!canFullDigest ? (
        <section className="ach-digest-lock-card">
          <div className="ach-digest-lock-copy">
            <span className="ach-digest-lock-kicker">
              <Crown size={15} aria-hidden="true" />
              <span>{isEn ? 'Al-Rabbaniyyun Plus' : 'الربانيون بلس'}</span>
            </span>
            <h3>{isEn ? 'Unlock the Complete Monthly & Ramadan Digest' : 'افتح التقرير الشهري الكامل وحصاد رمضان'}</h3>
            <p>
              {isEn
                ? 'Explore previous months, Ramadan 10-night rhythm, Growth Tracks & Heart Mirror breakdown, and save an elegant shareable summary card.'
                : 'تصفّح الشهور السابقة، وحصاد العشر الأوائل والأواسط والأواخر في رمضان، وتفصيل مساراتك وحالة قلبك، مع حفظ بطاقة إنجاز أنيقة كصورة.'}
            </p>
          </div>
          <button type="button" className="ach-btn-primary" onClick={() => setShowPlans(true)}>
            <Crown size={15} aria-hidden="true" />
            <span>{isEn ? 'Upgrade to Plus' : 'الترقية إلى الربانيون بلس'}</span>
          </button>
          {showPlans && (
            <SubscriptionPrompt reason="digest" onClose={() => setShowPlans(false)} />
          )}
        </section>
      ) : (
        <>
          {/* Ramadan 3-Tens Compact Side-by-Side Comparison */}
          {digest.ramadanTens && (
            <section className="ach-digest-section" aria-label={isEn ? 'Ramadan 10-day rhythm' : 'حصاد العشر الأوائل والأواسط والأواخر'}>
              <div className="ach-digest-sec-head">
                <MoonStar size={16} aria-hidden="true" />
                <h3>{isEn ? 'Rhythm of the Three Tens' : 'حصاد العشر الثلاث'}</h3>
              </div>
              <div className="ach-digest-tens is-compact-grid">
                {digest.ramadanTens.map(ten => {
                  const pct = ten.totalDays > 0 ? Math.min(100, Math.round((ten.activeDays / ten.totalDays) * 100)) : 0;
                  return (
                    <div key={ten.id} className="ach-digest-ten-col">
                      <strong className="ach-digest-ten-label">{ten.label}</strong>
                      <span className="ach-digest-ten-count">
                        {num(ten.activeDays)}/{num(ten.totalDays)} {isEn ? 'd' : 'أيام'}
                      </span>
                      <div className="ach-digest-bar is-gold" aria-hidden="true">
                        <span style={{width: `${pct}%`}} />
                      </div>
                      <small className="ach-digest-ten-sub">
                        {isEn
                          ? `${num(ten.quranPages)}p · ${num(ten.prayersLogged)} prayers`
                          : `${num(ten.quranPages)} ص · ${num(ten.prayersLogged)} صلاة`}
                      </small>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Unified Tabbed Details Card: Worship vs Growth Tracks & Heart */}
          <section className="ach-digest-section" aria-label={isEn ? 'Detailed breakdown' : 'تفاصيل الفترة'}>
            <div className="ach-digest-detail-tabs" role="tablist" aria-label={isEn ? 'Breakdown view' : 'عرض التفاصيل'}>
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === 'worship'}
                className={detailTab === 'worship' ? 'is-active' : ''}
                onClick={() => setDetailTab('worship')}
              >
                <BookOpen size={14} aria-hidden="true" />
                <span>{isEn ? 'Worship & Quran' : 'العبادات والقرآن'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === 'growth'}
                className={detailTab === 'growth' ? 'is-active' : ''}
                onClick={() => setDetailTab('growth')}
              >
                <Compass size={14} aria-hidden="true" />
                <span>{isEn ? 'Tracks & Heart' : 'المسارات والقلب'}</span>
              </button>
            </div>

            {detailTab === 'worship' ? (
              <ul className="ach-digest-rows">
                <li>
                  <span>{isEn ? 'Quran Recitation & Hifz' : 'تلاوة المصحف والحفظ'}</span>
                  <strong>
                    {digest.quranPages > 0 || digest.quranAyahs > 0
                      ? [
                          digest.quranPages > 0 ? (isEn ? `${num(digest.quranPages)} pages` : `${num(digest.quranPages)} صفحة`) : '',
                          digest.quranAyahs > 0 ? (isEn ? `${num(digest.quranAyahs)} ayahs` : `${num(digest.quranAyahs)} آية`) : '',
                        ].filter(Boolean).join(' · ')
                      : (isEn ? 'Not logged yet' : 'لم يُسجّل بعد')}
                  </strong>
                </li>
                <li>
                  <span>{isEn ? 'Prayers Logged' : 'الصلوات المسجّلة'}</span>
                  <strong>
                    {digest.prayersLogged > 0
                      ? isEn
                        ? `${num(digest.prayersLogged)} prayers${digest.prayersFullDays > 0 ? ` (${num(digest.prayersFullDays)} full days)` : ''}`
                        : `${num(digest.prayersLogged)} صلاة${digest.prayersFullDays > 0 ? ` (${num(digest.prayersFullDays)} أيام كاملة)` : ''}`
                      : (isEn ? 'Not logged yet' : 'لم يُسجّل بعد')}
                  </strong>
                </li>
                <li>
                  <span>{isEn ? 'Wirds & Adhkar' : 'الأوراد والأذكار'}</span>
                  <strong>
                    {digest.wirdsCompleted + digest.adhkarCompleted > 0
                      ? isEn
                        ? `${num(digest.wirdsCompleted)} wirds · ${num(digest.adhkarCompleted)} adhkar`
                        : `${num(digest.wirdsCompleted)} ورد · ${num(digest.adhkarCompleted)} أذكار`
                      : (isEn ? 'Not logged yet' : 'لم يُسجّل بعد')}
                  </strong>
                </li>
                <li>
                  <span>{isEn ? 'Agenda Tasks Completed' : 'المهام والأنشطة المنجزة'}</span>
                  <strong>
                    {digest.tasksCompleted > 0
                      ? (isEn ? `${num(digest.tasksCompleted)} completed` : `${num(digest.tasksCompleted)} مهمة منجزة`)
                      : (isEn ? 'Not logged yet' : 'لم يُسجّل بعد')}
                  </strong>
                </li>
              </ul>
            ) : (
              <>
                {digest.topTracks.length > 0 ? (
                  <ul className="ach-digest-track-list">
                    {digest.topTracks.map(track => (
                      <li key={track.id} className={`ach-digest-track-row is-${track.kind}`}>
                        <div className="ach-digest-track-top">
                          <span className="ach-digest-track-title">
                            {track.masked && <Lock size={13} aria-hidden="true" />}
                            <span data-no-translate="true">{track.displayTitle}</span>
                          </span>
                          <span className="ach-digest-track-stat">
                            {isEn
                              ? `${num(track.doneInPeriod)}d · ${num(track.percent)}%`
                              : `${num(track.doneInPeriod)} يوم · ${num(track.percent)}%`}
                          </span>
                        </div>
                        <div className={`ach-digest-bar is-${track.kind}`} aria-hidden="true">
                          <span style={{width: `${track.percent}%`}} />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="ach-digest-empty-note">
                    {isEn
                      ? 'No growth track marks logged in this period yet.'
                      : 'لم تُسجّل أيام في مسارات التغيير خلال هذه الفترة بعد.'}
                  </p>
                )}

                <div className="ach-digest-heart-strip">
                  <div className="ach-digest-heart-item">
                    <Heart size={15} aria-hidden="true" />
                    <span>{isEn ? 'Heart state:' : 'الأغلب على قلبك:'}</span>
                    <strong>
                      {digest.topHeartMood
                        ? `${digest.topHeartMood.option.label} (${num(digest.topHeartMood.count)})`
                        : (isEn ? 'Not recorded' : 'لم يُسجّل بعد')}
                    </strong>
                  </div>
                  <div className="ach-digest-heart-item">
                    <Flower2 size={15} aria-hidden="true" />
                    <span>{isEn ? 'Reflections:' : 'وقفات المحاسبة:'}</span>
                    <strong>{num(digest.reflectionsCount)}</strong>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Focused Next-Month Recommendation */}
          <section className="ach-digest-rec" aria-label={isEn ? 'Focus for next month' : 'توصية للشهر القادم'}>
            <div className="ach-digest-rec-copy">
              <span className="ach-digest-rec-kicker">
                {isEn ? 'ONE CALM STEP FORWARD' : 'خطوة واحدة هادئة للفترة القادمة'}
              </span>
              <h3>{digest.recommendation.title}</h3>
              <p>{digest.recommendation.body}</p>
            </div>
            <button
              type="button"
              className="ach-btn-secondary"
              onClick={() => onNavigateTarget(digest.recommendation.target)}
            >
              <span>{digest.recommendation.ctaLabel}</span>
              <ForwardArrow size={15} aria-hidden="true" />
            </button>
          </section>

          {/* Privacy-Safe Exportable Card Action */}
          <div className="ach-digest-export-bar">
            <button
              type="button"
              className="ach-btn-primary ach-digest-export-btn"
              disabled={exporting}
              onClick={() => void handleExportCard()}
            >
              <Download size={16} aria-hidden="true" />
              <span>
                {exporting
                  ? (isEn ? 'Preparing card…' : 'جارٍ تجهيز البطاقة…')
                  : (isEn ? 'Save Digest Card (PNG)' : 'حفظ بطاقة الإنجاز (صورة)')}
              </span>
            </button>
            <p className="ach-digest-privacy-note">
              <Lock size={12} aria-hidden="true" />
              <span>
                {isEn
                  ? 'Exported card keeps private reflections and Takhliyah titles completely hidden.'
                  : 'البطاقة المحفوظة تُخفي خواطرك ومسارات التخلّي الخاصة تلقائيًا.'}
              </span>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
