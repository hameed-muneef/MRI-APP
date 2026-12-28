import { useEffect, useRef, useState, type ReactNode } from 'react';
import {createPortal} from 'react-dom';
import { X } from 'lucide-react';
import { fetchTafsir, fetchTranslation, fetchWordMeanings, getAsbabNuzul, ASBAB_ATTRIBUTION, ASBAB_PROVIDER, WORD_MEANINGS_ATTRIBUTION, WORD_MEANINGS_PROVIDER, TAFSIRS, TRANSLATIONS, type WordMeaning } from '../../quran/content-api';
import { getVerseNote, saveVerseNote, deleteVerseNote } from '../../quran/verse-notes';
import { loadTafsirFontStep, saveTafsirFontStep, TAFSIR_FONT_PERCENTS } from '../../quran/tafsir-prefs';

/** التفسير الميسر هو الخلاصة المختصرة المعتمدة في اللوحة. */
const MUYASSAR_TAFSIR_ID = TAFSIRS[0].id;
import { toArabicNumber, verseBody, verseMarker } from '../../quran/content';
import { useScrollLock } from '../../navigation/useScrollLock';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useLocale} from '../../i18n/locale';
import {surahNameEn} from '../../i18n/surah-names-en';

/** صيغة نسبة المصدر (تُعرض في مواضع المصادر العامة). */
export function attributionLabel(sourceName: string, provider?: string, isEn = false): string {
  if (isEn) {
    if (provider) return `Source: ${sourceName}, ${provider}`;
    return `Source: ${sourceName}, via Quran.com API v4`;
  }
  if (provider) return `المصدر: ${sourceName}، ${provider}`;
  return `المصدر: ${sourceName}، عبر Quran.com API v4، إصدار النص غير محدد من المزود`;
}

/** سطر المصدر مطويّ افتراضيًا: المستخدم طلب عدم إظهاره، والترخيص يحتاج بقاءه متاحًا. */
export function AttributionDetails({label, children}: {label: string; children: ReactNode}) {
  return <details className="qm-attribution-details"><summary>{label}</summary>{children}</details>;
}

type Props = {
  surah: number;
  surahName?: string;
  ayahStart: number;
  ayahEnd: number;
  verseText: (surah: number, ayah: number) => string | null;
  onClose: () => void;
  initialTopic?: 'tafsir'|'translation';
  initialTafsirId?: number;
  initialTranslationId?: number;
};

/**
 * لوحة فهم الآية داخل الجلسة: تفسير وترجمة ومعاني الكلمات،
 * وملاحظات خاصة محلية قابلة للحذف. لا تلمس حالة الجلسة؛ الإغلاق يعيد للنطاق كما كان.
 */
export default function UnderstandingSheet({ surah, surahName, ayahStart, ayahEnd, verseText, onClose, initialTopic, initialTafsirId, initialTranslationId }: Props) {
  const isEn = useLocale() === 'en';
  useScrollLock(true);
  const [topic,setTopic]=useState<'tafsir'|'translation'|'words'>(initialTopic ?? 'tafsir');
  const [ayah, setAyah] = useState(ayahStart);
  const [tafsirId, setTafsirId] = useState(initialTafsirId ?? MUYASSAR_TAFSIR_ID);
  const [translationId, setTranslationId] = useState(initialTranslationId ?? TRANSLATIONS[0].id);
  const [tafsir, setTafsir] = useState<string | null>(null);
  const [translation, setTranslation] = useState<string | null>(null);
  const [words, setWords] = useState<WordMeaning[] | null>(null);
  const [contentError, setContentError] = useState(false);
  const [wordsError, setWordsError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fontStep, setFontStep] = useState(loadTafsirFontStep);
  const [summary, setSummary] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [note, setNote] = useState('');
  const [noteSavedAt, setNoteSavedAt] = useState<string | null>(null);
  const seq = useRef(0);
  const dialog = useRef<HTMLDivElement>(null);
  const [saveError,setSaveError] = useState('');
  const [retry,setRetry] = useState(0);
  const [pendingDiscard, setPendingDiscard] = useState<null | {type: 'close'} | {type: 'ayah'; ayah: number}>(null);
  const noteDirty = () => note !== (getVerseNote(surah,ayah)?.text ?? '');
  const close = () => {
    if (!noteDirty()) { onClose(); return; }
    setPendingDiscard({type: 'close'});
  };
  const selectAyah = (nextAyah: number) => {
    if (nextAyah === ayah) return;
    if (!noteDirty()) { setAyah(nextAyah); return; }
    setPendingDiscard({type: 'ayah', ayah: nextAyah});
  };
  const confirmDiscard = () => {
    const pending = pendingDiscard;
    setPendingDiscard(null);
    if (!pending) return;
    if (pending.type === 'close') onClose();
    else setAyah(pending.ayah);
  };
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    dialog.current?.focus();
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();dialog.current?.querySelector<HTMLButtonElement>('[data-close-understanding]')?.click();}
      if(e.key==='Tab'){
        const items=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button,select,textarea,[tabindex="0"]')??[]).filter(el=>!el.hasAttribute('disabled'));
        const first=items[0],last=items[items.length-1];
        if(e.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){e.preventDefault();last?.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
      }
    };
    document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('keydown',key);previous?.focus();};
  },[]);
  useEffect(()=>{
    const existing=getVerseNote(surah,ayah);
    setNote(existing?.text??'');setNoteSavedAt(existing?.updatedAt??null);setSaveError('');
  },[surah,ayah]);

  useEffect(() => {
    const my = ++seq.current;
    setLoading(true);
    setTafsir(null);
    setTranslation(null);
    setContentError(false);
    const key = `${surah}:${ayah}`;
    const controller=new AbortController();
    if(topic==='words'){setWords(null);setWordsError(false);void fetchWordMeanings(key).then(value=>{if(my!==seq.current)return;setWords(value);setLoading(false);}).catch(()=>{if(!controller.signal.aborted&&my===seq.current){setWordsError(true);setLoading(false);}});return()=>controller.abort();}
    void (topic==='tafsir'?fetchTafsir(key,tafsirId,controller.signal):fetchTranslation(key,translationId,controller.signal)).then(value=>{
      if(my!==seq.current)return;
      if(topic==='tafsir')setTafsir(value);else setTranslation(value);
      setLoading(false);
    }).catch(()=>{if(!controller.signal.aborted&&my===seq.current){setContentError(true);setLoading(false);}});
    return()=>{controller.abort();seq.current++;};
  }, [surah, ayah, tafsirId, translationId,retry,topic]);

  // خلاصة الميسر تظهر أعلى التفاسير المطوّلة، وتُجلب منفصلة حتى لا تتعطل قراءة المصدر المختار.
  useEffect(() => {
    if (topic !== 'tafsir' || tafsirId === MUYASSAR_TAFSIR_ID) {
      setSummary(null); setSummaryError(false); setSummaryLoading(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setSummary(null); setSummaryError(false); setSummaryLoading(true);
    void fetchTafsir(`${surah}:${ayah}`, MUYASSAR_TAFSIR_ID, controller.signal).then(value => {
      if (cancelled) return;
      setSummary(value); setSummaryLoading(false);
    }).catch(() => {
      if (cancelled || controller.signal.aborted) return;
      setSummaryError(true); setSummaryLoading(false);
    });
    return () => { cancelled = true; controller.abort(); };
  }, [surah, ayah, tafsirId, retry, topic]);

  const changeFontStep = (delta: number) => {
    const next = Math.min(TAFSIR_FONT_PERCENTS.length - 1, Math.max(0, fontStep + delta));
    if (next === fontStep) return;
    setFontStep(next);
    saveTafsirFontStep(next);
  };

  const text = verseText(surah, ayah);
  const asbab = getAsbabNuzul(`${surah}:${ayah}`);
  const tafsirFontSize = `${TAFSIR_FONT_PERCENTS[fontStep]}%`;
  const ayahCount = ayahEnd - ayahStart + 1;
  const ayahPosition = ayah - ayahStart + 1;
  const displaySurahEn = surahName && !/[\u0600-\u06FF]/.test(surahName)
    ? surahName
    : (surahNameEn(surah) ?? String(surah));

  return createPortal(
    <div className="qm-sheet-backdrop"><div ref={dialog} tabIndex={-1} className="qm-sheet" dir={isEn ? 'ltr' : 'rtl'} role="dialog" aria-modal="true" aria-label={isEn ? 'Ayah Understanding' : 'لوحة فهم الآية'}>
      <div className="qm-sheet-head">
        <h3>{isEn ? `Understanding Ayah ${ayah} — Surah ${displaySurahEn}` : `فهم الآية ${toArabicNumber(ayah)} من سورة ${surahName ?? toLatinDigits(surah)}`}</h3>
        <button type="button" className="icon-btn" data-close-understanding="1" aria-label={isEn ? 'Close understanding sheet' : 'إغلاق لوحة الفهم'} onClick={close}><X size={16} /></button>
      </div>
      {pendingDiscard && (
        <div role="alert" className="qm-chips">
          <span className="qm-muted">{isEn ? 'Discard unsaved note?' : 'تجاهل الملاحظة غير المحفوظة؟'}</span>
          <button type="button" className="qm-primary" onClick={confirmDiscard}>{isEn ? 'Discard' : 'تجاهل'}</button>
          <button type="button" onClick={() => setPendingDiscard(null)}>{isEn ? 'Keep editing' : 'متابعة الكتابة'}</button>
        </div>
      )}
      {ayahEnd > ayahStart && (
        <>
          <div className="qm-ayah-nav" role="group" aria-label={isEn ? 'Move between Ayahs in the passage' : 'التنقل بين آيات المقطع'}>
            <button type="button" onClick={() => selectAyah(ayah - 1)} disabled={ayah <= ayahStart} aria-label={isEn ? 'Previous Ayah' : 'الآية السابقة'}>{isEn ? 'Previous' : 'السابقة'}</button>
            <span className="qm-ayah-progress" aria-live="polite">{isEn ? `Ayah ${ayahPosition} of ${ayahCount}` : `الآية ${toArabicNumber(ayahPosition)} من ${toArabicNumber(ayahCount)}`}</span>
            <button type="button" onClick={() => selectAyah(ayah + 1)} disabled={ayah >= ayahEnd} aria-label={isEn ? 'Next Ayah' : 'الآية التالية'}>{isEn ? 'Next' : 'التالية'}</button>
          </div>
          <div className="qm-chips" role="group" aria-label={isEn ? 'Select Ayah from session range' : 'اختيار آية من نطاق الجلسة'}>
            {Array.from({ length: ayahCount }, (_, i) => ayahStart + i).map((a) => (
              <button type="button" key={a} aria-pressed={a === ayah} onClick={() => selectAyah(a)}>{isEn ? a : toArabicNumber(a)}</button>
            ))}
          </div>
        </>
      )}
      {text && <p className="qm-sheet-verse" dir="rtl" lang="ar">{verseBody(text)}<span className="quran-verse-marker" aria-label={isEn ? `Ayah ${ayah}` : `رقم الآية ${ayah}`}>{verseMarker(text) || `۝${toArabicNumber(ayah)}`}</span></p>}
      <nav className="qm-chips" aria-label={isEn ? 'Study type' : 'نوع الفهم'}>
        <button aria-pressed={topic==='tafsir'} onClick={()=>setTopic('tafsir')}>{isEn ? 'Tafsir' : 'تفسير'}</button>
        <button aria-pressed={topic==='translation'} onClick={()=>setTopic('translation')}>{isEn ? 'Translation' : 'ترجمة'}</button>
        <button aria-pressed={topic==='words'} onClick={()=>setTopic('words')}>{isEn ? 'Word Meanings' : 'معاني الكلمات'}</button>
      </nav>
      {topic==='tafsir'&&<>
      <div className="qm-study-tools">
        <label className="qm-field">{isEn ? 'Tafsir' : 'التفسير'}
          <select aria-label={isEn ? 'Tafsir' : 'التفسير'} value={tafsirId} onChange={e=>setTafsirId(Number(e.target.value))}>{TAFSIRS.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>
        </label>
        <div className="qm-font-ctl" role="group" aria-label={isEn ? 'Tafsir text size' : 'حجم خط التفسير'}>
          <span className="qm-font-ctl-label">{isEn ? 'Text size' : 'حجم الخط'}</span>
          <div className="qm-font-ctl-row">
            <button type="button" onClick={() => changeFontStep(-1)} disabled={fontStep <= 0} aria-label={isEn ? 'Decrease Tafsir text size' : 'تصغير خط التفسير'}>أ−</button>
            <span className="qm-font-ctl-val" aria-live="polite">{toLatinDigits(TAFSIR_FONT_PERCENTS[fontStep])}%</span>
            <button type="button" onClick={() => changeFontStep(1)} disabled={fontStep >= TAFSIR_FONT_PERCENTS.length - 1} aria-label={isEn ? 'Increase Tafsir text size' : 'تكبير خط التفسير'}>أ+</button>
          </div>
        </div>
      </div>
      {tafsirId !== MUYASSAR_TAFSIR_ID && (summaryLoading || summary || summaryError) && (
        <section className="qm-tafsir-summary" aria-label={isEn ? 'Brief summary from Al-Muyassar' : 'خلاصة مختصرة من التفسير الميسر'}>
          <h4>{isEn ? 'Brief Summary — Al-Muyassar' : 'خلاصة مختصرة — التفسير الميسر'}</h4>
          {summaryLoading ? <p role="status">{isEn ? 'Loading summary…' : 'جارٍ تحميل الخلاصة…'}</p>
            : summaryError ? <p className="qm-muted">{isEn ? 'Unable to load the summary.' : 'تعذر تحميل الخلاصة.'} <button type="button" onClick={() => setRetry(v => v + 1)}>{isEn ? 'Retry' : 'إعادة المحاولة'}</button></p>
            : <p className="qm-sheet-body" dir="auto" style={{fontSize: tafsirFontSize}}>{summary}</p>}
        </section>
      )}
      {loading?<p role="status">{isEn ? 'Loading…' : 'جارٍ التحميل…'}</p>:contentError?<p className="qm-sheet-body">{isEn ? 'Unable to load Tafsir. Check your connection.' : 'تعذر جلب التفسير. تحقق من الاتصال.'}</p>:<p className="qm-sheet-body" dir="auto" style={{fontSize: tafsirFontSize}}>{tafsir??(isEn ? 'No Tafsir available for this Ayah in this source.' : 'لا يوجد تفسير لهذه الآية في هذا المصدر.')}</p>}
      {!loading&&!contentError&&<AttributionDetails label={isEn ? 'Source' : 'المصدر'}><p className="qm-muted qm-attribution">{attributionLabel(TAFSIRS.find(t=>t.id===tafsirId)?.name??(isEn ? 'Tafsir' : 'التفسير'), undefined, isEn)}</p></AttributionDetails>}
      {asbab && (
        <section className="qm-asbab" aria-label={isEn ? 'Reasons of Revelation' : 'أسباب النزول'}>
          <h4>{isEn ? 'Reasons of Revelation' : 'أسباب النزول'}</h4>
          <p className="qm-sheet-body" dir="rtl" lang="ar" style={{fontSize: tafsirFontSize}}>{asbab}</p>
          <AttributionDetails label={isEn ? 'Source' : 'المصدر'}>
            <p className="qm-muted qm-attribution">{isEn ? 'Reasons of Revelation — Tafsir Center for Quranic Studies (tafsir.net), embedded on device, CC BY 4.0 License, formatting adapted.' : `${ASBAB_ATTRIBUTION}، ${ASBAB_PROVIDER}`}</p>
            <p className="qm-muted qm-attribution"><a href="https://tafsir.net" target="_blank" rel="noopener noreferrer">tafsir.net</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">{isEn ? 'CC BY 4.0 License' : 'رخصة CC BY 4.0'}</a></p>
          </AttributionDetails>
        </section>
      )}
      </>}
      {topic==='translation'&&<><label className="qm-field">{isEn ? 'Translation' : 'الترجمة'}
        <select aria-label={isEn ? 'Translation' : 'الترجمة'} value={translationId} onChange={e=>setTranslationId(Number(e.target.value))}>{TRANSLATIONS.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>
      </label>
      {loading?<p role="status">{isEn ? 'Loading…' : 'جارٍ التحميل…'}</p>:contentError?<p className="qm-sheet-body">{isEn ? 'Unable to load Translation. Check your connection.' : 'تعذر جلب الترجمة. تحقق من الاتصال.'}</p>:<p className="qm-sheet-body">{translation??(isEn ? 'No translation available for this Ayah in this source.' : 'لا توجد ترجمة لهذه الآية في هذا المصدر.')}</p>}
      {!loading&&!contentError&&<AttributionDetails label={isEn ? 'Source' : 'المصدر'}><p className="qm-muted qm-attribution">{attributionLabel(TRANSLATIONS.find(t=>t.id===translationId)?.name??(isEn ? 'Translation' : 'الترجمة'), undefined, isEn)}</p></AttributionDetails>}</>}
      {topic==='words'&&<>
      {loading?<p role="status">{isEn ? 'Loading…' : 'جارٍ التحميل…'}</p>:wordsError?<p className="qm-sheet-body">{isEn ? 'Unable to load word meanings. Check your connection and retry.' : 'تعذر تحميل معاني الكلمات. تحقق من الاتصال وأعد المحاولة.'}</p>:(words&&words.length?<dl className="qm-words">{words.map((w,i)=><div key={i}><dt>{w.word}</dt><dd>{w.meaning}</dd></div>)}</dl>:<p className="qm-sheet-body">{isEn ? 'No word explanations available for this Ayah.' : 'لا توجد شروح كلمات لهذه الآية في هذا المصدر.'}</p>)}
      {!loading&&!wordsError&&<AttributionDetails label={isEn ? 'Source' : 'المصدر'}><p className="qm-muted qm-attribution">{attributionLabel(WORD_MEANINGS_ATTRIBUTION,WORD_MEANINGS_PROVIDER, isEn)} <a href="https://tafsir.net" target="_blank" rel="noopener noreferrer">tafsir.net</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">{isEn ? 'CC BY 4.0 License' : 'رخصة CC BY 4.0'}</a></p></AttributionDetails>}</>}
      {!loading&&(((topic==='tafsir'||topic==='translation')&&contentError)||(topic==='words'&&wordsError))&&<button onClick={()=>setRetry(v=>v+1)}>{isEn ? 'Reload Source' : 'إعادة تحميل المصدر'}</button>}
      <details><summary>{isEn ? 'My Private Notes' : 'ملاحظاتي الخاصة'}</summary>
      <h4>{isEn ? 'My Private Notes' : 'ملاحظاتي الخاصة'}</h4>
      <p className="qm-muted">{isEn ? 'Stored privately on this device only, separate from Hifz records, and deletable anytime.' : 'محلية على هذا الجهاز فقط، منفصلة عن سجلات الحفظ، ويمكن حذفها في أي وقت.'}</p>
      <textarea
        aria-label={isEn ? 'Private note on this Ayah' : 'ملاحظة خاصة عن الآية'}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={3}
        maxLength={4000}
      />
      <div className="qm-chips">
        <button className="qm-primary" onClick={() => {
          if (saveVerseNote(surah, ayah, note)){setNoteSavedAt(note.trim() ? new Date().toISOString() : null);setSaveError('');}else setSaveError(isEn ? 'Could not save note. Your text is intact; free up storage and retry.' : 'تعذر حفظ الملاحظة. لم تُفقد كتابتك؛ أفرغ مساحة وأعد المحاولة.');
        }}>{isEn ? 'Save Note Locally' : 'حفظ الملاحظة محليًا'}</button>
        {noteSavedAt && <button onClick={() => { if (deleteVerseNote(surah, ayah)) { setNote(''); setNoteSavedAt(null);setSaveError(''); }else setSaveError(isEn ? 'Could not delete note. Try again.' : 'تعذر حذف الملاحظة. أعد المحاولة.'); }}>{isEn ? 'Delete Note' : 'حذف الملاحظة'}</button>}
      </div>
      {saveError&&<p role="alert">{saveError}</p>}
      {noteSavedAt && <p className="qm-muted">{isEn ? 'Saved on device.' : 'محفوظة على الجهاز.'}</p>}</details>
    </div></div>,document.body
  );
}
