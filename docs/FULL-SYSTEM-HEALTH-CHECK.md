# Full System Health Check — الربانيون

> **حالة الوثيقة: لقطة تاريخية؛ تاريخ/commit الفحص الأصلي غير مسجلين.** أعداد الاختبارات ونتائج Lighthouse والبناء وفحص النطاق الحي أدناه نتائج مسجلة من بيئتها وقت الفحص، وليست تحققًا من الحالة الحالية. وجود تكاملات Supabase في المصدر أو كونها غير مفعّلة في إعداد معين لا يثبت حالة النشر الحالية. راجع `docs/README.md`.

## 1. Architecture Overview
- Frontend: React + Vite SPA (TypeScript strict).
- Backend: Supabase (Postgres, Auth, RLS, RPCs).
- Hosting: Cloudflare Pages (static build).
- Notifications: client-side engine (30s tick), prayer planner, reminders, memorization reviews.
- Quran: MP3Quran.net (per-surah) + Quran.com (per-ayah).
- Memorization: spaced repetition (0,1,3,7,14,30).

## 2. Modules Inspected
- Auth/Admin access
- Notifications engine + scheduler + delivery + prefs
- Quran reader + audio + memorization + spaced repetition
- Admin dashboard + panels
- App navigation/views
- SEO (index.html, robots, sitemap, static pages)
- Security headers

## 3. Issues Found & Fixed
- Notification review duplication (fired key mismatch) — fixed.
- Quran ayah audio batch endpoint 404 — fixed (by_chapter).
- Admin panels missing CSS imports — fixed.
- Dark mode contrast (form controls, cards) — fixed.
- Strong ivory text → milky white — fixed.
- Notification timing recurrence bugs — fixed.
- Clear-all notifications RPC + UI — implemented.
- Dead-code cleanup (retired views/panels) — done.
- Security headers strengthened.
- Notification self-recording is deduplicated server-side within five minutes and serialized per user to prevent duplicate inserts from concurrent tabs.

## 4. Security Audit
- RLS + security-definer RPCs keyed on auth.uid().
- Admin access via is_admin().
- Private routes disallowed in robots.txt and auth-protected.
- npm audit: 10 moderate/low (PWA/build tooling, non-blocking; no high/critical findings). `npm audit fix --force` intentionally not used because it proposes a major `vite-plugin-pwa` change.

## 5. Performance
- Preconnect to fonts/Supabase.
- display=swap.
- Responsive breakpoints 370–1450px.
- Mobile bottom nav.
- CWV not formally measured (no Lighthouse run in this environment); build reports a 689KB minified main JS chunk / 195.70KB gzip.
- Removed the redundant dynamic import of `prefs-store`; the module was already statically imported, so the dynamic import did not provide code-splitting.
- Authenticated SPA sessions and `/admin`, `/invite`, and `/reset-password` now receive `noindex,nofollow,noarchive` at runtime; logged-out public entry remains indexable.
- Public static page copy was corrected to Arabic and the cross-page navigation labels were localized.
- Prayer audio now has a per-event 15-second client-side claim guard, preventing duplicate adhan playback during watcher remounts/visibility events while preserving separate before/at/after events.

## 6. GUI/UX
- Dark mode milky white text.
- Cards with colored borders/shadows in dark mode.
- Admin page responsive + dark overrides.
- Mobile/tablet no overflow (tested 785px).

## 7. Automated Test Results — historical snapshot (original run date/commit not recorded)
- The report recorded `npm test` at **218/218** after the dedupe migration/test and the targeted notification suite at **25/25**. These are historical run totals, not current test status.
- Lighthouse on the authenticated local home was recorded as Accessibility **100**, Best Practices **100**, SEO **100**; this is a dated local observation, not a current or production Lighthouse result.
- A production preview was recorded as serving static HTML at `/about/` with Arabic `h1`, unique title, canonical, robots, and 2 JSON-LD blocks.
- An external live-domain check recorded `https://alrabbaniyun.com/about/` serving the older SPA shell at that time. The observation does not establish the current live-domain state.
- `npm run build:cloudflare` was recorded as passing for 14 public SEO pages plus sitemap and Cloudflare PDF redirects.
- The report also recorded clean `tsc --noEmit`, successful `npm run build`, valid `quran:check` (114 surahs, 6236 verses), `prayer:check` within 3 minutes for five cities, and safe `deploy:check`; dates/commit are not retained, so these are historical results only.

## 8. Remaining Issues / Blockers
- P0/P1: none known.
- Prerender/SSR for public SEO (requires build config).
- Deeper content needed for SEO authority.
- GSC verification + sitemap submission (external).
- GA4 optional.
- npm audit moderate (dev tools) not fixed (breaking).

## 9. Production Readiness Assessment
- Core functionality: verified.
- Security: good (RLS, auth, headers).
- Performance: acceptable, CWV not measured.
- UX: professional, responsive, RTL.
- SEO: foundation + static pages, needs content/monitoring.

Status: Core production candidate; deploy the verified build before release. Final CWV/load testing and external Search Console/backup verification remain blocked by environment/deployment access. The build still reports a large shared entry chunk (~689KB minified), so further route-level bundle splitting is recommended before high-traffic launch.
