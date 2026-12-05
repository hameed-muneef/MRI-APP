// قوقعة الواجهة (PR-21): الشريط الجانبي، الشريط العلوي، شريط التنقل السفلي،
// التذييل، وشريط عدم الاتصال، والرسائل القصيرة. تُستقبل ككائن واحد بدل عشرات
// الـprops، والمحتوى يُمرَّر كأبناء. لا منطق هنا: عرض فقط.
import {useEffect, useState, type ReactNode} from 'react';
import {ArrowRight, Check, ChevronLeft, CreditCard, Settings2, ShieldCheck, UserRound, WifiOff} from 'lucide-react';
import {AppearanceToggle} from '../../AppearanceToggle';
import {InstallAppButton} from '../../InstallApp';
import NotificationCenter from '../../views/NotificationCenter';
import LiveNotifications from '../../notifications/LiveNotifications';
import MiniAudioPlayer from '../../components/MiniAudioPlayer';
import ScrollToTopFab from '../../components/ScrollToTopFab';
import {InternetBadge} from '../../online';
import {displayName} from '../../user-profile';
import {hijriDate} from '../../hijri';
import {MOBILE_SECTIONS, NAV_SECTIONS, isSectionActive} from '../../navigation/sections';
import {sectionOfView} from '../../section-theme';
import {authClient} from '../../auth';
import {LOCAL_ONLY} from '../../config';
import type {AppShellContext} from './app-shell-context';

function todayWeekdayAr(): string {
  try {
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {weekday: 'long'}).format(new Date());
  } catch {
    return '';
  }
}

export function AppShell({shell, canRenderView, children}: {shell: AppShellContext; canRenderView: boolean; children: ReactNode}) {
  const {view, navigate, navigateBack, user, admin, profile, state, notify, syncStatus, retrySync, isOnline, toast, openAudioCategory, crumbs, onLeave} = shell;
  const isHome = view === 'home';
  // إشعار عدم الاتصال مؤقت: يظهر عند انقطاع الاتصال ويختفي بعد 5 ثوانٍ،
  // ولا يظهر إطلاقًا في شاشة المصحف (القراءة والتمرير التلقائي) — انظر ui-hardening.css.
  const [offlineNotice, setOfflineNotice] = useState(false);
  useEffect(() => {
    if (isOnline) { setOfflineNotice(false); return; }
    setOfflineNotice(true);
    const timer = window.setTimeout(() => setOfflineNotice(false), 5000);
    return () => window.clearTimeout(timer);
  }, [isOnline]);
  const hijri = hijriDate(new Date());
  const weekday = todayWeekdayAr();

  return (
    <div className="app">
      <a className="skip-link" href="#main-content">تخطّي إلى المحتوى</a>
      <aside className="sidebar">
        <button className="brand" onClick={() => navigate('home')}>
          <span className="brand-mark">
            <img src="/brand/book-mark.svg" alt="" />
          </span>
          <span>
            <strong>الرَّبَّانِيُّون</strong>
            <small>على هدي الكتاب والسنة</small>
          </span>
        </button>
        <div className="side-label">مسيرتك</div>
        <nav>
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
                {section.label}
                {section.id === 'haramain' && <InternetBadge compact />}
              </button>
            );
          })}
        </nav>
        <div className="side-bottom">
          {!LOCAL_ONLY && (
            <button onClick={() => navigate('profile')}>
              <UserRound size={18} /> {user ? 'حسابي' : 'الملف الشخصي'}
            </button>
          )}
          {!LOCAL_ONLY && (
            <button onClick={() => navigate('paymentHistory')}>
              <CreditCard size={18} /> سجل الدفع
            </button>
          )}
          <button onClick={() => navigate('settings')}>
            <Settings2 size={18} /> الإعدادات
          </button>
          {!LOCAL_ONLY && (
            <button
              className="session-button"
              onClick={async () => {
                if (user) await authClient?.auth.signOut();
                else onLeave();
              }}
            >
              {user ? 'تسجيل الخروج' : 'العودة إلى صفحة الدخول'}
            </button>
          )}
          <p>
            ﴿وَلَٰكِنْ كُونُوا رَبَّانِيِّينَ﴾
            <br />
            <span>آل عمران: 79</span>
          </p>
        </div>
      </aside>

      <main data-section={sectionOfView(view)} className="main">
        <header className={`topbar ${isHome ? 'is-home' : 'is-inner'}`}>
          <div className="crumb">
            {!isHome && (
              <button
                type="button"
                className="icon-btn topbar-back"
                onClick={navigateBack}
                aria-label="العودة إلى الصفحة السابقة"
                title="رجوع"
              >
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="crumb-home"
              onClick={() => navigate('home')}
              aria-label="العودة إلى الرئيسية"
            >
              <span className="topbar-brand-mark" aria-hidden="true">
                <img src="/brand/book-mark.svg" alt="" />
              </span>
              <span className="topbar-brand-text">
                <span className="topbar-brand-name">الرَّبَّانِيُّون</span>
                {isHome && <span className="topbar-brand-sub">على هدي الكتاب والسنة</span>}
              </span>
            </button>
            {!isHome && (
              <>
                <ChevronLeft className="crumb-sep" size={14} aria-hidden="true" />
                <strong className="crumb-current">{crumbs[view]}</strong>
              </>
            )}
          </div>

          {!isHome && hijri && (
            <div className="topbar-date-context" aria-label="التاريخ الهجري اليوم">
              {weekday && <span>{weekday}</span>}
              {weekday && <span className="topbar-date-sep" aria-hidden="true">·</span>}
              <span className="topbar-date-hijri">{hijri}</span>
            </div>
          )}

          <div className="top-actions">
            {admin && (
              <a className="admin-entry" href="/admin">
                <ShieldCheck size={15} aria-hidden="true" />
                <span>الإدارة</span>
              </a>
            )}
            {user && (
              <div className="top-date">
                {syncStatus === 'offline' ? (
                  <button type="button" className="cloud-status offline" onClick={retrySync}>
                    تعذر الاتصال · إعادة
                  </button>
                ) : (
                  <span className={'cloud-status ' + syncStatus}>
                    {syncStatus === 'saved' ? 'محفوظ في السحابة' : 'جارٍ الحفظ…'}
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
                aria-label={`حسابي: ${displayName(profile, user.email)}`}
                title={`حسابي: ${displayName(profile, user.email)}`}
              >
                <span className="user-chip-avatar" aria-hidden="true">
                  {displayName(profile, user.email).trim().charAt(0)}
                </span>
                <span className="user-chip-name">{displayName(profile, user.email)}</span>
              </button>
            )}
            <div className="top-actions-pill">
              {(user || LOCAL_ONLY) && <AppearanceToggle />}
              <NotificationCenter user={user} profile={profile} onNavigate={navigate} />
              <button
                type="button"
                className={`icon-btn topbar-settings${view === 'settings' ? ' active' : ''}`}
                aria-label="الإعدادات"
                title="الإعدادات"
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
        <footer>© 2026 الربانيون — جميع الحقوق محفوظة </footer>
      </main>

      {offlineNotice && (
        <div className="offline-pill" role="status" aria-live="polite">
          <WifiOff size={14} aria-hidden="true" />
          <span>وضع عدم الاتصال · التخزين المحلي نشط</span>
        </div>
      )}
      {toast && (
        <div className="toast" role="status" aria-live="polite" aria-atomic="true">
          <Check size={16} aria-hidden="true" />
          {toast}
        </div>
      )}
      <MiniAudioPlayer onOpenCategory={openAudioCategory} />
      <nav className="mobile-nav" aria-label="التنقل السفلي">
        {MOBILE_SECTIONS.map(section => {
          const Icon = section.icon;
          const on = isSectionActive(section, view);
          return (
            <button
              key={section.id}
              type="button"
              data-section={section.section}
              aria-label={section.label}
              className={on ? 'active' : ''}
              aria-current={on ? 'page' : undefined}
              onClick={() => navigate(section.id)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{section.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
