import {useEffect, useRef, useState} from 'react';
import {useEntitlement, useVisibleGoals} from '../../subscription/useEntitlement';
import {canExportImportBackup} from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import {
  AlarmClock,
  Clock3,
  Crown,
  Download,
  Globe,
  HardDrive,
  Lock,
  MapPin,
  MoonStar,
  Palette,
  RotateCcw,
  Upload,
  UserRound,
  Volume2,
} from 'lucide-react';
import {type State, createSeed} from '../../app-state';
import CoachSettingsSection from '../../coach/CoachSettingsSection';
import {
  deleteAllLocalData,
  exportLocalBackup,
  formatStorageBytes,
  getLocalStorageSummary,
  importLocalBackup,
  requestPersistentStorage,
  type LocalStorageSummary,
} from '../../local-backup';
import NotificationSettings, {
  consumeOpenSection,
  peekOpenSection,
  OPEN_SECTION_EVENT,
  type OpenSection,
} from '../../views/notifications/NotificationSettings';
import SoundPanel from '../../views/notifications/SoundPanel';
import {AppearancePanel} from '../../AppearanceToggle';
import {FontScalePanel} from '../../FontScalePanel';
import {InstallGuidePanel} from '../../InstallApp';
import {LOCAL_ONLY} from '../../config';
import {notifyNativePrefsChanged} from '../../notifications/native-prayer-scheduler';
import {LOCAL_NOTIFICATIONS_EVENT} from '../../notifications/local-inbox';
import {applyTheme, readAppearance} from '../../appearance';
import {applyFontScale, readFontScale} from '../../font-scale';
import AdhanPlayer from '../../views/AdhanPlayer';
import AudioDiagnostics from '../../views/AudioDiagnostics';
import LocationPermissionPanel from '../../views/LocationPermissionPanel';
import {useBackHandler} from '../../navigation/useBackHandler';
import {useCentralLocation} from '../../hooks/useCentralLocation';
import usePrayerTimes from '../../usePrayerTimes';
import {sanitizePrayerLocation} from '../../prayer-location';

type Props = {
  state: State;
  onReplace: (state: State) => void;
  notify: (message: string) => void;
  onOpenProfile?: () => void;
  onOpenLicenses?: () => void;
};

type SettingsTab = 'general' | 'alarms' | 'adhan' | 'quiet' | 'sound';

// كل قيمة في OpenSection لازم يكون لها تبويب صريح: لو حد ضاف قسم جديد في النوع
// ومكتبوش هنا، الـswitch بيسقط على never ويفشل الـtypecheck بدل ما يوديه «عام» بصمت.
function tabForOpenSection(section: OpenSection | null): SettingsTab {
  switch (section) {
    case 'reminders':
    case 'tasks':
      return 'alarms';
    case 'prayer':
      return 'adhan';
    case null:
      return 'general';
  }
  const unhandled: never = section;
  return unhandled;
}

export default function SettingsView({state, onReplace, notify, onOpenProfile, onOpenLicenses}: Props) {
  const entitlement = useEntitlement();
  const canBackup = canExportImportBackup(entitlement.premium, entitlement.enforced);
  // الأهداف المخفية بعد انتهاء الاشتراك لا تظهر في قوائم التذكيرات ولا في سياق المخطط.
  const {goals: visibleGoals} = useVisibleGoals(state.goals);
  // نقرأ القسم المطلوب بدون استهلاكه: لو React أعاد تركيب الشاشة (StrictMode/Suspense) القيمة تفضل موجودة
  // للقراءة التانية، وبعد أول تركيب فعلي بنستهلكها في effect تحت.
  const [initialTarget] = useState<OpenSection | null>(() => peekOpenSection());
  const [activeTab, setActiveTab] = useState<SettingsTab>(() => tabForOpenSection(initialTarget));
  // لوحتا الأذان وساعات الهدوء تحملان تعديلات لم تُحفظ بعد: بعد أول زيارة نُبقيهما مُحمَّلتين ومخفيتين
  // بدل إلغائهما، كي لا تضيع التعديلات عند التنقل بين التبويبات.
  const [keptTabs, setKeptTabs] = useState<ReadonlySet<SettingsTab>>(() => new Set([tabForOpenSection(initialTarget)]));
  useEffect(() => {
    setKeptTabs(old => (old.has(activeTab) ? old : new Set(old).add(activeTab)));
  }, [activeTab]);
  const [focusTarget, setFocusTarget] = useState<OpenSection | null>(initialTarget);
  const [storageSummary, setStorageSummary] = useState<LocalStorageSummary | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [showPlusModal, setShowPlusModal] = useState(false);
  const [showBackupPlans, setShowBackupPlans] = useState(false);

  const sharedLocation = useCentralLocation();
  const locatedPrayers = usePrayerTimes(
    Boolean(state.prayerLocation) || Boolean(sharedLocation.coords),
    sanitizePrayerLocation(state.prayerLocation),
  );
  const mergedPrayers = {...locatedPrayers.prayers, ...state.prayers};

  const versionRef = useRef<HTMLSpanElement>(null);
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(() => setConfirmReset(false), confirmReset);
  useBackHandler(() => setShowDiagnostics(false), showDiagnostics);

  useEffect(() => {
    void getLocalStorageSummary().then(setStorageSummary);
  }, [state]);

  // بعد أول تركيب فعلي نستهلك الطلب المحفوظ مرة واحدة. لو البطاقة كتبت الطلب بين قراءة الـinitializer
  // وتركيب الـlistener (نافذة صغيرة لكنها موجودة) نطبّقه هنا بدل ما يضيع، وبعدها أي زيارة جديدة تبدأ من «عام».
  useEffect(() => {
    const pending = consumeOpenSection();
    if (!pending) return;
    setFocusTarget(pending);
    setActiveTab(tabForOpenSection(pending));
  }, []);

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

  const reset = async () => {
    // «حذف البيانات المحلية» يمسح كل الطبقات: مفاتيح التخزين، وقواعد IndexedDB، وذاكرات التلاوات.
    let report;
    try {
      report = await deleteAllLocalData();
    } catch {
      setConfirmReset(false);
      notify('تعذر حذف كل البيانات المحلية. أعد المحاولة أو أعد تشغيل التطبيق.');
      return;
    }
    onReplace(createSeed());
    applyTheme(readAppearance(null));
    applyFontScale(readFontScale(null));
    notifyNativePrefsChanged();
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(LOCAL_NOTIFICATIONS_EVENT));
    setConfirmReset(false);
    void getLocalStorageSummary().then(setStorageSummary);
    if (report.failed.length > 0) {
      notify(`حُذف معظم البيانات، وتعذر حذف ${report.failed.length} عنصرًا. أعد المحاولة بعد إغلاق التطبيق وفتحه.`);
      return;
    }
    const parts = [`${report.storageKeys.length} مفتاحًا`, `${report.databases.length} قاعدة`, `${report.caches.length} ذاكرة`];
    notify(`تم حذف البيانات: ${parts.join(' · ')}`);
  };

  const adhanAudioPanel = (
    <div className="settings-section-stack">
      <AdhanPlayer notify={notify}/>
    </div>
  );

  return (
    <div className="settings-hub" dir="rtl">
      <div className="page-intro">
        <h1>الإعدادات والمنبهات</h1>
      </div>

      {/* البند 24: عنوان واحد للشاشة بدل ثلاث صيغ مكررة (كان: «التحكم والتنبيهات»
          فوق «الإعدادات والمنبهات» فوق «الإعدادات» في شريط التنقل)، وسطر توضيحي
          واحد صريح بدل صيغة «ماذا يُنبّهني / كيف يبدو التنبيه» الغامضة.
          التبويبات الخمسة كما هي، ولم يُحذف أي زر. */}
      <p className="muted small settings-concepts">
        «الصوت» يضبط شكل التنبيه، وباقي التبويبات تضبط متى تُنبَّه.
      </p>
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
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sound'}
          className={activeTab === 'sound' ? 'active' : ''}
          onClick={() => setActiveTab('sound')}
        >
          <Volume2 size={16}/> <span aria-hidden="true">الصوت</span><span className="sr-only">الصوت: كيف يبدو التنبيه</span>
        </button>
      </nav>

      {activeTab === 'sound' && (
        <section className="panel notif-settings" aria-label="كيف يبدو التنبيه">
          <h3><Volume2 size={18}/> كيف يبدو التنبيه</h3>
          <SoundPanel notify={notify}/>
        </section>
      )}

      {activeTab === 'general' && (
        <div className="settings-section-stack">
          <section className="panel sub-settings-card" aria-label="باقة الربانيون بلس">
            <div className="sub-settings-row">
              <div>
                <h3><Crown size={18}/> باقة الربانيون بلس</h3>
                <p className="muted">
                  {entitlement.premium
                    ? 'اشتراكك فعّال ومرتبط بحسابك في Google Play — جميع المزايا المتقدمة مفتوحة.'
                    : 'اشتراك عبر حساب Google Play لفتح التخطيط الأسبوعي والشهري، الأهداف غير المحدودة، التسجيل الصوتي للحفظ، وتنزيل التلاوات بدون نت.'}
                </p>
              </div>
              {!entitlement.premium && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => setShowPlusModal(open => !open)}
                >
                  <Crown size={16}/> {showPlusModal ? 'إخفاء الباقات' : 'عرض الباقات'}
                </button>
              )}
            </div>
            {showPlusModal && !entitlement.premium && (
              <SubscriptionPrompt reason="general" onClose={() => setShowPlusModal(false)} />
            )}
          </section>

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

          <FontScalePanel/>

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
            <p className="muted">بياناتك محفوظة محليًا على هذا الجهاز.</p>
            {storageSummary && (
              <div className="hint settings-storage-hint">
                <div><strong>حالة الحفظ الدائم:</strong> {storageSummary.persisted === true ? 'مفعّل على الجهاز' : storageSummary.persisted === false ? 'تخزين محلي قياسي' : 'متاح محليًا'}</div>
                <div><strong>السجلات المحفوظة:</strong> {storageSummary.localKeysCount} سجلًا{storageSummary.usageBytes !== null ? ` · المساحة: ${formatStorageBytes(storageSummary.usageBytes)}` : ''}</div>
              </div>
            )}
            <p className="muted">لا تشمل التسجيلات الصوتية ولا الحزم المنزّلة.</p>
            <div className="settings-backup-actions">
              <button
                type="button"
                className="primary"
                onClick={() => {
                  if (!canBackup) { setShowBackupPlans(true); return; }
                  exportBackup();
                }}
              >
                <Download size={16}/> تصدير نسخة احتياطية
              </button>
              <button
                type="button"
                className="soft-btn"
                onClick={() => {
                  if (!canBackup) { setShowBackupPlans(true); return; }
                  backupFileRef.current?.click();
                }}
              >
                <Upload size={16}/> استيراد نسخة احتياطية
              </button>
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
            {showBackupPlans && !canBackup && (
              <SubscriptionPrompt reason="backup" onClose={() => setShowBackupPlans(false)} />
            )}
            {!confirmReset ? (
              <button type="button" className="outline-danger" onClick={() => setConfirmReset(true)}>
                <RotateCcw size={17}/> حذف البيانات المحلية
              </button>
            ) : (
              <div className="notif-confirm" role="alertdialog" aria-label="تأكيد حذف البيانات المحلية">
                <p className="small">سيُحذف كل ما حفظه التطبيق على هذا الجهاز: بياناتك وتسجيلاتك والتلاوات المنزّلة. لا يمكن التراجع.</p>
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
              <p className="muted">يعمل تطبيق الربانيون محليًا على جهازك بدون حسابات أو إعلانات أو تتبّع، ولا يرسل بياناتك الشخصية لأي خادم.</p>
              <ul className="muted small">
                <li><strong>الموقع:</strong> يُستخدم محليًا لحساب المواقيت والقبلة والمساجد القريبة فقط ولا يُرسَل لأي خادم.</li>
                <li><strong>الميكروفون:</strong> يُستخدم في «سمّع من الذاكرة» عند ضغطك فقط ويبقى التسجيل على جهازك.</li>
                <li><strong>الإنترنت (اختياري):</strong> يُستخدم فقط عند البحث عن مدينة، أو تشغيل التلاوات وبث الحرمين.</li>
              </ul>
              <p className="muted">سياسة الخصوصية الكاملة: <a href="https://alrabbaniyun.com/privacy.html" target="_blank" rel="noopener noreferrer">alrabbaniyun.com/privacy.html</a></p>
              <p className="muted small">مصادر المحتوى والتراخيص: <button type="button" className="link-btn" onClick={onOpenLicenses}>شاشة التراخيص والمصادر</button></p>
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
          onOpenLicenses={onOpenLicenses}
          prayerTimes={mergedPrayers}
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
          الربانيون · إصدار {__APP_VERSION__}
        </span>
      </div>
    </div>
  );
}
