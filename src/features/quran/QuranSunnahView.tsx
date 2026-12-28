import {lazy,Suspense,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useBackHandler} from '../../navigation/useBackHandler';
import {
  BookOpen, Brain, Library, ScrollText, CalendarClock,
  Flower2, BookType, Languages, Volume2, ChevronRight, ChevronLeft
} from 'lucide-react';
import '../../quran.css';
import '../../quran-navigation.css';
import type {QuranAsset, QuranLearningState} from '../../quran/types';
import type {Task, TaskSchedule} from '../../app-state';
import {loadQuran, toArabicNumber} from '../../quran/content';
import {EmptyNote} from '../../views/quran/ui';
import {useLocale} from '../../i18n/locale';

const MushafPages = lazy(() => import('../../views/quran/MushafPages'));
const OfflineLibrary = lazy(() => import('../../views/quran/OfflineLibrary'));
const RecitersAudioLibrary = lazy(() => import('../../views/quran/RecitersAudioLibrary'));
const QuranMemorization = lazy(() => import('../../views/quran/QuranMemorization'));
const QuranRevision = lazy(() => import('../../views/quran/QuranRevision'));
const HadithLibrary = lazy(() => import('../../views/quran/HadithLibrary'));
const QuranRoutine = lazy(() => import('../../views/quran/QuranRoutine'));
const QuranJourney = lazy(() => import('../../views/quran/QuranJourney'));
const HifzHome = lazy(() => import('../../views/quran/HifzHome'));
const AzkarLibrary = lazy(() => import('../../views/AzkarLibrary'));

export type QuranSection = 'mushaf' | 'tafsir' | 'translations' | 'reciters' | 'hifz' | 'revision' | 'legacy' | 'bukhari' | 'muslim' | 'sunnah' | 'routine' | 'azkar';

type Props = {
  onBackToPrevious?: () => void;
  state: QuranLearningState;
  onState: (next: QuranLearningState) => void;
  tasks: Task[];
  onTasks: (tasks: Task[]) => void;
  taskSchedules?: Record<string, TaskSchedule>;
  onTaskSchedules?: (next: Record<string, TaskSchedule>) => void;
  notify: (text: string) => void;
  onOpenTasks: () => void;
  initialSection?: QuranSection;
  hubResetToken?: number;
};

const SECTIONS: {id: QuranSection; title: string; titleEn: string; description: string; descriptionEn: string; icon: typeof BookOpen}[] = [
  {id: 'mushaf', title: 'المصحف الشريف', titleEn: 'Noble Mushaf', description: 'المصحف كاملًا بالتفسير والترجمة.', descriptionEn: 'Complete Mushaf with Tafsir and translation.', icon: BookOpen},
  {id: 'tafsir', title: 'مكتبة التفسير', titleEn: 'Tafsir Library', description: 'نزّل التفاسير على جهازك مرة واحدة، ثم اقرأها كاملة دون إنترنت.', descriptionEn: 'Download Tafsir once and read offline anytime.', icon: BookType},
  {id: 'translations', title: 'مكتبة الترجمات', titleEn: 'Translations Library', description: 'ترجمات معتمدة قابلة للتنزيل والقراءة دون اتصال، مع حفظ المصدر.', descriptionEn: 'Trusted downloadable Quran translations for offline reading.', icon: Languages},
  {id: 'reciters', title: 'مكتبة القراء والتلاوات', titleEn: 'Reciters & Audio', description: '240+ قارئًا.', descriptionEn: '240+ Quran reciters.', icon: Volume2},
  {id: 'hifz', title: 'مصحف الحفظ والإتقان', titleEn: 'Hifz & Mastery', description: 'الحفظ والمراجعة والاسترجاع في رحلة واحدة، مع خطط وأدلة إتقان محفوظة على جهازك.', descriptionEn: 'Memorization, revision, and active recall with structured plans stored locally.', icon: Brain},
  {id: 'legacy', title: 'الخطط والسجلات السابقة', titleEn: 'Previous Plans & Logs', description: 'خطط الحفظ والمراجعة القديمة وسجلاتها، محفوظة دون تغيير.', descriptionEn: 'Earlier memorization plans and logs, safely preserved.', icon: Library},
  {id: 'bukhari', title: 'صحيح البخاري', titleEn: 'Sahih al-Bukhari', description: '', descriptionEn: '', icon: Library},
  {id: 'muslim', title: 'صحيح مسلم', titleEn: 'Sahih Muslim', description: '', descriptionEn: '', icon: Library},
  {id: 'sunnah', title: 'حفظ السنة', titleEn: 'Hadith Memorization', description: '', descriptionEn: '', icon: ScrollText},
  {id: 'routine', title: 'وردي اليومي', titleEn: 'Daily Wird', description: 'جدولة القرآن والسنة داخل مهام اليوم نفسها.', descriptionEn: 'Schedule Quran & Sunnah into your daily tasks.', icon: CalendarClock},
  {id: 'azkar', title: 'أذكار', titleEn: 'Adhkar', description: 'حصن المسلم — أذكار الصباح والمساء وسائر الأوقات، مع عداد تكرار وصوت.', descriptionEn: 'Hisn al-Muslim — Morning, Evening, and daily Adhkar with counter & audio.', icon: Flower2}
];

const BADGE_CLASS: Record<QuranSection, 'qb-mint' | 'qb-blue' | 'qb-plain'> = {
  mushaf: 'qb-mint',
  tafsir: 'qb-blue',
  translations: 'qb-blue',
  reciters: 'qb-plain',
  hifz: 'qb-mint',
  revision: 'qb-plain',
  legacy: 'qb-plain',
  bukhari: 'qb-blue',
  muslim: 'qb-plain',
  sunnah: 'qb-blue',
  routine: 'qb-plain',
  azkar: 'qb-mint',
};

export default function QuranSunnahView({state, onState, tasks, onTasks, taskSchedules, onTaskSchedules, notify, onOpenTasks, initialSection, hubResetToken, onBackToPrevious}: Props) {
  const isEn = useLocale() === 'en';
  const [section, setSection] = useState<QuranSection | null>(initialSection === 'revision' ? 'hifz' : initialSection ?? null);
  const [masteryPurpose, setMasteryPurpose] = useState<'new' | 'revision'>(initialSection === 'revision' ? 'revision' : 'new');
  const [autoPlayToken, setAutoPlayToken] = useState(0);
  const sectionHeaderRef = useRef<HTMLDivElement>(null);
  const [asset, setAsset] = useState<QuranAsset | null>(null);
  const [error, setError] = useState('');
  const firstRender = useRef(true);
  const [navToken, setNavToken] = useState(0);
  const lastHubResetRef = useRef(hubResetToken ?? 0);

  const sectionStack = useRef<Array<QuranSection | null>>([]);
  const goBackSection = () => {
    if (sectionStack.current.length > 0) {
      const prev = sectionStack.current.pop() ?? null;
      setSection(prev);
      setNavToken(value => value + 1);
      if (prev === null) window.scrollTo({top: 0, behavior: 'auto'});
      return true;
    }
    if (section !== null && !initialSection) {
      setSection(null);
      setNavToken(value => value + 1);
      window.scrollTo({top: 0, behavior: 'auto'});
      return true;
    }
    return false;
  };
  useBackHandler(() => { goBackSection(); }, section !== null && (sectionStack.current.length > 0 || !initialSection));

  const openHub = () => {
    sectionStack.current = [];
    setSection(null);
    setNavToken(value => value + 1);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleSectionChange = (id: QuranSection) => {
    if (id === 'hifz' || id === 'revision') setMasteryPurpose(id === 'revision' ? 'revision' : 'new');
    const target = id === 'revision' ? 'hifz' : id;
    if (target !== section) sectionStack.current.push(section);
    setSection(target);
    setNavToken(value => value + 1);
  };

  useLayoutEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    if (section === null || section === 'mushaf') return;
    const frame = requestAnimationFrame(() => {
      if (sectionHeaderRef.current) {
        const top = sectionHeaderRef.current.offsetTop - 80;
        document.documentElement.scrollTo({top, behavior: 'auto'});
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [navToken, section]);

  useEffect(() => {
    if (initialSection) {
      if (initialSection === 'hifz' || initialSection === 'revision') setMasteryPurpose(initialSection === 'revision' ? 'revision' : 'new');
      setSection(initialSection === 'revision' ? 'hifz' : initialSection);
      setNavToken(value => value + 1);
    }
  }, [initialSection]);

  useEffect(() => {
    const next = hubResetToken ?? 0;
    if (next !== lastHubResetRef.current) {
      lastHubResetRef.current = next;
      sectionStack.current = [];
      setSection(null);
      setNavToken(value => value + 1);
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  }, [hubResetToken]);

  useEffect(() => {
    let active = true;
    loadQuran().then(value => { if (active) setAsset(value); }).catch(() => {
      if (active) setError(isEn ? 'Unable to load the authenticated Mushaf text. Check your connection and try again.' : 'تعذر تحميل أصل المصحف المعتمد. تحقق من الاتصال ثم أعد المحاولة؛ لا يُعرض نص بديل.');
    });
    return () => { active = false; };
  }, [isEn]);

  const current = section ? SECTIONS.find(item => item.id === section) ?? SECTIONS[0] : null;
  const savedPage = state.readingPosition?.page;
  const isDedicatedAzkar = section === 'azkar';

  return <div className="quran-page" data-quran-hub={section === null ? 'true' : undefined}>
    {!isDedicatedAzkar && <>
      <section className="quran-hero" aria-label={isEn ? 'Quran & Sunnah' : 'القرآن والسنة'}>
        <h1>{isEn ? 'Quran & Sunnah' : 'القرآن والسنة'}</h1>
        <p>{isEn ? 'Choose a section to begin' : 'اختر القسم الذي تريد البدء به'}</p>
      </section>

      <nav className="quran-section-grid" aria-label={isEn ? 'Quran & Sunnah Sections' : 'أقسام القرآن والسنة'}>
        {SECTIONS.map(item => {
          const Icon = item.icon;
          const baseDesc = isEn ? item.descriptionEn : item.description;
          const desc = item.id === 'mushaf' && savedPage
            ? (isEn ? `${baseDesc} · Last read: Page ${savedPage}` : `${baseDesc} · آخر قراءة: صفحة ${toArabicNumber(savedPage)}`)
            : baseDesc;
          return <button key={item.id} data-quran-tab={item.id} aria-current={section === item.id ? 'page' : undefined} className={section === item.id ? 'active' : ''} onClick={() => handleSectionChange(item.id)}>
            <span className={`quran-section-icon ${BADGE_CLASS[item.id]}`}><Icon size={22}/></span>
            <strong>{isEn ? item.titleEn : item.title}</strong>
            <small>{desc}</small>
          </button>;
        })}
      </nav>
    </>}

    {isDedicatedAzkar ? (
      <div className="quran-section-header-row" ref={sectionHeaderRef}>
        <button type="button" className="quran-back-hub-btn" onClick={openHub}>
          {isEn ? <ChevronLeft size={17} aria-hidden="true"/> : <ChevronRight size={17} aria-hidden="true"/>}
          <span>{isEn ? 'Quran & Sunnah Sections' : 'أقسام القرآن والسنة'}</span>
        </button>
      </div>
    ) : current && <div className="quran-section-header" ref={sectionHeaderRef} hidden={section === 'mushaf'}>
      <div className="quran-section-header-row">
        <button type="button" className="quran-back-hub-btn" onClick={openHub}>
          {isEn ? <ChevronLeft size={17} aria-hidden="true"/> : <ChevronRight size={17} aria-hidden="true"/>}
          <span>{isEn ? 'Quran & Sunnah Sections' : 'أقسام القرآن والسنة'}</span>
        </button>
      </div>
      <h2>{isEn ? current.titleEn : current.title}</h2>
      {(isEn ? current.descriptionEn : current.description) && <p>{isEn ? current.descriptionEn : current.description}</p>}
    </div>}

    {isDedicatedAzkar ? (
      <Suspense fallback={<section className="panel"><EmptyNote>{isEn ? 'Loading Adhkar…' : 'جارٍ تحميل الأذكار…'}</EmptyNote></section>}>
        <AzkarLibrary/>
      </Suspense>
    ) : section !== null && (error ? <section className="panel quran-error" role="alert"><h3>{isEn ? 'Unable to open Mushaf' : 'تعذر فتح المصحف'}</h3><p>{error}</p><button className="soft-btn" onClick={() => { setError(''); loadQuran().then(setAsset).catch(() => setError(isEn ? 'Unable to load the Mushaf text again.' : 'تعذر تحميل أصل المصحف المعتمد مرة أخرى.')); }}>{isEn ? 'Retry' : 'إعادة المحاولة'}</button></section>
      : !asset ? <section className="panel"><EmptyNote>{isEn ? 'Loading Uthmani Quran text & metadata…' : 'جارٍ تحميل النص العثماني والبيانات الوصفية…'}</EmptyNote></section>
      : <Suspense fallback={<section className="panel"><EmptyNote>{isEn ? 'Loading section…' : 'جارٍ تحميل القسم…'}</EmptyNote></section>}>
        {section === 'mushaf' && <MushafPages asset={asset} state={state} onState={onState} notify={notify} autoPlayToken={autoPlayToken} onBack={() => { if (!goBackSection()) onBackToPrevious?.(); }}/>}
        {section === 'tafsir' && <OfflineLibrary kind="tafsir" asset={asset} notify={notify}/>}
        {section === 'translations' && <OfflineLibrary kind="translation" asset={asset} notify={notify}/>}
        {section === 'reciters' && (
          <RecitersAudioLibrary
            asset={asset}
            notify={notify}
            currentSurah={state.readingPosition?.surah ?? 1}
            onSelectReciter={(_reciter, _moshaf, autoPlay) => {
              if (autoPlay) setAutoPlayToken(t => t + 1);
              handleSectionChange('mushaf');
            }}
          />
        )}
        {/* صفحة القرآن في الحفظ: المصحف بس. الخطط والسجلات بقت جوّه «خططي» في شاشة المصحف. */}
        {section === 'hifz' && <HifzHome asset={asset} purpose={masteryPurpose} notify={notify} onExit={() => { if (!goBackSection()) onBackToPrevious?.(); }} tasks={tasks} onTasks={onTasks} taskSchedules={taskSchedules ?? {}} onTaskSchedules={onTaskSchedules} state={state} onState={onState} onOpenSection={handleSectionChange}/>}
        {section === 'legacy' && <><QuranJourney asset={asset} state={state} onOpen={handleSectionChange}/><QuranMemorization asset={asset} state={state} onState={onState} notify={notify}/><QuranRevision asset={asset} state={state} onState={onState} notify={notify} onCreatePlan={() => handleSectionChange('hifz')}/></>}
        {section === 'bukhari' && <HadithLibrary collectionKey="bukhari" mode="library" state={state} onState={onState} notify={notify}/>}
        {section === 'muslim' && <HadithLibrary collectionKey="muslim" mode="library" state={state} onState={onState} notify={notify}/>}
        {section === 'sunnah' && <HadithLibrary collectionKey="bukhari" mode="memorization" state={state} onState={onState} notify={notify}/>}
        {section === 'routine' && <QuranRoutine asset={asset} state={state} onState={onState} tasks={tasks} onTasks={onTasks} notify={notify} onOpenTasks={onOpenTasks}/>}
      </Suspense>)}

  </div>;
}
