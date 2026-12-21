import {useEffect, useMemo, useRef, useState} from 'react';
import {Check, CheckCircle2, Search, Volume2, X} from 'lucide-react';
import type {QuranSurah} from '../../quran/types';
import {arabicSurahType, toArabicNumber} from '../../quran/content';
import {normalizeArabicSearch} from '../../quran/audio';
import {toLatinDigits} from '../../lib/ui-numbers';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function toLatinDigitsOnly(value: string): string {
  return value.replace(/[٠-٩]/g, digit => String(ARABIC_DIGITS.indexOf(digit)));
}

function normalizeSurahNeedle(value: string): string {
  return normalizeArabicSearch(value.replace(/[\u06D6-\u06ED]/g, ''))
    .replace(/^سوره\s+/, '')
    .replace(/^ال/, '')
    .trim();
}

export function filterSurahs(surahs: QuranSurah[], query: string): QuranSurah[] {
  const raw = query.trim();
  if (!raw) return surahs;

  const digits = toLatinDigitsOnly(raw);
  if (/^\d{1,3}$/.test(digits)) {
    const exactNum = Number(digits);
    const exact = surahs.filter(s => s.n === exactNum);
    const partial = surahs.filter(s => s.n !== exactNum && String(s.n).includes(digits));
    return [...exact, ...partial];
  }

  const arNeedle = normalizeSurahNeedle(raw);
  const enNeedle = raw.toLowerCase().replace(/^surah\s+/, '').replace(/^al[-\s]?/, '').trim();

  const scored: {rank: number; surah: QuranSurah}[] = [];
  for (const surah of surahs) {
    const arName = normalizeSurahNeedle(surah.name);
    const arFull = normalizeArabicSearch(surah.name.replace(/[\u06D6-\u06ED]/g, ''));
    const enName = (surah.ename || '').toLowerCase();
    const enCore = enName.replace(/^al[-\s]?/, '');

    let rank = -1;
    if (arNeedle && arName === arNeedle) rank = 0;
    else if (arNeedle && (arName.startsWith(arNeedle) || arFull.startsWith(arNeedle))) rank = 1;
    else if (enNeedle && (enCore === enNeedle || enName === raw.toLowerCase())) rank = 0;
    else if (enNeedle && (enCore.startsWith(enNeedle) || enName.startsWith(enNeedle))) rank = 1;
    else if (arNeedle && (arName.includes(arNeedle) || arFull.includes(arNeedle))) rank = 2;
    else if (enNeedle && (enCore.includes(enNeedle) || enName.includes(enNeedle))) rank = 2;

    if (rank >= 0) scored.push({rank: rank * 1000 + surah.n, surah});
  }

  scored.sort((a, b) => a.rank - b.rank);
  return scored.map(entry => entry.surah);
}

export function resolveCurrentSurah(
  pageVerses: {s: number}[] | undefined,
  preferredSurah: number | null,
): number {
  if (preferredSurah !== null && pageVerses?.some(v => v.s === preferredSurah)) {
    return preferredSurah;
  }
  return pageVerses?.[0]?.s ?? preferredSurah ?? 1;
}

type Props = {
  open: boolean;
  mode: 'read' | 'listen';
  isEn: boolean;
  surahs: QuranSurah[];
  currentSurah: number;
  surahFirstPage: Map<number, number>;
  availableSurahs?: Set<number> | null;
  offlineSurahs?: Set<number> | null;
  onSelect: (surahNumber: number) => void;
  onClose: () => void;
};

export function SurahPickerSheet({
  open,
  mode,
  isEn,
  surahs,
  currentSurah,
  surahFirstPage,
  availableSurahs,
  offlineSurahs,
  onSelect,
  onClose,
}: Props) {
  const [query, setQuery] = useState('');
  const listRef = useRef<HTMLUListElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const frame = requestAnimationFrame(() => {
      const activeBtn = listRef.current?.querySelector<HTMLElement>('[data-current-surah="true"]');
      if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
        activeBtn.scrollIntoView({block: 'center'});
      }
    });
    return () => {
      document.removeEventListener('keydown', onKey);
      cancelAnimationFrame(frame);
    };
  }, [open, onClose]);

  const filtered = useMemo(() => filterSurahs(surahs, query), [surahs, query]);

  if (!open) return null;

  const surahTypeLabel = (type: string) => {
    if (!isEn) return arabicSurahType(type);
    const t = type.toLowerCase();
    if (t.includes('meccan') || t.includes('makk') || type.includes('مك')) return 'Makki';
    if (t.includes('medinan') || t.includes('madan') || type.includes('مدن')) return 'Madani';
    return type;
  };

  return (
    <div className="mf-sheet-backdrop mf-surah-backdrop" onClick={onClose}>
      <div
        className="mf-surah-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={
          mode === 'listen'
            ? (isEn ? 'Choose Surah to listen' : 'اختيار السورة للاستماع')
            : (isEn ? 'Choose Surah to read' : 'اختيار السورة للقراءة')
        }
        onClick={event => event.stopPropagation()}
      >
        <div className="mf-surah-sheet-head">
          <div className="mf-drag-handle" aria-hidden="true" />
          <div className="mf-surah-title-row">
            <div>
              <strong>
                {mode === 'listen'
                  ? (isEn ? 'Choose Surah to Listen' : 'اختر السورة للاستماع')
                  : (isEn ? 'Choose Surah' : 'فهرس السور')}
              </strong>
              <span>
                {isEn
                  ? `${surahs.length} Surahs · tap to ${mode === 'listen' ? 'play' : 'open'}`
                  : `${toLatinDigits(surahs.length)} سورة · اضغط ${mode === 'listen' ? 'للاستماع مباشرة' : 'للانتقال مباشرة'}`}
              </span>
            </div>
            <button
              type="button"
              className="mf-surah-close"
              onClick={onClose}
              aria-label={isEn ? 'Close' : 'إغلاق'}
            >
              <X size={18} />
            </button>
          </div>

          <div className="mf-surah-search-wrap">
            <Search size={16} className="mf-surah-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="mf-surah-search-input"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder={isEn ? 'Search by Surah name or number…' : 'ابحث باسم السورة أو رقمها…'}
              aria-label={isEn ? 'Search Surahs' : 'ابحث في السور'}
            />
            {query && (
              <button
                type="button"
                className="mf-surah-search-clear"
                onClick={() => setQuery('')}
                aria-label={isEn ? 'Clear search' : 'مسح البحث'}
              >
                {isEn ? 'Clear' : 'مسح'}
              </button>
            )}
          </div>
        </div>

        <div className="mf-surah-sheet-body">
          {filtered.length === 0 ? (
            <p className="mf-surah-empty">
              {isEn ? 'No matching Surah found.' : 'لا توجد سورة مطابقة للبحث.'}
            </p>
          ) : (
            <ul ref={listRef} className="mf-surah-list">
              {filtered.map(surah => {
                const isCurrent = surah.n === currentSurah;
                const firstPage = surahFirstPage.get(surah.n) ?? 1;
                const unavailable = mode === 'listen' && availableSurahs ? !availableSurahs.has(surah.n) : false;
                const isOfflineReady = mode === 'listen' && Boolean(offlineSurahs?.has(surah.n));
                const displayName = isEn ? (surah.ename || surah.name) : surah.name;

                return (
                  <li key={surah.n}>
                    <button
                      type="button"
                      className={`mf-surah-row${isCurrent ? ' is-current' : ''}${unavailable ? ' is-unavailable' : ''}`}
                      data-current-surah={isCurrent ? 'true' : undefined}
                      aria-current={isCurrent ? 'true' : undefined}
                      onClick={() => onSelect(surah.n)}
                    >
                      <span className="mf-surah-num" aria-hidden="true">
                        {isEn ? surah.n : toArabicNumber(surah.n)}
                      </span>
                      <span className="mf-surah-info">
                        <strong>{displayName}</strong>
                        <small>
                          {isEn
                            ? `${surahTypeLabel(surah.type)} · ${surah.ayahs} Ayahs · p. ${firstPage}`
                            : `${arabicSurahType(surah.type)} · ${toLatinDigits(surah.ayahs)} آية · ص ${toArabicNumber(firstPage)}`}
                          {isOfflineReady && (
                            <span className="mf-surah-offline-tag">
                              {' · '}
                              <CheckCircle2 size={12} aria-hidden="true" />
                              {isEn ? ' Offline' : ' دون إنترنت'}
                            </span>
                          )}
                          {unavailable && (
                            <span className="mf-surah-unavail-tag">
                              {' · '}
                              {isEn ? 'Not with this reciter' : 'غير متوفرة لهذا القارئ'}
                            </span>
                          )}
                        </small>
                      </span>
                      <span className="mf-surah-end" aria-hidden="true">
                        {isCurrent ? (
                          <Check size={17} />
                        ) : mode === 'listen' && !unavailable ? (
                          <Volume2 size={16} />
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
