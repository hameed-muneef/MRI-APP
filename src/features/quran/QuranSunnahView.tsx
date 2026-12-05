import {lazy,Suspense,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useBackHandler} from '../../navigation/useBackHandler';
import {
  BookOpen, Brain, Library, ScrollText, CalendarClock,
  Flower2, BookType, Languages, Volume2, ChevronRight
} from 'lucide-react';
import '../../quran.css';
import '../../quran-navigation.css';
import type {QuranAsset, QuranLearningState} from '../../quran/types';
import type {Task, TaskSchedule} from '../../app-state';
import {loadQuran, toArabicNumber} from '../../quran/content';
import {EmptyNote} from '../../views/quran/ui';

// البند 15: كل قسم داخل «القرآن والسنة» يُحمَّل عند فتحه فقط (import ديناميكي)،
// بدل ما كانت كل الأقسام تُحزَم مع الشاشة في ملف واحد ~991 kB يُنزَّل ويُحلَّل كاملًا.
const MushafPages = lazy(() => import('../../views/quran/MushafPages'));
const OfflineLibrary = lazy(() => import('../../views/quran/OfflineLibrary'));
const RecitersAudioLibrary = lazy(() => import('../../views/quran/RecitersAudioLibrary'));
const QuranMemorization = lazy(() => import('../../views/quran/QuranMemorization'));
const QuranRevision = lazy(() => import('../../views/quran/QuranRevision'));
const HadithLibrary = lazy(() => import('../../views/quran/HadithLibrary'));
const QuranRoutine = lazy(() => import('../../views/quran/QuranRoutine'));
const QuranJourney = lazy(() => import('../../views/quran/QuranJourney'));
const HifzHome = lazy(() => import('../../views/quran/HifzHome'));
const QuranPlansCard = lazy(() => import('../../views/quran/QuranPlansCard'));
const AzkarLibrary = lazy(() => import('../../views/AzkarLibrary'));

export type QuranSection = 'mushaf' | 'tafsir' | 'translations' | 'reciters' | 'hifz' | 'revision' | 'legacy' | 'bukhari' | 'muslim' | 'sunnah' | 'routine' | 'azkar';

type Props = {
  /** يرجع إلى الشاشة السابقة في التطبيق عندما لا يوجد قسم سابق داخل القرآن. */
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

const SECTIONS: {id: QuranSection; title: string; description: string; icon: typeof BookOpen}[] = [
  {id: 'mushaf', title: 'المصحف الشريف', description: 'المصحف كاملًا بالتفسير والترجمة.', icon: BookOpen},
  {id: 'tafsir', title: 'مكتبة التفسير', description: 'نزّل التفاسير على جهازك مرة واحدة، ثم اقرأها كاملة دون إنترنت.', icon: BookType},
  {id: 'translations', title: 'مكتبة الترجمات', description: 'ترجمات معتمدة قابلة للتنزيل والقراءة دون اتصال، مع حفظ المصدر.', icon: Languages},
  {id: 'reciters', title: 'مكتبة القراء والتلاوات', description: '240+ قارئًا.', icon: Volume2},
  {id: 'hifz', title: 'مصحف الحفظ والإتقان', description: 'الحفظ والمراجعة والاسترجاع في رحلة واحدة، مع خطط وأدلة إتقان محفوظة على جهازك.', icon: Brain},
  {id: 'legacy', title: 'الخطط والسجلات السابقة', description: 'خطط الحفظ والمراجعة القديمة وسجلاتها، محفوظة دون تغيير.', icon: Library},
  {id: 'bukhari', title: 'صحيح البخاري', description: '', icon: Library},
  {id: 'muslim', title: 'صحيح مسلم', description: '', icon: Library},
  {id: 'sunnah', title: 'حفظ السنة', description: '', icon: ScrollText},
  {id: 'routine', title: 'وردي اليومي', description: 'جدولة القرآن والسنة داخل مهام اليوم نفسها.', icon: CalendarClock},
  {id: 'azkar', title: 'أذكار', description: 'حصن المسلم — أذكار الصباح والمساء وسائر الأوقات، مع عداد تكرار وصوت.', icon: Flower2}
];

export default function QuranSunnahView({state, onState, tasks, onTasks, taskSchedules, onTaskSchedules, notify, onOpenTasks, initialSection, hubResetToken, onBackToPrevious}: Props) {
  const [section, setSection] = useState<QuranSection | null>(initialSection === 'revision' ? 'hifz' : initialSection ?? null);
  const [masteryPurpose, setMasteryPurpose] = useState<'new' | 'revision'>(initialSection === 'revision' ? 'revision' : 'new');
  const [autoPlayToken, setAutoPlayToken] = useState(0);
  const sectionHeaderRef = useRef<HTMLDivElement>(null);
  const [asset, setAsset] = useState<QuranAsset | null>(null);
  const [error, setError] = useState('');
  const firstRender = useRef(true);
  const [navToken, setNavToken] = useState(0);
  const lastHubResetRef = useRef(hubResetToken ?? 0);

  // الرجوع يعيد إلى القسم السابق فعلًا (أو إلى شاشة أقسام القرآن والسنة الرئيسية).
  // إن لم يكن هناك قسم سابق داخل القرآن (فُتح القسم مباشرة من الرئيسية أو المهام) يعود التطبيق إلى الشاشة السابقة.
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
    loadQuran().then(value => { if (active) setAsset(value); }).catch(() => { if (active) setError('تعذر تحميل أصل المصحف المعتمد. تحقق من الاتصال ثم أعد المحاولة؛ لا يُعرض نص بديل.'); });
    return () => { active = false; };
  }, []);

  const current = section ? SECTIONS.find(item => item.id === section) ?? SECTIONS[0] : null;
  const savedPage = state.readingPosition?.page;

  return <div className="quran-page" data-quran-hub={section === null ? 'true' : undefined}>
    <div className="page-intro quran-intro">
      <span className="eyebrow">القرآن والسنة</span>
      <h1>القرآن والسنة</h1>
      {section === null && <p className="muted small quran-hub-sub">اختر القسم الذي تريد البدء به</p>}
    </div>

    <nav className="quran-section-grid" aria-label="أقسام القرآن والسنة">
      {SECTIONS.map(item => {
        const Icon = item.icon;
        const desc = item.id === 'mushaf' && savedPage
          ? `${item.description} · آخر قراءة: صفحة ${toArabicNumber(savedPage)}`
          : item.description;
        return <button key={item.id} data-quran-tab={item.id} aria-current={section === item.id ? 'page' : undefined} className={section === item.id ? 'active' : ''} onClick={() => handleSectionChange(item.id)}>
          <span className="quran-section-icon"><Icon size={22}/></span>
          <strong>{item.title}</strong>
          <small>{desc}</small>
        </button>;
      })}
    </nav>

    {current && <div className="quran-section-header" ref={sectionHeaderRef} hidden={section === 'mushaf'}>
      <div className="quran-section-header-row">
        <button type="button" className="quran-back-hub-btn" onClick={openHub}>
          <ChevronRight size={17} aria-hidden="true"/>
          <span>أقسام القرآن والسنة</span>
        </button>
      </div>
      <h2>{current.title}</h2>
      {current.description && <p>{current.description}</p>}
    </div>}

    {section !== null && (error ? <section className="panel quran-error" role="alert"><h3>تعذر فتح المصحف</h3><p>{error}</p><button className="soft-btn" onClick={() => { setError(''); loadQuran().then(setAsset).catch(() => setError('تعذر تحميل أصل المصحف المعتمد مرة أخرى.')); }}>إعادة المحاولة</button></section>
      : !asset ? <section className="panel"><EmptyNote>جارٍ تحميل النص العثماني والبيانات الوصفية…</EmptyNote></section>
      : <Suspense fallback={<section className="panel"><EmptyNote>جارٍ تحميل القسم…</EmptyNote></section>}>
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
        {section === 'hifz' && <><HifzHome asset={asset} purpose={masteryPurpose} notify={notify} onExit={() => { if (!goBackSection()) onBackToPrevious?.(); }} tasks={tasks} onTasks={onTasks} taskSchedules={taskSchedules ?? {}} onTaskSchedules={onTaskSchedules}/><QuranPlansCard asset={asset} state={state} onState={onState} notify={notify} onOpen={handleSectionChange} onOpenHifz={() => handleSectionChange('hifz')}/><details><summary>الخطط والسجلات السابقة (محفوظة دون تغيير)</summary><QuranJourney asset={asset} state={state} onOpen={handleSectionChange}/><QuranMemorization asset={asset} state={state} onState={onState} notify={notify}/><QuranRevision asset={asset} state={state} onState={onState} notify={notify}/></details></>}
        {section === 'legacy' && <><QuranJourney asset={asset} state={state} onOpen={handleSectionChange}/><QuranMemorization asset={asset} state={state} onState={onState} notify={notify}/><QuranRevision asset={asset} state={state} onState={onState} notify={notify}/></>}
        {section === 'bukhari' && <HadithLibrary collectionKey="bukhari" mode="library" state={state} onState={onState} notify={notify}/>}
        {section === 'muslim' && <HadithLibrary collectionKey="muslim" mode="library" state={state} onState={onState} notify={notify}/>}
        {section === 'sunnah' && <HadithLibrary collectionKey="bukhari" mode="memorization" state={state} onState={onState} notify={notify}/>}
        {section === 'routine' && <QuranRoutine asset={asset} state={state} onState={onState} tasks={tasks} onTasks={onTasks} notify={notify} onOpenTasks={onOpenTasks}/>}
        {section === 'azkar' && <AzkarLibrary/>}
      </Suspense>)}

  </div>;
}
