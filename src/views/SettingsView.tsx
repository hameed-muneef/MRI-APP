import {useEffect, useRef, useState} from 'react';
import {useVisibleGoals} from '../subscription/useEntitlement';
import {
  AlarmClock,
  Clock3,
  Download,
  Globe,
  HardDrive,
  Lock,
  MapPin,
  MoonStar,
  Palette,
  Play,
  RotateCcw,
  Square,
  Upload,
  UserRound,
  Volume2,
} from 'lucide-react';
import {type State, createSeed} from '../app-state';
import CoachSettingsSection from '../coach/CoachSettingsSection';
import {
  clearLocalData,
  exportLocalBackup,
  formatStorageBytes,
  getLocalStorageSummary,
  importLocalBackup,
  requestPersistentStorage,
  type LocalStorageSummary,
} from '../local-backup';
import NotificationSettings, {
  consumeOpenSection,
  OPEN_SECTION_EVENT,
  type OpenSection,
} from './notifications/NotificationSettings';
import SoundPanel from './notifications/SoundPanel';
import {AppearancePanel} from '../AppearanceToggle';
import {InstallGuidePanel} from '../InstallApp';
import {LOCAL_ONLY} from '../config';
import {playBuiltInTone} from '../notifications/builtin-sounds';
import {unlockAudioPlayback} from '../notifications/audio';
import {notifyNativePrefsChanged} from '../notifications/native-prayer-scheduler';
import {LOCAL_NOTIFICATIONS_EVENT} from '../notifications/local-inbox';
import {applyTheme, readAppearance} from '../appearance';
import {
  ADHAN_SELECTION_STORAGE_KEY,
  BUNDLED_ADHAN_SOUNDS,
  EID_TAKBEERAT_SOUNDS,
  getSelectedDefaultAdhanId,
  resolvePrayerAdhan,
} from '../sounds/adhan-catalog';
import AdhanPlayer from './AdhanPlayer';
import AudioDiagnostics from './AudioDiagnostics';
import LocationPermissionPanel from './LocationPermissionPanel';
import {useBackHandler} from '../navigation/useBackHandler';
import {
  isBundledWebAssetUrl,
  isNativeCapacitorWebView,
  loadLocalAudioObjectUrlForWebView,
  resolveAudioUrlForWeb,
} from '../audio/url-resolver';
import {useCentralLocation} from '../hooks/useCentralLocation';
import usePrayerTimes from '../usePrayerTimes';
import {sanitizePrayerLocation} from '../prayer-location';

type Props = {
  state: State;
  onReplace: (state: State) => void;
  notify: (message: string) => void;
  onOpenProfile?: () => void;
};

type SettingsTab = 'general' | 'alarms' | 'adhan' | 'quiet';

function tabForOpenSection(section: OpenSection | null): SettingsTab {
  if (section === 'reminders' || section === 'tasks') return 'alarms';
  if (section === 'prayer') return 'adhan';
  return 'general';
}

export default function SettingsView({state, onReplace, notify, onOpenProfile}: Props) {
  // الأهداف المخفية بعد انتهاء الاشتراك لا تظهر في قوائم التذكيرات ولا في سياق المخطط.
  const {goals: visibleGoals} = useVisibleGoals(state.goals);
  const [initialTarget] = useState<OpenSection | null>(() => consumeOpenSection());
  const [activeTab, setActiveTab] = useState<SettingsTab>(() => tabForOpenSection(initialTarget));
  // لوحتا الأذان وساعات الهدوء تحملان تعديلات لم تُحفظ بعد: بعد أول زيارة نُبقيهما مُحمَّلتين ومخفيتين
  // بدل إلغائهما، كي لا تضيع التعديلات عند التنقل بين التبويبات.
  const [keptTabs, setKeptTabs] = useState<ReadonlySet<SettingsTab>>(() => new Set([tabForOpenSection(initialTarget)]));
  useEffect(() => {
    setKeptTabs(old => (old.has(activeTab) ? old : new Set(old).add(activeTab)));
  }, [activeTab]);
  const [focusTarget, setFocusTarget] = useState<OpenSection | null>(initialTarget);
  const [defaultAdhanId, setDefaultAdhanId] = useState<string>(() => getSelectedDefaultAdhanId());
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);
  const [storageSummary, setStorageSummary] = useState<LocalStorageSummary | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  const sharedLocation = useCentralLocation();
  const locatedPrayers = usePrayerTimes(
    Boolean(state.prayerLocation) || Boolean(sharedLocation.coords),
    sanitizePrayerLocation(state.prayerLocation),
  );
  const mergedPrayers = {...locatedPrayers.prayers, ...state.prayers};

  const versionRef = useRef<HTMLSpanElement>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewBlobRevokeRef = useRef<(() => void) | null>(null);
  const previewTokenRef = useRef(0);
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(() => setConfirmReset(false), confirmReset);
  useBackHandler(() => setShowDiagnostics(false), showDiagnostics);

  useEffect(() => {
    void getLocalStorageSummary().then(setStorageSummary);
  }, [state]);

  // استقبال التنقل المباشر من بطاقات الرئيسية حتى أثناء بقاء صفحة الإعدادات مركّبة
  useEffect(() => {
    const onOpenSection = (event: Event) => {
      const detail = (event as CustomEvent<OpenSection>).detail;
      if (!detail) return;
      consumeOpenSection();
      setFocusTarget(detail);
      setActiveTab(tabForOpenSection(detail));
    };
    window.addEventListener(OPEN_SECTION_EVENT, onOpenSection);
    return () => window.removeEventListener(OPEN_SECTION_EVENT, onOpenSection);
  }, []);

  // شاشة التشخيص — long-press على رقم الإصدار
  useEffect(() => {
    const el = versionRef.current;
    if (!el) return;
    const onHold = () => setShowDiagnostics(true);
    el.addEventListener('contextmenu', onHold);
    el.addEventListener('touchstart', onHold, {passive: true});
    el.addEventListener('mousedown', onHold, {passive: true});
    return () => {
      el.removeEventListener('contextmenu', onHold);
      el.removeEventListener('touchstart', onHold);
      el.removeEventListener('mousedown', onHold);
    };
  }, []);

  useEffect(() => () => {
    previewTokenRef.current += 1;
    previewAudioRef.current?.pause();
    previewAudioRef.current = null;
    if (previewBlobRevokeRef.current) {
      try { previewBlobRevokeRef.current(); } catch { /* ignore */ }
      previewBlobRevokeRef.current = null;
    }
  }, []);

  const stopPreview = () => {
    previewTokenRef.current += 1;
    previewAudioRef.current?.pause();
    previewAudioRef.current = null;
    if (previewBlobRevokeRef.current) {
      try { previewBlobRevokeRef.current(); } catch { /* ignore */ }
      previewBlobRevokeRef.current = null;
    }
    setPreviewPlayingId(null);
  };

  const togglePreview = (idOrSoundId?: string) => {
    unlockAudioPlayback();
    const resolved = resolvePrayerAdhan(idOrSoundId, defaultAdhanId);
    if (previewPlayingId === resolved.soundId) {
      stopPreview();
      return;
    }
    stopPreview();
    const safeUrl = resolveAudioUrlForWeb(resolved.url);
    if (!safeUrl) {
      playBuiltInTone('builtin:chime');
      return;
    }
    const token = ++previewTokenRef.current;
    const audio = new Audio();
    previewAudioRef.current = audio;
    setPreviewPlayingId(resolved.soundId);
    let handledError = false;
    const onUnavailable = () => {
      if (handledError || token !== previewTokenRef.current) return;
      handledError = true;
      setPreviewPlayingId(null);
      previewAudioRef.current = null;
      if (previewBlobRevokeRef.current) {
        try { previewBlobRevokeRef.current(); } catch { /* ignore */ }
        previewBlobRevokeRef.current = null;
      }
      playBuiltInTone('builtin:chime');
      notify('ملف الأذان غير متوفر في هذه الحزمة؛ شُغِّلت نغمة تنبيه بديلة.');
    };
    audio.addEventListener('ended', () => {
      if (token !== previewTokenRef.current) return;
      setPreviewPlayingId(null);
      previewAudioRef.current = null;
      if (previewBlobRevokeRef.current) {
        try { previewBlobRevokeRef.current(); } catch { /* ignore */ }
        previewBlobRevokeRef.current = null;
      }
    }, {once: true});
    audio.addEventListener('error', onUnavailable, {once: true});

    if (isNativeCapacitorWebView() && isBundledWebAssetUrl(safeUrl)) {
      void loadLocalAudioObjectUrlForWebView(safeUrl).then(localBlob => {
        if (token !== previewTokenRef.current) {
          localBlob?.revoke();
          return;
        }
        if (localBlob) {
          previewBlobRevokeRef.current = localBlob.revoke;
          audio.src = localBlob.url;
        } else {
          audio.src = safeUrl;
        }
        void audio.play().catch(onUnavailable);
      }).catch(() => {
        if (token !== previewTokenRef.current) return;
        audio.src = safeUrl;
        void audio.play().catch(onUnavailable);
      });
      return;
    }

    audio.src = safeUrl;
    void audio.play().catch(onUnavailable);
  };

  const handleDefaultAdhanChange = (nextId: string) => {
    stopPreview();
    setDefaultAdhanId(nextId);
    try {
      localStorage.setItem(ADHAN_SELECTION_STORAGE_KEY, nextId);
    } catch { /* ignore */ }
    notifyNativePrefsChanged();
    const entry = resolvePrayerAdhan(undefined, nextId);
    notify(`تم تعيين الأذان الافتراضي: ${entry.name}`);
  };

  const exportBackup = () => {
    try {
      const payload = exportLocalBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rabbaniyun-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('تم تصدير النسخة الاحتياطية المحلية');
    } catch {
      notify('تعذر تصدير النسخة الاحتياطية');
    }
  };

  const importBackup = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const restored = importLocalBackup(text);
      if (restored) onReplace(restored);
      void getLocalStorageSummary().then(setStorageSummary);
      notify('تم استيراد النسخة الاحتياطية بنجاح');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر قراءة ملف النسخة الاحتياطية');
    }
  };

  const enablePersistentStorage = async () => {
    const granted = await requestPersistentStorage();
    void getLocalStorageSummary().then(setStorageSummary);
    if (granted === true) notify('تم تثبيت التخزين المحلي الدائم على هذا الجهاز');
    else if (granted === false) notify('المتصفح لم يمنح تثبيتًا تلقائيًا للتخزين الدائم، لكن البيانات تبقى محفوظة محليًا.');
    else notify('التخزين المحلي يعمل على هذا الجهاز');
  };

  const reset = () => {
    // «حذف البيانات المحلية» يمسح كل ما تشمله النسخة الاحتياطية، لا حالة التطبيق وحدها.
    try {
      clearLocalData();
    } catch {
      setConfirmReset(false);
      notify('تعذر حذف كل البيانات المحلية. أعد المحاولة أو أعد تشغيل التطبيق.');
      return;
    }
    onReplace(createSeed());
    applyTheme(readAppearance(null));
    notifyNativePrefsChanged();
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(LOCAL_NOTIFICATIONS_EVENT));
    setConfirmReset(false);
    void getLocalStorageSummary().then(setStorageSummary);
    notify('تمت إعادة ضبط البيانات المحلية');
  };

  const defaultAdhan = resolvePrayerAdhan(undefined, defaultAdhanId);
  const isDefaultPlaying = previewPlayingId === defaultAdhan.soundId;

  const adhanAudioPanel = (
    <div className="settings-section-stack">
      <section className="panel adhan-player" dir="rtl" aria-labelledby="offline-adhan-select-title">
        <h3 id="offline-adhan-select-title"><Volume2 size={18}/> أصوات الأذان والمؤذنين ({BUNDLED_ADHAN_SOUNDS.length} مؤذنًا بدون إنترنت)</h3>
        <div className="adhan-row adhan-default-row">
          <select
            className="adhan-select"
            aria-label="الأذان الافتراضي للصلوات"
            value={defaultAdhanId}
            onChange={event => handleDefaultAdhanChange(event.target.value)}
          >
            {BUNDLED_ADHAN_SOUNDS.map(sound => (
              <option key={sound.id} value={sound.id}>{sound.name}</option>
            ))}
          </select>
          <button
            type="button"
            className={isDefaultPlaying ? 'soft-btn selected' : 'primary'}
            onClick={() => togglePreview(defaultAdhan.soundId)}
            aria-pressed={isDefaultPlaying}
          >
            {isDefaultPlaying ? <Square size={16}/> : <Play size={16}/>} {isDefaultPlaying ? 'إيقاف' : 'معاينة'}
          </button>
        </div>
        <details className="adhan-credits">
          <summary>اعتمادات التسجيلات المرخّصة</summary>
          <ul>
            {[...BUNDLED_ADHAN_SOUNDS, ...EID_TAKBEERAT_SOUNDS].filter(sound => sound.credit).map(sound => (
              <li key={sound.soundId}>
                <strong>{sound.name}</strong>: «{sound.credit!.title}» — {sound.credit!.author}، <a href={sound.credit!.licenseUrl} target="_blank" rel="noopener noreferrer">{sound.credit!.licenseName}</a>، <a href={sound.credit!.sourceUrl} target="_blank" rel="noopener noreferrer">المصدر</a>. {sound.credit!.changes}
              </li>
            ))}
          </ul>
        </details>

      </section>
      <AdhanPlayer notify={notify}/>
    </div>
  );

  return (
    <div className="settings-hub" dir="rtl">
      <div className="page-intro">
        <span className="eyebrow">التحكم والتنبيهات</span>
        <h1>الإعدادات والمنبهات</h1>
      </div>

      <nav className="settings-tabs" role="tablist" aria-label="أقسام الإعدادات">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'general'}
          className={activeTab === 'general' ? 'active' : ''}
          onClick={() => setActiveTab('general')}
        >
          <Palette size={16}/> <span aria-hidden="true">عام</span><span className="sr-only">عام: المظهر والبيانات</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'alarms'}
          className={activeTab === 'alarms' ? 'active' : ''}
          onClick={() => setActiveTab('alarms')}
        >
          <AlarmClock size={16}/> <span aria-hidden="true">المنبهات</span><span className="sr-only">المنبهات والتذكيرات</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'adhan'}
          className={activeTab === 'adhan' ? 'active' : ''}
          onClick={() => setActiveTab('adhan')}
        >
          <Clock3 size={16}/> <span aria-hidden="true">الأذان</span><span className="sr-only">الأذان والصلوات</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'quiet'}
          className={activeTab === 'quiet' ? 'active' : ''}
          onClick={() => setActiveTab('quiet')}
        >
          <MoonStar size={16}/> <span aria-hidden="true">الهدوء</span><span className="sr-only">الهدوء والإشعارات</span>
        </button>
      </nav>

      {activeTab === 'general' && (
        <div className="settings-section-stack">
          <CoachSettingsSection coachSettings={state.coachSettings} onCoachSettings={coachSettings => onReplace({...state, coachSettings})}/>
          {!LOCAL_ONLY && onOpenProfile && (
            <section className="panel">
              <h3><UserRound size={18}/> الملف الشخصي وإعدادات الحساب</h3>
              <button type="button" className="primary" onClick={onOpenProfile}>
                <Globe size={17}/> فتح حسابي
              </button>
            </section>
          )}

          <AppearancePanel/>

          <section className="panel">
            <h3><MapPin size={18}/> الموقع</h3>
            <LocationPermissionPanel notify={notify}/>
          </section>

          <section className="panel notif-settings" aria-label="مكتبة النغمات والتنبيهات والأذان">
            <h3><Volume2 size={18}/> مكتبة النغمات والتنبيهات والأذان</h3>
            <SoundPanel notify={notify}/>
          </section>

          <section className="panel">
            <h3><HardDrive size={18}/> التخزين المحلي والنسخ الاحتياطي</h3>
            <p className="muted">جميع بياناتك — مهامك، خططك، أهدافك، أورادك، حفظ القرآن، الأذكار، والمنبهات — محفوظة محليًا على هذا الجهاز.</p>
            {storageSummary && (
              <div className="hint settings-storage-hint">
                <div><strong>حالة الحفظ الدائم:</strong> {storageSummary.persisted === true ? 'مفعّل على الجهاز' : storageSummary.persisted === false ? 'تخزين محلي قياسي' : 'متاح محليًا'}</div>
                <div><strong>السجلات المحفوظة:</strong> {storageSummary.localKeysCount} سجلًا{storageSummary.usageBytes !== null ? ` · المساحة: ${formatStorageBytes(storageSummary.usageBytes)}` : ''}</div>
              </div>
            )}
            <p className="muted">لا تشمل التسجيلات الصوتية ولا الحزم المنزّلة.</p>
            <div className="settings-backup-actions">
              <button type="button" className="primary" onClick={exportBackup}><Download size={16}/> تصدير نسخة احتياطية</button>
              <button type="button" className="soft-btn" onClick={() => backupFileRef.current?.click()}><Upload size={16}/> استيراد نسخة احتياطية</button>
              {storageSummary?.persisted !== true && (
                <button type="button" className="soft-btn" onClick={() => void enablePersistentStorage()}>تثبيت التخزين الدائم</button>
              )}
              <input
                ref={backupFileRef}
                className="hidden-file-input"
                type="file"
                accept="application/json,.json"
                onChange={event => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = '';
                  void importBackup(file);
                }}
              />
            </div>
            {!confirmReset ? (
              <button type="button" className="outline-danger" onClick={() => setConfirmReset(true)}>
                <RotateCcw size={17}/> حذف البيانات المحلية
              </button>
            ) : (
              <div className="notif-confirm" role="alertdialog" aria-label="تأكيد حذف البيانات المحلية">
                <p className="small">سيُحذف كل ما حفظه التطبيق من بياناتك على هذا الجهاز. تبقى بيانات القرآن والتلاوات المحمّلة للقراءة دون اتصال. يُنصح بتصدير نسخة احتياطية أولًا. لا يمكن التراجع.</p>
                <div className="settings-confirm-actions">
                  <button type="button" className="outline-danger" onClick={reset}>تأكيد الحذف النهائي</button>
                  <button type="button" className="soft-btn" onClick={() => setConfirmReset(false)}>إلغاء</button>
                </div>
              </div>
            )}
          </section>

          <InstallGuidePanel/>

          <details className="panel settings-collapsible">
            <summary><Lock size={18}/> الخصوصية ومصادر المحتوى</summary>
            <div className="settings-collapsible-body">
              <p className="muted">بياناتك والموقع على جهازك فقط ولا يُرسلان إلى أي خادم. هذه أداة تنظيم شخصية وليست تقييمًا للعبادة.</p>
              <p className="muted">سياسة الخصوصية: <a href="https://alrabbaniyun.com/privacy.html" target="_blank" rel="noopener noreferrer">alrabbaniyun.com/privacy.html</a></p>
              <p className="muted small">مصادر المحتوى: نص القرآن من مشروع Tanzil (CC BY 3.0)، والخط العثماني من مجمع الملك فهد لطباعة المصحف الشريف. التفاسير (ومنها التفسير الميسر) والترجمات عبر Quran.com API v4 (إصدار النص غير محدد من المزود). معاني الكلمات من مركز تفسير للدراسات القرآنية (tafsir.net) — بيانات مدمجة على الجهاز بترخيص CC BY 4.0 (creativecommons.org/licenses/by/4.0) مع تكييف التنسيق؛ وهي شروح عربية قد تتضمن ملاحظات نحوية وليست ترجمة آلية كلمة بكلمة. الأحاديث من مستودع fawazahmed0/hadith-api (The Unlicense / Public Domain).</p>
            </div>
          </details>
        </div>
      )}

      {activeTab === 'alarms' && (
        <NotificationSettings
          mode="alarms"
          focusTarget={focusTarget}
          notify={notify}
          prayerLocation={state.prayerLocation}
          onPrayerLocation={prayerLocation => onReplace({...state, prayerLocation})}
          goals={visibleGoals.map(goal => ({id: String(goal.id), title: String((goal as {title?: string}).title ?? '')}))}
          taskContext={{
            tasks: state.tasks,
            goals: visibleGoals,
            taskSchedules: state.taskSchedules ?? {},
            dayPlan: state.dayPlan,
            prayers: mergedPrayers,
          }}
        />
      )}

      {(activeTab === 'adhan' || keptTabs.has('adhan')) && (
        <div hidden={activeTab !== 'adhan'}>
        <NotificationSettings
          mode="adhan"
          focusTarget={focusTarget}
          notify={notify}
          prayerLocation={state.prayerLocation}
          onPrayerLocation={prayerLocation => onReplace({...state, prayerLocation})}
          extraAdhanContent={adhanAudioPanel}
        />
        </div>
      )}

      {(activeTab === 'quiet' || keptTabs.has('quiet')) && (
        <div hidden={activeTab !== 'quiet'}>
        <NotificationSettings
          mode="quiet"
          focusTarget={focusTarget}
          notify={notify}
        />
        </div>
      )}

      {showDiagnostics && <AudioDiagnostics/>}

      <div className="hint settings-version-bar">
        <span ref={versionRef} className="muted small">
          الربانيون · إصدار Android 1.0.1
        </span>
      </div>
    </div>
  );
}
