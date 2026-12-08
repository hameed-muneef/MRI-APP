// قوقعة الواجهة (PR-21): الشريط الجانبي، الشريط العلوي، شريط التنقل السفلي،
// التذييل، وشريط عدم الاتصال، والرسائل القصيرة. تُستقبل ككائن واحد بدل عشرات
// الـprops، والمحتوى يُمرَّر كأبناء. لا منطق هنا: عرض فقط.
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {ArrowRight, Check, CreditCard, Settings2, ShieldCheck, UserRound, WifiOff} from 'lucide-react';
import {AppearanceToggle} from '../../AppearanceToggle';
import {LanguageToggle} from '../../i18n/LanguageToggle';
import {useT} from '../../i18n/locale';
import {InstallAppButton} from '../../InstallApp';
import NotificationCenter from '../../views/NotificationCenter';
import LiveNotifications from '../../notifications/LiveNotifications';
import MiniAudioPlayer from '../../components/MiniAudioPlayer';
import ScrollToTopFab from '../../components/ScrollToTopFab';
import {InternetBadge} from '../../online';
import {displayName} from '../../user-profile';
import {MOBILE_SECTIONS, NAV_SECTIONS, isSectionActive} from '../../navigation/sections';
import {sectionOfView} from '../../section-theme';
import {authClient} from '../../auth';
import {LOCAL_ONLY} from '../../config';
import type {AppShellContext} from './app-shell-context';

export function AppShell({shell, canRenderView, children}: {shell: AppShellContext; canRenderView: boolean; children: ReactNode}) {
  const {view, navigate, navigateBack, user, admin, profile, state, notify, syncStatus, retrySync, isOnline, toast, openAudioCategory, crumbs, onLeave} = shell;
  const {locale, t} = useT();
  const isEn = locale === 'en';
  const isHome = view === 'home';
  // عنوان متحرك في الشريط العلوي: بيظهر لما عنوان الصفحة (<h1>) يطلع فوق الشريط،
  // فمفيش عنوان مكرر على الشاشة في أي لحظة. العنصر موجود دايمًا (شفافية بس) عشان
  // ارتفاع الشريط ما يتغيّرش وما يحصلش قفزة.
  const titleShownRef = useRef(false);
  const [titleShown, setTitleShown] = useState(false);
  useEffect(() => {
    if (isHome) { titleShownRef.current = false; setTitleShown(false); return; }
    let raf = 0;
    const measure = () => {
      raf = 0;
      const h1 = document.querySelector('#main-content h1');
      const header = document.querySelector('header.topbar');
      if (!h1 || !header) {
        if (titleShownRef.current) { titleShownRef.current = false; setTitleShown(false); }
        return;
      }
      const edge = header.getBoundingClientRect().bottom;
      const bottom = h1.getBoundingClientRect().bottom;
      // هامش ١٢px بين الإظهار والإخفاء عشان مايرفرفش عند الحد.
      const next = titleShownRef.current ? bottom < edge + 12 : bottom < edge - 2;
      if (next !== titleShownRef.current) { titleShownRef.current = next; setTitleShown(next); }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [view, isHome]);
  // إشعار عدم الاتصال مؤقت: يظهر عند انقطاع الاتصال ويختفي بعد 5 ثوانٍ،
  // ولا يظهر إطلاقًا في شاشة المصحف (القراءة والتمرير التلقائي) — انظر ui-hardening.css.
  const [offlineNotice, setOfflineNotice] = useState(false);
  useEffect(() => {
    if (isOnline) { setOfflineNotice(false); return; }
    setOfflineNotice(true);
    const timer = window.setTimeout(() => setOfflineNotice(false), 5000);
    return () => window.clearTimeout(timer);
  }, [isOnline]);

  return (
    <div className="app">
      <a className="skip-link" href="#main-content">{isEn ? t('nav.skipToContent') : 'تخطّي إلى المحتوى'}</a>
      <aside className="sidebar">
        <button className="brand" onClick={() => navigate('home')}>
          <span className="brand-mark">
            <img src="/brand/book-mark.svg" alt="" />
          </span>
          <span>
            <strong>{isEn ? 'Al-Rabbaniyyun' : 'الرَّبَّانِيُّون'}</strong>
            <small>{isEn ? 'Guided by Quran & Sunnah' : 'على هدي الكتاب والسنة'}</small>
          </span>
        </button>
        <div className="side-label">{isEn ? 'Your Journey' : 'مسيرتك'}</div>
        <nav aria-label={t('nav.primaryLabel')}>
          {NAV_SECTIONS.map(section => {
            const Icon = section.icon;
            return (
              <button
                key={section.id}
                type="button"
                data-section={section.section}
                className={isSectionActive(section, view) ? 'active' : ''}
                aria-current={isSectionActive(section, view) ? 'page' : undefined}
                onClick={() => navigate(section.id)}
              >
                <Icon size={19} />
                {isEn ? section.labelEn : section.label}
                {section.id === 'haramain' && <InternetBadge compact />}
              </button>
            );
          })}
        </nav>
        <div className="side-bottom">
          {!LOCAL_ONLY && (
            <button onClick={() => navigate('profile')}>
              <UserRound size={18} /> {isEn ? 'Profile' : (user ? 'حسابي' : 'الملف الشخصي')}
            </button>
          )}
          {!LOCAL_ONLY && (
            <button onClick={() => navigate('paymentHistory')}>
              <CreditCard size={18} /> {isEn ? 'Billing History' : 'سجل الدفع'}
            </button>
          )}
          <button onClick={() => navigate('settings')}>
            <Settings2 size={18} /> {t('nav.settings')}
          </button>
          {!LOCAL_ONLY && (
            <button
              className="session-button"
              onClick={async () => {
                if (user) await authClient?.auth.signOut();
                else onLeave();
              }}
            >
              {isEn ? (user ? 'Sign Out' : 'Back to Sign In') : (user ? 'تسجيل الخروج' : 'العودة إلى صفحة الدخول')}
            </button>
          )}
          <p lang="ar" data-no-translate="true">
            ﴿وَلَٰكِنْ كُونُوا رَبَّانِيِّينَ﴾
            <br />
            <span>{isEn ? 'Ali Imran: 79' : 'آل عمران: 79'}</span>
          </p>
        </div>
      </aside>

      <main data-section={sectionOfView(view)} className="main">
        <header className={`topbar ${isHome ? 'is-home' : 'is-inner'}`}>
          <div className={`crumb${titleShown ? ' is-scrolled' : ''}`}>
            {!isHome && (
              <button
                type="button"
                className="icon-btn topbar-back"
                onClick={navigateBack}
                aria-label={isEn ? 'Go back to previous page' : 'العودة إلى الصفحة السابقة'}
                title={t('common.back')}
              >
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="crumb-home"
              onClick={() => navigate('home')}
              aria-label={isEn ? 'Back to Home' : 'العودة إلى الرئيسية'}
            >
              <span className="topbar-brand-mark" aria-hidden="true">
                <img src="/brand/book-mark.svg" alt="" />
              </span>
              <span className="topbar-brand-text">
                <span className="topbar-brand-name" dir="rtl" lang="ar" data-no-translate="true">الرَّبَّانِيُّون</span>
                {isHome && <span className="topbar-brand-sub">{isEn ? 'Guided by Quran & Sunnah' : 'على هدي الكتاب والسنة'}</span>}
              </span>
            </button>
            {!isHome && <strong className="crumb-current">{crumbs[view]}</strong>}
          </div>

          <div className="top-actions">
            {admin && (
              <a className="admin-entry" href="/admin">
                <ShieldCheck size={15} aria-hidden="true" />
                <span>{isEn ? 'Admin' : 'الإدارة'}</span>
              </a>
            )}
            {user && (
              <div className="top-date">
                {syncStatus === 'offline' ? (
                  <button type="button" className="cloud-status offline" onClick={retrySync}>
                    {isEn ? 'Offline · Retry' : 'تعذر الاتصال · إعادة'}
                  </button>
                ) : (
                  <span className={'cloud-status ' + syncStatus}>
                    {isEn
                      ? (syncStatus === 'saved' ? 'Saved to cloud' : 'Saving…')
                      : (syncStatus === 'saved' ? 'محفوظ في السحابة' : 'جارٍ الحفظ…')}
                  </span>
                )}
              </div>
            )}
            {(user || LOCAL_ONLY) && <InstallAppButton />}
            <LiveNotifications
              prayers={{...((profile?.prayer_settings?.times as Record<string, string> | undefined) ?? {}), ...state.prayers}}
              prayerLocation={state.prayerLocation}
              passages={state.quran?.passages ?? []}
              tasks={state.tasks}
              goals={state.goals}
              taskSchedules={state.taskSchedules ?? {}}
              dayPlan={state.dayPlan}
              onToast={notify}
            />
            {user && (
              <button
                type="button"
                className="user-chip"
                onClick={() => navigate('profile')}
                aria-label={isEn ? `Account: ${displayName(profile, user.email)}` : `حسابي: ${displayName(profile, user.email)}`}
                title={isEn ? `Account: ${displayName(profile, user.email)}` : `حسابي: ${displayName(profile, user.email)}`}
              >
                <span className="user-chip-avatar" aria-hidden="true">
                  {displayName(profile, user.email).trim().charAt(0)}
                </span>
                <span className="user-chip-name">{displayName(profile, user.email)}</span>
              </button>
            )}
            <div className="top-actions-pill">
              {(user || LOCAL_ONLY) && <LanguageToggle />}
              {(user || LOCAL_ONLY) && <AppearanceToggle />}
              <NotificationCenter user={user} profile={profile} onNavigate={navigate} />
              <button
                type="button"
                className={`icon-btn topbar-settings${view === 'settings' ? ' active' : ''}`}
                aria-label={t('nav.settings')}
                title={t('nav.settings')}
                aria-current={view === 'settings' ? 'page' : undefined}
                onClick={() => navigate('settings')}
              >
                <Settings2 size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <div className="content" id="main-content" tabIndex={-1}>{children}</div>
        <ScrollToTopFab enabled={canRenderView} />
        <footer>{isEn ? '© 2026 Al-Rabbaniyyun — All rights reserved' : '© 2026 الربانيون — جميع الحقوق محفوظة '}</footer>
      </main>

      {offlineNotice && (
        <div className="offline-pill" role="status" aria-live="polite">
          <WifiOff size={14} aria-hidden="true" />
          <span>{isEn ? 'Offline mode · Local storage active' : 'وضع عدم الاتصال · التخزين المحلي نشط'}</span>
        </div>
      )}
      {toast && (
        <div className="toast" role="status" aria-live="polite" aria-atomic="true">
          <Check size={16} aria-hidden="true" />
          {toast}
        </div>
      )}
      <MiniAudioPlayer onOpenCategory={openAudioCategory} />
      <nav className="mobile-nav" aria-label={t('nav.mobileLabel')}>
        {MOBILE_SECTIONS.map(section => {
          const Icon = section.icon;
          const on = isSectionActive(section, view);
          const full = isEn ? section.labelEn : section.label;
          const compact = isEn ? section.shortLabelEn : section.shortLabel;
          return (
            <button
              key={section.id}
              type="button"
              data-section={section.section}
              aria-label={full}
              className={on ? 'active' : ''}
              aria-current={on ? 'page' : undefined}
              onClick={() => navigate(section.id)}
            >
              <Icon size={20} aria-hidden="true" />
              <span className="mnav-label">{compact}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
