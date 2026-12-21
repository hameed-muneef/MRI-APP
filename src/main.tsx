// يجب أن يسبق أي استيراد آخر: يوقف JIT في Zod قبل بناء المخططات.
import './zod-csp';
import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import ErrorBoundary from './ErrorBoundary';
import {installHasMarkers} from './lib/legacy-has';
import './styles.css';
import './day-planner.css';
import './design-system.css';
import './strong-goals.css';
import './brand-identity.css';
import './section-theme.css';
import './premium-theme.css';
import './dark-auto-sweep.css';
// أنماط قسم «من الحرمين الشريفين» (بث علولاء الرسمي) — عامة لأن القسم يُحمَّل كسولًا.
import './haramain.css';
// profile.css يحمل أنماط `.user-chip` في الشريط العلوي (شل التطبيق) — لا يجوز
// تركها في chunk كسول لـ ProfileView وإلا ظهر الزر بتنسيق المتصفح الافتراضي.
import './profile.css';
// Must load last: this is the single semantic theme boundary for all shared UI.
import './theme-engine.css';
import './online.css';
import './quran-font.css';
import './mushaf.css';
import './qibla.css';
import './mosques.css';
import './audio.css';
import './ui-hardening.css';
import './home-cards.css';
import './daytime-palette.css';
import './tasks-nextup.css';
import './design-tokens.css';
import './home-premium.css';
import './accent-cards.css';
import './type-scale.css';
import './palette-cool.css';
import './home-today-cards.css';
import './home-unified-cards.css';
import './styles/home-tokens.css';
import './styles/home-refinement.css';
import './styles/hayati-refinement.css';
import './mosques-redesign.css';
import './styles/topbar.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/500.css';
import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import './styles/typography.css';
import './touch-targets.css';
import './styles/topbar-brand-a.css';
import './styles/a11y-mobile-polish.css';
import './styles/ux-refactor.css';
import './styles/master-theme.css';
import './i18n/ltr.css';
import {installSectionTheme} from './section-theme';
import {installAppearance} from './appearance';
import {installFontScale} from './font-scale';
import {installLocale} from './i18n/locale';
import {installGlobalErrorCapture} from './telemetry';
import {runSeedCleanupMigration} from './lib/seed-cleanup-migration';
// تسجيل service worker مع تحديث تلقائي (إعادة تحميل واحدة عند جاهزية نسخة جديدة).
import './sw-register';
installSectionTheme();
installAppearance();
installFontScale();
installLocale();
// ترحيل لمرة واحدة عند التحديث: يزيل العناصر التجريبية/الافتراضية القديمة قبل رسم الواجهة.
runSeedCleanupMigration();
// نحتفظ بدالة التنظيف: إعادة تقييم الوحدة في التطوير (HMR) بتفك المستمعين
// قبل ما تسجّلهم من جديد، فما بتتراكمش مستمعات مكررة.
const uninstallGlobalErrorCapture = installGlobalErrorCapture();
if (import.meta.hot) import.meta.hot.dispose(uninstallGlobalErrorCapture);
// أصناف بديل :has() تُحسب قبل أول رسم، ثم تُحدَّث عند تبديل الشاشات (WebView قديم فقط يحتاجها).
installHasMarkers();
createRoot(document.getElementById('root')!).render(<React.StrictMode><ErrorBoundary><App/></ErrorBoundary></React.StrictMode>);
