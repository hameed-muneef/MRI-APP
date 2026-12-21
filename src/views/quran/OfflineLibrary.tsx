// مكتبة التفسير والترجمات: تنزيل المصادر على الجهاز للقراءة دون إنترنت،
// مع إظهار التقدم والحجم وإمكانية الحذف. المحتوى يُنزَّل للاستخدام الشخصي من
// مصدره المعلن (Quran Foundation) ولا يُعاد توزيعه.
import {useEffect, useMemo, useRef, useState} from 'react';
import {CheckCircle2, Download, HardDrive, Pause, Trash2} from 'lucide-react';
import type {QuranAsset} from '../../quran/types';
import {
  TAFSIRS, TRANSLATIONS,
  WORD_MEANINGS_ATTRIBUTION, WORD_MEANINGS_PROVIDER
} from '../../quran/content-api';
import {type OfflineKind, type PackMeta, listPacks, deletePack, getPack, storageEstimate} from '../../quran/offline-store';
import {downloadPack, TOTAL_CHAPTERS} from '../../quran/offline-download';
import {InternetBadge, useOnline} from '../../online';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useEntitlement} from '../../subscription/useEntitlement';
import {canDownloadOfflineAudio} from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import {useLocale} from '../../i18n/locale';
import {translateUiPhrase} from '../../i18n/phrase-map';
import {surahDisplayName} from './i18n-helpers';

type Props = {
  kind: OfflineKind;
  asset: QuranAsset;
  notify: (text: string) => void;
};

const SOURCE_LABEL_AR: Record<OfflineKind, {title: string; intro: string}> = {
  tafsir: {
    title: 'مكتبة التفسير',
    intro: 'نزّل للقراءة دون إنترنت.',
  },
  translation: {
    title: 'مكتبة الترجمات',
    intro: 'نزّل الترجمة للقراءة دون إنترنت.',
  },
};

const SOURCE_LABEL_EN: Record<OfflineKind, {title: string; intro: string}> = {
  tafsir: {
    title: 'Tafsir Library',
    intro: 'Download tafsir for offline reading.',
  },
  translation: {
    title: 'Translations Library',
    intro: 'Download translations for offline reading.',
  },
};

function formatBytes(bytes: number, isEn: boolean): string {
  if (!bytes) return isEn ? '0 B' : '0 بايت';
  if (bytes < 1024) return isEn ? `${toLatinDigits(bytes)} B` : `${toLatinDigits(bytes)} بايت`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return isEn ? `${toLatinDigits(mb.toFixed(1))} MB` : `${toLatinDigits(mb.toFixed(1))} م.ب`;
  const kb = bytes / 1024;
  return isEn ? `${toLatinDigits(Math.max(1, Math.round(kb)))} KB` : `${toLatinDigits(Math.max(1, Math.round(kb)))} ك.ب`;
}

export default function OfflineLibrary({kind, asset, notify}: Props) {
  const isEn = useLocale() === 'en';
  const entitlement = useEntitlement();
  const canDownload = canDownloadOfflineAudio(entitlement.premium, entitlement.enforced);
  const [showPlans, setShowPlans] = useState(false);
  const online = useOnline();
  const [packs, setPacks] = useState<Record<number, PackMeta>>({});
  const [scope, setScope] = useState<'all' | number>('all');
  const [runningId, setRunningId] = useState<number | null>(null);
  const [targetCount, setTargetCount] = useState<number>(TOTAL_CHAPTERS);
  const [usage, setUsage] = useState<number | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const sources = kind === 'tafsir' ? TAFSIRS : TRANSLATIONS;
  const label = (isEn ? SOURCE_LABEL_EN : SOURCE_LABEL_AR)[kind];

  const refresh = async () => {
    const all = await listPacks();
    const next: Record<number, PackMeta> = {};
    for (const pack of all) if (pack.kind === kind) next[pack.id] = pack;
    setPacks(next);
    setUsage(await storageEstimate());
  };

  useEffect(() => { void refresh(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [kind]);
  useEffect(() => () => { abortRef.current?.abort(); }, []);

  const scopeLabel = useMemo(() => {
    if (scope === 'all') return isEn ? 'Full Mushaf (114 Surahs)' : 'المصحف كاملًا (114 سورة)';
    const surah = asset.surahs.find(item => item.n === scope);
    if (!surah) return isEn ? 'Single Surah' : 'سورة واحدة';
    return isEn ? `Surah ${surahDisplayName(asset, surah.n, true)} only` : `سورة ${surah.name} فقط`;
  }, [asset, scope, isEn]);

  const start = async (source: {id: number; name: string}) => {
    if (!canDownload) { setShowPlans(true); return; }
    if (!online) { notify(isEn ? 'Downloading requires an internet connection. Offline reading works once downloaded.' : 'التنزيل يحتاج اتصالًا بالإنترنت. القراءة تعمل دون اتصال بعد التنزيل.'); return; }
    if (runningId !== null) { notify(isEn ? 'A download is already in progress. Stop it first.' : 'هناك تنزيل جارٍ بالفعل. أوقفه أولًا.'); return; }
    const controller = new AbortController();
    abortRef.current = controller;
    setRunningId(source.id);
    const chapters = scope === 'all' ? Array.from({length: TOTAL_CHAPTERS}, (_, index) => index + 1) : [Number(scope)];
    setTargetCount(chapters.length);
    if (scope !== 'all') {
      const current = await getPack(kind, source.id);
      if (current?.chapters.includes(Number(scope))) {
        notify(isEn ? 'This surah is already downloaded for this source.' : 'هذه السورة منزَّلة بالفعل لهذا المصدر.');
        setRunningId(null);
        abortRef.current = null;
        return;
      }
    }
    try {
      await downloadPack({
        kind, id: source.id, name: source.name,
        language: kind === 'tafsir' ? 'ar' : 'en',
        chapters, signal: controller.signal,
        onProgress: meta => setPacks(prev => ({...prev, [meta.id]: meta})),
      });
      notify(isEn ? `Downloaded ${source.name} (${scopeLabel}).` : `اكتمل تنزيل ${source.name} (${scopeLabel}).`);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') notify(isEn ? 'Download paused. You can resume later from where it stopped.' : 'أُوقف التنزيل. يمكنك الاستئناف لاحقًا من حيث توقف.');
      else notify(isEn ? 'Could not complete the download. Check your connection and try again.' : 'تعذر إكمال التنزيل. تحقق من الاتصال وأعد المحاولة.');
    } finally {
      setRunningId(null);
      abortRef.current = null;
      void refresh();
    }
  };

  const stop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunningId(null);
  };

  const remove = async (id: number) => {
    await deletePack(kind, id);
    await refresh();
    setConfirmRemoveId(null);
    notify(isEn ? 'Downloaded content removed.' : 'حُذف المحتوى المنزَّل.');
  };

  return <section className="panel offline-library">
    <header className="ol-head">
      <div>
        <h3><HardDrive size={18}/> {label.title}</h3>
        <p className="muted">{label.intro}</p>
      </div>
      {usage !== null && <span className="ol-usage">{isEn ? `Device storage used: ${formatBytes(usage, true)}` : `المستخدم على الجهاز: ${formatBytes(usage, false)}`}</span>}
    </header>

    {showPlans && !canDownload && <SubscriptionPrompt reason="offline_audio" onClose={() => setShowPlans(false)}/>}

    <div className="ol-scope">
      <label>{isEn ? 'Download Scope' : 'نطاق التنزيل'}
        <select value={String(scope)} onChange={event => setScope(event.target.value === 'all' ? 'all' : Number(event.target.value))} disabled={runningId !== null}>
          <option value="all">{isEn ? 'Full Mushaf (114 Surahs)' : 'المصحف كاملًا (114 سورة)'}</option>
          {asset.surahs.map(surah => <option key={surah.n} value={surah.n}>{isEn ? `Surah ${surahDisplayName(asset, surah.n, true)}` : `سورة ${surah.name}`}</option>)}
        </select>
      </label>
      <span className="muted small">{scopeLabel}</span>
      {!online && <InternetBadge/>}
    </div>

    <ul className="ol-list">
      {sources.map(source => {
        const pack = packs[source.id];
        const running = runningId === source.id;
        const done = pack && pack.chapters.length >= TOTAL_CHAPTERS;
        const partial = pack && pack.chapters.length > 0 && !done;
        const percent = pack ? Math.min(100, Math.round(pack.chapters.length / TOTAL_CHAPTERS * 100)) : 0;
        const langLabel = source.language === 'ar'
          ? (isEn ? 'Arabic' : 'عربي')
          : source.language === 'en'
            ? (isEn ? 'English' : 'إنجليزي')
            : source.language;
        const displayName = isEn ? (translateUiPhrase(source.name) ?? source.name) : source.name;
        return <li key={source.id} className="ol-row">
          <div className="ol-info">
            <strong>{displayName}</strong>
            <small className="muted">
              {langLabel}
              {pack && pack.entries > 0
                ? (isEn ? ` · ${toLatinDigits(pack.chapters.length)} surahs · ${formatBytes(pack.bytes, true)}` : ` · ${toLatinDigits(pack.chapters.length)} سورة · ${formatBytes(pack.bytes, false)}`)
                : (isEn ? ' · Not downloaded' : ' · غير منزَّل')}
            </small>
            {running && <div className="ol-progress" role="progressbar" aria-valuenow={targetCount === 1 ? 50 : percent} aria-valuemin={0} aria-valuemax={100}>
              <span style={{width: `${targetCount === 1 ? 60 : Math.max(3, percent)}%`}}/>
            </div>}
            {running && <small className="muted">{targetCount === 1 ? (isEn ? 'Downloading surah…' : 'جارٍ تنزيل السورة…') : (isEn ? `${toLatinDigits(percent)}% — Downloading…` : `${toLatinDigits(percent)}% — جارٍ التنزيل…`)}</small>}
          </div>
          <div className="ol-actions">
            {done ? <span className="ol-done"><CheckCircle2 size={15}/> {isEn ? 'Available offline' : 'متاح دون اتصال'}</span>
              : partial ? <span className="ol-done"><CheckCircle2 size={15}/> {isEn ? 'Partially downloaded' : 'جزء منزَّل'}</span> : null}
            {running
              ? <button type="button" className="soft-btn" onClick={stop}><Pause size={15}/> {isEn ? 'Stop' : 'إيقاف'}</button>
              : <button type="button" className="soft-btn" onClick={() => void start(source)} disabled={runningId !== null}>
                <Download size={15}/> {pack && pack.chapters.length > 0 && !done ? (isEn ? 'Resume' : 'استئناف') : (isEn ? 'Download' : 'تنزيل')}
              </button>}
            {pack && pack.entries > 0 && !running && (
              confirmRemoveId === source.id ? (
                <>
                  <button type="button" className="soft-btn" onClick={() => void remove(source.id)}>{isEn ? 'Confirm Delete' : 'تأكيد الحذف'}</button>
                  <button type="button" className="soft-btn" onClick={() => setConfirmRemoveId(null)}>{isEn ? 'Cancel' : 'إلغاء'}</button>
                </>
              ) : (
                <button type="button" className="icon-btn" aria-label={isEn ? `Delete ${displayName}` : `حذف ${source.name}`} onClick={() => setConfirmRemoveId(source.id)}><Trash2 size={15}/></button>
              )
            )}
          </div>
        </li>;
      })}
    </ul>

    <div className="ol-foot muted small">
      <p>
        {isEn
          ? 'Source: Tafsirs (including Al-Tafsir Al-Muyassar) and translations via Quran.com API v4 (Quran Foundation Content API). Texts are downloaded as-is and stored locally on this device for personal use only. Please verify each edition’s license before redistributing.'
          : 'المصدر: التفاسير (ومنها التفسير الميسر) والترجمات عبر Quran.com API v4 (Quran Foundation Content API)، إصدار النص غير محدد من المزود — النصوص تُنزَّل كما هي وتُحفظ على هذا الجهاز فقط للاستخدام الشخصي. راجع ترخيص كل طبعة قبل أي إعادة نشر.'}
      </p>
      {kind === 'tafsir' && (
        <p>
          {isEn ? (
            <>Source: Word Meanings — Tafsir Center for Quranic Studies (tafsir.net), bundled on device under CC BY 4.0 with formatting adaptations. Arabic lexical notes and explanations rather than literal machine word-by-word translations. <a href="https://tafsir.net" target="_blank" rel="noopener noreferrer">tafsir.net</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0 License</a></>
          ) : (
            <>المصدر: {WORD_MEANINGS_ATTRIBUTION}، {WORD_MEANINGS_PROVIDER}. شروح عربية للكلمات قد تتضمن ملاحظات نحوية، وليست ترجمة آلية كلمة بكلمة. <a href="https://tafsir.net" target="_blank" rel="noopener noreferrer">tafsir.net</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">رخصة CC BY 4.0</a></>
          )}
        </p>
      )}
    </div>
  </section>;
}
