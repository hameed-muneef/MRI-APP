import { readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {VitePWA} from 'vite-plugin-pwa';
import {quranAssetRevision} from './scripts/quran-revision.mjs';
// توسيع :is()/:where()/:not(a, b) إلى محددات قديمة يفهمها WebView على Android 9 (Chrome 69)،
// وإلا تُسقط هذه القواعد بالكامل فينكسر التخطيط. التفاصيل في scripts/expand-selectors.mjs.
import {expandCssSelectors} from './scripts/expand-selectors.mjs';
// :has() غير مدعوم قبل Chrome 105، فبيتحول لصنف يضيفه src/lib/legacy-has.ts وقت التشغيل.
import {transformHas} from './scripts/legacy-has.mjs';
// clamp()/min()/max() غير مدعومة قبل Chrome 79: نضيف قيمة احتياطية ثابتة قبلها.
import {addValueFallbacks} from './scripts/legacy-values.mjs';

// public/assets/aistudio and public/play-store hold raw upload/store assets nothing references at runtime. Keep them in the repo but out of dist (web build and APK).
const stripChatUploadsPlugin = {
  name: 'strip-aistudio-uploads',
  closeBundle() {
    try {
      rmSync(resolve(process.cwd(), 'dist', 'assets', 'aistudio'), { recursive: true, force: true });
      rmSync(resolve(process.cwd(), 'dist', 'play-store'), { recursive: true, force: true });
    } catch { /* ignore */ }
  },
};
const legacySelectorPlugin = {
  name: 'legacy-selector-expand',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!id.endsWith('.css')) return null;
    const expanded = expandCssSelectors(code);
    const withHas = transformHas(expanded).css;
    const next = addValueFallbacks(withHas).css;
    return next === code ? null : {code: next, map: null};
  },
};
// مصدر الإصدار الوحيد هو package.json؛ يُحقن في الشيفرة وقت البناء ويقرأه اختبار tests/version-consistency.test.mjs.
const appVersion = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')).version as string;

export default defineConfig({
  define: {__APP_VERSION__: JSON.stringify(appVersion)},
  plugins:[react(),legacySelectorPlugin,stripChatUploadsPlugin,VitePWA({
  registerType:'autoUpdate',
  // لاحقنة تسجيل تلقائية: التسجيل يدوي في src/sw-register.ts مع إعادة تحميل تلقائية
  // عند جاهزية النسخة الجديدة (controllerchange) بدل إجبار المستخدم على refresh يدوي.
  injectRegister:null,
  workbox: {
    skipWaiting: true,
    clientsClaim: true,
    cleanupOutdatedCaches: true,
    maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
    // المراجعة بتتحسب من محتوى الملف وقت البناء (scripts/quran-revision.mjs)، مش نص مكتوب بالإيد:
    // أي تغيير في نص القرآن لازم يغيّرها وإلا الكاش يفضل يخدم النص القديم.
    additionalManifestEntries: [{url:'/quran/quran-hafs-uthmani.json',revision:quranAssetRevision()}],
    // الملفات الضخمة (كتب الحديث ~18MB، نص القرآن، نص الكتب) تُستثنى من التخزين المسبق
    // وتُخزَّن عند الطلب بدلًا من ذلك — كي لا يُعطّل تثبيت نسخة جديدة حتى تنزل كلًّا منها.
    runtimeCaching:[
      {urlPattern:({url})=>url.pathname.startsWith('/quran/'),handler:'StaleWhileRevalidate',options:{cacheName:'rabbani-quran-data',expiration:{maxEntries:8,maxAgeSeconds:60*60*24*30}}},
      {urlPattern:({url})=>url.pathname.startsWith('/hadith/'),handler:'StaleWhileRevalidate',options:{cacheName:'rabbani-hadith-data',expiration:{maxEntries:8,maxAgeSeconds:60*60*24*30}}},
      {urlPattern:({url})=>url.pathname.startsWith('/data/'),handler:'StaleWhileRevalidate',options:{cacheName:'rabbani-mosque-data',expiration:{maxEntries:24,maxAgeSeconds:60*60*24*90}}},
      {urlPattern:({url})=>url.pathname.startsWith('/sounds/adhan/'),handler:'CacheFirst',options:{cacheName:'rabbani-adhan-audio',expiration:{maxEntries:24,maxAgeSeconds:60*60*24*365}}},
      {urlPattern:/\.(?:ttf|woff2?|otf)$/i,handler:'CacheFirst',options:{cacheName:'rabbani-fonts',expiration:{maxEntries:8,maxAgeSeconds:60*60*24*365}}},
    ],
  },
  // الملفات الكبيرة (JSON ضخم والخط) تُستثنى من التخزين المسبق؛ كبيرة الحجم — تُخزَّن عند الطلب عبر runtimeCaching.
  includeAssets:['fonts/cairo-arabic-wght-normal.woff2','fonts/cairo-latin-wght-normal.woff2','fonts/cairo-latin-ext-wght-normal.woff2','fonts/kfgqpc-hafs-v30.ttf','fonts/amiri-arabic-400.woff2','fonts/amiri-arabic-700.woff2','fonts/amiri-latin-400.woff2','fonts/amiri-latin-700.woff2','icons/app-icon.svg','brand/book-mark.svg','brand/logo-compact.svg','brand/logo-compact-dark.svg','brand/logo-full-vertical.svg','brand/logo-full-horizontal.svg','brand/logo-full-horizontal-dark.svg','azkar/ar.json','azkar/en.json','azkar/tr.json','azkar/manifest.json','quran/manifest.json','quran/reciters.json','hadith/manifest.json'],
  manifest:{
    name:'الربانيون | على هدي الكتاب والسنة',
    short_name:'الربانيون',
    description:'علمٌ نافع، وعملٌ صالح، وقلبٌ خاشع.',
    lang:'ar',
    dir:'rtl',
    theme_color:'#244638',
    background_color:'#E5EBE3',
    display:'standalone',
    icons:[
      {src:'icons/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
      {src:'icons/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},
      {src:'icons/maskable-192.png',sizes:'192x192',type:'image/png',purpose:'maskable'},
      {src:'icons/maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'},
      {src:'icons/app-icon.svg',sizes:'any',type:'image/svg+xml',purpose:'any'},
    ],
  },
})],
  // Older Android System WebViews (Chrome 64+) must be able to parse the bundle: Vite's default target
  // emits syntax such as ?? and ?. that WebView below 80 cannot parse, which shows a blank screen.
  resolve: {
    alias: {
      // البث المباشر للحرمين يستخدم HLS الأساسي فقط دون DRM أو ترجمات نصية؛ النسخة الخفيفة المضغوطة تقلل الحجم دون كسر الميزانية.
      'hls.js': 'hls.js/dist/hls.light.min.mjs',
    },
  },
  build: {
    target: ['chrome64', 'es2017'],
    // البند 15: ميزانية الحجم — أي chunk أكبر من 700 kB يفشل الفحص (scripts/check-bundle-budget.mjs).
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // البند 15: نفصل المكتبات الكبيرة وبيانات أسباب النزول عن ملف التطبيق حتى تُخزَّن مؤقتًا وحدها ولا تُعاد مع كل تعديل.
        manualChunks(id: string) {
          if (id.includes('asbab-nuzul-1.json')) return 'quran-asbab-1';
          if (id.includes('asbab-nuzul-2.json')) return 'quran-asbab-2';
          if (id.includes('/src/coach/wisdom-extra')) return 'smart-coach-wisdom';
          if (id.includes('/src/coach/wisdom-pack-1')) return 'smart-coach-wisdom-1';
          if (id.includes('/src/coach/wisdom-pack-2')) return 'smart-coach-wisdom-2';
          if (id.includes('/src/coach/wisdom-pack-3')) return 'smart-coach-wisdom-3';
          if (id.includes('/src/coach/wisdom-pack-4')) return 'smart-coach-wisdom-4';
          if (id.includes('/src/coach/')) return 'smart-coach';
          if (!id.includes('node_modules')) return;
          if (id.includes('react-dom') || id.includes('/react/')) return 'vendor-react';
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (id.includes('hls.js')) return 'vendor-hls';
          if (id.includes('framer-motion')) return 'vendor-motion';
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (id.includes('/zod/')) return 'vendor-zod';
          return 'vendor';
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
});
