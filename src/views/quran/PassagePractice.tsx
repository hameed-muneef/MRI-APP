import {useEffect,useMemo,useRef,useState} from 'react';
import {CheckCircle2, Crown, Eye, EyeOff, Mic, RotateCcw, Square, Volume2} from 'lucide-react';
import type {MemorizationPassage, QuranAsset} from '../../quran/types';
import {createBrowserRecorder, type SessionRecorder} from '../../quran-mastery/recorder';
import {normalizeSearch, toArabicNumber, verseBody, verseMarker} from '../../quran/content';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useEntitlement} from '../../subscription/useEntitlement';
import {canUseVoiceRecitation} from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import {useLocale} from '../../i18n/locale';
import {localizedRefLabel} from './i18n-helpers';

type Props = {
  asset: QuranAsset;
  passage: MemorizationPassage;
  notify: (text: string) => void;
  onMemorized?: () => void;
  onRate?: (quality: number) => void;
};

type Exercise = 'read' | 'hide' | 'first' | 'blank' | 'order' | 'recall';

const EXERCISES: {value: Exercise; ar: string; en: string}[] = [
  {value: 'read', ar: 'قراءة', en: 'Read'},
  {value: 'hide', ar: 'إخفاء الآيات', en: 'Hide Ayahs'},
  {value: 'order', ar: 'ترتيب الآيات', en: 'Order Ayahs'},
  {value: 'recall', ar: 'استرجاع كامل', en: 'Full Recall'}
];

export default function PassagePractice({asset, passage, notify, onMemorized, onRate}: Props) {
  const isEn = useLocale() === 'en';
  const isEnRef = useRef(isEn);
  isEnRef.current = isEn;
  const verses = useMemo(() => {
    if (passage.surah == null || passage.ayahStart == null || passage.ayahEnd == null) return [];
    return asset.verses.filter(verse => verse.s === passage.surah && verse.a >= passage.ayahStart! && verse.a <= passage.ayahEnd!);
  }, [asset, passage.surah, passage.ayahStart, passage.ayahEnd]);
  const [exercise, setExercise] = useState<Exercise>('read');
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [blankChecked, setBlankChecked] = useState(false);
  const [order, setOrder] = useState<number[]>([]);
  const [shuffled, setShuffled] = useState<number[]>([]);
  const entitlement = useEntitlement();
  const canRecord = canUseVoiceRecitation(entitlement.premium, entitlement.enforced);
  const [showPlans, setShowPlans] = useState(false);
  const [snap, setSnap] = useState<{status: string; url: string}>({status: 'idle', url: ''});
  const recorder = useRef<SessionRecorder | null>(null);
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const recording = snap.status === 'recording';
  const audioUrl = snap.url;

  const reset = (next: Exercise) => {
    setExercise(next);
    setRevealed(new Set());
    setAnswers({});
    setBlankChecked(false);
    setOrder([]);
    if (next === 'order') {
      const numbers = verses.map(verse => verse.a);
      for (let index = numbers.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(Math.random() * (index + 1));
        [numbers[index], numbers[swap]] = [numbers[swap], numbers[index]];
      }
      setShuffled(numbers);
    }
  };

  useEffect(() => {
    setExercise('read');
    setRevealed(new Set());
    setAnswers({});
    setBlankChecked(false);
    setOrder([]);
    setShuffled([]);
    recorder.current?.discard('passage');
  }, [passage.id]);

  useEffect(() => {
    const instance = createBrowserRecorder(event => {
      const current = recorder.current;
      if (current) setSnap(current.snapshot());
      if (event.kind === 'denied') notifyRef.current(isEnRef.current ? 'Microphone permission was not granted. You can continue practicing without recording or enable it in device settings.' : 'لم يُمنح إذن الميكروفون. يمكنك متابعة التدريب دون تسجيل أو إعادة المحاولة من إعدادات الجهاز.');
      else if (event.kind === 'unsupported') notifyRef.current(isEnRef.current ? 'Could not start the microphone or recorder. Continue without recording or try again.' : 'تعذر تشغيل الميكروفون أو جهاز التسجيل. تابع دون تسجيل أو أعد المحاولة.');
      else if (event.kind === 'discarded' && event.reason === 'background') notifyRef.current(isEnRef.current ? 'Temporary recording was cleared when the app moved to the background.' : 'حُذف التسجيل المؤقت لأن التطبيق انتقل إلى الخلفية.');
    });
    recorder.current = instance;
    return () => { instance?.dispose(); recorder.current = null; };
  }, []);

  const startRecording = async () => {
    if (!canRecord) {
      setShowPlans(true);
      return;
    }
    const instance = recorder.current;
    if (!instance) {
      notify(isEn ? 'Audio recording is not supported in this browser.' : 'تسجيل الصوت غير مدعوم في هذا المتصفح.');
      return;
    }
    if (instance.status === 'requesting' || instance.status === 'recording') return;
    setSnap(instance.snapshot());
    const result = await instance.start();
    setSnap(instance.snapshot());
    if (result === 'recording') notify(isEn ? 'Local recording started with your permission. Nothing is uploaded.' : 'بدأ التسجيل المحلي بإذنك. لا يُرفع إلى الخادم.');
  };

  const stopRecording = () => { recorder.current?.stop(); };

  const words = (text: string) => verseBody(text).split(/\s+/).filter(Boolean);
  const hiddenWordIndex = (text: string) => Math.max(0, words(text).length - 1);
  const blankCorrect = (verse: {a: number; t: string}) => {
    const list = words(verse.t);
    const index = hiddenWordIndex(verse.t);
    return normalizeSearch(answers[verse.a] ?? '') === normalizeSearch(list[index] ?? '');
  };

  const passageLabel = passage.surah != null && passage.ayahStart != null
    ? localizedRefLabel(asset, passage.surah, passage.ayahStart, passage.ayahEnd, isEn)
    : (isEn ? 'Passage' : 'مقطع');

  const stateLabel = passage.state === 'mastered'
    ? (isEn ? 'Mastered' : 'راسخ')
    : passage.state === 'good'
      ? (isEn ? 'Good' : 'جيد')
      : passage.state === 'needs_revision'
        ? (isEn ? 'Needs Revision' : 'يحتاج مراجعة')
        : passage.state === 'learning'
          ? (isEn ? 'Learning' : 'يتعلم')
          : (isEn ? 'Not Started' : 'لم يبدأ');

  return <div className="quran-practice">
    <header className="quran-practice-head">
      <div><span className="eyebrow">{isEn ? 'Practice' : 'تدريب'}</span><h3>{passageLabel}</h3><p className="muted small">{isEn ? `${toLatinDigits(verses.length)} ${verses.length === 1 ? 'ayah' : 'ayahs'} · Status: ${stateLabel}` : `${toLatinDigits(verses.length)} آية · الحالة: ${stateLabel}`}</p></div>
      <div className="quran-exercise-tabs">{EXERCISES.map(item => <button key={item.value} className={exercise === item.value ? 'primary' : 'soft-btn'} onClick={() => reset(item.value)}>{isEn ? item.en : item.ar}</button>)}</div>
    </header>

    
    <div className="quran-practice-verses">
      {verses.map(verse => {
        const hidden = exercise === 'recall' ? !revealed.has(verse.a)
          : exercise === 'hide' ? !revealed.has(verse.a)
          : exercise === 'first' ? !revealed.has(verse.a)
          : false;
        const list = words(verse.t);
        const firstWord = list[0] ?? '';
        const blankIndex = hiddenWordIndex(verse.t);
        return <article key={verse.a} className="quran-practice-verse">
          <div className="quran-practice-text" dir="rtl" lang="ar" data-no-translate="true" style={{fontFamily: '"KFGQPC HAFS Uthmanic Script","Amiri Quran",serif'}}>
            {exercise === 'blank' ? <>
              {list.map((word, index) => index === blankIndex
                ? <span key={index} className="quran-blank">
                    <input aria-label={isEn ? `Missing word in ayah ${verse.a}` : `الكلمة الناقصة في الآية ${verse.a}`} value={answers[verse.a] ?? ''} onChange={event => setAnswers(current => ({...current, [verse.a]: event.target.value}))}/>
                    {blankChecked && <span className={blankCorrect(verse) ? 'quran-correct' : 'quran-wrong'}>{blankCorrect(verse) ? '✓' : list[blankIndex]}</span>}
                  </span>
                : <span key={index}>{word} </span>)}
            </> : hidden ? <span className="quran-hidden-passage">{exercise === 'first' ? `${firstWord} …` : '••••••••••••••••••'}</span>
              : verseBody(verse.t)}
            <span className="quran-verse-marker">{verseMarker(verse.t) || `۝${toArabicNumber(verse.a)}`}</span>
          </div>
          <div className="quran-practice-actions">
            <small>{localizedRefLabel(asset, verse.s, verse.a, undefined, isEn)}</small>
            {hidden && <button className="soft-btn" onClick={() => setRevealed(current => new Set(current).add(verse.a))}><Eye size={14}/> {isEn ? 'Show' : 'إظهار'}</button>}
            {!hidden && exercise !== 'read' && exercise !== 'blank' && <button className="soft-btn" onClick={() => setRevealed(current => { const next = new Set(current); next.delete(verse.a); return next; })}><EyeOff size={14}/> {isEn ? 'Hide' : 'إخفاء'}</button>}
          </div>
        </article>;
      })}
    </div>

    {exercise === 'blank' && <div className="quran-practice-footer">
      <button className="primary" onClick={() => setBlankChecked(true)}><CheckCircle2 size={16}/> {isEn ? 'Check Answers' : 'تحقق من الإجابات'}</button>
      <button className="soft-btn" onClick={() => { setAnswers({}); setBlankChecked(false); }}><RotateCcw size={16}/> {isEn ? 'Reset' : 'إعادة'}</button>
    </div>}

    {exercise === 'order' && <div className="quran-order">
      <h4>{isEn ? 'Tap the ayahs in the correct order' : 'رتّب الآيات بالضغط عليها بالترتيب'}</h4>
      <div className="quran-order-chips">{shuffled.map(number => <button key={number} className={order.includes(number) ? 'selected' : ''} disabled={order.includes(number)} onClick={() => setOrder(current => [...current, number])}>{toLatinDigits(number)}</button>)}</div>
      <div className="quran-order-result">
        <p>{isEn ? 'Your order: ' : 'اختيارك: '}{order.length ? (isEn ? order.map(toLatinDigits).join(' → ') : order.map(toArabicNumber).join(' ← ')) : '—'}</p>
        <p>{order.length === verses.length ? (order.every((number, index) => number === verses[index].a) ? (isEn ? '✓ Correct order' : '✓ ترتيب صحيح') : (isEn ? '✗ Try again' : '✗ أعد المحاولة')) : (isEn ? `${toLatinDigits(verses.length - order.length)} remaining` : `بقي ${toLatinDigits(verses.length - order.length)} آية`)}</p>
        <button className="soft-btn" onClick={() => reset('order')}><RotateCcw size={15}/> {isEn ? 'Shuffle Again' : 'خلط جديد'}</button>
      </div>
    </div>}

    <div className="quran-audio-local panel">
      <div>
        <strong><Volume2 size={16}/> {isEn ? 'Voice Recitation' : 'التلاوة الصوتية'}</strong>
        <p className="muted small">{isEn ? 'Your recording stays private on your device.' : 'التسجيل لصوتك فقط ويبقى على جهازك.'}</p>
      </div>
      <div className="quran-record-actions">
        {recording ? <button className="primary" onClick={stopRecording}><Square size={15}/> {isEn ? 'Stop Recording' : 'إيقاف التسجيل'}</button>
          : <button className="soft-btn" disabled={snap.status === 'requesting'} onClick={() => void startRecording()}>
              {canRecord ? <Mic size={15}/> : <Crown size={15}/>}
              {snap.status === 'requesting'
                ? (isEn ? 'Waiting for microphone permission…' : 'بانتظار إذن الميكروفون…')
                : canRecord
                  ? (isEn ? 'Record Locally' : 'تسجيل صوتي محلي')
                  : (isEn ? 'Record Locally (Plus)' : 'تسجيل صوتي محلي (بلس)')}
            </button>}
        {audioUrl && <><audio controls src={audioUrl} aria-label={isEn ? 'Local voice recording for review' : 'تسجيل صوتي محلي للمراجعة'}/><button className="soft-btn" onClick={() => recorder.current?.discard('user')}>{isEn ? 'Delete Recording' : 'حذف التسجيل'}</button></>}
      </div>
    </div>
    {showPlans && !canRecord && <SubscriptionPrompt reason="hifz_audio" onClose={() => setShowPlans(false)}/>}

    {onMemorized && <div className="quran-practice-footer">
      <button className="primary" onClick={onMemorized}><CheckCircle2 size={16}/> {isEn ? 'I Completed Memorizing This Passage' : 'أتممت حفظ هذا المقطع'}</button>
      <p className="muted small">{isEn ? 'Memorization starts immediately with an initial review; a passage only becomes "Mastered" after consecutive successful reviews.' : 'يبدأ الحفظ فورًا بمراجعة مباشرة، ولا يصبح المقطع «راسخًا» إلا بعد مراجعات ناجحة متتابعة.'}</p>
    </div>}

    {onRate && <div className="quran-practice-footer quran-rate">
      <p><strong>{isEn ? 'How was your recall?' : 'كيف كان استرجاعك؟'}</strong></p>
      <div className="quran-rate-buttons">
        <button className="soft-btn" onClick={() => onRate(1)}>{isEn ? 'Struggled — Repeat' : 'تعثرت — أعد'}</button>
        <button className="soft-btn" onClick={() => onRate(3)}>{isEn ? 'Good' : 'جيد'}</button>
        <button className="primary" onClick={() => onRate(4)}>{isEn ? 'Mastered' : 'راسخ'}</button>
        <button className="soft-btn" onClick={() => onRate(5)}>{isEn ? 'Solidly Mastered' : 'راسخ جدًا'}</button>
      </div>
    </div>}
  </div>;
}
