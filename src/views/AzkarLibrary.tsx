import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Flower2,
  Moon,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Star,
  Sun,
  Sunrise,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import {backgroundAudio} from '../audio/background-player';
import {useBackgroundAudio} from '../audio/useBackgroundAudio';
import type {AudioTrack} from '../audio/types';
import type {AzkarAsset, AzkarCategory} from '../azkar/types';
import {emitAchievement, makeEntry} from '../achievement/log';
import {dayKey} from '../achievement/dates';
import {loadAzkar, azkarAudioUrl, azkarAudioFallbackUrls, resetAzkarCache} from '../azkar/content';
import {azkarSummaryText, azkarTotals} from '../azkar/summary';
import {
  ESSENTIAL_AZKAR,
  SECONDARY_AZKAR,
  computeCategoryProgress,
  consumeRequestedAzkarCategory,
  formatAzkarTimes,
  loadAzkarFontSize,
  loadDailyAzkarState,
  loadFavoriteAzkarIds,
  makeAzkarItemKey,
  recommendedAzkarForHour,
  resetAzkarCategoryCounts,
  saveAzkarFontSize,
  saveDailyAzkarState,
  saveFavoriteAzkarIds,
  subscribeDailyAzkarState,
  updateAzkarItemCount,
  type AzkarDailyState,
  type AzkarFontSize,
  type AzkarLang,
  type EssentialAzkarDef,
} from '../azkar/azkar-store';
import {useBackHandler} from '../navigation/useBackHandler';
import {useLocale} from '../i18n/locale';
import {toLatinDigits} from '../lib/ui-numbers';
import './azkar-enhanced.css';

type FilterMode = 'all' | 'favorites' | 'done';

const FONT_CYCLE: AzkarFontSize[] = ['md', 'lg', 'xl'];

function renderEssentialIcon(icon: EssentialAzkarDef['icon']) {
  switch (icon) {
    case 'sun':
      return <Sun size={18} aria-hidden="true" />;
    case 'prayer':
      return <Sparkles size={18} aria-hidden="true" />;
    case 'moon':
      return <Moon size={18} aria-hidden="true" />;
    case 'sunrise':
      return <Sunrise size={18} aria-hidden="true" />;
  }
}

function triggerHaptic(pattern: number | number[] = 12) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    /* ignore */
  }
}

export default function AzkarLibrary() {
  const locale = useLocale();
  const isEn = locale === 'en';
  const DirChevron = isEn ? ChevronRight : ChevronLeft;
  const BackArrow = isEn ? ArrowLeft : ArrowRight;

  const today = useMemo(() => dayKey(new Date()), []);
  const [asset, setAsset] = useState<AzkarAsset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lang, setLang] = useState<AzkarLang>(() => (locale === 'en' ? 'en' : 'ar'));
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(() =>
    consumeRequestedAzkarCategory(),
  );
  const [dailyState, setDailyState] = useState<AzkarDailyState>(() => loadDailyAzkarState(today));
  const [favoriteIds, setFavoriteIds] = useState<number[]>(loadFavoriteAzkarIds);
  const [fontSize, setFontSize] = useState<AzkarFontSize>(loadAzkarFontSize);
  const [hideCompleted, setHideCompleted] = useState(false);
  const [copiedItemKey, setCopiedItemKey] = useState<string | null>(null);
  const audioState = useBackgroundAudio();

  useEffect(() => {
    setLang(locale === 'en' ? 'en' : 'ar');
  }, [locale]);

  useEffect(() => {
    setDailyState(loadDailyAzkarState(today));
    return subscribeDailyAzkarState(today, setDailyState);
  }, [today]);

  useBackHandler(() => {
    setActiveCategoryId(null);
    window.scrollTo({top: 0, behavior: 'auto'});
  }, activeCategoryId !== null);

  const playingKey =
    audioState.category === 'azkar' &&
    (audioState.status === 'playing' || audioState.status === 'loading') &&
    audioState.currentTrack?.id.startsWith('azkar:')
      ? audioState.currentTrack.id.slice('azkar:'.length)
      : null;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    loadAzkar()
      .then(data => {
        if (active) setAsset(data);
      })
      .catch(cause => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : isEn
                ? 'Unable to load Adhkar.'
                : 'تعذر تحميل الأذكار.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEn]);

  const categories: AzkarCategory[] = useMemo(() => (asset ? asset[lang] : []), [asset, lang]);
  const totals = useMemo(() => azkarTotals(categories), [categories]);
  const recommendation = useMemo(() => recommendedAzkarForHour(new Date().getHours()), []);

  const categoryMap = useMemo(() => {
    const map = new Map<number, AzkarCategory>();
    for (const cat of categories) map.set(cat.id, cat);
    return map;
  }, [categories]);

  const activeCategory = useMemo(
    () => (activeCategoryId !== null ? categoryMap.get(activeCategoryId) ?? null : null),
    [activeCategoryId, categoryMap],
  );

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const doneCategoryCount = useMemo(
    () => categories.filter(cat => computeCategoryProgress(dailyState, cat).isComplete).length,
    [categories, dailyState],
  );

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories.filter(cat => {
      if (filter === 'favorites' && !favoriteSet.has(cat.id)) return false;
      if (filter === 'done' && !computeCategoryProgress(dailyState, cat).isComplete) return false;
      if (!q) return true;
      return (
        cat.category.toLowerCase().includes(q) ||
        cat.array.some(item => item.text.toLowerCase().includes(q))
      );
    });
  }, [categories, dailyState, favoriteSet, filter, query]);

  const openCategory = (catId: number) => {
    setActiveCategoryId(catId);
    setHideCompleted(false);
    window.scrollTo({top: 0, behavior: 'auto'});
  };

  const toggleFavorite = (catId: number) => {
    setFavoriteIds(prev => {
      const next = prev.includes(catId) ? prev.filter(id => id !== catId) : [...prev, catId];
      saveFavoriteAzkarIds(next);
      return next;
    });
  };

  const cycleFontSize = () => {
    const idx = FONT_CYCLE.indexOf(fontSize);
    const next = FONT_CYCLE[(idx + 1) % FONT_CYCLE.length];
    setFontSize(next);
    saveAzkarFontSize(next);
  };

  const bumpItem = (cat: AzkarCategory, itemId: number, targetCount: number) => {
    const safeTarget = Math.max(1, targetCount);
    const key = makeAzkarItemKey(cat.id, itemId);
    const current = dailyState.counts[key] ?? 0;
    const nextVal = current >= safeTarget ? 0 : current + 1;
    const nextState = updateAzkarItemCount(dailyState, cat.id, itemId, safeTarget, nextVal);

    if (nextVal >= safeTarget) {
      triggerHaptic([14, 30, 18]);
    } else if (nextVal > 0) {
      triggerHaptic(10);
    }

    // سجل مؤرّخ لإتمام الفئة: يُكتب فقط عندما تكتمل كل أذكارها بعد هذه الضغطة، ولا يُنشأ لماضٍ.
    const wasComplete = computeCategoryProgress(dailyState, cat).isComplete;
    const nowComplete = computeCategoryProgress(nextState, cat).isComplete;
    if (!wasComplete && nowComplete) {
      emitAchievement(makeEntry('adhkar_category', String(cat.id), today, cat.category));
    }

    setDailyState(nextState);
    saveDailyAzkarState(nextState);
  };

  const resetItem = (cat: AzkarCategory, itemId: number, targetCount: number) => {
    const nextState = updateAzkarItemCount(dailyState, cat.id, itemId, targetCount, 0);
    setDailyState(nextState);
    saveDailyAzkarState(nextState);
  };

  const resetCategory = (cat: AzkarCategory) => {
    const nextState = resetAzkarCategoryCounts(dailyState, cat);
    setDailyState(nextState);
    saveDailyAzkarState(nextState);
    setHideCompleted(false);
  };

  const copyZikrText = (key: string, text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(text);
      }
      setCopiedItemKey(key);
      window.setTimeout(() => {
        setCopiedItemKey(prev => (prev === key ? null : prev));
      }, 1600);
    } catch {
      /* ignore */
    }
  };

  const stopAudio = () => {
    void backgroundAudio.stop();
  };

  const playFromItem = (cat: AzkarCategory, itemId?: number) => {
    const tracks: AudioTrack[] = [];
    let startIndex = 0;
    for (const item of cat.array) {
      const url = azkarAudioUrl(item.audio);
      if (!url) continue;
      if (itemId !== undefined && item.id === itemId) startIndex = tracks.length;
      const snippet = item.text.length > 72 ? `${item.text.slice(0, 72)}…` : item.text;
      tracks.push({
        id: `azkar:${lang}:${cat.id}:${item.id}`,
        title: cat.category,
        subtitle: snippet,
        url,
        fallbackUrls: azkarAudioFallbackUrls(item.audio),
        category: 'azkar',
      });
    }
    if (!tracks.length) return;
    void backgroundAudio.playQueue(tracks, startIndex, 'azkar');
  };

  if (loading) {
    return (
      <section className="panel azk-loading">
        <p>{isEn ? 'Loading Adhkar…' : 'جارٍ تحميل الأذكار…'}</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="panel quran-error">
        <h3>{isEn ? 'Unable to load' : 'تعذر التحميل'}</h3>
        <p>{error}</p>
        <button
          type="button"
          className="soft-btn"
          onClick={() => {
            resetAzkarCache();
            window.location.reload();
          }}
        >
          {isEn ? 'Retry' : 'إعادة المحاولة'}
        </button>
      </section>
    );
  }

  /* =========================================================================
     FOCUSED CATEGORY READER VIEW
     ========================================================================= */
  if (activeCategory) {
    const progress = computeCategoryProgress(dailyState, activeCategory);
    const isFav = favoriteSet.has(activeCategory.id);
    const hasAudio = activeCategory.array.some(item => Boolean(item.audio));
    const isCategoryPlaying = Boolean(
      playingKey && playingKey.startsWith(`${lang}:${activeCategory.id}:`),
    );

    const visibleItems = hideCompleted
      ? activeCategory.array.filter(item => {
          const done = dailyState.counts[makeAzkarItemKey(activeCategory.id, item.id)] ?? 0;
          return !(item.count > 0 && done >= item.count);
        })
      : activeCategory.array;

    const fontLabel =
      fontSize === 'md'
        ? (isEn ? 'Font: Normal' : 'الخط: عادي')
        : fontSize === 'lg'
          ? (isEn ? 'Font: Large' : 'الخط: كبير')
          : (isEn ? 'Font: XL' : 'الخط: أكبر');

    return (
      <div className={`azkar-page azk-shell is-font-${fontSize}`} data-azkar-reader={activeCategory.id}>
        <section className="azk-reader-head">
          <div className="azk-reader-top">
            <button
              type="button"
              className="azk-back-btn"
              data-azkar-back=""
              onClick={() => {
                setActiveCategoryId(null);
                window.scrollTo({top: 0, behavior: 'auto'});
              }}
            >
              <BackArrow size={16} aria-hidden="true" />
              <span>{isEn ? 'All Adhkar' : 'كل الأذكار'}</span>
            </button>

            <button
              type="button"
              className={`azk-fav-btn${isFav ? ' is-active' : ''}`}
              aria-pressed={isFav}
              aria-label={isFav ? (isEn ? 'Remove from favorites' : 'إزالة من المفضلة') : (isEn ? 'Add to favorites' : 'إضافة للمفضلة')}
              onClick={() => toggleFavorite(activeCategory.id)}
            >
              <Star size={16} fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          </div>

          <div className="azk-reader-title-block">
            <h2 dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} data-no-translate={lang === 'ar' ? 'true' : undefined}>
              {activeCategory.category}
            </h2>
            <p className="azk-reader-meta">
              <span>
                {isEn
                  ? `${progress.doneItems} of ${progress.totalItems} completed today`
                  : `أنجزت ${toLatinDigits(progress.doneItems)} من ${toLatinDigits(progress.totalItems)} اليوم`}
              </span>
              <span aria-hidden="true">·</span>
              <span>{toLatinDigits(progress.percent)}%</span>
            </p>
          </div>

          <div
            className="azk-reader-bar"
            role="progressbar"
            aria-valuenow={progress.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={isEn ? 'Category completion progress' : 'نسبة إتمام الفئة'}
          >
            <span style={{width: `${progress.percent}%`}} />
          </div>

          <div className="azk-reader-tools">
            {hasAudio && (
              <button
                type="button"
                className={`azk-tool-btn${isCategoryPlaying ? ' is-active' : ''}`}
                onClick={() => (isCategoryPlaying ? stopAudio() : playFromItem(activeCategory))}
              >
                {isCategoryPlaying ? <Square size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                <span>{isCategoryPlaying ? (isEn ? 'Stop audio' : 'إيقاف الصوت') : (isEn ? 'Listen all' : 'استماع للفئة')}</span>
              </button>
            )}

            <button
              type="button"
              className="azk-tool-btn"
              data-azkar-font-btn=""
              onClick={cycleFontSize}
            >
              <Type size={14} aria-hidden="true" />
              <span>{fontLabel}</span>
            </button>

            <button
              type="button"
              className={`azk-tool-btn${hideCompleted ? ' is-active' : ''}`}
              aria-pressed={hideCompleted}
              data-azkar-hide-done=""
              onClick={() => setHideCompleted(prev => !prev)}
            >
              {hideCompleted ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
              <span>{hideCompleted ? (isEn ? 'Show all' : 'إظهار الكل') : (isEn ? 'Hide done' : 'إخفاء المكتمل')}</span>
            </button>

            {progress.doneItems > 0 && (
              <button
                type="button"
                className="azk-tool-btn"
                data-azkar-reset-cat=""
                onClick={() => resetCategory(activeCategory)}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>{isEn ? 'Reset' : 'تصفير'}</span>
              </button>
            )}
          </div>
        </section>

        {progress.isComplete && (
          <section className="azk-complete-banner" data-azkar-complete-banner="">
            <div className="azk-complete-copy">
              <CheckCircle2 size={20} aria-hidden="true" />
              <div>
                <strong>
                  {isEn
                    ? 'BarakAllahu feek! Category completed today'
                    : 'بارك الله فيك! أتممت جميع أذكار هذه الفئة اليوم'}
                </strong>
                <span>
                  {isEn
                    ? 'Counters reset automatically tomorrow.'
                    : 'تتجدد العدادات تلقائيًا غدًا بإذن الله.'}
                </span>
              </div>
            </div>
            <div className="azk-complete-actions">
              <button
                type="button"
                className="azk-complete-btn is-primary"
                onClick={() => {
                  setActiveCategoryId(null);
                  window.scrollTo({top: 0, behavior: 'auto'});
                }}
              >
                {isEn ? 'All Adhkar' : 'كل الأذكار'}
              </button>
              <button
                type="button"
                className="azk-complete-btn"
                onClick={() => resetCategory(activeCategory)}
              >
                {isEn ? 'Read again' : 'إعادة القراءة'}
              </button>
            </div>
          </section>
        )}

        <ol className="azk-reader-list">
          {visibleItems.map(item => {
            const indexInCat = activeCategory.array.findIndex(x => x.id === item.id) + 1;
            const storageKey = makeAzkarItemKey(activeCategory.id, item.id);
            const audioTrackKey = `${lang}:${activeCategory.id}:${item.id}`;
            const done = dailyState.counts[storageKey] ?? 0;
            const target = Math.max(1, item.count);
            const remaining = Math.max(0, target - done);
            const complete = done >= target;
            const pct = Math.min(100, Math.round((done / target) * 100));
            const isPlayingThis = playingKey === audioTrackKey;
            const isCopied = copiedItemKey === storageKey;

            return (
              <li
                key={item.id}
                className={`azk-card${complete ? ' is-done' : ''}${isPlayingThis ? ' is-playing' : ''}`}
                data-azkar-item={item.id}
                data-azkar-done={complete ? 'true' : 'false'}
              >
                <div className="azk-card-head">
                  <span className="azk-card-index">
                    {toLatinDigits(indexInCat)}/{toLatinDigits(activeCategory.array.length)}
                  </span>
                  <div className="azk-card-mini-actions">
                    {item.audio && (
                      <button
                        type="button"
                        className={`azk-mini-btn${isPlayingThis ? ' is-active' : ''}`}
                        aria-label={isPlayingThis ? (isEn ? 'Stop audio' : 'إيقاف الصوت') : (isEn ? 'Listen' : 'استماع')}
                        onClick={() => (isPlayingThis ? stopAudio() : playFromItem(activeCategory, item.id))}
                      >
                        {isPlayingThis ? <Square size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                      </button>
                    )}
                    <button
                      type="button"
                      className={`azk-mini-btn${isCopied ? ' is-active' : ''}`}
                      aria-label={isEn ? 'Copy zikr text' : 'نسخ نص الذكر'}
                      onClick={() => copyZikrText(storageKey, item.text)}
                    >
                      {isCopied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                    </button>
                    {done > 0 && (
                      <button
                        type="button"
                        className="azk-mini-btn"
                        aria-label={isEn ? 'Reset counter' : 'إعادة العداد'}
                        onClick={() => resetItem(activeCategory, item.id, target)}
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <p
                  className="azk-card-text"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  lang={lang}
                  data-no-translate={lang === 'ar' ? 'true' : undefined}
                >
                  {item.text}
                </p>

                {item.transliteration && (
                  <p className="azk-card-translit" dir="ltr">
                    {item.transliteration}
                  </p>
                )}

                <button
                  type="button"
                  className={`azk-tap-counter${complete ? ' is-done' : ''}`}
                  data-azkar-counter=""
                  onClick={() => bumpItem(activeCategory, item.id, target)}
                >
                  <span className="azk-tap-fill" style={{width: `${pct}%`}} aria-hidden="true" />
                  <span className="azk-tap-content">
                    <span className="azk-tap-label">
                      {complete ? (
                        <>
                          <CheckCircle2 size={17} aria-hidden="true" />
                          <span>{isEn ? 'Completed, Alhamdulillah' : 'تم بحمد الله'}</span>
                        </>
                      ) : done === 0 ? (
                        target === 1 ? (
                          <>
                            <Check size={16} aria-hidden="true" />
                            <span>{isEn ? 'Mark as read' : 'تمت القراءة'}</span>
                          </>
                        ) : (
                          <span>{formatAzkarTimes(target, isEn)}</span>
                        )
                      ) : (
                        <span>
                          {isEn
                            ? `${remaining} remaining`
                            : `المتبقي ${toLatinDigits(remaining)}`}
                        </span>
                      )}
                    </span>
                    <span className="azk-tap-tally">
                      {toLatinDigits(done)}/{toLatinDigits(target)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {hideCompleted && visibleItems.length === 0 && !progress.isComplete && (
          <p className="azk-empty-note">{isEn ? 'All visible items completed.' : 'لا توجد أذكار متبقية.'}</p>
        )}
      </div>
    );
  }

  /* =========================================================================
     OVERVIEW & DISCOVERY VIEW
     ========================================================================= */
  return (
    <div className={`azkar-page azk-shell is-font-${fontSize}`} data-azkar-overview="">
      <section className="azk-hero">
        <div className="azk-hero-head">
          <div className="azk-hero-title">
            <span className="azk-hero-eyebrow">
              {isEn ? "Hisn al-Muslim — Sheikh Sa'eed Al-Qahtani" : 'حصن المسلم — الشيخ سعيد القحطاني'}
            </span>
            <h2>{isEn ? 'Adhkar & Supplications' : 'الأذكار والأدعية'}</h2>
            <p className="azk-hero-sub">{azkarSummaryText(totals, isEn)}</p>
          </div>
          <div className="azk-lang-group" role="group" aria-label={isEn ? 'Adhkar text language' : 'لغة نص الأذكار'}>
            {(['ar', 'en', 'tr'] as AzkarLang[]).map(code => (
              <button
                key={code}
                type="button"
                className={`azk-lang-btn${lang === code ? ' is-selected' : ''}`}
                aria-pressed={lang === code}
                onClick={() => setLang(code)}
                data-no-translate="true"
              >
                {code === 'ar' ? 'العربية' : code === 'en' ? 'EN' : 'TR'}
              </button>
            ))}
          </div>
        </div>

        {/* Daily Essentials Quick Grid */}
        <div className="azk-essentials-block">
          <div className="azk-block-head">
            <span className="azk-block-title">
              <Flower2 size={15} aria-hidden="true" />
              <span>{isEn ? 'Daily Essentials' : 'أذكار اليوم الأساسية'}</span>
            </span>
            <span className="azk-block-hint">
              {isEn ? recommendation.labelEn : recommendation.labelAr}
            </span>
          </div>

          <div className="azk-essentials-grid">
            {ESSENTIAL_AZKAR.map(def => {
              const cat = categoryMap.get(def.id);
              const prog = cat
                ? computeCategoryProgress(dailyState, cat)
                : {doneItems: 0, totalItems: def.itemCount, percent: 0, isComplete: false};
              const isRec = recommendation.categoryId === def.id && !prog.isComplete;

              return (
                <button
                  key={def.id}
                  type="button"
                  className={`azk-essential-card${isRec ? ' is-recommended' : ''}${prog.isComplete ? ' is-complete' : ''}`}
                  data-azkar-shortcut={def.id}
                  onClick={() => openCategory(def.id)}
                >
                  <div className="azk-essential-top">
                    <span className={`azk-essential-ico is-${def.icon}`}>
                      {prog.isComplete ? <Check size={16} aria-hidden="true" /> : renderEssentialIcon(def.icon)}
                    </span>
                    <span className="azk-essential-count">
                      {prog.isComplete
                        ? (isEn ? 'Done ✓' : 'مكتمل ✓')
                        : `${toLatinDigits(prog.doneItems)}/${toLatinDigits(prog.totalItems)}`}
                    </span>
                  </div>
                  <strong>{isEn ? def.shortEn : def.shortAr}</strong>
                  <span className="azk-essential-bar" aria-hidden="true">
                    <span style={{width: `${prog.percent}%`}} />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="azk-quick-links" role="group" aria-label={isEn ? 'More frequent supplications' : 'أذكار سريعة أخرى'}>
            {SECONDARY_AZKAR.map(sec => (
              <button
                key={sec.id}
                type="button"
                className="azk-quick-link-btn"
                onClick={() => openCategory(sec.id)}
              >
                <span>{isEn ? sec.labelEn : sec.labelAr}</span>
                <span className="azk-quick-link-num">{toLatinDigits(sec.itemCount)}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Search & Filter Controls */}
      <section className="azk-controls-card">
        <label className="azk-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={isEn ? 'Search Adhkar or category…' : 'ابحث في الأذكار أو اسم الباب…'}
            aria-label={isEn ? 'Search Adhkar' : 'بحث في الأذكار'}
          />
          {query && (
            <button
              type="button"
              className="azk-search-clear"
              aria-label={isEn ? 'Clear search' : 'مسح البحث'}
              onClick={() => setQuery('')}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </label>

        <div className="azk-filter-tabs" role="tablist" aria-label={isEn ? 'Filter categories' : 'تصفية الأذكار'}>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`azk-filter-tab${filter === 'all' ? ' is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            {isEn ? `All (${categories.length})` : `الكل (${toLatinDigits(categories.length)})`}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'favorites'}
            className={`azk-filter-tab${filter === 'favorites' ? ' is-active' : ''}`}
            onClick={() => setFilter('favorites')}
          >
            {isEn ? `Favorites (${favoriteIds.length})` : `المفضلة (${toLatinDigits(favoriteIds.length)})`}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'done'}
            className={`azk-filter-tab${filter === 'done' ? ' is-active' : ''}`}
            onClick={() => setFilter('done')}
          >
            {isEn ? `Done Today (${doneCategoryCount})` : `المكتملة اليوم (${toLatinDigits(doneCategoryCount)})`}
          </button>
        </div>
      </section>

      {/* Category Directory */}
      <div className="azk-cat-list">
        {filteredCategories.map(cat => {
          const prog = computeCategoryProgress(dailyState, cat);
          const isFav = favoriteSet.has(cat.id);
          return (
            <div
              key={cat.id}
              className={`azk-cat-row${prog.isComplete ? ' is-complete' : ''}`}
              data-azkar-cat-row={cat.id}
            >
              <button
                type="button"
                className="azk-cat-main"
                onClick={() => openCategory(cat.id)}
              >
                <span className="azk-cat-ico" aria-hidden="true">
                  {prog.isComplete ? <Check size={16} /> : <BookOpen size={16} />}
                </span>
                <span className="azk-cat-copy">
                  <strong dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} data-no-translate={lang === 'ar' ? 'true' : undefined}>
                    {cat.category}
                  </strong>
                  <span className="azk-cat-meta">
                    {prog.isComplete
                      ? (isEn ? `Completed today · ${prog.totalItems} items` : `مكتمل اليوم · ${toLatinDigits(prog.totalItems)} ذكر`)
                      : prog.doneItems > 0
                        ? (isEn
                          ? `${prog.doneItems}/${prog.totalItems} today`
                          : `${toLatinDigits(prog.doneItems)}/${toLatinDigits(prog.totalItems)} اليوم`)
                        : (isEn
                          ? `${prog.totalItems} items`
                          : `${toLatinDigits(prog.totalItems)} ${prog.totalItems === 1 ? 'ذكر' : 'أذكار'}`)}
                  </span>
                </span>
                <DirChevron size={16} className="azk-cat-chevron" aria-hidden="true" />
              </button>

              <button
                type="button"
                className={`azk-cat-fav${isFav ? ' is-active' : ''}`}
                aria-pressed={isFav}
                aria-label={isFav ? (isEn ? 'Remove favorite' : 'إزالة من المفضلة') : (isEn ? 'Favorite' : 'إضافة للمفضلة')}
                onClick={() => toggleFavorite(cat.id)}
              >
                <Star size={15} fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
              </button>
            </div>
          );
        })}

        {filteredCategories.length === 0 && (
          <div className="azk-empty-box">
            <p>
              {filter === 'favorites'
                ? (isEn ? 'No favorite categories yet. Tap the star next to any category to pin it here.' : 'لا توجد أذكار مفضلة بعد. اضغط على النجمة بجانب أي باب لتثبيته هنا.')
                : filter === 'done'
                  ? (isEn ? 'No completed categories today yet.' : 'لم تكتمل أي فئة اليوم بعد.')
                  : (isEn ? 'No results found.' : 'لا توجد نتائج مطابقة للبحث.')}
            </p>
          </div>
        )}
      </div>

      <footer className="azkar-footnote">
        <p>
          {isEn
            ? "Source: Hisn al-Muslim — Sheikh Sa'eed Al-Qahtani. MIT License (Yousef Asalya). Adhkar are authentic supplications and remembrances, not legal rulings (fatwa), and do not replace reciting the Quran or performing Salah."
            : 'المصدر: حصن المسلم — Sheikh Sa\'eed Al-Qahtani. الترخيص MIT (Yousef Asalya). الأذكار نصوص دعاء/ذكر، وليست فتوى. لا تُستبدل بقراءة القرآن أو صلاة.'}
        </p>
      </footer>
    </div>
  );
}
