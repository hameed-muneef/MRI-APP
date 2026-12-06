import {useEffect, useMemo, useState} from 'react';
import {
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Compass,
  Flower2,
  PenLine,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {type View, today} from '../../app-state';
import {uid} from '../../id';
import {
  DAILY_PILLARS,
  HEART_MOODS,
  type HeartMoodId,
  type MuhasabahLocalData,
  type MuhasabahTrack,
  type TrackDayMark,
  buildLastSevenDays,
  computeTrackStats,
  formatReflectionDateAr,
  formatStructuredReflection,
  hashEntryKey,
  loadMuhasabahData,
  saveMuhasabahData,
  shiftDateKey,
} from './muhasabah-store';
import TracksPanel, {type TrackDraft} from './TracksPanel';
import MirrorPanel from './MirrorPanel';
import {useEntitlement} from '../../subscription/useEntitlement';
import {canUseAdvancedMuhasabah} from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import './reflection.css';

type Reflection = {id: string; date: string; text: string};
type Props = {
  reflections: Reflection[];
  onAdd: (text: string) => void;
  onEdit?: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  navigate: (view: View) => void;
};

type MuhasabahTab = 'today' | 'tracks' | 'mirror';
type ComposeMode = 'structured' | 'free';

const GUIDED_PROMPTS = [
  'ما الطاعة التي سرّت قلبي اليوم؟',
  'ما التقصير الذي أريد إصلاحه غدًا؟',
  'كيف كان حضوري في الصلاة اليوم؟',
  'ما النعمة التي أحمد الله عليها اليوم؟',
  'ما الكلمة أو الموقف الذي أستغفر الله منه؟',
  'ما خطوتي العملية الأولى غدًا؟',
];

function computeStreakDays(dates: Set<string>, todayKey: string): number {
  let streak = 0;
  const cursor = new Date(`${todayKey}T12:00:00`);
  if (!dates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (dates.has(cursor.toLocaleDateString('en-CA'))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function isWithinLastDays(dateStr: string, todayKey: string, days: number): boolean {
  const target = new Date(`${dateStr}T12:00:00`).getTime();
  const now = new Date(`${todayKey}T12:00:00`).getTime();
  if (!Number.isFinite(target) || !Number.isFinite(now)) return false;
  const diffDays = Math.floor((now - target) / 86400000);
  return diffDays >= 0 && diffDays < days;
}

function DailyRing({percent}: {percent: number}) {
  const radius = 25;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="refl-ring is-hero" aria-hidden="true">
      <svg viewBox="0 0 60 60" width="60" height="60">
        <circle className="refl-ring-track" cx="30" cy="30" r={radius} strokeWidth="5" fill="none"/>
        <circle
          className="refl-ring-fill"
          cx="30"
          cy="30"
          r={radius}
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="refl-ring-val">{clamped.toLocaleString('ar')}٪</div>
    </div>
  );
}

// محاسبة النفس: تجربة هادئة ومنظّمة لوقفة اليوم، ومسارات التغيير، ومرآة الفترة السابقة.
export default function ReflectionView({reflections, onAdd, onEdit, onDelete, navigate}: Props) {
  const entitlement = useEntitlement();
  const canUseDeep = canUseAdvancedMuhasabah(entitlement.premium, entitlement.enforced);
  const todayKey = today();
  const [localData, setLocalData] = useState<MuhasabahLocalData>(() => loadMuhasabahData());
  const [activeTab, setActiveTab] = useState<MuhasabahTab>('today');
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [pendingTrackDraft, setPendingTrackDraft] = useState<TrackDraft | null>(null);

  const [composeMode, setComposeMode] = useState<ComposeMode>('structured');
  const [gratitude, setGratitude] = useState('');
  const [istighfar, setIstighfar] = useState('');
  const [pledge, setPledge] = useState('');
  const [reflection, setReflection] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!savedNotice) return;
    const timer = window.setTimeout(() => setSavedNotice(false), 3800);
    return () => window.clearTimeout(timer);
  }, [savedNotice]);

  const isToday = selectedDate === todayKey;
  const selectedChecked = localData.checklists[selectedDate] ?? [];
  const selectedMood: HeartMoodId | null = localData.moodByDate[selectedDate] ?? null;

  const updateLocal = (updater: (prev: MuhasabahLocalData) => MuhasabahLocalData) => {
    setLocalData(prev => {
      const next = updater(prev);
      saveMuhasabahData(next);
      return next;
    });
  };

  const togglePillar = (pillarId: string) => {
    updateLocal(prev => {
      const current = prev.checklists[selectedDate] ?? [];
      const exists = current.includes(pillarId);
      const nextList = exists ? current.filter(id => id !== pillarId) : [...current, pillarId];
      return {
        ...prev,
        checklists: {...prev.checklists, [selectedDate]: nextList},
      };
    });
  };

  const chooseMood = (moodId: HeartMoodId) => {
    const nextMood = selectedMood === moodId ? null : moodId;
    updateLocal(prev => {
      const moodByDate = {...prev.moodByDate};
      if (nextMood) moodByDate[selectedDate] = nextMood;
      else delete moodByDate[selectedDate];
      return {...prev, moodByDate};
    });
  };

  const handleCreateTrack = (track: MuhasabahTrack) => {
    updateLocal(prev => ({
      ...prev,
      tracks: [track, ...prev.tracks].slice(0, 40),
    }));
  };

  const handleMarkTrackDay = (trackId: string, dateKey: string, mark: TrackDayMark | null) => {
    updateLocal(prev => ({
      ...prev,
      tracks: prev.tracks.map(t => {
        if (t.id !== trackId) return t;
        const marks = {...t.marks};
        if (mark) marks[dateKey] = mark;
        else delete marks[dateKey];
        return {...t, marks};
      }),
    }));
  };

  const handleArchiveTrack = (trackId: string, archived: boolean) => {
    updateLocal(prev => ({
      ...prev,
      tracks: prev.tracks.map(t => (t.id === trackId ? {...t, archived} : t)),
    }));
  };

  const handleDeleteTrack = (trackId: string) => {
    updateLocal(prev => ({
      ...prev,
      tracks: prev.tracks.filter(t => t.id !== trackId),
    }));
  };

  const toggleHidePrivateTracks = () => {
    updateLocal(prev => ({...prev, hidePrivateTracks: !prev.hidePrivateTracks}));
  };

  const toggleHideHistory = () => {
    updateLocal(prev => ({...prev, hideHistory: !prev.hideHistory}));
  };

  const previousPledge = useMemo(() => {
    return localData.pledges.find(p => p.date < todayKey && p.status === 'pending') ?? null;
  }, [localData.pledges, todayKey]);

  const resolvePreviousPledge = (status: 'kept' | 'renewed') => {
    if (!previousPledge) return;
    if (status === 'renewed') {
      setPledge(previousPledge.text);
      setComposeMode('structured');
    }
    updateLocal(prev => ({
      ...prev,
      pledges: prev.pledges.map(p =>
        p.date === previousPledge.date && p.text === previousPledge.text ? {...p, status} : p
      ),
    }));
  };

  const activeTracks = useMemo(() => localData.tracks.filter(t => !t.archived), [localData.tracks]);
  const tracksForSelectedDay = useMemo(
    () => activeTracks.filter(t => selectedDate >= t.startDate),
    [activeTracks, selectedDate],
  );

  const activeDates = useMemo(() => {
    const set = new Set<string>();
    for (const r of reflections) set.add(r.date);
    for (const [dateKey, list] of Object.entries(localData.checklists)) {
      if (list.length > 0) set.add(dateKey);
    }
    for (const dateKey of Object.keys(localData.moodByDate)) {
      set.add(dateKey);
    }
    for (const t of localData.tracks) {
      for (const dateKey of Object.keys(t.marks)) set.add(dateKey);
    }
    return set;
  }, [reflections, localData.checklists, localData.moodByDate, localData.tracks]);

  const stats = useMemo(() => {
    const weekCount = reflections.filter(r => isWithinLastDays(r.date, todayKey, 7)).length;
    const streak = computeStreakDays(activeDates, todayKey);
    return {total: reflections.length, weekCount, streak, activeTracksCount: activeTracks.length};
  }, [reflections, activeDates, todayKey, activeTracks.length]);

  const lastSevenDays = useMemo(() => buildLastSevenDays(todayKey), [todayKey]);

  const selectedDayReflections = useMemo(
    () => reflections.filter(r => r.date === selectedDate),
    [reflections, selectedDate],
  );

  const tracksDoneToday = tracksForSelectedDay.filter(t => t.marks[selectedDate] === 'done').length;
  const totalDailyItems = DAILY_PILLARS.length + tracksForSelectedDay.length;
  const doneDailyItems = selectedChecked.length + tracksDoneToday;
  const dailyReadinessPct = totalDailyItems > 0 ? Math.round((doneDailyItems / totalDailyItems) * 100) : 0;

  const canSaveStructured = Boolean(gratitude.trim() || istighfar.trim() || pledge.trim());
  const canSaveFree = Boolean(reflection.trim());

  const save = () => {
    const moodOption = HEART_MOODS.find(m => m.id === selectedMood);
    let finalText = '';

    if (composeMode === 'structured') {
      if (!canSaveStructured) return;
      finalText = formatStructuredReflection({
        gratitude,
        istighfar,
        pledge,
        moodLabel: moodOption?.label,
      });
    } else {
      if (!canSaveFree) return;
      finalText = reflection.trim();
    }

    onAdd(finalText);

    updateLocal(prev => {
      const nextMoodByText = {...prev.moodByTextHash};
      if (selectedMood) {
        nextMoodByText[hashEntryKey(todayKey, finalText)] = selectedMood;
      }
      const nextPledges = pledge.trim()
        ? [{date: todayKey, text: pledge.trim(), status: 'pending' as const}, ...prev.pledges.filter(p => !(p.date === todayKey && p.text === pledge.trim()))].slice(0, 60)
        : prev.pledges;
      return {
        ...prev,
        moodByTextHash: nextMoodByText,
        pledges: nextPledges,
      };
    });

    setGratitude('');
    setIstighfar('');
    setPledge('');
    setReflection('');
    setSavedNotice(true);
  };

  const applyPrompt = (prompt: string) => {
    setComposeMode('free');
    setReflection(prev => {
      const base = prev.trim();
      if (!base) return `${prompt}\n`;
      return `${base}\n\n${prompt}\n`;
    });
  };

  const startEdit = (entry: Reflection) => {
    setConfirmDeleteId(null);
    setEditingId(entry.id);
    setEditDraft(entry.text);
  };

  const commitEdit = () => {
    if (!editingId) return;
    const clean = editDraft.trim();
    if (!clean) return;
    onEdit?.(editingId, clean);
    setEditingId(null);
    setEditDraft('');
  };

  const goPrevDay = () => setSelectedDate(prev => shiftDateKey(prev, -1));
  const goNextDay = () => setSelectedDate(prev => {
    const next = shiftDateKey(prev, 1);
    return next > todayKey ? todayKey : next;
  });

  const pillarProgress = Math.round((selectedChecked.length / DAILY_PILLARS.length) * 100);

  return <>
    <div className="page-intro">
      <span className="eyebrow">حاسب نفسك</span>
      <h1>وقفة مع النفس</h1>
    </div>

    <div className="switch-row" role="tablist" aria-label="أقسام المحاسبة والأوراد">
      <button type="button" role="tab" aria-selected={true} className="selected" onClick={() => navigate('reflect')}><PenLine size={17}/> محاسبة النفس</button>
      <button type="button" role="tab" aria-selected={false} onClick={() => navigate('wird')}><Flower2 size={17}/> زكِّ نفسك</button>
    </div>

    <div className="refl-inner-tabs" role="tablist" aria-label="أقسام محاسبة النفس">
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'today'}
        className={activeTab === 'today' ? 'is-active' : ''}
        onClick={() => setActiveTab('today')}
      >
        <CalendarDays size={16} aria-hidden="true"/>
        <span>وقفة اليوم</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'tracks'}
        className={activeTab === 'tracks' ? 'is-active' : ''}
        onClick={() => setActiveTab('tracks')}
      >
        <Compass size={16} aria-hidden="true"/>
        <span>مسارات التغيير</span>
        {stats.activeTracksCount > 0 && (
          <em className="refl-tab-count">{stats.activeTracksCount.toLocaleString('ar')}</em>
        )}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'mirror'}
        className={activeTab === 'mirror' ? 'is-active' : ''}
        onClick={() => setActiveTab('mirror')}
      >
        <BarChart3 size={16} aria-hidden="true"/>
        <span>مرآة الفترة</span>
      </button>
    </div>

    {activeTab === 'today' && (
      <div className="refl-today-stack">
        {isToday && previousPledge && (
          <section className="panel refl-pledge-banner" aria-label="تذكير بعهد الأمس">
            <div className="refl-pledge-head">
              <div className="refl-pledge-tag">عهدك بالأمس</div>
              <small className="muted">{formatReflectionDateAr(previousPledge.date)}</small>
            </div>
            <p className="refl-pledge-text">«{previousPledge.text}»</p>
            <div className="refl-pledge-actions">
              <button type="button" className="primary" onClick={() => resolvePreviousPledge('kept')}>
                <Check size={15} aria-hidden="true"/> وفّيت به بحمد الله
              </button>
              <button type="button" className="soft-btn" onClick={() => resolvePreviousPledge('renewed')}>
                <RotateCcw size={15} aria-hidden="true"/> أجدّد النية اليوم
              </button>
            </div>
          </section>
        )}

        <section className="panel refl-hero-card" aria-label="ملخص اليوم وتصفح الأيام">
          <div className="refl-date-nav">
            <button
              type="button"
              className="soft-btn refl-nav-btn"
              onClick={goPrevDay}
              aria-label="اليوم السابق"
            >
              <ChevronRight size={16} aria-hidden="true"/>
              <span>السابق</span>
            </button>

            <div className="refl-date-center">
              <strong>{formatReflectionDateAr(selectedDate)}</strong>
              {!isToday && (
                <button
                  type="button"
                  className="refl-return-today"
                  onClick={() => setSelectedDate(todayKey)}
                >
                  <RotateCcw size={12} aria-hidden="true"/> العودة لليوم
                </button>
              )}
            </div>

            <button
              type="button"
              className="soft-btn refl-nav-btn"
              onClick={goNextDay}
              disabled={isToday}
              aria-label="اليوم التالي"
            >
              <span>التالي</span>
              <ChevronLeft size={16} aria-hidden="true"/>
            </button>
          </div>

          <div className="refl-hero-summary">
            <DailyRing percent={dailyReadinessPct}/>
            <div className="refl-hero-copy">
              <h3>
                {dailyReadinessPct === 100
                  ? 'أتممت ميزان يومك بحمد الله'
                  : doneDailyItems > 0
                    ? `أنجزت ${doneDailyItems.toLocaleString('ar')} من ${totalDailyItems.toLocaleString('ar')} ${isToday ? 'اليوم' : 'في هذا اليوم'}`
                    : isToday
                      ? 'دقيقتان هادئتان لمحاسبة نفسك اليوم'
                      : 'استعراض سجل هذا اليوم'}
              </h3>
              <p className="refl-meta-line">
                سلسلة {stats.streak.toLocaleString('ar')} أيام متتالية
                <span aria-hidden="true"> · </span>
                {stats.activeTracksCount.toLocaleString('ar')} مسارات نشطة
                <span aria-hidden="true"> · </span>
                {stats.weekCount.toLocaleString('ar')} وقفات هذا الأسبوع
              </p>
            </div>
          </div>

          <div className="refl-week-strip" role="group" aria-label="سجل آخر سبعة أيام — اضغط على أي يوم لاستعراضه">
            {lastSevenDays.map(day => {
              const active = activeDates.has(day.key);
              const isSelected = day.key === selectedDate;
              return (
                <button
                  key={day.key}
                  type="button"
                  aria-pressed={isSelected}
                  className={`refl-day-cell${active ? ' is-done' : ''}${day.isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}`}
                  onClick={() => setSelectedDate(day.key)}
                  title={formatReflectionDateAr(day.key)}
                >
                  <span className="refl-day-dot" aria-hidden="true">
                    {active ? <Check size={12}/> : day.dayNum.toLocaleString('ar')}
                  </span>
                  <span className="refl-day-label">{day.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="panel" aria-label="ميزان اليوم السريع">
          <div className="refl-section-head">
            <div>
              <h3>{isToday ? '١. ميزان اليوم السريع' : 'ميزان هذا اليوم'}</h3>
              <p className="small muted">
                {isToday
                  ? 'علّم على ما وفّقك الله إليه بلمسة واحدة — يُحفظ تلقائيًا.'
                  : 'يمكنك مراجعة وتحديث محاور هذا اليوم في أي وقت.'}
              </p>
            </div>
            <div className="refl-score-text" aria-live="polite">
              {selectedChecked.length.toLocaleString('ar')} / {DAILY_PILLARS.length.toLocaleString('ar')} · {pillarProgress.toLocaleString('ar')}٪
            </div>
          </div>

          <div className="refl-pillars-grid" role="group" aria-label="محاور المحاسبة اليومية">
            {DAILY_PILLARS.map(pillar => {
              const checked = selectedChecked.includes(pillar.id);
              return (
                <button
                  key={pillar.id}
                  type="button"
                  className={`refl-pillar-btn${checked ? ' is-checked' : ''}`}
                  aria-pressed={checked}
                  onClick={() => togglePillar(pillar.id)}
                >
                  {checked ? <CheckCircle2 size={18} aria-hidden="true"/> : <Circle size={18} aria-hidden="true"/>}
                  <span>{pillar.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {tracksForSelectedDay.length > 0 ? (
          <section className="panel" aria-label="متابعة مسارات التغيير لهذا اليوم">
            <div className="refl-section-head">
              <div>
                <h3>{isToday ? '٢. مساراتك النشطة اليوم' : 'مسارات التغيير في هذا اليوم'}</h3>
                <p className="small muted">سجّل التزامك أو توبتك وتجديدك بضغطة واحدة.</p>
              </div>
              <button type="button" className="soft-btn refl-reminder-btn" onClick={() => setActiveTab('tracks')}>
                تفاصيل المسارات
              </button>
            </div>
            <div className="refl-quick-tracks">
              {tracksForSelectedDay.map(track => {
                const mark = track.marks[selectedDate];
                const trackStats = computeTrackStats(track, todayKey);
                const masked = localData.hidePrivateTracks && track.kind === 'takhliyah';
                return (
                  <div key={track.id} className="refl-quick-track-row">
                    <div className="refl-quick-track-info">
                      <strong>{masked ? 'مسار تخلّي خاص •••' : track.title}</strong>
                      <small className="muted">
                        {track.kind === 'qurbah' ? 'بناء قُربة' : 'تخلّي'} · التزام {trackStats.doneCount.toLocaleString('ar')}/{track.targetDays.toLocaleString('ar')} ({trackStats.percent.toLocaleString('ar')}٪)
                      </small>
                    </div>
                    <div className="refl-quick-track-btns" role="group" aria-label={`حالة ${masked ? 'المسار الخاص' : track.title}`}>
                      <button
                        type="button"
                        className={`refl-mark-btn is-done${mark === 'done' ? ' is-active' : ''}`}
                        aria-pressed={mark === 'done'}
                        onClick={() => handleMarkTrackDay(track.id, selectedDate, mark === 'done' ? null : 'done')}
                      >
                        <Check size={14} aria-hidden="true"/> التزمت
                      </button>
                      <button
                        type="button"
                        className={`refl-mark-btn is-repented${mark === 'repented' ? ' is-active' : ''}`}
                        aria-pressed={mark === 'repented'}
                        onClick={() => handleMarkTrackDay(track.id, selectedDate, mark === 'repented' ? null : 'repented')}
                      >
                        <RotateCcw size={13} aria-hidden="true"/> تُبت
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          isToday && activeTracks.length === 0 && (
            <section className="panel refl-tracks-cta" aria-label="ابدأ مسار تغيير">
              <div className="refl-tracks-cta-body">
                <div className="refl-pledge-tag">تحلية وتخلية</div>
                <h3>هل تريد بناء قُربة أو ترك عادة لمدة ٢١ يومًا؟</h3>
                <p className="small muted">حدّد هدفًا لـ ٧ أو ٢١ أو ٤٠ يومًا وتابع نسبة التزامك وسلسلة ثباتك يومًا بيوم.</p>
              </div>
              <button type="button" className="primary" onClick={() => setActiveTab('tracks')}>
                <Plus size={16} aria-hidden="true"/> ابدأ مسارك الأول
              </button>
            </section>
          )
        )}

        <section className="panel" aria-label={isToday ? 'نبض القلب ووقفة اليوم' : 'حالة القلب ومراجعات هذا اليوم'}>
          <div className="refl-mood-block">
            <div className="refl-section-head">
              <div>
                <h3>{isToday ? `${tracksForSelectedDay.length > 0 ? '٣.' : '٢.'} كيف كان قلبك اليوم؟` : 'حالة قلبك في هذا اليوم'}</h3>
                <p className="small muted">لمسة لطيفة توثّق أثر الطاعات على قلبك.</p>
              </div>
            </div>
            <div className="refl-moods" role="group" aria-label="اختيار حالة القلب">
              {HEART_MOODS.map(mood => {
                const active = selectedMood === mood.id;
                return (
                  <button
                    key={mood.id}
                    type="button"
                    className={`refl-mood-chip${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    title={mood.hint}
                    onClick={() => chooseMood(mood.id)}
                  >
                    {mood.label}
                  </button>
                );
              })}
            </div>
          </div>

          {isToday && (
            <div className="refl-write-block">
              <div className="refl-mode-switch" role="tablist" aria-label="طريقة كتابة المحاسبة">
                <button
                  type="button"
                  role="tab"
                  aria-selected={composeMode === 'structured'}
                  className={composeMode === 'structured' ? 'is-active' : ''}
                  onClick={() => setComposeMode('structured')}
                >
                  وقفة منظّمة (٣ خطوات)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={composeMode === 'free'}
                  className={composeMode === 'free' ? 'is-active' : ''}
                  onClick={() => setComposeMode('free')}
                >
                  كتابة حرة
                </button>
              </div>

              {composeMode === 'structured' ? (
                <div className="refl-structured-form">
                  <label className="refl-field">
                    <span>نعمة أحمد الله عليها اليوم (شكر)</span>
                    <textarea
                      rows={2}
                      value={gratitude}
                      onChange={e => setGratitude(e.target.value)}
                      placeholder="مثال: يسّر الله لي صلاة الفجر، أو عافية في أهلي…"
                    />
                  </label>
                  <label className="refl-field">
                    <span>تقصير أو موقف أستغفر الله منه (محاسبة)</span>
                    <textarea
                      rows={2}
                      value={istighfar}
                      onChange={e => setIstighfar(e.target.value)}
                      placeholder="مثال: تسرّعت في الغضب، أو أخّرت وردي…"
                    />
                  </label>
                  <label className="refl-field">
                    <span>عهد وخطوة واحدة عملية لغدٍ (مشارطة)</span>
                    <textarea
                      rows={2}
                      value={pledge}
                      onChange={e => setPledge(e.target.value)}
                      placeholder="سنذكّرك بهذا العهد غدًا بإذن الله…"
                    />
                  </label>
                </div>
              ) : (
                <>
                  <div className="refl-prompts" role="group" aria-label="أسئلة مساعدة للمحاسبة">
                    {GUIDED_PROMPTS.map(prompt => (
                      <button key={prompt} type="button" className="refl-prompt-chip" onClick={() => applyPrompt(prompt)}>
                        {prompt}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={5}
                    aria-label="مراجعتي الخاصة"
                    placeholder="اكتب لنفسك فقط… اختر سؤالًا من الأعلى أو عبّر بحرية."
                    value={reflection}
                    onChange={e => setReflection(e.target.value)}
                  />
                </>
              )}

              {savedNotice && (
                <div className="refl-saved-toast" role="status" aria-live="polite">
                  <Check size={15} aria-hidden="true"/> تم حفظ وقفتك على جهازك بأمان.
                </div>
              )}

              <div className="panel-actions">
                <button
                  type="button"
                  className="primary refl-submit-wide"
                  onClick={save}
                  disabled={composeMode === 'structured' ? !canSaveStructured : !canSaveFree}
                >
                  <ShieldCheck size={17} aria-hidden="true"/> حفظ خاص على جهازي
                </button>
              </div>
            </div>
          )}

          {(selectedDayReflections.length > 0 || !isToday) && (
            <div className="refl-day-entries">
              <div className="refl-list-head">
                <h4>{isToday ? 'ما كتبته اليوم' : 'مراجعات هذا اليوم'}</h4>
                <button type="button" className="soft-btn refl-reminder-btn" onClick={() => setActiveTab('mirror')}>
                  <BarChart3 size={14} aria-hidden="true"/> مرآة الفترة والأرشيف
                </button>
              </div>

              {selectedDayReflections.length === 0 ? (
                <div className="refl-day-empty">
                  <p className="muted">لم تُسجّل مراجعة مكتوبة في هذا اليوم.</p>
                  <button type="button" className="soft-btn" onClick={() => setSelectedDate(todayKey)}>
                    العودة لوقفة اليوم
                  </button>
                </div>
              ) : (
                selectedDayReflections.map(r => (
                  <div className="reflection-entry" key={r.id}>
                    {editingId === r.id ? (
                      <div className="refl-edit-box">
                        <textarea
                          rows={4}
                          aria-label="تعديل المراجعة"
                          value={editDraft}
                          onChange={e => setEditDraft(e.target.value)}
                        />
                        <div className="refl-edit-actions">
                          <button type="button" className="soft-btn" onClick={() => { setEditingId(null); setEditDraft(''); }}><X size={15}/> إلغاء</button>
                          <button type="button" className="primary" onClick={commitEdit} disabled={!editDraft.trim()}><Check size={15}/> حفظ التعديل</button>
                        </div>
                      </div>
                    ) : (
                      <div className="refl-entry-body">
                        <div className="refl-entry-top">
                          <small className="muted">{formatReflectionDateAr(r.date)}</small>
                          <div className="refl-entry-actions">
                            {onEdit && (
                              <button type="button" className="icon-btn" aria-label="تعديل المراجعة" onClick={() => startEdit(r)}>
                                <PenLine size={16}/>
                              </button>
                            )}
                            <button
                              type="button"
                              className="icon-btn danger"
                              aria-label="حذف المراجعة"
                              onClick={() => setConfirmDeleteId(confirmDeleteId === r.id ? null : r.id)}
                            >
                              <Trash2 size={17}/>
                            </button>
                          </div>
                        </div>
                        <p className="refl-entry-text">{r.text}</p>
                        {confirmDeleteId === r.id && (
                          <div className="refl-confirm-delete" role="alert">
                            <span>هل تريد حذف هذه المراجعة نهائيًا؟</span>
                            <div className="refl-confirm-btns">
                              <button type="button" className="soft-btn" onClick={() => setConfirmDeleteId(null)}>إلغاء</button>
                              <button
                                type="button"
                                className="selected refl-danger-btn"
                                onClick={() => { onDelete(r.id); setConfirmDeleteId(null); }}
                              >
                                تأكيد الحذف
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          <div className="refl-reminder-row">
            <span className="small muted">أفضل وقت للمحاسبة: دقيقتان هادئتان قبل النوم</span>
            <button type="button" className="soft-btn refl-reminder-btn" onClick={() => navigate('settings')}>
              <Bell size={14} aria-hidden="true"/> ضبط تذكير ليلي
            </button>
          </div>
        </section>
      </div>
    )}

    {activeTab === 'tracks' && (
      canUseDeep ? (
        <TracksPanel
          tracks={localData.tracks}
          todayKey={todayKey}
          hidePrivateTracks={localData.hidePrivateTracks}
          initialDraft={pendingTrackDraft}
          onDraftConsumed={() => setPendingTrackDraft(null)}
          onTogglePrivacy={toggleHidePrivateTracks}
          onCreateTrack={handleCreateTrack}
          onMarkDay={handleMarkTrackDay}
          onArchiveTrack={handleArchiveTrack}
          onDeleteTrack={handleDeleteTrack}
        />
      ) : (
        <SubscriptionPrompt reason="muhasabah" onClose={() => setActiveTab('today')} />
      )
    )}

    {activeTab === 'mirror' && (
      canUseDeep ? (
        <MirrorPanel
          reflections={reflections}
          localData={localData}
          todayKey={todayKey}
          onSelectDay={dateKey => {
            setSelectedDate(dateKey);
            setActiveTab('today');
          }}
          onOpenTracks={() => setActiveTab('tracks')}
          onStartTrackFromPillar={pillarTitle => {
            setPendingTrackDraft({kind: 'qurbah', title: pillarTitle});
            setActiveTab('tracks');
          }}
          onToggleHideHistory={toggleHideHistory}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ) : (
        <SubscriptionPrompt reason="muhasabah" onClose={() => setActiveTab('today')} />
      )
    )}

    <div className="hint"><ShieldCheck size={17} aria-hidden="true"/> تُحفظ مراجعاتك ومساراتك محليًا على جهازك فقط، ولا تُرفع إلى أي خادم خارجي.</div>
  </>;
}

export {type Reflection};
export const newReflection = (text: string) => ({id: uid(), date: today(), text});
