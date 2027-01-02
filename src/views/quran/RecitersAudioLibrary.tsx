import {backgroundAudio} from '../../audio/background-player';
// مكتبة القراء والتلاوات: تصفح ٢٤٠+ قارئًا مشهورًا بجميع الروايات،
// مع البحث السريع، والاستماع المباشر عند الفتح، وتنزيل السور على الموبايل
// للعمل دون إنترنت (في Android التخزين الخاص + Web Cache Storage).

import {useEffect, useMemo, useRef, useState} from 'react';
import {
  CheckCircle2, Download, HardDrive, Pause, Play, RefreshCw, Search, Trash2, Volume2, WifiOff, X,
} from 'lucide-react';
import type {QuranAsset} from '../../quran/types';
import {
  defaultMoshaf, loadReciters, moshafCategory, searchReciters, audioUrl,
  type Reciter, type ReciterMoshaf,
} from '../../quran/audio';
import {resolveAyahSourceForMp3QuranReciter} from '../../quran/ayah-audio';
import {
  deleteReciterAudioPack, downloadReciterAudioPack, listOfflineAudioPacks,
  saveSelectedReciterPref, totalOfflineAudioBytes,
  type AudioDownloadProgress, type OfflineAudioPack,
} from '../../quran/offline-audio';
import {useOnline} from '../../online';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useEntitlement} from '../../subscription/useEntitlement';
import {canDownloadOfflineAudio} from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import {useLocale} from '../../i18n/locale';

type FilterTab = 'famous' | 'all' | 'downloaded' | 'narrations';
type ScopeKind = 'current' | 'juz_amma' | 'mufassal' | 'all' | 'single';

type Props = {
  asset: QuranAsset;
  notify: (text: string) => void;
  selectedReciterId?: number | null;
  selectedMoshafId?: number | null;
  currentSurah?: number;
  compact?: boolean;
  onSelectReciter?: (reciter: Reciter, moshaf: ReciterMoshaf, autoPlay: boolean) => void;
};

/** كل سور المصحف المتاحة في رواية القارئ (١١٤ أو ما توفر منها)، مرتبة. */
export function fullMushafChapters(moshaf: ReciterMoshaf): number[] {
  return [...new Set(moshaf.surahList.filter(ch => Number.isFinite(ch) && ch >= 1 && ch <= 114))].sort((a, b) => a - b);
}

function formatBytes(bytes: number, isEn = false): string {
  if (!bytes) return isEn ? '0 B' : '0 بايت';
  if (bytes < 1024) return isEn ? `${toLatinDigits(bytes)} B` : `${toLatinDigits(bytes)} بايت`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return isEn ? `${toLatinDigits(mb.toFixed(1))} MB` : `${toLatinDigits(mb.toFixed(1))} م.ب`;
  const kb = bytes / 1024;
  return isEn ? `${toLatinDigits(Math.max(1, Math.round(kb)))} KB` : `${toLatinDigits(Math.max(1, Math.round(kb)))} ك.ب`;
}

export default function RecitersAudioLibrary({
  asset,
  notify,
  selectedReciterId,
  selectedMoshafId,
  currentSurah,
  compact = false,
  onSelectReciter,
}: Props) {
  const isEn = useLocale() === 'en';
  const entitlement = useEntitlement();
  const canDownload = canDownloadOfflineAudio(entitlement.premium, entitlement.enforced);
  const [showPlans, setShowPlans] = useState(false);
  const online = useOnline();
  const [reciters, setReciters] = useState<Reciter[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [refreshingList, setRefreshingList] = useState(false);
  const [query, setQuery] = useState('');
  const [tab, setTabRaw] = useState<FilterTab | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  // الضغط على التبويب المفتوح نفسه يغلق القائمة؛ البطاقات تبقى مغلقة حتى يفتحها المستخدم.
  const setTab = (next: FilterTab) => { setTabRaw(current => (current === next ? null : next)); setExpandedId(null); };
  const [scope, setScope] = useState<ScopeKind>(() => (currentSurah ? 'current' : 'juz_amma'));
  const [singleSurah, setSingleSurah] = useState<number>(currentSurah ?? 1);
  const [chosenMoshafs, setChosenMoshafs] = useState<Record<number, number>>({});
  const [packs, setPacks] = useState<Record<number, OfflineAudioPack>>({});
  const [totalBytes, setTotalBytes] = useState(0);
  const [downloadingMoshafId, setDownloadingMoshafId] = useState<number | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<AudioDownloadProgress | null>(null);
  const [confirmDeleteMoshafId, setConfirmDeleteMoshafId] = useState<number | null>(null);
  const [confirmFullMoshafId, setConfirmFullMoshafId] = useState<number | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(40);

  const abortRef = useRef<AbortController | null>(null);

  const reloadOfflinePacks = () => {
    const all = listOfflineAudioPacks();
    const next: Record<number, OfflineAudioPack> = {};
    for (const p of all) next[p.moshafId] = p;
    setPacks(next);
    setTotalBytes(totalOfflineAudioBytes());
  };

  useEffect(() => {
    let active = true;
    reloadOfflinePacks();
    loadReciters({
      onNetworkUpdate: updated => {
        if (active) setReciters(updated);
      },
    })
      .then(list => {
        if (!active) return;
        setReciters(list);
        setLoadingList(false);
      })
      .catch(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => () => { abortRef.current?.abort(); }, []);

  useEffect(() => {
    if (currentSurah) {
      setSingleSurah(currentSurah);
    }
  }, [currentSurah]);

  const handleRefreshCatalog = async () => {
    if (!online) {
      notify(isEn ? 'Refreshing the reciters list requires an internet connection.' : 'تحديث قائمة القراء يحتاج اتصالًا بالإنترنت.');
      return;
    }
    setRefreshingList(true);
    try {
      const updated = await loadReciters({forceRefresh: true});
      setReciters(updated);
      notify(isEn ? `Reciters list updated (${toLatinDigits(updated.length)} reciters).` : `تم تحديث قائمة القراء (${toLatinDigits(updated.length)} قارئًا).`);
    } catch {
      notify(isEn ? 'Unable to refresh the reciters list right now.' : 'تعذر تحديث قائمة القراء الآن.');
    } finally {
      setRefreshingList(false);
    }
  };

  const resolveMoshaf = (reciter: Reciter): ReciterMoshaf => {
    const manualId = chosenMoshafs[reciter.id] ?? (selectedReciterId === reciter.id ? selectedMoshafId : undefined);
    if (manualId) {
      const found = reciter.moshaf.find(m => m.id === manualId);
      if (found) return found;
    }
    if(tab==='narrations')return reciter.moshaf.find(m=>moshafCategory(m.name)!=='hafs')??reciter.moshaf[0];
    return defaultMoshaf(reciter) ?? reciter.moshaf[0];
  };

  const targetChapters = useMemo<number[]>(() => {
    if (scope === 'current' && currentSurah) return [currentSurah];
    if (scope === 'single') return [singleSurah];
    if (scope === 'juz_amma') return Array.from({length: 114 - 78 + 1}, (_, i) => 78 + i);
    if (scope === 'mufassal') return Array.from({length: 114 - 49 + 1}, (_, i) => 49 + i);
    return Array.from({length: 114}, (_, i) => i + 1);
  }, [scope, currentSurah, singleSurah]);

  const surahLabel = (ch: number) => {
    const s = asset.surahs.find(x => x.n === ch);
    if (isEn) return s?.ename ? `Surah ${s.ename}` : `Surah ${toLatinDigits(ch)}`;
    return s ? `سورة ${s.name}` : `سورة ${toLatinDigits(ch)}`;
  };

  const scopeLabel = useMemo(() => {
    if (scope === 'current' && currentSurah) {
      return surahLabel(currentSurah);
    }
    if (scope === 'single') {
      return surahLabel(singleSurah);
    }
    if (scope === 'juz_amma') return isEn ? "Juz 'Amma" : 'جزء عمّ';
    if (scope === 'mufassal') return isEn ? 'Al-Mufassal' : 'المفصّل';
    return isEn ? 'Full Mushaf' : 'المصحف كاملًا';
  }, [asset, scope, currentSurah, singleSurah, isEn]);

  const currentSurahNameShort = useMemo(() => {
    if (!currentSurah) return '';
    const s = asset.surahs.find(x => x.n === currentSurah);
    if (isEn) return s?.ename || s?.name || `Surah ${toLatinDigits(currentSurah)}`;
    return s?.name ?? `سورة ${toLatinDigits(currentSurah)}`;
  }, [asset, currentSurah, isEn]);

  const scopeOptions: {id: ScopeKind; label: string}[] = useMemo(() => [
    ...(currentSurah ? [{id: 'current' as const, label: isEn ? `Current Surah (${currentSurahNameShort})` : `السورة الحالية (${currentSurahNameShort})`}] : []),
    {id: 'juz_amma', label: isEn ? "Juz 'Amma (37)" : 'جزء عمّ (37)'},
    {id: 'mufassal', label: isEn ? 'Al-Mufassal (66)' : 'المفصّل (66)'},
    {id: 'all', label: isEn ? 'Full Mushaf' : 'المصحف كاملًا'},
    {id: 'single', label: isEn ? 'Single Surah' : 'سورة محددة'},
  ], [currentSurah, currentSurahNameShort, isEn]);

  const filteredReciters = useMemo(() => {
    let base = reciters;
    if (tab === null) {
      base = query.trim() ? reciters : [];
    } else if (tab === 'famous') {
      base = reciters.filter(r => r.famous);
    } else if (tab === 'downloaded') {
      base = reciters.filter(r => r.moshaf.some(m => (packs[m.id]?.chapters.length ?? 0) > 0));
    } else if (tab === 'narrations') {
      base = reciters.filter(r => r.moshaf.some(m => moshafCategory(m.name) !== 'hafs'));
    }
    if (!query.trim()) return base;
    return searchReciters(base.length > 0 || tab === 'downloaded' ? base : reciters, query);
  }, [reciters, tab, query, packs]);

  const displayedReciters = useMemo(() => {
    if (query.trim() || tab === 'downloaded' || tab === 'famous') return filteredReciters;
    return filteredReciters.slice(0, visibleLimit);
  }, [filteredReciters, query, tab, visibleLimit]);

  const startDownload = async (reciter: Reciter, moshaf: ReciterMoshaf, explicitChapters?: number[], explicitLabel?: string) => {
    if (!canDownload) {
      setShowPlans(true);
      return;
    }
    if (!online) {
      notify(isEn ? 'Downloading recitations requires an internet connection. Previously downloaded surahs work offline.' : 'تنزيل التلاوات يحتاج اتصالًا بالإنترنت. السور المنزّلة مسبقًا تعمل بلا اتصال.');
      return;
    }
    if (downloadingMoshafId !== null) {
      notify(isEn ? 'Another download is already in progress. Pause it first.' : 'يوجد تنزيل جارٍ بالفعل. أوقفه أولًا.');
      return;
    }

    const targets = explicitChapters ?? targetChapters;
    const targetLabel = explicitLabel ?? scopeLabel;
    const available = targets.filter(ch => moshaf.surahList.includes(ch));
    if (available.length === 0) {
      notify(isEn ? 'The selected surah is not available for this reciter in this riwayah.' : 'السورة المختارة غير متوفرة لدى هذا القارئ في هذه الرواية.');
      return;
    }

    const existing = packs[moshaf.id];
    const remaining = available.filter(ch => !existing?.chapters.includes(ch));
    if (remaining.length === 0) {
      notify(isEn ? `${reciter.name}: ${targetLabel} is already downloaded on your device.` : `${reciter.name}: ${targetLabel} منزَّلة بالكامل على الجهاز.`);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setDownloadingMoshafId(moshaf.id);

    try {
      const donePack = await downloadReciterAudioPack({
        reciter,
        moshaf,
        chapters: available,
        signal: controller.signal,
        onProgress: progress => {
          setDownloadProgress(progress);
          setPacks(prev => ({...prev, [progress.pack.moshafId]: progress.pack}));
          setTotalBytes(totalOfflineAudioBytes());
        },
      });
      setPacks(prev => ({...prev, [donePack.moshafId]: donePack}));
      notify(isEn ? `Downloaded ${reciter.name} (${targetLabel}) to your device.` : `اكتمل تحميل ${reciter.name} (${targetLabel}) على الجهاز.`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        notify(isEn ? 'Download paused. Completed surahs were saved and you can resume anytime.' : 'أُوقف التحميل مع حفظ السور التي اكتملت. يمكنك الاستئناف لاحقًا.');
      } else {
        notify(isEn ? 'Unable to complete download. Check your connection and try again.' : 'تعذر إكمال التحميل. تحقق من اتصال الإنترنت وأعد المحاولة.');
      }
    } finally {
      setDownloadingMoshafId(null);
      setDownloadProgress(null);
      abortRef.current = null;
      reloadOfflinePacks();
    }
  };

  const stopDownload = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const handleDeletePack = async (moshafId: number, reciterName: string) => {
    await deleteReciterAudioPack(moshafId);
    reloadOfflinePacks();
    setConfirmDeleteMoshafId(null);
    notify(isEn ? `Deleted offline recitations for ${reciterName}.` : `حُذفت تلاوات ${reciterName} المحفوظة.`);
  };

  // «استماع» موحّد لكل القراء والروايات: يشغّل في مكانه دون الانتقال إلى المصحف.
  const handleListen = (reciter: Reciter, moshaf: ReciterMoshaf) => {
    const preferred = [currentSurah, singleSurah].find(ch => ch && moshaf.surahList.includes(ch));
    const chapter = preferred ?? fullMushafChapters(moshaf)[0];
    if (!chapter) { notify(isEn ? 'No surahs available for this riwayah.' : 'لا توجد سور متاحة لهذه الرواية.'); return; }
    const hafs = moshafCategory(moshaf.name) === 'hafs';
    const surahObj = asset.surahs.find(x => x.n === chapter);
    const title = isEn ? (surahObj?.ename || surahObj?.name || String(chapter)) : (surahObj?.name ?? String(chapter));
    void backgroundAudio.playSingle({id: `listen:${moshaf.id}:${chapter}`, title, subtitle: `${reciter.name}, ${moshaf.name}${hafs ? '' : (isEn ? ' (Listen only)' : '، للاستماع فقط')}`, url: audioUrl(moshaf, chapter), category: 'quran', meta: {mode: 'listen-only', moshafId: moshaf.id, surah: chapter}});
  };

  // «اعتماد للمصحف» يغيّر قارئ المصحف والحفظ (رواية حفص فقط).
  const handleSelect = (reciter: Reciter, moshaf: ReciterMoshaf, autoPlay: boolean) => {
    if (moshafCategory(moshaf.name) !== 'hafs') {
      notify(isEn ? 'This riwayah is for listening only and cannot be synced to the Hafs Mushaf or Hifz mode.' : 'هذه الرواية للاستماع فقط؛ لا تُعتمد لنص المصحف أو الحفظ.');
      return;
    }
    saveSelectedReciterPref({
      reciterId: reciter.id,
      moshafId: moshaf.id,
      reciterName: reciter.name,
      moshafName: moshaf.name,
    });
    if (onSelectReciter) {
      onSelectReciter(reciter, moshaf, autoPlay);
    } else {
      notify(isEn ? `Selected reciter: ${reciter.name} (${moshaf.name}). Open the Mushaf to listen.` : `تم اختيار القارئ: ${reciter.name} (${moshaf.name}). افتح المصحف للاستماع.`);
    }
  };

  return (
    <section className={`offline-library reciters-library ${compact ? 'reciters-compact' : 'panel'}`}>
      {!compact ? (
        <header className="ol-head">
          <div>
            <h3><Volume2 size={18}/> {isEn ? `Reciters & Recitations (${toLatinDigits(reciters.length)} reciters)` : `مكتبة القراء والتلاوات (${toLatinDigits(reciters.length)} قارئًا)`}</h3>
            <p className="muted">
              {isEn
                ? 'Choose a reciter for instant listening, or download surahs to your device for offline playback.'
                : 'اختر قارئًا للاستماع المباشر عند الفتح، أو نزّل السور إلى جهازك للعمل دون إنترنت.'}
            </p>
          </div>
          <div className="reciters-head-meta">
            <span className="reciters-storage-text"><HardDrive size={14}/> {isEn ? `Saved: ${formatBytes(totalBytes, true)}` : `المحفوظ: ${formatBytes(totalBytes)}`}</span>
            <button type="button" className="soft-btn" onClick={() => void handleRefreshCatalog()} disabled={refreshingList}>
              <RefreshCw size={14} className={refreshingList ? 'spin' : ''}/> {isEn ? 'Refresh' : 'تحديث'}
            </button>
          </div>
        </header>
      ) : (
        <div className="reciters-compact-meta">
          <span className="reciters-storage-text">
            <HardDrive size={13}/> {isEn ? `Saved: ${formatBytes(totalBytes, true)} · ${toLatinDigits(reciters.length)} reciters` : `المحفوظ: ${formatBytes(totalBytes)} · ${toLatinDigits(reciters.length)} قارئًا`}
          </span>
          <button type="button" className="reciters-mini-refresh" onClick={() => void handleRefreshCatalog()} disabled={refreshingList}>
            <RefreshCw size={13} className={refreshingList ? 'spin' : ''}/> {isEn ? 'Refresh' : 'تحديث'}
          </button>
        </div>
      )}

      {showPlans && !canDownload && (
        <SubscriptionPrompt reason="offline_audio" onClose={() => setShowPlans(false)} />
      )}

      <div className="reciters-controls">
        <label className="reciters-search-box">
          <Search size={16}/>
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={isEn ? 'Search by reciter name or riwayah (e.g. Al-Dosari, Warsh…)' : 'ابحث باسم القارئ أو الرواية (مثل: الدوسري، ورش…)'}
            aria-label={isEn ? 'Search reciters' : 'ابحث عن قارئ'}
          />
          {query && (
            <button
              type="button"
              className="reciters-search-clear"
              aria-label={isEn ? 'Clear search' : 'مسح البحث'}
              onClick={() => setQuery('')}
            >
              <X size={15}/>
            </button>
          )}
        </label>

        <div className="reciters-tabs" role="tablist" aria-label={isEn ? 'Reciter categories' : 'تصنيف القراء'}>
          <button type="button" role="tab" aria-selected={tab === 'famous'} className={tab === 'famous' ? 'active' : ''} onClick={e => {setTab('famous');e.currentTarget.scrollIntoView({block:'nearest',inline:'nearest'});}}>
            {isEn ? 'Popular' : 'الأشهر'}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'all'} className={tab === 'all' ? 'active' : ''} onClick={e => {setTab('all');e.currentTarget.scrollIntoView({block:'nearest',inline:'nearest'});}}>
            {isEn ? `All (${toLatinDigits(reciters.length)})` : `الكل (${toLatinDigits(reciters.length)})`}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'downloaded'} className={tab === 'downloaded' ? 'active' : ''} onClick={e => {setTab('downloaded');e.currentTarget.scrollIntoView({block:'nearest',inline:'nearest'});}}>
            {isEn ? `Downloaded (${toLatinDigits(Object.keys(packs).length)})` : `المنزّلون (${toLatinDigits(Object.keys(packs).length)})`}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'narrations'} className={tab === 'narrations' ? 'active' : ''} onClick={e => {setTab('narrations');e.currentTarget.scrollIntoView({block:'nearest',inline:'nearest'});}}>
            {isEn ? 'Warsh & Others' : 'ورش وغيرها'}
          </button>
        </div>

        <div className="reciters-scope-bar">
          <span className="reciters-scope-label">{isEn ? 'Download scope:' : 'نطاق التحميل:'}</span>
          <div className="reciters-scope-chips" role="radiogroup" aria-label={isEn ? 'Recitation download scope' : 'نطاق تحميل التلاوات'}>
            {scopeOptions.map(opt => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={scope === opt.id}
                className={`reciters-scope-chip ${scope === opt.id ? 'active' : ''}`}
                disabled={downloadingMoshafId !== null}
                onClick={() => setScope(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {scope === 'single' && (
          <div className="reciters-single-surah">
            <label>
              <span>{isEn ? 'Select Surah:' : 'اختر السورة:'}</span>
              <select
                value={singleSurah}
                onChange={e => setSingleSurah(Number(e.target.value))}
                disabled={downloadingMoshafId !== null}
                aria-label={isEn ? 'Select surah to download' : 'اختيار السورة للتحميل'}
              >
                {asset.surahs.map(s => (
                  <option key={s.n} value={s.n}>{toLatinDigits(s.n)}. {isEn ? (s.ename || s.name) : s.name}</option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>

      {!online && (
        <p className="reciters-offline-note muted small">
          <WifiOff size={14}/> {isEn ? 'Offline — downloaded reciters are ready for instant playback.' : 'غير متصل — القراء المنزَّلون متاحون للتشغيل فورًا دون إنترنت.'}
        </p>
      )}

      {loadingList ? (
        <p className="muted reciters-empty-state">{isEn ? 'Loading reciters list…' : 'جارٍ تجهيز قائمة القراء…'}</p>
      ) : tab === null && !query.trim() ? (
        <div className="reciters-empty-state reciters-empty-hint">
          <p className="reciters-empty-title">{isEn ? 'Choose how to browse' : 'اختر طريقة العرض'}</p>
          <p className="muted small">
            {isEn
              ? 'Tap "Popular" or "All" to browse reciters, or search by name. Tap any reciter to view options.'
              : 'اضغط «الأشهر» أو «الكل» لعرض القراء، أو ابحث بالاسم. اضغط على اسم القارئ لفتح خياراته.'}
          </p>
        </div>
      ) : displayedReciters.length === 0 ? (
        <p className="muted reciters-empty-state">
          {tab === 'downloaded'
            ? (isEn ? 'No downloaded recitations yet. Choose a download scope and tap "Download" when online.' : 'لا توجد تلاوات منزّلة بعد. اختر نطاق التحميل واضغط «تحميل» عند توفر الإنترنت.')
            : (isEn ? 'No matching reciters found.' : 'لا توجد نتائج مطابقة للبحث.')}
        </p>
      ) : (
        <ul className="ol-list reciters-list">
          {displayedReciters.map(reciter => {
            const moshaf = resolveMoshaf(reciter);
            const pack = packs[moshaf.id];
            const isDownloading = downloadingMoshafId === moshaf.id;
            const isSelected = selectedReciterId === reciter.id && (!selectedMoshafId || selectedMoshafId === moshaf.id);
            const hasAyahAudio = Boolean(resolveAyahSourceForMp3QuranReciter(reciter.id, moshaf.name));
            const downloadedCount = pack?.chapters.length ?? 0;
            const fullTargets = fullMushafChapters(moshaf);
            const fullRemaining = fullTargets.filter(ch => !pack?.chapters.includes(ch));
            const fullDone = fullTargets.length > 0 && fullRemaining.length === 0;
            const fullScopeLabel = fullTargets.length === 114
              ? (isEn ? 'Full Mushaf' : 'المصحف كاملًا')
              : (isEn ? 'All Available Surahs' : 'كل السور المتاحة');
            const allTargetDone = targetChapters
              .filter(ch => moshaf.surahList.includes(ch))
              .every(ch => pack?.chapters.includes(ch));
            const pct = isDownloading && downloadProgress
              ? Math.min(100, Math.round((downloadProgress.completedCount / Math.max(1, downloadProgress.totalCount)) * 100))
              : 0;
            const dlSurahObj = isDownloading && downloadProgress
              ? asset.surahs.find(s => s.n === downloadProgress.currentSurah)
              : undefined;
            const dlSurahName = isDownloading && downloadProgress
              ? (isEn ? (dlSurahObj?.ename || dlSurahObj?.name || `Surah ${downloadProgress.currentSurah}`) : (dlSurahObj?.name ?? `سورة ${downloadProgress.currentSurah}`))
              : '';

            return (
              <li key={reciter.id} className={`ol-row reciter-card ${isSelected ? 'reciter-selected' : ''}`}>
                <button type="button" className="reciter-toggle" aria-expanded={expandedId === reciter.id} onClick={() => setExpandedId(id => (id === reciter.id ? null : reciter.id))}>
                  <strong>{reciter.name}</strong>
                  <span className="reciter-meta-text">
                    {reciter.moshaf.length > 1
                      ? (isEn ? `${toLatinDigits(reciter.moshaf.length)} riwayat` : `${toLatinDigits(reciter.moshaf.length)} روايات`)
                      : moshaf.name}
                    {downloadedCount > 0 ? (isEn ? ` · ${toLatinDigits(downloadedCount)} downloaded` : ` · ${toLatinDigits(downloadedCount)} سورة منزّلة`) : ''}
                  </span>
                  <span className="reciter-chevron" aria-hidden="true">{expandedId === reciter.id ? '▲' : '▼'}</span>
                </button>
                {expandedId === reciter.id && <>
                <div className="reciter-card-top">
                  <div className="reciter-info">
                    <div className="reciter-title-row">
                      <strong>{reciter.name}</strong>
                      {downloadedCount > 0 && (
                        <span className="ol-done"><CheckCircle2 size={13}/> {isEn ? `${toLatinDigits(downloadedCount)} surahs` : `${toLatinDigits(downloadedCount)} سورة`}</span>
                      )}
                    </div>

                    <div className="reciter-sub-row">
                      {reciter.moshaf.length > 1 ? (
                        <div className="reciter-riwaya-groups" role="radiogroup" aria-label={isEn ? `${reciter.name} riwayat` : `روايات ${reciter.name}`}>
                          {([
                            ['hafs', isEn ? "Hafs 'an 'Asim" : 'حفص عن عاصم'],
                            ['warsh', isEn ? 'Warsh' : 'ورش'],
                            ['qalun', isEn ? 'Qalun' : 'قالون'],
                            ['other', isEn ? 'Other Riwayat' : 'روايات أخرى'],
                          ] as const).map(([cat,label]) => {
                            const items = reciter.moshaf.filter(m => moshafCategory(m.name) === cat);
                            if (!items.length) return null;
                            return <div key={cat} className="reciter-riwaya-group"><small>{label}</small>{items.map(m => (
                              <button key={m.id} type="button" role="radio" aria-checked={m.id === moshaf.id} className={`reciters-scope-chip ${m.id === moshaf.id ? 'active' : ''}`} disabled={downloadingMoshafId !== null} onClick={() => setChosenMoshafs(prev => ({...prev, [reciter.id]: m.id}))}>
                                {m.name} ({toLatinDigits(m.surahList.length)})
                              </button>
                            ))}</div>;
                          })}
                        </div>
                      ) : (
                        <span className="reciter-meta-text">
                          {moshaf.name} · {isEn ? `${toLatinDigits(moshaf.surahList.length)} surahs` : `${toLatinDigits(moshaf.surahList.length)} سورة`}
                        </span>
                      )}
                      {hasAyahAudio && <span className="reciter-tag ayah-tag">{isEn ? 'Ayah-by-Ayah' : 'آية بآية'}</span>}
                      {moshafCategory(moshaf.name) !== 'hafs' && <span className="reciter-tag narration-tag">{isEn ? 'Non-Hafs Riwayah · Listen only' : 'رواية غير حفص، للاستماع فقط'}</span>}
                      {pack && pack.bytes > 0 && <span className="reciter-tag">{formatBytes(pack.bytes, isEn)}</span>}
                    </div>
                  </div>
                </div>

                {isDownloading && downloadProgress && (
                  <div className="reciter-dl-progress">
                    <div className="ol-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                      <span style={{width: `${Math.max(4, pct)}%`}}/>
                    </div>
                    <small className="muted">
                      {isEn
                        ? `${toLatinDigits(pct)}% (${toLatinDigits(downloadProgress.completedCount)}/${toLatinDigits(downloadProgress.totalCount)}) — Surah ${dlSurahName}`
                        : `${toLatinDigits(pct)}% (${toLatinDigits(downloadProgress.completedCount)}/${toLatinDigits(downloadProgress.totalCount)}) — سورة ${dlSurahName}`}
                    </small>
                  </div>
                )}

                <div className="reciter-actions">
                  <button
                    type="button"
                    className={`reciter-btn-listen ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleListen(reciter, moshaf)}
                    disabled={!online && downloadedCount === 0}
                  >
                    <Play size={15}/> {isEn ? 'Listen' : 'استماع'}
                  </button>
                  {moshafCategory(moshaf.name) === 'hafs' && (
                    <button type="button" className="reciter-btn-dl" onClick={() => handleSelect(reciter, moshaf, false)}>
                      {isSelected ? (isEn ? '✓ Mushaf Reciter' : '✓ قارئ المصحف') : (isEn ? 'Set for Mushaf' : 'اعتماد للمصحف')}
                    </button>
                  )}

                  {isDownloading ? (
                    <button type="button" className="reciter-btn-dl downloading" onClick={stopDownload}>
                      <Pause size={15}/> {isEn ? 'Pause' : 'إيقاف'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`reciter-btn-dl ${allTargetDone ? 'done' : ''}`}
                      onClick={() => void startDownload(reciter, moshaf)}
                      disabled={downloadingMoshafId !== null || (!online && !allTargetDone)}
                    >
                      <Download size={15}/> {allTargetDone ? (isEn ? 'Downloaded' : 'مكتمل') : downloadedCount > 0 ? (isEn ? 'Resume' : 'استكمال') : (isEn ? 'Download' : 'تحميل')}
                    </button>
                  )}

                  {pack && pack.chapters.length > 0 && !isDownloading && (
                    confirmDeleteMoshafId === moshaf.id ? (
                      <div className="reciter-confirm-del">
                        <button type="button" className="soft-btn" onClick={() => void handleDeletePack(moshaf.id, reciter.name)}>{isEn ? 'Confirm Delete' : 'تأكيد الحذف'}</button>
                        <button type="button" className="soft-btn" onClick={() => setConfirmDeleteMoshafId(null)}>{isEn ? 'Cancel' : 'إلغاء'}</button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="icon-btn reciter-btn-trash"
                        aria-label={isEn ? `Delete recitations for ${reciter.name}` : `حذف تلاوات ${reciter.name}`}
                        onClick={() => setConfirmDeleteMoshafId(moshaf.id)}
                      >
                        <Trash2 size={15}/>
                      </button>
                    )
                  )}
                </div>

                {fullTargets.length > 0 && !isDownloading && (
                  <div className="reciter-full-row">
                    {fullDone ? (
                      <button type="button" className="reciter-btn-full done" disabled>
                        <CheckCircle2 size={14}/> {isEn ? `${fullScopeLabel} saved on device` : `${fullScopeLabel} محفوظ على الجهاز`}
                      </button>
                    ) : confirmFullMoshafId === moshaf.id ? (
                      <div className="reciter-confirm-del reciter-full-confirm">
                        <button
                          type="button"
                          className="soft-btn"
                          onClick={() => {
                            setConfirmFullMoshafId(null);
                            void startDownload(reciter, moshaf, fullTargets, fullScopeLabel);
                          }}
                        >
                          {isEn
                            ? `Confirm downloading ${toLatinDigits(fullRemaining.length)} surahs at once (may take time & storage)`
                            : `تأكيد تنزيل ${toLatinDigits(fullRemaining.length)} سورة دفعة واحدة (قد يستغرق وقتًا ومساحة)`}
                        </button>
                        <button type="button" className="soft-btn" onClick={() => setConfirmFullMoshafId(null)}>{isEn ? 'Cancel' : 'إلغاء'}</button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="reciter-btn-full"
                        disabled={downloadingMoshafId !== null || !online}
                        onClick={() => setConfirmFullMoshafId(moshaf.id)}
                      >
                        <Download size={14}/> {isEn
                          ? `Download ${fullScopeLabel} (${toLatinDigits(fullTargets.length)} surahs)`
                          : (fullScopeLabel === 'المصحف كاملًا'
                            ? `تحميل المصحف كاملًا (${toLatinDigits(fullTargets.length)} سورة)`
                            : `تحميل ${fullScopeLabel} (${toLatinDigits(fullTargets.length)} سورة)`)}
                        {downloadedCount > 0 && fullRemaining.length > 0 ? (isEn ? ` · ${toLatinDigits(fullRemaining.length)} left` : ` · متبقٍ ${toLatinDigits(fullRemaining.length)}`) : ''}
                      </button>
                    )}
                  </div>
                )}
                </>}
              </li>
            );
          })}
        </ul>
      )}

      {!query.trim() && tab !== 'famous' && tab !== 'downloaded' && displayedReciters.length < filteredReciters.length && (
        <div className="reciters-load-more">
          <button type="button" className="soft-btn" onClick={() => setVisibleLimit(v => v + 60)}>
            {isEn ? `Show More (${toLatinDigits(filteredReciters.length - displayedReciters.length)})` : `عرض المزيد (${toLatinDigits(filteredReciters.length - displayedReciters.length)})`}
          </button>
        </div>
      )}

      {!compact && (
        <p className="ol-foot muted small">
          {isEn
            ? 'Downloaded recitations stay saved on your device and play in the background even offline.'
            : 'التلاوات المنزَّلة تبقى محفوظة على جهازك وتعمل في الخلفية حتى دون اتصال بالإنترنت.'}
        </p>
      )}
    </section>
  );
}
