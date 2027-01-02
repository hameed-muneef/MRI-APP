import {useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent} from 'react';
import {useEntitlement, useVisibleGoals} from '../../subscription/useEntitlement';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import {Capacitor} from '@capacitor/core';
import {
  AlarmClock,
  Clock3,
  Crown,
  Globe,
  HardDrive,
  Layers,
  Lock,
  MapPin,
  MoonStar,
  Network,
  Palette,
  Radar,
  RotateCcw,
  UserRound,
  Volume2,
} from 'lucide-react';
import {type State, createSeed, today} from '../../app-state';
import CoachSettingsSection from '../../coach/CoachSettingsSection';
import {
  deleteAllLocalData,
  formatStorageBytes,
  getLocalStorageSummary,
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
import {SETTINGS_TABS, nextSettingsTabIndex, settingsPanelId, settingsTabId, type SettingsTab} from './settings-tabs';
import {AppearancePanel} from '../../AppearanceToggle';
import {FontScalePanel} from '../../FontScalePanel';
import {LanguagePanel} from '../../i18n/LanguageToggle';
import {useLocale} from '../../i18n/locale';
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
  const locale = useLocale();
  const isEn = locale === 'en';
  const entitlement = useEntitlement();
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

  const sharedLocation = useCentralLocation();
  const locatedPrayers = usePrayerTimes(
    Boolean(state.prayerLocation) || Boolean(sharedLocation.coords),
    sanitizePrayerLocation(state.prayerLocation),
  );
  const mergedPrayers = {...locatedPrayers.prayers, ...state.prayers};

  const versionRef = useRef<HTMLSpanElement>(null);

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

  const enablePersistentStorage = async () => {
    const granted = await requestPersistentStorage();
    void getLocalStorageSummary().then(setStorageSummary);
    if (granted === true) notify(isEn ? 'Persistent local storage enabled on this device' : 'تم تثبيت التخزين المحلي الدائم على هذا الجهاز');
    else if (granted === false) notify(isEn ? 'Browser did not grant automatic persistence, but your data remains saved locally.' : 'المتصفح لم يمنح تثبيتًا تلقائيًا للتخزين الدائم، لكن البيانات تبقى محفوظة محليًا.');
    else notify(isEn ? 'Local storage is active on this device' : 'التخزين المحلي يعمل على هذا الجهاز');
  };

  const reset = async () => {
    // «حذف البيانات المحلية» يمسح كل الطبقات: مفاتيح التخزين، وقواعد IndexedDB، وذاكرات التلاوات.
    let report;
    try {
      report = await deleteAllLocalData();
    } catch {
      setConfirmReset(false);
      notify(isEn ? 'Unable to delete all local data. Please retry or restart the app.' : 'تعذر حذف كل البيانات المحلية. أعد المحاولة أو أعد تشغيل التطبيق.');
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
      notify(isEn
        ? `Most data cleared, but ${report.failed.length} items could not be deleted. Reopen the app and retry.`
        : `حُذف معظم البيانات، وتعذر حذف ${report.failed.length} عنصرًا. أعد المحاولة بعد إغلاق التطبيق وفتحه.`);
      return;
    }
    const parts = isEn
      ? [`${report.storageKeys.length} keys`, `${report.databases.length} databases`, `${report.caches.length} caches`]
      : [`${report.storageKeys.length} مفتاحًا`, `${report.databases.length} قاعدة`, `${report.caches.length} ذاكرة`];
    notify(isEn ? `Local data cleared: ${parts.join(' · ')}` : `تم حذف البيانات: ${parts.join(' · ')}`);
  };

  const adhanAudioPanel = (
    <div className="settings-section-stack">
      <AdhanPlayer notify={notify}/>
    </div>
  );

  const selectTab = (tab: SettingsTab) => {
    setFocusTarget(null);
    setActiveTab(tab);
  };

  // Keyboard navigation for the tab strip: arrows follow the visual direction
  // (RTL flips them), Home/End jump to the edges, and tabIndex keeps one tab stop.
  const onTabsKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const index = SETTINGS_TABS.indexOf(activeTab);
    const next = nextSettingsTabIndex(index, SETTINGS_TABS.length, event.key, !isEn);
    if (next === null) return;
    event.preventDefault();
    selectTab(SETTINGS_TABS[next]);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div className="settings-hub">
      <div className="page-intro">
        <h1>{isEn ? 'Settings & Alerts' : 'الإعدادات والمنبهات'}</h1>
      </div>

      {/* البند 24: عنوان واحد للشاشة بدل ثلاث صيغ مكررة (كان: «التحكم والتنبيهات»
          فوق «الإعدادات والمنبهات» فوق «الإعدادات» في شريط التنقل)، وسطر توضيحي
          واحد صريح بدل صيغة «ماذا يُنبّهني / كيف يبدو التنبيه» الغامضة.
          التبويبات الخمسة كما هي، ولم يُحذف أي زر. */}
      <p className="muted small settings-concepts">
        {isEn
          ? '"Sound" controls how alerts sound; the other tabs control when you are notified.'
          : '«الصوت» يضبط شكل التنبيه، وباقي التبويبات تضبط متى تُنبَّه.'}
      </p>
      <nav className="settings-tabs" role="tablist" aria-orientation="horizontal" onKeyDown={onTabsKeyDown} aria-label={isEn ? 'Settings sections' : 'أقسام الإعدادات'}>
        <button
          type="button"
          role="tab"
          id={settingsTabId('general')}
          aria-controls={settingsPanelId('general')}
          aria-selected={activeTab === 'general'}
          tabIndex={activeTab === 'general' ? 0 : -1}
          className={activeTab === 'general' ? 'active' : ''}
          onClick={() => selectTab('general')}
        >
          <Palette size={16}/> <span aria-hidden="true">{isEn ? 'General' : 'عام'}</span><span className="sr-only">{isEn ? 'General: Language, appearance & data' : 'عام: المظهر والبيانات'}</span>
        </button>
        <button
          type="button"
          role="tab"
          id={settingsTabId('alarms')}
          aria-controls={settingsPanelId('alarms')}
          aria-selected={activeTab === 'alarms'}
          tabIndex={activeTab === 'alarms' ? 0 : -1}
          className={activeTab === 'alarms' ? 'active' : ''}
          onClick={() => selectTab('alarms')}
        >
          <AlarmClock size={16}/> <span aria-hidden="true">{isEn ? 'Reminders' : 'المنبهات'}</span><span className="sr-only">{isEn ? 'Alarms & Reminders' : 'المنبهات والتذكيرات'}</span>
        </button>
        <button
          type="button"
          role="tab"
          id={settingsTabId('adhan')}
          aria-controls={settingsPanelId('adhan')}
          aria-selected={activeTab === 'adhan'}
          tabIndex={activeTab === 'adhan' ? 0 : -1}
          className={activeTab === 'adhan' ? 'active' : ''}
          onClick={() => selectTab('adhan')}
        >
          <Clock3 size={16}/> <span aria-hidden="true">{isEn ? 'Adhan' : 'الأذان'}</span><span className="sr-only">{isEn ? 'Adhan & Prayer Times' : 'الأذان والصلوات'}</span>
        </button>
        <button
          type="button"
          role="tab"
          id={settingsTabId('quiet')}
          aria-controls={settingsPanelId('quiet')}
          aria-selected={activeTab === 'quiet'}
          tabIndex={activeTab === 'quiet' ? 0 : -1}
          className={activeTab === 'quiet' ? 'active' : ''}
          onClick={() => selectTab('quiet')}
        >
          <MoonStar size={16}/> <span aria-hidden="true">{isEn ? 'Quiet' : 'الهدوء'}</span><span className="sr-only">{isEn ? 'Quiet hours & notifications' : 'الهدوء والإشعارات'}</span>
        </button>
        <button
          type="button"
          role="tab"
          id={settingsTabId('sound')}
          aria-controls={settingsPanelId('sound')}
          aria-selected={activeTab === 'sound'}
          tabIndex={activeTab === 'sound' ? 0 : -1}
          className={activeTab === 'sound' ? 'active' : ''}
          onClick={() => selectTab('sound')}
        >
          <Volume2 size={16}/> <span aria-hidden="true">{isEn ? 'Sound' : 'الصوت'}</span><span className="sr-only">{isEn ? 'Sound: alert tones & Adhan' : 'الصوت: كيف يبدو التنبيه'}</span>
        </button>
      </nav>

      {activeTab === 'sound' && (
        <section id={settingsPanelId('sound')} role="tabpanel" aria-labelledby={settingsTabId('sound')} tabIndex={0} className="panel notif-settings">
          <h3><Volume2 size={18}/> {isEn ? 'Alert Sounds' : 'كيف يبدو التنبيه'}</h3>
          <SoundPanel notify={notify}/>
        </section>
      )}

      {activeTab === 'general' && (
        <div id={settingsPanelId('general')} role="tabpanel" aria-labelledby={settingsTabId('general')} tabIndex={0} className="settings-section-stack">
          <LanguagePanel/>

          {/* كارت الاشتراك يظهر فقط حين يكون البيع مفعّلًا في هذا البناء. في مرحلة التجربة
              كل المزايا مفتوحة للجميع، ولا يُعرض أي شيء يوحي بوجود اشتراك أو شراء. */}
          {entitlement.enforced && (
          <section className="panel sub-settings-card" aria-label={isEn ? 'Al-Rabbaniyyun Plus' : 'باقة الربانيون بلس'}>
            <div className="sub-settings-row">
              <div>
                <h3><Crown size={18}/> {isEn ? 'Al-Rabbaniyyun Plus' : 'باقة الربانيون بلس'}</h3>
                <p className="muted">
                  {entitlement.premium
                    ? (isEn
                        ? 'Your subscription is active via Google Play — all Plus features are unlocked.'
                        : 'اشتراكك فعّال ومرتبط بحسابك في Google Play — جميع المزايا المتقدمة مفتوحة.')
                    : (isEn
                        ? 'Subscribe via Google Play to unlock Weekly & Monthly Planners, unlimited goals, voice Hifz recording, and offline Quran audio downloads.'
                        : 'اشتراك عبر حساب Google Play لفتح التخطيط الأسبوعي والشهري، الأهداف غير المحدودة، التسجيل الصوتي للحفظ، وتنزيل التلاوات بدون نت.')}
                </p>
              </div>
              {!entitlement.premium && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => setShowPlusModal(open => !open)}
                >
                  <Crown size={16}/> {showPlusModal ? (isEn ? 'Hide Plans' : 'إخفاء الباقات') : (isEn ? 'View Plans' : 'عرض الباقات')}
                </button>
              )}
            </div>
            {showPlusModal && !entitlement.premium && (
              <SubscriptionPrompt reason="general" onClose={() => setShowPlusModal(false)} />
            )}
          </section>
          )}

          <CoachSettingsSection coachSettings={state.coachSettings} onCoachSettings={coachSettings => onReplace({...state, coachSettings})}/>
          {!LOCAL_ONLY && onOpenProfile && (
            <section className="panel">
              <h3><UserRound size={18}/> {isEn ? 'Profile & Account Settings' : 'الملف الشخصي وإعدادات الحساب'}</h3>
              <button type="button" className="primary" onClick={onOpenProfile}>
                <Globe size={17}/> {isEn ? 'Open Account' : 'فتح حسابي'}
              </button>
            </section>
          )}

          <AppearancePanel/>

          <FontScalePanel/>

          <section className="panel">
            <h3><MapPin size={18}/> {isEn ? 'Location' : 'الموقع'}</h3>
            <LocationPermissionPanel
              notify={notify}
              prayerLocation={state.prayerLocation}
              onPrayerLocation={(prayerLocation) => onReplace({ ...state, prayerLocation })}
            />
          </section>


          <section className="panel">
            <h3><HardDrive size={18}/> {isEn ? 'Local Storage & Data' : 'التخزين المحلي والبيانات'}</h3>
            <p className="muted">{isEn ? 'Your data is stored privately on this device.' : 'بياناتك محفوظة محليًا على هذا الجهاز.'}</p>
            {storageSummary && (
              <div className="hint settings-storage-hint">
                <div><strong>{isEn ? 'Persistent storage:' : 'حالة الحفظ الدائم:'}</strong> {storageSummary.persisted === true ? (isEn ? 'Enabled on device' : 'مفعّل على الجهاز') : storageSummary.persisted === false ? (isEn ? 'Standard local storage' : 'تخزين محلي قياسي') : (isEn ? 'Available locally' : 'متاح محليًا')}</div>
                <div><strong>{isEn ? 'Saved records:' : 'السجلات المحفوظة:'}</strong> {isEn ? `${storageSummary.localKeysCount} records` : `${storageSummary.localKeysCount} سجلًا`}{storageSummary.usageBytes !== null ? (isEn ? ` · Space: ${formatStorageBytes(storageSummary.usageBytes, true)}` : ` · المساحة: ${formatStorageBytes(storageSummary.usageBytes)}`) : ''}</div>
              </div>
            )}
            {storageSummary?.persisted !== true && (
              <div className="settings-backup-actions">
                <button type="button" className="soft-btn" onClick={() => void enablePersistentStorage()}>{isEn ? 'Enable Persistent Storage' : 'تثبيت التخزين الدائم'}</button>
              </div>
            )}
            {!confirmReset ? (
              <button type="button" className="outline-danger" onClick={() => setConfirmReset(true)}>
                <RotateCcw size={17}/> {isEn ? 'Delete Local Data' : 'حذف البيانات المحلية'}
              </button>
            ) : (
              <div className="notif-confirm" role="alertdialog" aria-label={isEn ? 'Confirm deleting local data' : 'تأكيد حذف البيانات المحلية'}>
                <p className="small">{isEn ? 'This permanently deletes all data saved by the app on this device, including recordings and offline recitations.' : 'سيُحذف كل ما حفظه التطبيق على هذا الجهاز: بياناتك وتسجيلاتك والتلاوات المنزّلة. لا يمكن التراجع.'}</p>
                <div className="settings-confirm-actions">
                  <button type="button" className="outline-danger" onClick={reset}>{isEn ? 'Confirm Permanent Delete' : 'تأكيد الحذف النهائي'}</button>
                  <button type="button" className="soft-btn" onClick={() => setConfirmReset(false)}>{isEn ? 'Cancel' : 'إلغاء'}</button>
                </div>
              </div>
            )}
          </section>

          <InstallGuidePanel/>

          {!Capacitor.isNativePlatform() && (
            <section className="panel" aria-label={isEn ? 'Project Architecture (Archify)' : 'معمارية المشروع (Archify)'}>
              <h3><Network size={18}/> {isEn ? 'Project Architecture (Archify)' : 'معمارية المشروع (Archify)'}</h3>
              <p className="muted">
                {isEn
                  ? 'Explore the interactive system diagram, 3D dependency Atlas, and static code analysis for all 324 TypeScript modules.'
                  : 'استعرض مخطط البنية التفاعلي وأطلس الاعتماديات ثلاثي الأبعاد وتحليل الكود الكامل لـ 324 وحدة برمجية.'}
              </p>
              <div className="settings-backup-actions">
                <button
                  type="button"
                  className="soft-btn"
                  onClick={() => window.dispatchEvent(new CustomEvent('rb:open-archify', {detail: 'analysis'}))}
                >
                  <Radar size={16} aria-hidden="true"/> {isEn ? 'Code Analysis & 3D Atlas' : 'أطلس الكود والتحليل (3D)'}
                </button>
                <button
                  type="button"
                  className="soft-btn"
                  onClick={() => window.dispatchEvent(new CustomEvent('rb:open-archify', {detail: 'architecture'}))}
                >
                  <Layers size={16} aria-hidden="true"/> {isEn ? 'Architecture Diagram' : 'مخطط البنية التفاعلي'}
                </button>
              </div>
            </section>
          )}

          <details className="panel settings-collapsible">
            <summary><Lock size={18}/> {isEn ? 'Privacy & Content Sources' : 'الخصوصية ومصادر المحتوى'}</summary>
            <div className="settings-collapsible-body">
              <p className="muted">{isEn ? 'Al-Rabbaniyyun works locally on your device with no accounts, no ads, and no tracking. Your personal data is never stored on our servers.' : 'يعمل تطبيق الربانيون محليًا على جهازك بدون حسابات أو إعلانات أو تتبّع، ولا تُخزَّن بياناتك الشخصية على خوادمنا.'}</p>
              <ul className="muted small">
                <li><strong>{isEn ? 'Location:' : 'الموقع:'}</strong> {isEn ? 'Prayer times, Qibla, and nearby mosques are calculated on-device and keep working offline. When online, saved coordinates are sent anonymously to BigDataCloud (with Open-Meteo as timezone fallback) only to correct the city name, country, and timezone; manually chosen cities are never changed.' : 'تُحسب المواقيت والقبلة والمساجد القريبة على جهازك وتبقى تعمل بدون إنترنت. عند توفّر الإنترنت تُرسَل الإحداثيات المحفوظة بشكل مجهول إلى BigDataCloud (وOpen-Meteo كاحتياطي للمنطقة الزمنية) لتصحيح اسم المدينة والدولة والمنطقة الزمنية فقط؛ ولا تُستبدل المدينة المختارة يدويًا أبدًا.'}</li>
                <li><strong>{isEn ? 'Microphone:' : 'الميكروفون:'}</strong> {isEn ? 'Used only when you tap Recite from Memory; recordings stay privately on your device.' : 'يُستخدم في «سمّع من الذاكرة» عند ضغطك فقط ويبقى التسجيل على جهازك.'}</li>
                <li><strong>{isEn ? 'Internet (optional):' : 'الإنترنت (اختياري):'}</strong> {isEn ? 'Used for city search, optional location self-correction, online Quran recitations, and Haramain Live streams.' : 'يُستخدم عند البحث عن مدينة، أو التصحيح التلقائي للموقع، أو تشغيل التلاوات وبث الحرمين.'}</li>
              </ul>
              <p className="muted">{isEn ? 'Full Privacy Policy: ' : 'سياسة الخصوصية الكاملة: '}<a href="https://alrabbaniyun.com/privacy.html" target="_blank" rel="noopener noreferrer">alrabbaniyun.com/privacy.html</a></p>
              <p className="muted small">{isEn ? 'Content Sources & Licenses: ' : 'مصادر المحتوى والتراخيص: '}<button type="button" className="link-btn" onClick={onOpenLicenses}>{isEn ? 'Open Licenses & Sources' : 'شاشة التراخيص والمصادر'}</button></p>
            </div>
          </details>
        </div>
      )}

      {activeTab === 'alarms' && (
        <div id={settingsPanelId('alarms')} role="tabpanel" aria-labelledby={settingsTabId('alarms')} tabIndex={0}>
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
            dayPlan: state.dayPlans?.[today()],
            prayers: mergedPrayers,
          }}
        />
        </div>
      )}

      {(activeTab === 'adhan' || keptTabs.has('adhan')) && (
        <div id={settingsPanelId('adhan')} role="tabpanel" aria-labelledby={settingsTabId('adhan')} tabIndex={0} hidden={activeTab !== 'adhan'}>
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
        <div id={settingsPanelId('quiet')} role="tabpanel" aria-labelledby={settingsTabId('quiet')} tabIndex={0} hidden={activeTab !== 'quiet'}>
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
          {isEn ? `Al-Rabbaniyyun · Version ${__APP_VERSION__}` : `الربانيون · إصدار ${__APP_VERSION__}`}
        </span>
      </div>
    </div>
  );
}
