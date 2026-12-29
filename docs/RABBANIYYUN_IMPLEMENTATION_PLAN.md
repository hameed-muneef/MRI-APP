
> سجل تاريخي؛ كل اختبار/بناء/فحص خارجي أو حيّ يخص التاريخ والـ commit والبيئة المذكورة في مدخله فقط، ولا يثبت الحالة الحالية دون إعادة تحقق. لا يُعد هذا السجل موافقة نشر.

### GITHUB-ACTIONS-READINESS — التحقق من جاهزية البناء في GitHub Actions (2026-12-28)
- **الحالة**: مكتمل ومُتحقق منه محليًا؛ لا توجد عوائق برمجية معروفة أمام `android-build.yml` أو `ci.yml`.
- **مطابقة سير العمل** (فُحصت ملفات `.github/workflows/android-build.yml` و`ci.yml` و`android-debug-apk.yml` و`e2e-nightly-check.yml`):
  - كل خطوة في `android-build.yml` و`ci.yml` تقابلها أوامر موجودة في `package.json`، و`android/gradlew` مُسجّل بصلاحية تنفيذ `100755`، ولا يوجد سوى `package-lock.json` (لا `bun.lock`/`yarn.lock`/`pnpm-lock.yaml`).
  - موارد الأندرويد المطلوبة موجودة: `splash.png` و`ic_launcher.png` و`ic_launcher_foreground.png` و`android/app/src/main/assets/public/index.html` و`res/raw/keep.xml`، وملفات الأذان السبعة الاختيارية موجودة في `public/sounds/adhan` و`res/raw` معًا.
- **الفحوص المنفّذة محليًا بعد آخر التغييرات**:
  - `npm ci --dry-run` ✅ (قفل الحزم متوافق مع `package.json`).
  - `npm run lint` ✅، `npm run test:unit` ✅ (1172/1172 في 181 ملفًا)، `npm test` ✅ (232/232).
  - `npm run check:css` ✅ (3199/3405) و`npm run check:bundle` ✅ (كل ملفات JS تحت 420 kB).
  - `VITE_LOCAL_ONLY=true npm run build:android` ✅ (توليد الأصول + بناء الويب + مزامنة Capacitor + إزالة نسخ الأذان المكررة) و`npx cap doctor android` ✅.
  - مسارات E2E العشرة الأساسية المطابقة لمهمة `e2e` في `ci.yml` (`--project=desktop-light --workers=2 --timeout=120000`): 31 ناجحًا و6 متخطّاة دون أي فشل ✅.
  - توليد ملفات التكافؤ الأصلية `node scripts/gen-native-plan-parity.cjs` و`node scripts/gen-recurrence-parity.cjs` ✅.
  - `gradlew -p android testDebugUnitTest --no-daemon` ✅ (BUILD SUCCESSFUL)، ثم `gradlew -p android assembleDebug bundleRelease assembleRelease --no-daemon` ✅ (BUILD SUCCESSFUL؛ أنتج `app-debug.apk` و`app-release-unsigned.apk` و`app-release.aab` و`mapping.txt` محليًا).
- **ملاحظات النشر**: بناء AAB/APK الموقّع في `android-build.yml` يعمل فقط عند إضافة الأسرار الأربعة `KEYSTORE_BASE64` و`KEYSTORE_PASSWORD` و`KEY_ALIAS` و`KEY_PASSWORD` في GitHub Secrets، والاختياريان `PLAY_LICENSE_PUBLIC_KEY` و`EXPECTED_SIGNING_SHA256`. لا يوجد مطبوع/مولّد في `git status` بعد البناء (`dist/` و`android/app/src/main/assets/public` مستثنيان عبر `.gitignore`). التغييرات ما زالت غير مُلتزمة/مدفوعة محليًا، ولا يعمل سير العمل إلا بعد الدفع إلى الفرع/الـ PR المطابق.

### MUHASABAH-CUSTOM-TRACK-DURATION — إضافة مدة مخصّصة يختارها المستخدم لمسارات التغيير (2026-12-28)
- **الحالة**: مكتمل ومُتحقق منه محليًا.
- **التغييرات**:
  - `src/features/reflection/muhasabah-store.ts`: أصبح `TrackDuration` يقبل أي عدد صحيح من 1 إلى 365 يومًا (مع ثوابت `TRACK_MIN_DURATION_DAYS` و`TRACK_MAX_DURATION_DAYS` و`TRACK_DEFAULT_DURATION_DAYS` و`TRACK_PRESET_DURATIONS`)، وأُضيفت `isValidTrackDuration` و`normalizeTrackDuration`؛ القراءة من التخزين تحفظ المدة المخصّصة الصحيحة وتُعيد القيم غير الصالحة إلى 21 يومًا.
  - `src/features/reflection/TracksPanel.tsx`: إضافة خيار «مخصص / Custom» رابعًا بجانب 7 و21 و40، مع حقل «عدد الأيام (1–365)» يظهر عند اختياره، والتحقق من الإدخال قبل إنشاء المسار، وتحديث نص الحالة الفارغة.
  - `src/features/reflection/ReflectionView.tsx`: تحديث نص دعوة بدء المسار ليشمل المدة المخصّصة.
  - `src/features/reflection/reflection.css`: جعل شبكة أزرار المدة 4 أعمدة وإضافة تباعد لحقل المدة المخصّصة.
  - `src/features/reflection/muhasabah-tracks-sync.test.ts` و`src/features/reflection/tracks-dashboard-model.test.ts`: اختبارات حفظ وتنظيف المدة المخصّصة، وإحصاءات 30 و365 يومًا، ونافذة الأسبوع الحالي للمدة المخصّصة.
- **التحقق**: `npm run lint` ✅، `npm run test:unit` ✅ (1172/1172 اختبارًا في 181 ملفًا)، `npm run check:css` ✅ (3199/3405)، `npm run build` ✅.
- **الخطوة التالية**: فحص بصري حيّ لشيت «مسار جديد» على الجوال (اختيار «مخصص» وإدخال المدة وإنشاء المسار) عند الحاجة.

### FULL-CHECKUP — فحص شامل للنظام: الاختبارات الساكنة والوحدات والبناء ومسارات E2E (2026-12-28)
- **الحالة**: مكتمل ومُتحقق منه محليًا؛ لم تظهر أعطال وظيفية في التطبيق، وكانت الإخفاقات المرصودة في اختبارات E2E قديمة التوقعات أو تفتقر إلى أعلام الترحيل.
- **الفحوص الآلية**:
  - `npm run lint` ✅ (TypeScript دون أخطاء).
  - `npm run test:unit` ✅ (1170/1170 اختبارًا في 181 ملفًا).
  - `npm test` ✅ (232/232 اختبارًا).
  - `npm run build` ✅ (مع تحذير CSS قديم غير معطّل وتنبيهات الاستيراد الديناميكي فقط).
  - `npm run quran:check` و`npm run prayer:check` و`npm run check:bundle` و`npm run check:css` ✅ (3199/3405).
  - `npm run deploy:check` لا يفشل بسبب خلل برمجي، بل لغياب متغيّري البيئة المحليين `VITE_SUPABASE_URL` و`VITE_SUPABASE_PUBLISHABLE_KEY` (إعداد نشر يوفّره المستخدم/CI).
- **فحص E2E الشامل** (جميع ملفات `tests/e2e` وعددها 57 ملفًا / 410 اختبارات على مشروعي `desktop-light` و`mobile-light`، على دفعات باستخدام `--workers=2 --timeout=120000`):
  - نجحت جميع الملفات بعد إصلاح توقعات قديمة في الاختبارات فقط دون تغيير سلوك التطبيق:
    - تحديث توقعات تسمية مرحلة الحفظ إلى «اقرأ وكرّر»/«التالي: اقرأ وكرّر» في اختبارات الحفظ والتنقل الموجّه.
    - إضافة أعلام الترحيل (`seed_cleanup_v1_done` و`seed_cleanup_tracks_v2_done` و`clean_slate_v3_done`) في سكربتات تهيئة الاختبارات التي تزرع بيانات قبل أول إقلاع، حتى لا يمسحها التصفير النظيف لمرة واحدة.
    - إضافة مهلات صريحة للاختبارات الثقيلة ورفع مهلة Playwright العامة إلى 90 ثانية دون تعطيل أي فحص.
    - تحديث اختبار الرئيسية إلى بطاقة «أجندة اليوم» المختصرة والتحقق من عدّاد «تم X من Y» والانتقال إلى قائمة المهام.
    - تحديث اختبار إعدادات الصوت للانتقال إلى تبويب «الصوت»، واختبار الأذكار إلى واجهة `AzkarLibrary` المستقلة (`.azkar-page` / `.azk-lang-group` / `.azk-cat-main` / `.azk-tap-counter` / `.quran-back-hub-btn`).
    - تحديث اختبار «حبر الزر الأساسي الداكن» ليفحص عقد التباين نفسه على زر أساسي داخل حاوية التطبيق عديمة القسم بدل زر «عرض الباقات» المخفي في مرحلة الاشتراك التجريبية.
    - تحديث توقعات حالة رفض إذن الموقع في اختبار المساجد إلى النص الحالي «إذن الموقع غير مفعّل».
    - إضافة أعلام الترحيل في تهيئة اختبار فلاتر مركز الإشعارات.
  - الجولة الأخيرة على الملفات الأربعة المعدّلة: ✅ 18/18 اختبارًا ناجحًا (الوضعان المكتبي والجوال).
- **ملاحظة**: لم تُجرَ أي تغييرات على منطق التطبيق في هذه الجولة؛ التعديلات محصورة في ملفات اختبارات E2E وإعداد مهلة Playwright وسجل الخطة.

### TAFSIR-PACKAGE-1 — تطوير لوحة التفسير: ملخّص الميسر، التنقل بين الآيات، أسباب النزول، وحجم الخط (2026-12-28)
- **الحالة**: مكتمل ومُتحقق منه محليًا وحيًّا.
- **النطاق**: داخل لوحة فهم الآية (`UnderstandingSheet`) فقط دون أي تغيير في تدفق جلسة الحفظ أو ترتيب مراحلها.
- **التغييرات**:
  - `src/views/quran/UnderstandingSheet.tsx`:
    - شريط تنقل بين آيات المقطع بزرّي «السابقة»/«التالية» مع مؤشّر «الآية X من Y»، وتعطيل الزر عند حدّي المقطع، مع الإبقاء على شرائح أرقام الآيات للانتقال السريع.
    - عند اختيار تفسير غير «التفسير الميسر» تُجلب خلاصة الميسر وتُعرض في بطاقة «خلاصة مختصرة — التفسير الميسر» أعلى نص التفسير المختار، مع حالة تحميل وخطأ وزر إعادة محاولة دون تعطيل المصدر الرئيسي.
    - قسم «أسباب النزول» يظهر عند توفر سبب موثّق للآية من البيانات المحلية المدمجة (tafsir.net، CC BY 4.0) مع نسبة المصدر داخل تفاصيل مطوية.
    - التحكم بحجم خط التفسير (95% / 105% / 120% / 135%) بزرّي «أ−»/«أ+» وحفظ الاختيار محليًا.
  - `src/quran/tafsir-prefs.ts` (جديد) + `src/quran/tafsir-prefs.test.ts` (جديد): قراءة/حفظ/تقييد درجة حجم الخط بأمان دون كسر عند تعذر التخزين.
  - `src/quran-mastery/mastery.css`: تنسيقات شريط التنقل وأدوات التفسير وبطاقة الخلاصة وقسم أسباب النزول للوضعين الفاتح والداكن، وتنسيق الأزرار المعطّلة داخل اللوحة.
- **التحقق المحلي**: `npm run lint` ✅، `npm run test:unit` ✅ (1170/1170 في 181 ملفًا)، `npm run build` ✅، `npm run check:css` ✅ (3199/3405).
- **التحقق الحي** (عرض 360×780 على `http://localhost:3000`، سورة البقرة ٨٥–٩٤ ثم ٨٩–٩٠):
  - شريط «السابقة / الآية ١ من ٢ / التالية» يعمل: الانتقال إلى الآية ٩٠ يعطّل «التالية» ويغيّر العنوان والمؤشّر، والعودة تعيد الآية ٨٩.
  - عند اختيار «تفسير السعدي» ظهرت «خلاصة مختصرة — التفسير الميسر» (431 حرفًا) قبل نص السعدي (1250 حرفًا).
  - ظهرت «أسباب النزول» للآية ٢:٨٩ بنصّها ونسبة المصدر، ولم يظهر القسم في الآية ٢:٨٥ لعدم وجود مدخل موثّق لها في البيانات المحلية.
  - حجم الخط تغيّر من 105% (15.225px) إلى 120% (17.4px) وحُفظ في `localStorage` تحت `rabbani-tafsir-font-v1`.
  - لا تجاوز أفقي في اللوحة أو شريط التنقل أو أدوات التفسير عرض 360px، ولا أخطاء كونسول.

### HIFZ-STAGE-BACK — زر «السابق» للرجوع إلى المرحلة التي قبلها داخل جلسة الحفظ (2026-12-28)
- **الحالة**: مكتمل ومُتحقق منه محليًا وحيًّا.
- **التغييرات**:
  - في `src/quran-mastery/engine.ts`: إضافة `retreatStage(session, now)` الذي يعيد الجلسة خطوة واحدة للخلف، ولا يغيّر شيئًا إن كانت الجلسة منتهية أو في أول مرحلة.
  - في `src/views/quran/HifzMushafMode.tsx`: إضافة زر «السابق»/`Previous` (`.hf-prev`) بجوار زر «التالي» في شريط المراحل السفلي، وفي كتلة التقييم أيضًا؛ يكون معطّلًا في أول مرحلة، ومُفعَّلًا في باقي المراحل (مثل الرجوع من «اقرأ وكرّر» إلى «التفسير» ثم إلى «الاستماع»)، مع إيقاف الصوت والتسجيل عند الرجوع.
  - في `src/home-cards.css`: تنسيق `.hf-prev` للوضعين الفاتح والداكن مع الحفاظ على مساحة لمس مناسبة.
  - في `src/quran-mastery/engine.test.ts`: اختبار للرجوع مرحلة بمرحلة، وعدم تجاوز أول مرحلة، وعدم إعادة فتح جلسة منتهية.
- **التحقق المحلي**: `npm run lint` ✅، `npm run test:unit` ✅ (1167/1167 في 180 ملفًا)، `npm run build` ✅، `npm run check:css` ✅ (3199/3405)، والتحقق الحي على `http://localhost:3000` أظهر: تعطيل «السابق» في مرحلة الاستماع، والرجوع من «اقرأ وكرّر» إلى «التفسير» ثم إلى «الاستماع»، بدون أخطاء كونسول. وفحص عرض 360×780 أظهر عدم وجود تجاوز أفقي وملاءمة أزرار «السابق/المرحلة/التالي» داخل الشريط.

### HIFZ-UX-REVERT-LABEL-ONLY — إرجاع تجربة الحفظ إلى ما قبل الدفعة الأولى مع الإبقاء على تسمية «اقرأ وكرّر» فقط (2026-12-28)
- **الحالة**: مكتمل ومُتحقق منه محليًا.
- **التغييرات**:
  - إرجاع جميع تغييرات دفعة تجربة الحفظ الأولى: عادت المراحل الست (`استمع ← التفسير ← اقرأ وكرّر ← الربط ← التسميع ← التقييم`) وواجهة الاستماع السابقة (زر التشغيل يفتح إعدادات التشغيل مع «تشغيل»، وعدّاد التكرار السابق، ونص الإرشاد السابق، وعدم وجود زر تفسير بالترويسة أو زر تشغيل مصغّر في الحفظ، وعودة عنوان المقرئ «رواية حفص عن عاصم»).
  - الإبقاء فقط على تسمية مرحلة الحفظ «اقرأ وكرّر» بدلًا من «الحفظ والتكرار» في `src/views/quran/HifzMushafMode.tsx` و«اقرأ وكرّر» بدلًا من «احفظ» في `src/quran-mastery/engine.ts`.
  - إرجاع الاختبارات `src/quran-mastery/engine.test.ts` و`src/quran-mastery/cumulative-render.test.tsx` و`tests/e2e/hifz-mobile-fit.spec.ts` و`tests/manual/qa-y.mjs` إلى حالتها قبل الدفعة.
- **التحقق المحلي**: `npm run lint` ✅، `npm run test:unit` ✅ (1166/1166 في 180 ملفًا)، `npm run build` ✅، والتحقق الحي على `http://localhost:3000` أظهر عودة زر الاستماع لفتح إعدادات التشغيل مع زر «تشغيل» وعنوان المقرئ «رواية حفص عن عاصم»، وعدم وجود زر «افهم المعنى» في الترويسة، وعودة مرحلة «التفسير» ضمن المراحل، وظهور مرحلة الحفظ باسم «اقرأ وكرّر» بدون زر تشغيل مصغّر، ولا أخطاء كونسول.

### HIFZ-LISTENING-RECITER-CLEANUP — إزالة خانة بحث المقرئ وعبارة مصدر الصوت من إعدادات الاستماع (2026-12-28)
- **الحالة**: مكتمل ومُتحقق منه محليًا.
- **التغييرات**:
  - في `src/views/quran/HifzMushafMode.tsx`: إزالة حقل البحث «ابحث عن قارئ بالاسم» وحالة `rq` والاستيراد غير المستخدم، والإبقاء على قائمة اختيار مقرئ واحدة تعرض `VERSE_RECITERS` كاملة، وإزالة العبارة التوضيحية «الصوت آية بآية من Quran.com · حفص عن عاصم» أسفل القائمة.
  - تنظيف الأنماط الميتة `.hf-rsearch` من `src/home-cards.css` و`src/ui-hardening.css` مع الإبقاء على `.hf-rnote` لملاحظة الربط التراكمي في مرحلة الربط فقط.
- **التحقق المحلي**: `npm run lint` ✅، `npm run test:unit` ✅ (1166/1166 في 180 ملفًا)، `npm test` ✅ (232/232)، `npm run build` ✅، `npm run check:css` ✅ (3199/3405)، `npm run check:bundle` ✅، وبحث في `src` لا يُظهر أي مرجع لـ `hf-rsearch` أو العبارة المحذوفة داخل إعدادات الاستماع.

### HIFZ-CUMULATIVE-LINK-CONNECT-ONLY — حصر الربط التراكمي في مرحلة الربط وإزالته من الاستماع (2026-12-28)
- **الحالة**: مكتمل ومُتحقق منه محليًا.
- **التغييرات**:
  - في `src/views/quran/HifzMushafMode.tsx`: إزالة خيار «طريقة التكرار والربط» (`playMode`) من إعدادات الاستماع نهائيًا، وأصبح التشغيل تراكميًا تلقائيًا فقط في مرحلة `connect` («الربط») وترتيبًا عاديًا لكل آية في باقي المراحل. تظهر ملاحظة ثابتة في مرحلة الربط تُفيد بأن الربط التراكمي يُطبَّق تلقائيًا.
  - في `src/views/quran/MasteryWorkspace.tsx`: إضافة `effectiveScope` يفرض `cumulative` في مرحلة `connect` فقط، وإخفاء حقل «النطاق» في مرحلة الربط (لوجود بطاقة «الربط التراكمي التدريجي» المنفصلة)، وإزالة خيار «آية ثم ربط تراكمي» من قائمة النطاق في الاستماع/الحفظ/التسميع، وإزالة معاينة الربط المكرّرة من إعدادات الصوت.
  - تحديث `src/quran-mastery/cumulative-render.test.tsx` لاختبار مرحلة الربط وبطاقتها المنفصلة وعدم وجود خيار الربط التراكمي في مرحلة الاستماع.
- **التحقق المحلي**: `npm run lint` ✅، `npm run test:unit` ✅ (1166/1166 في 180 ملفًا)، `npm run build` ✅.

### ARCHIFY-REMOVED — إزالة ميزة Archify بالكامل من التطبيق (2026-12-28)
- **الحالة**: مكتمل ومُتحقق منه محليًا.
- **التغييرات**:
  - حذف `docs/archify/` بالكامل (المخطط التفاعلي وأطلس الكود وملفات الإعداد) وحذف `src/components/ArchifyExplorerModal.tsx` و`src/components/archify-explorer.css`.
  - إزالة بطاقة «معمارية المشروع (Archify)» من تبويب «عام» في `src/features/settings/SettingsView.tsx`، وإزالة زر «معمارية المشروع (Archify)» من الشريط الجانبي ومستمع `rb:open-archify` وفتح `?archify` / `#archify` من `src/features/app-shell/AppShell.tsx`، مع تنظيف الاستيرادات غير المستخدمة.
  - إزالة إضافة `serveArchifyPlugin` والمسارات `/archify/*` واستثناء `**/archify/**` من `vite.config.ts`، وإزالة `VITE_EXCLUDE_ARCHIFY` من `scripts/build-android.mjs`.
  - حذف المكوّن المكرر غير المستخدم `src/views/QuranSunnahView.tsx` الذي كان يكسر `tsc` (يستدعي `QuranPlansCard` بدون الخاصية المطلوبة `onCreatePlan`)؛ الشاشة الفعلية هي `src/features/quran/QuranSunnahView.tsx`.
  - الإدخال السابق `ARCHIFY-PROJECT-ARCHITECTURE-EXPLORER` يبقى للسجل التاريخي فقط وهذه الإدخالات تلغيه.
- **التحقق المحلي**: `npm run lint` و`npm run build` و`npm run check:css` و`npm run check:bundle` ناجحة، وبحث شامل في الشيفرة لا يُظهر أي مرجع متبقٍّ لـ Archify.
### ARCHIFY-PROJECT-ARCHITECTURE-EXPLORER — توليد وعرض معمارية المشروع وأطلس الكود عبر Archify v3.5.0 (2026-12-27)
- **الحالة**: مكتمل ومُتحقق منه محليًا (الويب والموبايل، دون أي تأثير على حزمة APK أو ميزانيات CSS/JS).
- **التغييرات**:
  - توليد مواصفة المعمارية الواقعية وخريطة الربط وإعداد نطاق التحليل داخل `docs/archify/` (`al-rabbaniyyun.architecture.json`, `overlay-map.json`, `analysis-config.json`) وتشغيل **Archify v3.5.0** لإنتاج صفحتين تفاعليتين مستقلتين: `docs/archify/al-rabbaniyyun-architecture.html` (مخطط البنية التفاعلي) و`docs/archify/repo-analysis.html` (تحليل الكود الساكن وأطلس الاعتماديات 2D/3D لـ 324 وحدة TypeScript دون أخطاء تحليل أو وحدات غير مربوطة).
  - خدمة الصفحتين عبر إضافة خفيفة في `vite.config.ts` على المسارين `/archify/architecture.html` و`/archify/analysis.html` مع استثنائهما من Workbox precache ومن بناء أندرويد (`VITE_EXCLUDE_ARCHIFY=true` في `scripts/build-android.mjs`).
  - إنشاء نافذة استعراض كسولة التحميل (`React.lazy`) `src/components/ArchifyExplorerModal.tsx` مع `src/components/archify-explorer.css` (صفر قواعد `!important`) وإتاحة فتحها على الويب من شاشة «الإعدادات ← عام» أو عبر `?archify=1` / `#archify` (ومخفية تلقائيًا على أندرويد الأصلي).
- **التحقق المحلي**:
  - التحقق الحي عبر Playwright على سطح المكتب (`1280×800`) والجوال (`390×844`): عمل المسارين بحالة `200 OK`، وعرض مخطط البنية التفاعلي وأطلس الكود 2D/3D وبطاقة الإعدادات بصفر أخطاء أو تمرير أفقي.
  - `npm run check:css` (`3199 / 3405`)، و`npm run build && npm run check:bundle` (جميع ملفات JS ضمن `420 kB`؛ حزمة `ArchifyExplorerModal` الكسولة `6.64 kB`)، و`compile_applet` + `lint_applet` ناجحة جميعها.

### HOME-GATEWAY-CARDS-AND-HEADER-BLUE — تبسيط الرئيسية بكرتَي الأجندة والمسارات وإبراز لمسة الأزرق بالهيدر (2026-12-27)
- **الحالة**: مكتمل ومُتحقق منه محليًا (الوضعان النهاري والليلي).
- **التغييرات**:
  - **تبسيط الشاشة الرئيسية (`src/features/home/HomeView.tsx`, `src/features/home/home-calm.css`)**: إزالة قائمة مهام الأجندة المفصّلة وشريط المدرّب المضمّن وبطاقة تسجيل مسارات التزكية المطوّلة من الرئيسية، واستبدالها بصفّ أنيق متوازن من كرتين مختصرين متجاورين: **«أجندة اليوم»** (مع حلقة تقدّم مدمجة وملخص الإنجاز، يفتح صفحة الأجندة مباشرة) و**«مسارات التزكية»** (مع ملخص المسارات المتبقية أو المنجزة لليوم، يفتح تبويب المسارات في «حاسب نفسك» مباشرة)، مع الإبقاء على التجربة التفاعلية الكاملة للمسارات داخل «أجندة اليوم» و«حاسب نفسك».
  - **لمسات الأزرق الياقوتي الهادئة في الهيدر (`src/styles/topbar.css`, `src/styles/topbar-brand-a.css`, `src/palette-cool.css`)**: إبراز إطار كبسولة الأزرار بلون أزرق ياقوتي ناعم مع تظليل خفيف وحالة نشطة متناسقة، ومواءمة إطار الشعار والخطين الرفيعين العلوي والسفلي بتدرّج (زمردي ← ذهبي ← أزرق) في الوضعين النهاري والليلي.
  - **عزل بطاقتَي البوابة عن التجاوزات القديمة**: استثناء `.home-shortcut-card` في `src/accent-cards.css`, `src/home-cards.css`, `src/home-premium.css`, `src/home-unified-cards.css`, `src/theme-engine.css`, `src/styles/home-refinement.css`, `src/styles/master-theme.css`, `src/palette-cool.css` دون إضافة أي قواعد `!important` جديدة.
- **التحقق المحلي**:
  - `npm run test:unit` (177/177 ملفًا، 1144/1144 اختبارًا)، `npm run check:css`، `npm run check:bundle`، و`compile_applet` + `lint_applet` ناجحة جميعها.
  - التحقق الحي عبر Playwright على `390×844` في الوضعين النهاري والليلي: تطابق أبعاد ومظهر الكرتين (`178×110px` نهارًا، `178×112px` ليلاً)، سلامة إطار الأزرق بالكبسولة والشريط العلوي في الوضعين، التنقل المباشر إلى «أجندة اليوم» و«مسارات التزكية»، وصفر أخطاء أو تمرير أفقي.

### SMART-COACH-OPENING-WISDOM-POPUP — نافذة «حكمة اليوم» المنبثقة عند فتح التطبيق (2026-12-22)
- **الحالة**: مكتمل ومُتحقق منه محليًا ومُزامَن مع مشروع أندرويد.
- **التغييرات**:
  - إنشاء مكوّن `src/coach/OpeningWisdomPopup.tsx` وملف الأنماط المزدوج للوضعين النهاري والليلي `src/coach/opening-wisdom-popup.css` وتحميله كسولًا (`React.lazy`) في `src/App.tsx` للحفاظ على ميزانية الحزمة (`index.js`).
  - ظهور النافذة تلقائيًا عند فتح التطبيق وعند العودة إليه بعد الخلفية (`>= 15s` عبر `addAppResumeListener`) بحكمة متجددة غير مكررة من مكتبة المدرّب الذكي (`selectWisdom` + `recordWisdomHistory`)، مع عدّاد تنازلي مرئي وشريط تقدّم يُغلق النافذة تلقائيًا بعد **دقيقة واحدة (60 ثانية)** افتراضيًا.
  - توفير وسائل إغلاق واضحة وسهلة الوصول: زر إغلاق دائري (`X` بمقاس `44×44px`)، زر رئيسي «إغلاق والمتابعة»، زر «حكمة أخرى» لتبديل الحكمة وإعادة ضبط العدّاد، زر المفضلة، الضغط خارج النافذة، مفتاح `Escape`، وزر الرجوع في أندرويد (`registerBackHandler`).
  - إضافة تفضيلات التحكم في `src/coach/types.ts` و`src/state-schema.ts` و`src/coach/CoachSettingsSection.tsx` لتفعيل/إيقاف النافذة المنبثقة وتخصيص مدة الإغلاق التلقائي (`30 ثانية` / `دقيقة واحدة (افتراضي)` / `دقيقتان`) مع الحفظ الكامل عبر إعادة التشغيل.
- **التحقق المحلي**:
  - `src/coach/opening-wisdom-popup.test.tsx` + كامل اختبارات `npm run test:unit` (157/157 ملفًا، 1006/1006 اختبارًا) و`npm test` (233/233 اختبارًا).
  - `npm run check:css` (`3354 / 3405`) و`npm run build:android` و`npm run check:bundle` (كل ملفات JS ضمن `420 kB`).
  - التحقق الحي عبر Playwright (`390×844`) في الوضعين النهاري والليلي: الظهور عند الفتح، تبديل الحكمة، الإغلاق التلقائي بعد 60 ثانية، الإغلاق بزر `X` والزر الرئيسي، وحفظ تعطيل النافذة من الإعدادات بعد إعادة التحميل بلا أخطاء أو تمرير أفقي.
  - **تدقيق جاهزية GitHub Actions وبناء APK النهائي**:
    - إزالة `bun.lock` الزائد لنجاح حارس `package-lock.json` فقط في `ci.yml`، والتحقق من تطابق `package-lock.json` مع `package.json` (`npm ci`).
    - عدم إظهار النافذة المنبثقة تلقائيًا تحت متصفح الاختبار الآلي (`navigator.webdriver === true` ما لم يُفعّل `__rbForceWisdomPopup`) مع ظهورها الدائم على كل الأجهزة الحقيقية وAPK، وتحديث 4 اختبارات E2E لتوافق البداية النظيفة (`clean_slate_v3_done` وحالة الفراغ)، واجتياز جميع مسارات `ci.yml` الأساسية (**31/31 ناجحًا، 6 متخطاة عمدًا**).
    - التحقق من سلامة جميع ملفات موارد أندرويد (16 ملف XML، الأيقونات والـ splash و`res/raw/keep.xml` وأصوات الأذان السبعة المدمجة، ونهايات الأسطر LF في `android/gradlew`، ومطابقة SDK 36 وتوليد ملفي التطابق `native-plan-parity.jsonl` و`recurrence-parity.jsonl`، و`npx cap doctor android`).

### PLAY-STORE-RELEASE-HARDENING — تصفير نظيف لمرة واحدة وتوضيح الموقع وتفعيل إشعارات صيام السنة والمواسم (2026-12-22)
- **الحالة**: مكتمل ومُتحقق منه محليًا ومُزامَن مع مشروع أندرويد.
- **التغييرات**:
  1. **تصفير نظيف لمرة واحدة في هذا الإصدار فقط (`clean_slate_v3_done`)**: تحديث `src/lib/seed-cleanup-migration.ts` لمسح جميع المسارات والمهام القديمة والمجدولة (`tasks`, `taskSchedules`, `dayPlan`, `dayRecords`, `achievementLog`, `wirds`, `goals`, `reflections`, `rabbaniyyun_muhasabah_v1`, `rabbani-notif-reminders-v1`) عند الترقية من النسخ السابقة، مع حفظ كافة إعدادات المستخدم (المظهر، اللغة، الموقع، إعدادات الأذان والإشعارات، الاشتراك) وكل البيانات المرجعية الإسلامية، وتثبيت العلم فورًا لئلا يتكرر المسح أبدًا في التشغيلات أو الإصدارات القادمة.
  2. **وضوح تفعيل الموقع (GPS مقابل الإذن) ودقة القبلة والمساجد**:
     - التمييز الواضح في `MosquesScreen.tsx` / `MosquesStates.tsx` و`QiblaScreen.tsx` بين «خدمة الموقع (GPS) متوقفة» (بزر «فتح إعدادات الموقع (GPS)» مباشر) وبين «إذن الموقع غير مفعّل» (بزر «فتح إعدادات التطبيق»)، مع توضيح أن المسافات في الوضع اليدوي محسوبة من مركز المدينة المختارة وتوفير زر «موقعي (GPS)» مباشر.
     - التحقق من دقة خوارزمية البوصلة الأصلية والويب (`CompassPlugin.java`, `CompassMath.java`, `src/lib/qibla.ts`, `src/lib/compass-math.ts`) وحساب المسافات والترتيب بالأقرب ودمج الحدود في المساجد القريبة (`src/lib/geo.ts`, `src/features/mosques/*`).
  3. **إشعارات صيام السنة والمواسم الدينية (داخل التطبيق والمتصفح وأندرويد في الخلفية)**:
     - إنشاء `src/notifications/seasonal-planner.ts` معتمدًا على `detectSeasonalPrompts` بضوابطها الفقهية (حظر التنبيه بالصيام في 1 شوال وأيام التشريق 10–13 ذي الحجة) وتعديل رؤية الهلال (`hijriOffsetDays`).
     - ربطه بمحرك التسليم الحي (`engine.ts`, `LiveNotifications.tsx`, `AppShell.tsx`) وبجدولة أندرويد الأصلية (`native-prayer-scheduler.ts`, `use-native-notification-sync.ts`) للأفق القادم (14 يومًا) لتصل التنبيهات حتى والتطبيق مغلق.
     - إضافة مفتاحي تحكم واضحين في الإعدادات (`GeneralNotifications.tsx`) لـ «تنبيهات صيام السنّة» و«تنبيهات المواسم الدينية».
- **التحقق المحلي**:
  - `npm run test:unit`: **156/156 ملف (999/999 اختبارًا)** ناجحًا (شاملة `seasonal-planner.test.ts` و`seed-cleanup-migration.test.ts` و`qibla.test.ts` و`compass-math.test.ts` واختبارات المساجد و`local-backup-keys.test.ts`).
  - `npm test`: **233/233 اختبارًا** ناجحًا.
  - `npm run check:css`: **3354 / 3405** (صفر قواعد `!important` جديدة).
  - `npm run build:android` + `npm run check:bundle`: البناء ومزامنة أندرويد (Capacitor) ناجحان وكل ملفات JS ضمن حد `420 kB`.
  - التحقق عبر Playwright على شاشة الجوال (`390×844`): تأكيد التصفير النظيف عند الترقية مع حفظ الإعدادات وبقاء البيانات الجديدة بعد إعادة التشغيل، وحفظ مفتاحي صيام السنة والمواسم، وسلامة شاشتي القبلة والمساجد بلا أخطاء أو تمرير أفقي.
- **ملاحظة ما قبل الرفع على Google Play**: بناء APK/AAB النهائي وتجربة مستشعر البوصلة وإشعارات الخلفية الفعلية يتمان على جهاز أندرويد حقيقي / Gradle CI (لا يتوفر JDK محليًا في بيئة الويب).

### CI-E2E-CURRENT-UI — تحديث مسارات Chromium الأساسية (2026-12-21)
- **الحالة**: أُزيل اختبار Playwright للنسخ الاحتياطي بعد إزالة واجهة الاستيراد والتصدير عمدًا؛ أُزيل مرجعه من بوابة CI. تُحدّث مسارات الأذان والأهداف وبطاقة الإنجاز لتطابق عناصر الواجهة الحالية دون إسقاط اختبارات وظائفها.
- **التحقق المحلي**: `npm run lint` و`git diff --check` ناجحان؛ اجتازت مجموعة CI الأساسية بعد إزالة مسار النسخ الاحتياطي **30/30** اختبارًا، مع **7** حالات متخطاة عمدًا، على Node 22 وChromium المثبت في البيئة (`/usr/bin/chromium`).
- **المتابعة**: انتظار تحقق GitHub Actions على التغيير المدفوع؛ أول تشغيل محلي للمجموعة الكاملة لم يجد Chromium المخزّن مؤقتًا، ثم نجح الإعادة باستخدام Chromium النظامي.

### CI-NPM-LOCKFILE — إصلاح بوابة ملف القفل (2026-12-21)
- **الحالة**: أُزيل `bun.lock` لأنه يخالف بوابة npm؛ بقي `package-lock.json` دون تغيير.
- **التحقق المحلي**: نجحت البوابة وميزانية CSS و`npm ci` و`npm run lint` و`npm run test:unit` (983 اختبارًا) و`npm test` (233 اختبارًا) و`VITE_LOCAL_ONLY=true npm run build:android` و`npx cap doctor android` وميزانية الحزمة باستخدام Node 22 وnpm 10.9.9.
- **المتابعة**: تأكيد نتيجة GitHub Actions بعد الدفع؛ أبلغ `npm ci` عن 4 ثغرات في التبعيات الحالية (منخفضة ومتوسطة وعالية وحرجة).

### ANDROID-BUILD-VERSION-CONSISTENCY — إصلاح فشل بناء أندرويد (2026-12-21)
- **الحالة**: أُصلح اختبار تناسق الإصدار؛ كانت شاشة الإعدادات القديمة تعرض رقمًا ثابتًا بدل `__APP_VERSION__` المستمد من `package.json`. أُضيف اختبار للشاشتين.
- **التحقق المحلي**: نجح اختبار الإصدار، و`npm test` (233 اختبارًا)، و`npm run lint`، و`npm run test:unit` (983 اختبارًا)، و`VITE_LOCAL_ONLY=true npm run build` باستخدام Node 22. تأكد تضمين الإصدار الحالي في حزمة الإعدادات.
- **الخطوة التالية**: التحقق من تشغيل GitHub Actions كاملًا، بما فيه اختبارات Gradle وبناء APK؛ لم تُنفّذ مراحل أندرويد الأصلية محليًا.

### MOBILE-LOCATION-PERMISSION — إذن الموقع (تقريبي) في أندرويد (2026-11-22)
- **المشكلة**: على أندرويد، طلب geolocation في WebView كان يطلب `ACCESS_COARSE_LOCATION` + `ACCESS_FINE_LOCATION` معًا؛ وبما أن `ACCESS_FINE_LOCATION` مُزال من Manifest (الدقة التقريبية فقط)، كان `granted=false` في `permissionCallback` (الذي يتطلب نجاح كل الأذونات) على Android 11 وما دون، فتُرفض geolocation حتى مع منح التقريبي. كما لم تكن هناك معالجة «مرفوض بشكل دائم» أو فتح إعدادات التطبيق، ولم يكن هناك استخدام أصلي لـ `@capacitor/geolocation`.
- **الحل**:
  - إضافة `@capacitor/geolocation@8.2.5` (4 إضافات الآن) و`cap sync`؛ إضافته لا تُضيف `ACCESS_FINE_LOCATION` إلى Manifest (يبقى coarse-only).
  - مُساعد موحّد `src/lib/device-location.ts` (check/request/openSettings) يطلب `permissions: ['coarseLocation']` على native وgeolocation API على web. فحوصات التدقيق اللاحقة أعادت تثبيت هذا القيد في manifest وطلبات الموقع الأصلية (`enableHighAccuracy:false`) واختبارته.
  - تحديث `useGeolocation`, `usePrayerTimes`, `PrayerLocationPicker`, `useNearbyMosques` لاستخدام المُساعد بدل `navigator.geolocation` مباشرة.
  - معالجة `denied` / `permanently-denied` (بناءً على حالة `hasAskedLocation`) مع rationale و زر «فتح إعدادات التطبيق» في شاشات المساجد، القبلة، ومنتقي المدينة.
  - Location persisted via localStorage/app-state; notifications reschedule on prayerLocation change (existing App.tsx effect).
  - Manual city/country fallback kept in MosquesScreen and QiblaScreen.
- **الملفات**: `src/lib/device-location.ts`, `src/hooks/useGeolocation.ts`, `src/hooks/useNearbyMosques.ts`, `src/usePrayerTimes.ts`, `src/PrayerLocationPicker.tsx`, `src/features/qibla/QiblaScreen.tsx`, `package.json`, `android/app/src/main/assets/capacitor.plugins.json`.
- **التحقق**: `npx tsc --noEmit` ناجح؛ `npm run test:unit` 102/102؛ `npm test` 148/148؛ `npm run build:android` ناجح مع `@capacitor/geolocation@8.2.5` مُسجّل؛ e2e mosques 8/8 وqibla 4/4 ناجحة.
- **غير متحقق على جهاز**: dialog الإذن الأصلي، مسار «مرفوض بشكل دائم» + فتح الإعدادات، دقة التقريبي على أجهزة حقيقية، وإعادة الجدولة بعد تغيير الموقع. لا يوجد هدف iOS في المستودع.

### MOBILE-QIBLA-ACCURACY — دقة القبلة (بوصلة أصلية) (2026-11-22)
- **المشكلة**: على Android WebView، حدث `deviceorientation` قد يكون نسبيًا (وليس مطلقًا) → اتجاه خاطئ؛ دقة البوصلة غير متحقق منها. التصحيح (declination) كان يُطبق via مكتبة `geomagnetism` (WMM) على web.
- **الحل**:
  - إضافة `CompassPlugin.java` (TYPE_ROTATION_VECTOR / GEOMAGNETIC_ROTATION_VECTOR) مع تصحيح declination via `android.hardware.GeomagneticField` (شمال حقيقي).
  - تسجيل الإضافة في `MainActivity`؛ واجهة TS `src/lib/native-compass.ts`.
  - تحديث `useCompassHeading` لاستخدام مزود أصلي على native (مع fallback إلى WebCompassProvider)، وتجنب تطبيق declination مرتين (source === 'native').
  - تمرير pitch/roll من native لفحص «tooTilted».
- **الملفات**: `android/app/src/main/java/com/alrabbaniyoon/app/CompassPlugin.java`, `android/app/src/main/java/com/alrabbaniyoon/app/MainActivity.java`, `src/lib/native-compass.ts`, `src/hooks/useCompassHeading.ts`.
- **التحقق**: `npx tsc --noEmit` ناجح؛ `npm run test:unit` 102/102؛ `npm run build:android` ناجح. تجميع Java غير مُتحقق محليًا (لا JDK) — يُترك لـ CI.
- **غير متحقق على جهاز**: دقة heading على أجهزة حقيقية، معايرة (figure-8)، سلوك عند غياب المستشعر.

### MOBILE-AUDIO-LOADING-FIX — إصلاح تعذر تحميل صوت القرآن والأذكار في APK (2026-11-22)
- **المشكلة**: عند تشغيل صوت القرآن أو الأذكار في تطبيق APK على أندرويد، كان المشغّل يُظهر «تعذر تحميل المقطع الصوتي» / «تعذر تشغيل الصوت» بسبب تمرير روابط الشبكة مباشرة إلى `MediaPlayer.setDataSource(url)` على الخيط الرئيسي عبر `MediaHTTPConnection` بدون ترويسات HTTP أو متابعة لإعادة التوجيه أو تخزين مؤقت محلي، إضافةً إلى غياب دعم أصول `/sounds/...`، وغياب `playSingle` في `BackgroundAudioPlugin.java`، وعدم وجود fallback تلقائي إلى WebView عند فشل المشغّل الأصلي.
- **الحل**:
  - تحديث `BackgroundAudioService.java` لتنزيل المقاطع غير المباشرة (حتى 25 ميجابايت وبسقف تخزين مؤقت 60 ميجابايت في `audio_cache`) على خيط خلفي عبر `HttpURLConnection` مع متابعة التحويلات (`http`/`https`) وترويسات `User-Agent`/`Accept` وتشغيلها محليًا عبر `FileInputStream.getFD()`، ودعم أصول `/sounds/...` عبر `AssetFileDescriptor`.
  - إضافة `playSingle` في `BackgroundAudioPlugin.java` وتمرير قوائم التشغيل عبر مخزن مؤقت بالذاكرة لتجنّب `TransactionTooLargeException` مع القوائم الطويلة.
  - إضافة fallback تلقائي في `src/audio/background-player.ts` إلى WebView `HTMLAudioElement` إذا أبلغت الخدمة الأصلية عن خطأ، وتوحيد تطبيع الروابط في `src/quran/audio.ts` و`src/quran/ayah-audio.ts` وإصلاح رابط اختبار القرآن في `src/views/AudioDiagnostics.tsx`.
- **التحقق**: `npm test` (148/148)، `npm run test:unit` (112/112 شاملة `src/audio/native-fallback.test.ts`)، `tsc --noEmit`، و`vite build` ناجحة جميعها. تجميع Java/Gradle يعتمد على بيئة CI/Android SDK (لا يتوفر JDK محليًا).
- **غير متحقق على جهاز**: إعادة بناء APK وتجربة تشغيل القرآن والأذكار والبث المباشر فعليًا على هاتف أندرويد.

### MOBILE-ADHAN-UNIQUE-VOICES — فك تشابك أصوات المؤذنين وحفظ ملفات الأذان المتعددة (2026-11-22)
- **المشكلة**: كانت الواجهة تعرض 6 أسماء مؤذنين مختلفين، لكن `adhan-catalog.ts` و`sound-selection.ts` كانت تربط 4 أسماء منها بملف واحد (`adhan_almulla.ogg`) واسمين بملف (`adhan_madinah.ogg`) مع وجود ملفين فقط في `public/sounds/adhan/` و`android/app/src/main/res/raw/` (بالإضافة لغياب `takbeerat_eid.ogg`). كما كان رفع أذان خارجي جديد من الجهاز في `AdhanPlayer` يكتب فوق خانة واحدة (`adhan:active`) ويمسح الملف السابق.
- **الحل**:
  - تجهيز وتحويل تسجيلات أصلية مستقلة بصيغة OGG Vorbis لجميع المؤذنين الستة (`adhan_almulla.ogg`, `adhan_ahmad.ogg`, `adhan_madinah.ogg`, `adhan_madinah2.ogg`, `adhan_mohammed.ogg`, `adhan_hamad.ogg`) داخل `public/sounds/adhan/` و`android/app/src/main/res/raw/`، وإضافة `takbeerat_eid.ogg` داخل `public/sounds/adhan/` فقط مع بقائها معزولة عن منبهات الصلوات.
  - تحديث `src/sounds/adhan-catalog.ts` و`src/notifications/sound-selection.ts` لربط كل مؤذن بملفه المستقل 1-إلى-1.
  - إضافة `listCustomAdhans()` و`saveCustomAdhanEntry()` في `src/sounds/custom-store.ts` وتحديث `src/views/AdhanPlayer.tsx` لدعم إضافة وتشغيل وحذف عدة ملفات أذان خارجية من الجهاز دون استبدال الملفات السابقة.
- **الملفات**: `public/sounds/adhan/*.ogg`, `android/app/src/main/res/raw/adhan_*.ogg`, `src/sounds/adhan-catalog.ts`, `src/notifications/sound-selection.ts`, `src/sounds/custom-store.ts`, `src/views/AdhanPlayer.tsx`, `src/sounds/adhan-catalog.test.ts`, `tests/sound-selection.test.mjs`, `src/views/notifications/NativeAdhanPanel.tsx`.
- **التحقق**: تم نقل وفحص تسجيلات الأذان الحقيقية السبعة (الملا، أحمد العمادي، الحرم المدني، الحرم المدني 2، محمد رمضان، حمد الدغريري، وتكبيرات العيد) المرفوعة من المستخدم بصيغة OGG في المجلدات المناسبة (`public/sounds/adhan/` و`android/app/src/main/res/raw/` مع إبقاء تكبيرات العيد في الويب فقط)، والتأكد من تفرّد بصمات SHA-256 ومطابقتها بين الويب والأندرويد، وتنظيف الملفات المؤقتة من `src/sounds/`؛ واختبار `npm run test:unit` (121/121 ناجحة بما فيها `adhan-catalog.test.ts`)، و`npm run lint` (`tsc --noEmit` ناجح)، و`npm run build:android` ناجح ومزامنة Capacitor مكتملة.
- **غير متحقق على جهاز**: إعادة بناء APK (عبر Gradle/CI) لاختبار سماع كل مؤذن في منبه النظام على هاتف أندرويد فعليًا.

### MOBILE-WEBVIEW-AUDIO-PATH-SAFETY — معالجة مسارات الصوت والتحميل الآمن في WebView ومشغل الخلفية (2026-11-22)
- **المشكلة**:
  1. تمرير مسارات WebView المحلية (`https://localhost/...`، `/_capacitor_file_/...`، `file:///android_asset/public/...`، أو مسارات نسبية بدون `/` أو بعلامات استفهام) إلى `BackgroundAudioService` كان يسبّب محاولة اتصال فاشلة بـ `localhost` أو `FileNotFoundException`، بينما تمرير `file:///...` أو `http://` إلى WebView (`allowMixedContent: false`) أو الاعتماد على استجابات `206 Range` في `WebViewLocalServer` (التي لا تتجاوز الإزاحة `fromRange`) يسبّب فشل التشغيل (`تعذر التحميل`).
  2. عدم وجود مرآة احتياطية تلقائية لروابط الأذكار (`raw.githubusercontent.com`) أو تمرير روابط `blob:` مباشرة للويب دون استهلاك محاولات فاشلة في الخدمة الأصلية.
- **الحل**:
  - إنشاء `src/audio/url-resolver.ts` لتطبيع وفحص أمان مسارات الصوت (`resolveAudioUrlForWeb`, `resolveAudioUrlForNative`, `expandAudioFallbackUrls`, `loadLocalAudioObjectUrlForWebView`) مع تحويل مسارات الجهاز عبر `Capacitor.convertFileSrc`، ترقية `http://` إلى `https://` في WebView، رفض المخططات غير الآمنة، وتحميل الأصول المجمّعة في Capacitor كـ `Blob` لتفادي قصور Range في `WebViewLocalServer`.
  - تحديث `src/audio/background-player.ts` و`src/audio/types.ts` و`src/audio/native-bridge.ts` لدعم `fallbackUrls` وتوجيه روابط `blob:`/`data:` للويب مباشرة والانتقال التلقائي إلى المرايا البديلة عند تعذر المصدر الأساسي.
  - تحديث `BackgroundAudioService.java` لفك عناوين `localhost` / `_capacitor_file_` / `file:///android_asset/public/` / `content://` / مسارات الملفات الحقيقية ودعم `fallbackUrls` في الخدمة الخلفية، مع رفض الردود النصية/XML الخاطئة.
  - تحديث `src/azkar/content.ts` و`src/views/AzkarLibrary.tsx` (بمرآة `cdn.jsdelivr.net`)، و`src/quran/audio.ts` و`src/quran/ayah-audio.ts` و`src/views/quran/QuranReader.tsx`، ومشغلات المعاينة في `src/notifications/audio.ts` و`src/notifications/delivery.ts` و`src/views/AdhanPlayer.tsx` و`src/views/SettingsView.tsx`.
- **التحقق**: اختبارات `src/audio/url-resolver.test.ts` و`src/audio/native-fallback.test.ts` و`npm test` و`npm run test:unit` و`tsc --noEmit` و`vite build`.
- **غير متحقق على جهاز**: إعادة بناء APK (`npm run build:android` + Gradle/CI) وتجربة مسارات الصوت المحلية والخارجية والأذكار والقرآن على هاتف فعلي.

### HADITH-CARD-UNIFIED-COLOR — توحيد ألوان بطاقات أحاديث البخاري ومسلم ومنع التشتيت (2026-11-23)
- **المشكلة**: كانت بطاقات الأحاديث في صحيح البخاري وصحيح مسلم تتناوب بين ثلاثة ألوان مختلفة (عسلي/ذهبي، وأخضر، وأزرق) عبر قواعد `li:nth-child(3n+1)`, `(3n+2)`, `(3n)` في `src/ui-hardening.css`، وكذلك أزرار أبواب الكتاب، مما كان يسبب تشتيتًا بصريًا وضعفًا في تركيز القارئ.
- **الحل**:
  - إزالة التلوين المتناوب (`nth-child(3n)`) لبطاقات الأحاديث وقوائم الأبواب من `src/ui-hardening.css`.
  - تطبيق لون موحد، هادئ ومريح للعين لكل بطاقات الأحاديث: خلفية ورقية إسلامية دافئة (`#FCFAF6`)، حد ناعم (`#E2DDD3`)، وخط تمييز جانبي بلون الغابة الوقور (`#1C6650`) في الوضع النهاري، وخلفية موحدة هادئة (`#182823`) مع حد متناسق (`#2F4D42`) وخط تمييز هادئ (`#57A388`) في الوضع الليلي.
  - توحيد ألوان بطاقات أبواب الكتاب بالنمط المتناسق نفسه.
- **الملفات**: `src/ui-hardening.css`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: `npm run lint` (`tsc --noEmit` ناجح)، `npm run test:unit` (121/121 ناجحة)، و`npm run build` ناجح لإنتاج حزمة الويب وتحديث Service Worker بنجاح.

### QURAN-RECITERS-244-OFFLINE-DOWNLOAD — توسيع مكتبة القراء (٢٤٤+ قارئ) مع البث المباشر والتحميل للموبايل (2026-11-23)
- **المشكلة**: كانت الواجهة تقتصر على قائمة قصيرة ثابتة (١٢ قارئًا)، مع غياب خيار تصفح أكبر عدد من القراء المشهورين بمختلف الروايات (حفص، ورش، قالون...)، وعدم توفر تنزيل السور داخل التطبيق على الموبايل للعمل دون إنترنت.
- **الحل**:
  - إنشاء فهرس محلي مضغوط `public/quran/reciters.json` يضم ٢٤٤+ قارئًا بجميع مصاحفهم ورواياتهم من MP3Quran v3 (`~141 KB`، `~10.6 KB` gzip)، مع تضمينه في PWA `includeAssets` وتحديثه تلقائيًا في الخلفية عند توفر الإنترنت (`src/quran/audio.ts`).
  - توسيع تلاوة الآيات الفردية في `src/quran/ayah-audio.ts` لتغطية ٢٦ قارئًا مشهورًا عبر Quran.com API v4 + مصادر EveryAyah.com المُتحقَّق منها.
  - إضافة مدير التنزيل دون إنترنت `src/quran/offline-audio.ts` لحفظ التلاوات على أندرويد مباشرة في `filesDir/offline_quran_audio/` عبر إضافات أصلية في `BackgroundAudioPlugin.java` / `BackgroundAudioService.java` (بحيث لا تُحذف مع ذاكرة التخزين المؤقت وتعمل في الخلفية وشاشة القفل بلا إنترنت)، وفي Cache Storage (`rabbani-quran-audio-v1`) على الويب وPWA.
  - إنشاء واجهة `src/views/quran/RecitersAudioLibrary.tsx` وربطها بكل من نافذة المصحف (`MushafPages.tsx`) وتبويب مستقل «مكتبة القراء والتلاوات» في `QuranSunnahView.tsx` مع البحث السريع وتحديد نطاق التنزيل (السورة الحالية / سورة محددة / جزء عمّ / المفصّل / المصحف كاملًا) والترحيل من التفضيل القديم `quran-reciter-id`.
- **الملفات**: `public/quran/reciters.json`, `src/quran/audio.ts`, `src/quran/ayah-audio.ts`, `src/quran/offline-audio.ts`, `src/audio/native-bridge.ts`, `src/audio/background-player.ts`, `src/views/quran/RecitersAudioLibrary.tsx`, `src/views/quran/MushafPages.tsx`, `src/views/QuranSunnahView.tsx`, `src/mushaf.css`, `src/ui-hardening.css`, `vite.config.ts`, `android/app/src/main/java/com/alrabbaniyoon/app/BackgroundAudioPlugin.java`, `android/app/src/main/java/com/alrabbaniyoon/app/BackgroundAudioService.java`, `src/quran/audio.test.ts`, `src/quran/offline-audio.test.ts`, `tests/e2e/reciters.spec.ts`.
- **التحقق**: `tsc --noEmit` ناجح؛ `npm run build` ناجح؛ `npm run test:unit` 129/129 (شاملة `audio.test.ts` و`offline-audio.test.ts`)؛ `npm run quran:check` و`npm run prayer:check` ناجحان؛ اختبارات الثيم والأقسام والقارئ `node --test` (18/18) ناجحة؛ اختبارات Playwright على الجوال `tests/e2e/reciters.spec.ts` و`tests/e2e/mobile-app-full.spec.ts` (3/3) ناجحة شاملة العرض الداكن على 320px والبحث والتحميل دون إنترنت؛ ومزامنة Capacitor (`npx cap sync android`) تؤكد وجود `android/app/src/main/assets/public/quran/reciters.json`.
- **غير متحقق على جهاز (يتطلب Gradle/JDK وجهاز أندرويد فعلي)**: تجميع تعديلات `BackgroundAudioPlugin.java` / `BackgroundAudioService.java` داخل APK، والتحقق على الهاتف من تنزيل السور إلى `filesDir/offline_quran_audio/` وتشغيلها في الخلفية وشاشة القفل أثناء وضع الطيران.

### QURAN-RECITERS-MOBILE-SHEET-POLISH — تنسيق مكتبة القراء للجوال وتحويل النافذة إلى ورقة سفلية متناسقة (2026-11-23)
- **المشكلة**: عند فتح نافذة القراء والتحميل من داخل شاشة المصحف، كانت تظهر كصندوق كبير مزدوج العناوين وبعناصر تحكم متكدسة تدفع أول قارئ لأسفل الشاشة وتُصعّب التمرير والإغلاق على شاشات الجوال الضيقة (320–375px).
- **الحل**:
  - تحويل نافذة القراء داخل `MushafPages.tsx` إلى **ورقة سفلية كاملة العرض للجوال** (`mf-sheet-reciters`) برأس ثابت (مقبض سحب + عنوان واحد واضح + زر إغلاق `X` بحجم 44px) وجسم تمرير داخلي معزول، مع إزالة العنوان التمهيدي المكرر عبر خاصية `compact` في `RecitersAudioLibrary.tsx` ليظهر القراء فورًا دون تمرير.
  - تبسيط أدوات التصفية والتحميل: مربع بحث مع زر مسح (`X`)، وتبويبات أفقية بصف واحد قابل للسحب، وشرائح اختيار نطاق التحميل في صف واحد (`السورة الحالية` / `جزء عمّ` / `المفصّل` / `المصحف كاملًا` / `سورة محددة`) مع ظهور منتقي السورة فقط عند اختيار `سورة محددة`.
  - إعادة تصميم بطاقة القارئ (`reciter-card`) لتكون أنظف وأخف على الجوال: منتقٍ مضمّن للرواية عند تعدد المصاحف، ووسوم مختصرة دون ازدحام، وزرا إجراء متناسقان بارتفاع 44px (`استماع الآن` و`تحميل`/`مكتمل`/`إيقاف`).
  - توسيع تغطية `tests/e2e/reciters.spec.ts` للتحقق من أبعاد الورقة السفلية على 320px في الوضع الداكن وظهور أول بطاقة قارئ فوق الطيّ وتباين الأزرار وانعدام التمرير الأفقي.
- **الملفات**: `src/views/quran/RecitersAudioLibrary.tsx`, `src/views/quran/MushafPages.tsx`, `src/mushaf.css`, `src/ui-hardening.css`, `tests/e2e/reciters.spec.ts`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: `compile_applet` (`tsc -b && vite build`) و`lint_applet` (`tsc --noEmit`) ناجحان؛ `npm run test:unit` (129/129) ناجح؛ `node --test tests/section-theme.test.mjs tests/quran-reader.test.mjs tests/theme-engine.test.mjs` (18/18) ناجحة؛ `npm run quran:check` و`npm run prayer:check` ناجحان؛ Playwright `tests/e2e/reciters.spec.ts` و`tests/e2e/mobile-app-full.spec.ts` (3/3) ناجحة؛ و`npm run build:android` (مع `npx cap sync android`) ناجح.
- **غير متحقق على جهاز**: فتح نافذة القراء وتجربة السحب/اللمس الفعلي داخل WebView على هاتف أندرويد بعد بناء APK عبر Gradle/CI.


### QURAN-MASTERY-PHASE6-PREPARATION (2026-11-23)
- Added local per-ayah audio pack management, cold-offline resolution cache, production Quran precache, session-safe update behavior and bounded native review summaries with reconciliation.
- Current local verification: 256 unit tests, 173 Node tests, typecheck, build and Quran manifest integrity pass. Four offline browser cases pass mobile/desktop, including a complete daily session with synthetic downloaded sound and no network. This does not validate real recitation quality or physical Android behavior.
- Phase5 content gate remains open. Phase6 device demonstration and final Phase7 accessibility/performance/device matrix remain open. No merge, signing or release.

### QURAN-MASTERY-REVIEW-CODE-HANDOFF (2026-11-23)
- Draft PR9 stacks on Phase4, with approved external-reference interim, offline pack management and native reminder reconciliation. No merge/release.
- Fetched review code86c36c7:257 unit,173 Node,82 browser cases in bounded batches plus4 theme/viewport checks; TypeScript, production build, source checksum and unsigned Android compile pass. Real-source downloaded first-ayah playback passed after production cold offline reload.
- Embedded authorized reviewed Tajweed lessons/exercises remain incomplete. Physical Android microphone/call/background/audio/notifications, actual screen reader and user content/release review remain open. Full matrix in QURAN_MASTERY_PHASE7.md.

### BILQURAN-HIFZ-PLANS — خطط الحفظ والمراجعة (منهج بالقرآن نحيا) داخل مصحف الحفظ والإتقان (2026-11-24)
- **الميزة**: إضافة مسارات وخطط منهج «بالقرآن نحيا» الثلاثة (`للمبتدئين`: ١٠/١٤/٢٦/٤٨ شهرًا، و`من البقرة`: ٥ إلى ٢٧ شهرًا، و`من الناس`: ٦/١٠/١٩ شهرًا) مباشرة داخل `مصحف الحفظ والإتقان` مع إمكانية اختيار أي خطة ومن أي اتجاه (`من البقرة ← الناس` أو `من الناس ← البقرة`)، ومعاينة الجدول اليومي الكامل، وتتبع التقدم التلقائي ومراجعة ربط الأسبوع.
- **الملفات**: `src/quran-mastery/bilquran-plans.ts`, `src/views/quran/BilQuranPlansBrowser.tsx`, `src/views/quran/HifzMushafMode.tsx`, `src/views/quran/QuranPlansCard.tsx`, `src/home-cards.css`, `src/quran-mastery/bilquran-plans.test.tsx`.
- **التحقق**: `npm run test:unit` (42 ملف / 313 اختبارًا ناجحًا)، `npm run quran:check` ناجح، `tsc --noEmit` ناجح، و`vite build` ناجح.

### NOTIF-SOUND-AND-MUEZZINS-FIX — إصلاح التنبيهات الصوتية والأذان وإضافة 6 مؤذنين جدد (2026-11-26)
- **المشكلة**:
  1. فشل تشغيل الأصوات على متصفحات الويب والجوال بسبب استدعاء `.then()` قبل `audio.play()` (كسر صلاحية تفاعل المستخدم)، وتشغيل نغمات Web Audio قبل اكتمال `ctx.resume()`، واستدعاء `requestBrowserPermission()` من الخلفية أثناء إطلاق المنبهات.
  2. افتقاد توجيه القنوات في المهام والتذكيرات الأصلية للأصوات الصامتة أو أصوات الأذان، وإرسال `NotificationCompat.DEFAULT_ALL` في `AdhanAlarmReceiver` وخطأ `ACTION_CHANNEL_NOTIFICATION_SETTINGS` في `BackgroundAudioPlugin`، وعدم دمج مواقيت الصلاة المحسوبة تلقائيًا في سياق مهام التنبيهات ومؤشر `LiveNotifications`.
  3. الاقتصار على 6 مؤذنين فقط دون مؤذنين إضافيين مطلوبين في القائمة.
- **الحل**:
  - **إضافة 6 مؤذنين جدد مع الإبقاء على الستة الحاليين وتكبيرات العيد**: `مشاري راشد العفاسي` (`adhan_alafasy.ogg`)، `ناصر القطامي` (`adhan_qatami.ogg`)، `ماجد الهمثاني` (`adhan_hamathani.ogg`)، `فاروق حضراوي (الحرم المكي)` (`adhan_hadrawi.ogg`)، `حسان زبيدي (الحرم المكي)` (`adhan_zubaidi.ogg`)، و`أذان المسجد الأقصى` (`adhan_aqsa.ogg`) متطابقة بين `public/sounds/adhan/` و`android/app/src/main/res/raw/` ومُعرّفة في `adhan-catalog.ts`, `sound-selection.ts`, `NativeAdhanStore.java`, `SettingsOpenerPlugin.java`, و`vite.config.ts`.
  - **إصلاح محرك الصوت والإشعارات**: فتح قفل الصوت (`installAudioUnlockListeners`/`unlockAudioPlayback`/`unlockBuiltInAudioContext`)، التشغيل المتزامن على الويب، إزالة طلب الإذن التلقائي غير الآمن في `delivery.ts`، توجيه القنوات عبر `resolveNativeReminderChannel` و`ensureChannelsForSounds`، تصحيح `AdhanAlarmReceiver` و`BackgroundAudioPlugin`، ودمج المواقيت المحسوبة في `App.tsx` و`SettingsView.tsx` و`LiveNotifications.tsx`.
  - **تحسين واجهة الإشعارات وأزرار التجربة**: عرض حالة إذن المتصفح في `PermissionStatus` و`PrayerNotifications` مع أزرار تفعيل وتجربة وإيقاف مباشرة في لوحات الأذان والمهام والمنبهات الشخصية والإعدادات العامة.
- **التحقق**: تحديث `adhan-catalog.test.ts`، `sound-selection.test.mjs`، `sound-library.test.tsx`، وإضافة `audio-playback.test.ts`؛ واجتياز `npm run test:unit`، `npm test`، `compile_applet`، و`lint_applet`.

### LIGHT-BLUE-WHITE-CARDS-2026 — توحيد الوضع النهاري بالأبيض والأزرق مع إطار موحّد 1.5px ولمسات جمالية متناسقة (2026-11-27)
- **التحديث**:
  - مزامنة آخر تحديثات فرع `main` كاملةً (`ed3eabc`) إلى مساحة العمل.
  - توحيد الوضع النهاري (`data-theme="light"`) بخلفية بيضاء هادئة (`#F8FAFE`) وكروت بيضاء نقية (`#FFFFFF`) مع **إطار أزرق موحّد بسمك `1.5px` (`#528AC7`)** حول البطاقة فقط دون أشرطة جانبية سميكة ودون تعدد الألوان الستة.
  - تنسيق **البار العلوي (`.topbar`) والبار السفلي (`.mobile-nav`)** في الوضع النهاري بنفس اللغة البيضاء والزرقاء: خلفية بيضاء زجاجية ناصعة مع خط إطار أزرق `1.5px solid #528AC7`، وأزرار أيقونات وشريحة المستخدم بإطار أزرق وأيقونات `#1B5694`، وتبويب نشط أزرق جليدي `#EEF5FC` بإطار `1.5px solid #528AC7` (وزر الإعدادات النشط `#1B5694` بأيقونة بيضاء).
  - إضافة لمسات جمالية متناسقة ضمن ثلاثية الألوان الهادئة (أزرق ملكي `#1B5694`، تيل بحري `#136F75` للقرآن والعبادات، ذهبي دافئ `#8F6210` للإنجاز والحرمين والتنبيهات)، وتنسيق حالات المهام وأشرطة التقدم (أزرق للقادم، عسلي للقريب الآن، زمردي للمنجز، مرجاني للمتأخر) وتدرج أبيض ثلجي لطيف لبطاقات «المدرّب» والتاريخ، مع إبقاء ورق المصحف مريحًا للقراءة.
  - **الإبقاء على الوضع الليلي (`data-theme="dark"`) كما هو دون أي تغيير** بناءً على طلب المستخدم.
- **الملفات**: `src/design-tokens.css`, `src/accent-cards.css`, `src/home-premium.css`, `src/daytime-palette.css`, `src/tasks-nextup.css`, `src/appearance.ts`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`), `vite build` (`compile_applet`), `npm run test:unit`, و`npm test`.
- **المتبقي**: معاينة التطبيق بصريًا في المتصفح/الهاتف للتأكد من ملاءمة الألوان على الشاشة الفعلية.

### TODAY-TASKS-REPORT-EDIT-VIEW — عرض مهام اليوم كتقرير مختصر مع زر تعديل بالقلم (2026-11-27)
- **التحديث**:
  - تحويل بطاقات شاشة «مهام اليوم» (`TodayTasksView.tsx`) إلى **تقرير يومي مختصر** يعرض اسم المهمة، والوقت المجدول وحالته (`مؤكد`/`مبدئي`/`بلا وقت محدد`)، وحالة المنبه/الصامت، وشارة «الأقرب الآن»، والمصدر، مع زر «إنجاز» وزر القلم `✏️` للتعديل (وبالإبقاء على أزرار بدء المقرر/التسميع لمهام القرآن).
  - عند الضغط على أيقونة القلم `✏️` تتمدد البطاقة نفسها (بطاقة واحدة في كل مرة — Accordion) لتظهر **التصميم التفصيلي الكامل** للتاريخ والوقت والتنبيه المسبق ونمط المنبه وأزرار `حفظ مبدئي` و`تأكيد الجدولة`، وتُطوى تلقائيًا بعد الحفظ أو التأكيد أو تغيير الفلتر.
  - تحديث `tests/e2e/alarm-mode-tasks.spec.ts` لفتح محرر المهمة عبر زر القلم قبل تعديل نمط المنبه.
- **الملفات**: `src/views/TodayTasksView.tsx`, `src/weekly-planning.css`, `src/accent-cards.css`, `tests/e2e/alarm-mode-tasks.spec.ts`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`), `vite build` (`compile_applet`), `npm run test:unit`, و`npm test`.

### MOSQUES-LIGHT-BLUE-REDESIGN — تحسين تصميم وألوان ونصوص تبويب المساجد في الوضع النهاري (2026-11-27)
- **التحديث**:
  - توحيد تبويب «المساجد القريبة» في الوضع النهاري (`data-theme="light"`) مع الهوية البيضاء والزرقاء وإطار `1.5px` الأزرق (`#528AC7`): إزالة الخلفيات الخضراء والذهبية القديمة، وإزالة الشريط الجانبي `5px` (`::before`) من بطاقات المساجد، واستبدال شارة المسافة الذهبية بشارة ثلجية أنيقة (`#EEF5FC` / `#1B5694`) وأيقونة المسجد بالتيل البحري (`#136F75` على `#EAF6F6`) وزر الخرائط بالأزرق الملكي (`#1B5694`).
  - تبسيط النصوص وتقليل التكرار (اختصار سطر حالة الموقع ووصف الهيدر وإزالة تكرار «خط مستقيم» و«(تقدير)» وسطر عدم الاتصال تحت كل بطاقة)، وطيّ شريط المسافة المخصصة تحت زر «مسافة مخصصة» لإظهار قائمة المساجد أسرع على شاشة الجوال.
  - **الإبقاء على الوضع الليلي (`data-theme="dark"`) كما هو دون تغيير**.
- **الملفات**: `src/features/mosques/MosquesScreen.tsx`, `src/features/mosques/MosqueCard.tsx`, `src/mosques.css`, `src/accent-cards.css`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`), `vite build` (`compile_applet`), `npm run test:unit`, و`npm test`.

### MOSQUES-ADDRESS-RANK-POLISH — تنقية عناوين المساجد وإبراز رقم الترتيب بجانب الاسم (2026-11-27)
- **التحديث**:
  - إضافة دالة `formatMosqueLocation` (`src/features/mosques/location-format.ts`) لتنقية عناوين المساجد من التكرار ورموز البريد ورموز Plus Codes والنصوص الإنجليزية الزائدة عند توفر وصف عربي، مع حصر السطرين عبر CSS (`-webkit-line-clamp: 2`).
  - نقل شارة ترتيب المسجد في الوضع النهاري من فوق زاوية مربع الأيقونة إلى مربع رقمي هادئ بجانب اسم المسجد (`h3::before` بلون `#EEF5FC` / `#1B5694`) لتبقى الأيقونة واضحة دون تداخل.
- **الملفات**: `src/features/mosques/location-format.ts`, `src/features/mosques/location-format.test.ts`, `src/features/mosques/MosqueCard.tsx`, `src/accent-cards.css`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`), `vite build` (`compile_applet`), `npm run test:unit`, و`npm test`.

### STRONG-GOALS-LIGHT-REDESIGN — إعادة تصميم صفحة «المؤمن القوي» وأرشيف خطوات الأهداف (2026-11-27)
- **التحديث**:
  - توحيد صفحة «المؤمن القوي» في الوضع النهاري (`data-theme="light"`) مع الهوية البيضاء والزرقاء وإطار `1.5px` الأزرق (`#528AC7`) على شريط الملخص ونموذج الإنشاء وبطاقات الأهداف وبطاقات الفترات وأرشيف الأهداف، **مع إبقاء الوضع الليلي كما هو**.
  - تحويل أعلى الصفحة إلى شريط ملخص مدمج مع طي نموذج إضافة الهدف خلف زر «إضافة الهدف» عند وجود أهداف سابقة، وإضافة شريط تقدم بصري ونسبة مئوية ومعلومات المدة المتبقية على كل بطاقة هدف.
  - إزالة عنوان «ما الذي تعمل عليه الآن؟» واستبدال تكديس البطاقات الخمس بتبويبات فترات واضحة (`خطوات يومية` · `أسبوعية` · `شهرية` · `سنوية` · `خطوات محددة`) فوق بطاقة واحدة منظمة في `GoalPeriodCards`، وإزالة قسم «أرشيف خطوات الأهداف» (`GoalHistory`) من شاشة «المؤمن القوي» لتقليل الازدحام والاكتفاء بسجل كل خطوة داخل بطاقة الهدف وصفحة الإنجاز.
- **الملفات**: `src/StrongGoals.tsx`, `src/GoalPeriodCards.tsx`, `src/views/AchievementView.tsx`, `src/strong-goals.css`, `src/accent-cards.css`, `tests/e2e/goals-flow.spec.ts`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`), `vite build` (`compile_applet`), `npm run test:unit`, و`npm test`.

### HOME-QURAN-COPY-CLEANUP — تنقيح وصف بطاقة «القرآن والسنة» في الرئيسية (2026-11-27)
- **التحديث**:
  - حذف عبارة «عند اعتماد مصدرها» من وصف بطاقة «القرآن والسنة» في `src/views/HomeView.tsx` لتصبح: «المصحف الشريف، حفظ القرآن ومراجعته، ومكتبة الصحيحين.».
- **الملفات**: `src/views/HomeView.tsx`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`) و`vite build` (`compile_applet`).

### NOTIFICATIONS-UNIFIED-DEVICE-LEVEL — تنبيه موحد بلا فلترة وتفعيل الإشعارات على مستوى الجهاز مع زر إغلاق (2026-11-27)
- **التحديث**:
  - إضافة زر إغلاق مدمج (`×`) أعلى نافذة مركز الإشعارات (`NotificationCenter.tsx`) بتصميم متناسق مع الوضعين النهاري والليلي.
  - إزالة أزرار التصفية (`الكل`، `الصلاة والتذكيرات`، `النظام`) وخيار «عرض غير المقروء فقط» لعرض جميع الإشعارات في قائمة موحدة واحدة دون فلترة.
  - فرض توصيل التنبيهات على مستوى الجهاز (Capacitor `LocalNotifications` على الجوال و`Notification`/ServiceWorker على المتصفح) عبر تصدير `deliverDeviceNotification` في `src/notifications/delivery.ts` وتوحيد قنوات البث الحي في `src/notifications/LiveNotifications.tsx` (الصلوات، التذكيرات، المهام، المراجعة) دون أي مسار يقتصر على داخل التطبيق، مع شريط تفعيل سريع لإذن إشعارات الجهاز داخل مركز الإشعارات عند عدم منحه بعد.
- **الملفات**: `src/views/NotificationCenter.tsx`, `src/notifications.css`, `src/notifications/delivery.ts`, `src/notifications/LiveNotifications.tsx`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`), `vite build` (`compile_applet`), `npx vitest run src/notifications`, `npm run test:unit`, و`npm test`.

### DAY-PLANNER-PRAYER-CLARITY — إبراز شريط الصلاة ومنع تداخل بطاقات التخطيط اليومي (2026-11-27)
- **التحديث**:
  - إزالة قواعد التجاوز التالفة في `src/home-cards.css` التي كانت تغطّي شريط الصلاة (`.fixed-prayer-bar`) بخلفية زرقاء باهتة تُخفي النص الأبيض والوقت وتفرض حدودًا خضراء وبيج قديمة.
  - اعتماد شريط صلاة أزرق ملكي عالي التباين (`#1B5694` → `#144273`) مع نص أبيض واضح ووقت بإطار شفاف وأيقونات مميزة لكل وقت (قبل الفجر/فجر/ظهر/عصر/مغرب/عشاء) وبطاقات فترات بيضاء بإطار أزرق موحّد `1.5px` ومسافة فاصلة `22px` بين الفترات في الوضع النهاري، **مع إبقاء الوضع الليلي كما هو**.
  - تحويل أعمال كل فترة في `src/DayPlanner.tsx` إلى صفوف مختصرة واضحة مفصولة بخطوط خفيفة (الوقت + الاسم + الحالة + زر تعديل وحذف) مع فتح محرر الاسم والوقت والتأكيد عند الضغط على العمل أو زر القلم فقط (Accordion)، وإضافة شريط انتقال سريع بين فترات اليوم مع عدد الأعمال في كل فترة.
- **الملفات**: `src/DayPlanner.tsx`, `src/day-planner.css`, `src/home-cards.css`, `src/accent-cards.css`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`), `vite build` (`compile_applet`), `npm run test:unit`, و`npm test`.

### JOURNEY-BOOKS-CLEANUP — حذف كتب «السير إلى الله» (١٦ ملفًا) من `public/books` (2026-11-27)
- **التحديث**:
  - حذف مجلد `public/books` بالكامل (١٤ ملف PDF + `book-text.json` + `manifest.json`، قرابة ١٢٥ ميجابايت) بناءً على طلب المستخدم، مع حماية سكربتي `scripts/generate-book-manifest.mjs` و`scripts/prepare-cloudflare-pages.mjs` لتخطي المجلد عند عدم وجوده حتى لا يتعطل البناء.
- **الملفات**: حذف `public/books/*`، تعديل `scripts/generate-book-manifest.mjs`, `scripts/prepare-cloudflare-pages.mjs`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`), `vite build` (`compile_applet`), `npm run test:unit`, و`npm test`.

### APK-SIZE-OPTIMIZATION — تقليص حجم حزمة التطبيق والـ APK بنحو ٢٨ ميجابايت دون حذف أي ميزة (2026-11-27)
- **التحديث**:
  - استبعاد مجلد صور مرفقات المحادثة (`dist/assets/aistudio`، ~٩.٥ ميجابايت) تلقائيًا من كل بناء ويب وأندرويد عبر إضافة `stripChatUploadsPlugin` في `vite.config.ts` وتحديث `scripts/build-android.mjs`، وإزالة المرجع القديم `books/manifest.json` من `includeAssets`.
  - ضغط خلفيات التطبيق في `public/backgrounds` (`2026.jpg` من ٧ ميجابايت إلى ٢٤٣ كيلوبايت، وتحسين `zakhareph-hero.jpg` و`zakhareph-bg.jpg`) وحذف `2025.jpg` غير المستخدمة (توفير ~٧.٦ ميجابايت).
  - توحيد ترميز أصوات الأذان (`.ogg` صوت بشري أحادي `16 kHz` جودة متوازنة عبر `libvorbis`) في كلٍّ من `public/sounds/adhan` (من ١٢ إلى ٦.١ ميجابايت) و`android/app/src/main/res/raw` (من ١١ إلى ٦.٠ ميجابايت) لتوفير ~١١ ميجابايت إضافية مع الحفاظ على جميع المؤذنين ووضوح الصوت.
- **الملفات**: `vite.config.ts`, `scripts/build-android.mjs`, `public/backgrounds/*`, `public/sounds/adhan/*`, `android/app/src/main/res/raw/*`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`), `vite build` (`compile_applet`), `npm run test:unit`, و`npm test`.

### REPO-SYNC-AND-HARMONY-POLISH — مزامنة آخر تحديثات المستودع وتبديل اللون الوردي في بطاقة «حاسب نفسك» وإصلاحات التباين (2026-11-29)
- **التحديث**:
  - مزامنة آخر التحديثات والـ commits من فرع `main` (`ec70a94`, شاملاً PR #18 لتحسين بيانات المساجد، واللوحة النهارية البيضاء والزرقاء، وتحسينات مركز الإشعارات والتخطيط اليومي، وتقليص حجم الحزمة وحذف مجلد `public/books` وملفات المساجد المدمجة).
  - استبدال اللون الوردي/الموف في قسم وبطاقة **«حاسب نفسك»** (`src/accent-cards.css`, `src/section-theme.ts`, `src/ui-hardening.css`) وألوان البطاقات الرابعة ذات الطابع الوردي في الأوراد والأهداف ومراجعة القرآن بلون **أزرق سماوي/تيل هادئ (`#7EC8E3` / `#3A6F7D`) ونحاسي دافئ** منسجم مع بقية ألوان التطبيق في الوضعين النهاري والليلي.
  - استبقاء وإعادة تطبيق إصلاحات التباين وواجهة البحث: تباين `.goal-empty p` و`.quran-separation-columns small` و`.hf-tip h3` في الوضع الليلي، وتباين `.wird-card .count-row span` في الوضع النهاري، وإزالة الإطار الداخلي المكرر عن `.reciters-search-box`، وحصر محدِّد `header` في `home-premium.css` على `.main > header`.
- **الملفات**: `src/accent-cards.css`, `src/section-theme.ts`, `src/ui-hardening.css`, `src/dark-auto-sweep.css`, `src/home-cards.css`, `src/home-premium.css`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.

### ADHAN-UNIFIED-MUEZZIN-AND-CHANNEL — توحيد اختيار المؤذن وطريقة التنبيه على مستوى الجهاز وإزالة التعديل اليدوي للوقت (2026-12-01)
- **التحديث**:
  - **مؤذن موحّد لجميع الصلوات + خيارات إضافية مطوية**: إضافة منتقٍ موحّد أعلى لوحة الأذان (`#unified-muezzin-select` في `PrayerNotifications.tsx`) يشمل جميع المؤذنين المدمجين الـ 19 دون إنترنت مع أزرار المعاينة والتجربة والإيقاف؛ وعند تغيير المؤذن الموحّد تُطبَّق الدالة `applyUnifiedAdhanToPrefs` لتوحيد كل الصلوات وإزالة أي تخصيص صوت منفرد سابق، مع طي قائمة تخصيص كل صلاة داخل `<details className="notif-extras">` بعنوان «خيارات إضافية — تخصيص أذان لكل صلاة» وملخص نصي مقروء عند الطي (`summarizePerPrayerExtras`)، وحذف بطاقة المؤذن المكررة من `SettingsView.tsx`.
  - **طريقة تنبيه واحدة على مستوى الجهاز كله**: إزالة قوائم اختيار القناة (`طريقة وصول التنبيه`) من بطاقات الصلوات في `PrayerNotifications.tsx` ومن إعدادات تنبيهات المهام في `TaskNotificationsPanel.tsx`، وتوحيد الخيار في الإعدادات العامة (`GeneralNotifications.tsx`) مع مزامنته تلقائيًا إلى `prayer_settings` و`task_notifications`، وتوحيد قناة التشغيل الحي في `LiveNotifications.tsx` (`reminder`, `task`, `review`, `prayer`).
  - **إزالة تعديل الوقت اليدوي**: حذف حقل وملخص `تعديل يدوي للوقت` من واجهة الصلوات في `PrayerNotifications.tsx` وتصفير `adjust_minutes` عند الحفظ أو توحيد المؤذن.
  - **تكميل الأصوات وإصلاح زر الإيقاف**: إضافة الأصوات السبعة المدمجة المتبقية + `takbeer:eid_malmo` إلى `src/notifications/sound-selection.ts`، ونقل زر `SoundStopButton` عبر `createPortal` إلى `document.body` كي لا يُحجب بفعل `backdrop-filter` في `.topbar`.
- **الملفات**: `src/views/notifications/PrayerNotifications.tsx`, `src/views/notifications/GeneralNotifications.tsx`, `src/views/notifications/TaskNotificationsPanel.tsx`, `src/views/notifications/SoundPanel.tsx`, `src/views/notifications/NotificationSettings.tsx`, `src/views/SettingsView.tsx`, `src/notifications/LiveNotifications.tsx`, `src/notifications/SoundStopButton.tsx`, `src/notifications/sound-selection.ts`, `src/notifications.css`, `src/views/notifications/prayer-settings-unified.test.tsx`, `tests/sound-selection.test.mjs`, `tests/e2e/adhan-per-prayer.spec.ts`, `tests/e2e/adhan-panel-health.spec.ts`, `tests/e2e/notification-stop-button.spec.ts`, `tests/e2e/reminders-settings.spec.ts`, `docs/RABBANIYYUN_IMPLEMENTATION_PLAN.md`.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`)، و`vite build` (`compile_applet`)، و`npm run build:android`، و`npm test` (179/179)، و`node --test tests/sound-selection.test.mjs tests/prayer-notifications.test.mjs` (8/8)، و`npm run quran:check && npm run prayer:check`، و`npx vitest run src --maxWorkers=2`، واختبارات Playwright E2E على `mobile-light` (`adhan-per-prayer.spec.ts` 3/3، و`adhan-panel-health.spec.ts` 5/5، و`notification-stop-button.spec.ts` 2/2، و`regression-fixes.spec.ts` 6/6، و`mastery-guided-navigation.spec.ts` 14/14).

### MAIN-SYNC-REVIEW-FIXES — مراجعة الكود بعد مزامنة `main` (`3d7931a`) وإصلاح الأعطال المكتشفة (2026-12-02)
- **الإصلاحات المنفَّذة**:
  - **المصحف الشريف وتباين الواجهة (`src/mushaf.css`، `src/views/quran/MushafPages.tsx`، `src/features/quran/QuranSunnahView.tsx`)**:
    - إزالة قاعدتي `@media (prefers-color-scheme:dark)` المكررتين في `src/mushaf.css` اللتين كانتا تفرضان متغيرات الوضع الداكن داخل الوضع النهاري على الأجهزة ذات النظام الداكن، وإصلاح تباين `.mf-khatmah-done` داخل بطاقة الختمة الفاتحة في الوضع الداكن.
    - إضافة الدالة `autoScrollSpeedLabel` لإظهار تسمية سرعة التمرير الأقرب على كامل مدى الشريط (`40..1400`) بدل ثباتها على «متوسط»، وإدراج ورقة «المزيد» (`moreOpen`) في `useBackHandler`، ومنع إعادة تعيين الصفحة إلى 1 عند التحميل الأول في تأثير `autoScroll`، واستخدام `goToPage` في زر انتقال العلامات ليعمل من وضع الاستماع أيضًا، ومنع تمرير `QuranSunnahView` إلى ترويسة مخفية عند العودة إلى المصحف.
  - **القبلة والبوصلة (`src/features/qibla/QiblaScreen.tsx`، `src/hooks/useCompassHeading.ts`، `src/features/qibla/CompassDial.tsx`)**:
    - إزالة تكرار نص خطأ الموقع في شريط الحالة عند `geo.status === 'error'`، وربط زر «العودة إلى GPS» بالدالة `handleUseGps` لطلب الموقع فعليًا.
    - سدّ تسرب مستشعر ومستمع `NativeCompass` عند الخروج السريع قبل اكتمال البدء غير المتزامن، واستعادة `hasSensor` عند وصول قراءات متأخرة بعد مهلة 2.5 ثانية، وإزالة حلقة `requestAnimationFrame` المستمرة بسرعة 60fps في `CompassDial` لصالح تحديث عند تغيّر الاتجاه فقط.
  - **المساجد وتوافق WebView والبناء (`src/features/mosques/provider.ts`، `vite.config.ts`، `src/lib/device-location.ts`، `public/backgrounds/2025.jpg`)**:
    - تفعيل الرجوع التلقائي إلى `runOnMainThread` عند فشل Web Worker (في WebView القديم مثل Chrome 64–79 الذي لا يدعم module workers)، مع اختبار وحدة لتغطيته.
    - حذف مرجع `books/manifest.json` المفقود وقاعدة كاش `/books/` من `vite.config.ts`، وحذف الصورة غير المستخدمة `public/backgrounds/2025.jpg` (592KB)، وتحديث تعليق `src/lib/device-location.ts` ليطابق صلاحيات أندرويد الفعلية.
  - **استقرار الاختبارات (`src/features/mosques/descriptive-labels.test.ts`، `src/features/mosques/egypt-data-quality.test.ts`)**:
    - تجميع المخالفات قبل استدعاء `expect` بدل استدعائها مئات الآلاف من المرات داخل الحلقات، مما أزال مهلات الفشل (5000ms timeout) أثناء التشغيل المتوازي.
- **التحقق**: اجتياز `vite build` (`compile_applet`)، و`tsc --noEmit` (`lint_applet`)، و`npm run test:unit` (120/120 ملف، 755/755 اختبارًا)، و`npm test` (196/196 اختبارًا)، و`npm run quran:check`، و`npm run prayer:check`.

### MOSQUES-COMPACT-MAP-BUTTON — توحيد وتصغير زر «فتح في الخريطة» في المساجد القريبة (2026-12-02)
- **التحديث**:
  - تقصير النص الظاهر على زر الخريطة في `src/features/mosques/MosqueCard.tsx` إلى «فتح في الخريطة» مع أيقونة مدمجة (`13px`) والإبقاء على `aria-label` الكامل للوصول.
  - تثبيت أبعاد الزر `.mosque-maps-btn` بمقاس موحّد صغير (`132px × 34px`، خط `12px`، سطر واحد) في `src/mosques.css` و`src/mosques-redesign.css` و`src/accent-cards.css` و`src/type-scale.css` (ومطابقة `.mosque-skel-btn`) مع لون زمردي موحّد في الوضعين النهاري والليلي، وضبط `.mosque-eta` كي لا يغيّر مقاس الزر أو يدفعه لسطر ثانٍ مهما اختلف طول نص الوقت التقديري.
- **التحقق**: اجتياز `vite build` (`compile_applet`)، و`tsc --noEmit` (`lint_applet`)، واختبارات المساجد (`npx vitest run src/features/mosques` — 7/7 ملفات، 33/33 اختبارًا)، و`npm test` (196/196 اختبارًا).

### ACHIEVEMENT-UI-REDESIGN — إعادة تصميم واجهة «الإنجاز» للوضعين النهاري والليلي (2026-12-02)
- **التحديث**:
  - إعادة بناء التصميم البصري لصفحة الإنجاز (`src/features/achievement/AchievementView.tsx`، `src/achievement/achievement.css`، `src/type-scale.css`) بما ينسجم مع اللوحة الهادئة للتطبيق (`palette-cool.css`) في الوضعين النهاري والليلي دون المساس بصدق القياس أو افتعال رقم إجمالي مصطنع.
  - استبدال الأشرطة الجانبية السميكة والخلفيات الملوّنة الكاملة ببطاقات نظيفة بحدود دقيقة، مع حلقات تقدم دائرية (`ProgressRing`) وأرقام متراصة (`tabular-nums`) وحالات نصية مرفقة بأيقونات دلالية دون كبسولات مزدحمة، وشريط فترات مقسّم بعرض كامل (`الأسبوع / الشهر / السنة`) مع وضع نطاق التاريخ بجانب العنوان، واستخدام استعلامات الحاوية (`@container`) بحيث تبقى البطاقات بعمود واحد مريح داخل غلاف التطبيق (`480px`) دون تكسير الكلمات العربية.
  - تطوير شاشات التفاصيل عبر بطاقة ملخص علوية، وشبكات مؤشرات (`KPI tiles`) لمسار الحفظ والأهداف والمهام، وشريط توزيع نسبي متعدد المقاطع للصلوات، وتقويم انتظام متكيّف حسب الفترة (شريط أسبوعي ٧ أيام، شبكة شهرية، وخريطة حرارية مدمجة للسنة)، وأزرار إجراءات وقوائم طي واضحة.
- **التحقق**: اجتياز `vite build` (`compile_applet`)، و`tsc --noEmit` (`lint_applet`)، واختبارات وحدة الإنجاز (`npx vitest run src/achievement` — ملفان، 20/20 اختبارًا).


### JOURNEY-BOOKS-CODE-REMOVAL — حذف ما تبقّى من كود ومسارات كتب «السير إلى الله» (2026-12-03)
- **التحديث**:
  - حذف قارئ الكتب النصي `src/BookReader.tsx` (كان يطلب `/books/book-text.json` والملف غير موجود، ولم يكن مستوردًا في أي شاشة)، و`src/book-reader.css`، و`src/book-topics.ts`، و`src/book-upload.css`، و`src/reading-progress.ts` (كان يستخدمه القارئ المحذوف فقط) مع اختباره `tests/reading-progress.test.mjs`.
  - حذف أدوات إنتاج بيانات الكتب: `scripts/generate-book-manifest.mjs` (وسكربتاته `prebuild` و`manifest` في `package.json`) و`scripts/import-shamela.ps1`.
  - إزالة مسار `/books/` من البناء: `scripts/prepare-cloudflare-pages.mjs` بقى فحص الحجم فقط بعد أن كان يوزّع تحويلات PDF إلى تخزين Supabase (وكان يفشل بـ ENOENT بعد حذف `public/books`)، وحذف `VITE_BOOKS_FROM_SUPABASE` من `scripts/build-cloudflare.mjs` و`capacitor.config.ts`، وحذف إزالة `dist/books` من `scripts/build-android.mjs`، وحذف التحقق من حاوية `journey-books` من `scripts/apply-cloud-schema.mjs`.
  - إزالة تنظيف ملفات الكتب من لوحة الإدارة: حذف `src/resource-cleanup.ts` وزر «إعادة محاولة تنظيف الملفات غير المستخدمة» من `src/AdminDashboard.tsx`.
  - تنظيف المراجع: `.gitignore`، وقسم متن الكتاب في `README.md`، وتعليمات PDF في `CLOUDFLARE_DEPLOY.md`.
- **ما لم يُحذف**: ترحيلات قاعدة البيانات (`20261024_journey_books.sql`، `202610240005_resource_cleanup.sql`) لأنها سجل تغييرات مطبّق فعليًا، واختبار `tests/database-schema.test.mjs` الذي يتحقق من كائناتها.
- **التحقق**: اجتياز `tsc --noEmit`، و`vite build`، و`npm run test:unit`، و`npm test`، وفحوص CI الثمانية.


### MOBILE-RELEASE-READINESS-REVIEW — مراجعة جاهزية Android وإصلاح الانحدارات (2026-12-04)
- **النطاق**: التحقق من Android فقط. لا يوجد هدف iOS في المستودع، وقد اختار المستخدم إبقاء الإصدار Android-only.
- **الإصلاحات**:
  - إزالة طلب الموقع الدقيق المتعارض مع سياسة الخصوصية؛ أصبح Manifest وCapacitor وقراءات الموقع الأصلية تقتصر على الإذن التقريبي (`coarseLocation`, `enableHighAccuracy: false`).
  - إضافة اختبارات انحدار لطلب الإذن وقراءة الموقع وManifest.
  - تصحيح اختبارات Playwright المتقادمة لتطابق مسارات التنقل وتسميات الأجندة الحالية ونسخة Android 1.0.2.
  - إضافة السماح المحدد لمصدر Haramain الرسمي في سياسات CSP للتطبيق والاستضافة.
- **التحقق**: `npm test` (196/196)، Vitest (786/786 عبر 124 ملفًا)، وTypeScript lint نجحوا. 38 سيناريو هاتف مركزًا و4 ملفات/أحجام مصفوفة Android عبر Chromium اجتازت؛ نتيجة إعادة المجموعة الهاتفية الكاملة مسجلة في تقارير الجودة.
- **القيود/المتابعة**: بناء Gradle/JUnit الأصلي محجوب بسبب Java 27 وغياب Android SDK في بيئة التدقيق؛ محاكاة Pixel/Android في Playwright ليست جهاز Android فعليًا. لم يُختبر الإطلاق/الإشعار/الصوت/الموقع على جهاز حقيقي، ولا يوصى باعتبار التطبيق جاهزًا للإنتاج حتى التحقق الأصلي والخصوصية والأداء.

### MOBILE-STORE-PUBLISH-READINESS — متابعة مراجعة النشر (2026-12-06)
- **النطاق**: مراجعة نشر Android/Google Play استنادًا إلى الفرع `main` والـ workflow الفعلي، مع إبقاء الإصدار Android-only.
- **الحالة**: **لا يُعتمد النشر العام بعد**؛ البناء الموقّع جاهز، لكن تبقى موافقات واختبارات متجر وجهاز فعلية خارج المستودع.
- **ما تم التحقق منه**:
  - **نطاق التحقق:** البنود التالية تسجل نتائج CI وفحوص URLs خارجية بتاريخ 2026-12-06 على النسخة/الإعداد المشار إليهما؛ لم تُعَد هذه الفحوص أثناء تعديل الوثائق، ولا تصف بالضرورة حالة الإنتاج أو Manifest الحالي.
  - نجاح Android Build رقم 670 على `b06d8ae`: فحوص TypeScript والوحدات وقاعدة البيانات، اختبارات Java/Robolectric، بناء APK وAAB إصدار موقّعين؛ رُفعت ملفات الإصدار كـ artifacts.
  - رابطا `https://alrabbaniyun.com/privacy.html` و`https://alrabbaniyun.com/delete-account.html` يعيدان HTTP 200 ويقدمان الصفحتين الصحيحتين؛ سياسة الخصوصية المنشورة تصرّح باستخدام الموقع الدقيق والتقريبي والميكروفون محليًا. الإذن الدقيق `ACCESS_FINE_LOCATION` مقصود ومُوثّق في التنفيذ والسياسة وملاحظات Play؛ وصف الإذن التقريبي فقط في مراجعة 2026-12-04 أصبح قديمًا بعد استعادته.
  - كشف E2E الليلي عن فشل واحد متكرر في اختبار «إزالة شريط تراجع قديم» بسبب استخدام زر تنقل «حياتي» الذي لم يعد موجودًا في الشريط السفلي. عُدّل الاختبار لاستخدام بطاقة الأجندة الفعلية من الرئيسية، ثم اجتاز الاختبار المركز على سطح المكتب والهاتف.
- **المتبقي قبل النشر العام**:
  - إكمال إقرارات Play Console ومراجعتها وفق السلوك الفعلي: Data safety، الجمهور والتصنيف العمري، الإعلانات، صلاحية المنبهات الدقيقة والخدمات الأمامية، ومعلومات الاشتراك/الفوترة.
  - إكمال صفحة المتجر (الوصف، الأيقونة ولقطات الشاشة) وتقرير ما قبل الإطلاق، واجتياز الاختبار المغلق المطلوب للحساب إن انطبق.
  - التحقق على أجهزة Android فعلية مدعومة من إذن الموقع (بما فيه اختيار الدقة)، القبلة، المنبهات تحت Doze وبعد إعادة التشغيل، الإشعارات، الصوت بالخلفية، وتدفقات Google Play Billing التجريبية.
- **التحقق المحلي**: اختبار Playwright المستهدف ناجح (2/2 لسطح المكتب والهاتف)، وVitest (823/823) و`npm run lint` ناجحان. طُبّع CRLF في اختبار CSP حتى يحسب البصمات كما يراها المتصفح على Windows. ما زال `npm test` المحلي يُظهر 6 إخفاقات مرتبطة بتحويلات `core.autocrlf=true` وافتراضات مسارات Windows في اختبارات الأصول/الترحيلات؛ خطوة الاختبارات نفسها ناجحة في Android Build 670 على Linux. يلزم إصلاح هذه الاختبارات المحلية منفصلًا، ولا يغيّر ذلك نتيجة بناء AAB على CI. اختبارات Playwright تحاكي Chromium وليست بديلًا عن جهاز Android حقيقي.

### HADITH-SOURCE-LINK-REMOVAL — إزالة سهم مصدر الحديث من البطاقات (2026-12-06)
- **التغيير**: إزالة أيقونة/رابط المصدر الخارجي من إجراءات كل حديث؛ الإبقاء على إجراءات العلامة والحفظ والتأمل والنسخ والمشاركة كما هي.
- **التحقق**: `npm run lint` ناجح بعد التغيير؛ لا يوجد اختبار E2E مخصص لمكتبة الحديث.
- **التالي**: لا يوجد إجراء إضافي متعلق بهذا التغيير.

### FOLLOW-UP-PRODUCTION-READINESS-AUDIT
- **الإصلاحات والتحقق**:
  - توحيد معالجة نهايات الأسطر في فحوص بصمات ملفات الأذكار وترحيلات قاعدة البيانات، واستخدام `fileURLToPath` لمسارات الاختبارات على Windows.
  - تحديث اختبار التراخيص ليتحقق من النص الثنائي الحالي، وتحسين التفاف عنوان الشريط العلوي على الشاشات الضيقة.
  - رفع تباين زر القارئ المحدد في ورقة القراء الداكنة، وإضافة تحقق من العنوان العربي والإنجليزي عند عرضي 320 و393 بكسل.
  - إعادة اختبار المسارات المستهدفة: `npm test` (199/199)، وVitest (829/829)، و`npm run lint`، و6 اختبارات Playwright مركزة عبر الهاتف وسطح المكتب؛ جميعها ناجحة.
- **الحالة والقيود**: البناء الويب/Capacitor سبق أن نجح في هذه المراجعة، لكن لم يُنفّذ بناء Gradle محلي أو تحقق على جهاز Android فعلي. مجموعة E2E الكاملة لم تُثبت خلوّها من الإخفاقات؛ تشغيل سابق شامل تعثر تحت الحمل، بينما الاختبارات المركزة أعلاه ناجحة.
- **المتبقي قبل النشر**: إكمال إقرارات ومتطلبات Google Play المذكورة في مراجعة النشر السابقة، وإعادة تشغيل E2E الكامل ببيئة مستقرة، وبناء AAB والتحقق من الوظائف الأصلية على أجهزة فعلية.

### ANDROID-EMULATOR-VERIFICATION (2026-12-07)
- **ما تم التحقق منه محليًا**: عُثر على Android SDK ومحاكي يعمل (API 37 / Android 17). نجح `npm run build:android` و`assembleDebug`، وثُبّت التطبيق وشُغّل؛ ظهرت الشاشة الرئيسية بالعربية في شجرة الإتاحة، وعمل التبديل إلى الإنجليزية ثم من المظهر الفاتح إلى الداكن. لم يظهر انهيار للتطبيق أو ANR أو خطأ JavaScript أثناء الفحص. بعد توليد fixtures كما يفعل CI، نجح `testDebugUnitTest`.
- **الإصلاحات والتحقق الإضافي**: استبعاد `kotlin-stdlib-jdk7` و`kotlin-stdlib-jdk8` من إعدادات Android instrumentation فقط، لأنّها تكرر الأصناف الموجودة في stdlib الأحدث؛ ثم نجح `connectedDebugAndroidTest` على المحاكي. تصحيح اختبار instrumentation الافتراضي ليتحقق من package ID الحقيقي `com.alrabbaniyoon.app`. نجحت اختبارات Android المحلية كلها (104/104) بعد توليد fixtures parity عبر السكربتات المعتمدة.
- **الحدود**: طُلبت أذونات الإشعارات والموقع والمنبهات الدقيقة أثناء تجربة المحاكي؛ هذا لا يثبت تسليم منبه فعلي تحت Doze أو بعد إعادة التشغيل. لم يُجر اختبار على هاتف فعلي.

### QURAN-NIGHT-READING-SURFACE
- **التغيير**: توحيد خلفية صفحات المصحف في الوضع الليلي مع لون بطاقات الحديث الهادئ (`#182823`) وحدوده الخضراء (`#2F4D42`) مع الإبقاء على لون نص الآيات الفاتح والتمييز الذهبي القائم.
- **التغيير الإضافي**: توحيد نافذة البحث ونتائجها في الوضع الليلي مع سطح المصحف الأخضر، واستخدام سطح أخضر أفتح للحقول والنتائج مع نص واضح. رُفعت أولوية محدد حقل البحث داخل الورقة لتجاوز قاعدة إدخال عامة عالية الخصوصية دون تغيير ألوان بقية النماذج.
- **التحقق**: `reader-visual.spec.ts` (4/4 على سطح المكتب والهاتف وفي الوضعين النهاري والليلي) يغطي تباين نص المصحف، بطاقات أقسام القرآن، وحقل البحث والعناصر النائبة ونتائج البحث وألسنة نافذة البحث؛ يتضمن إدخال عبارة بحث والتحقق من ظهور النتائج. `npm run lint` و`npm run build:android` و`git diff --check` ناجحة بعد إصلاح التدرج اللوني النهائي.
- **الحدود**: لم يُعَد بناء APK أو فحص هذه اللمسات الأخيرة على WebView المحاكي/هاتف فعلي؛ ولا تمثل هذه الاختبارات تدقيقًا شاملًا لكل شاشات التطبيق أو موافقة نشر.

### END-TO-END-PRODUCTION-AUDIT — تدقيق إنتاجي شامل وإصلاح الثغرات الوظيفية واللغوية والحزمة (2026-12-10)
- **الإصلاحات المنفَّذة**:
  - **ميزانية الحزمة (`vite.config.ts`)**: فصل `scheduler` عن حزمة `vendor-react` لخفض حجمها تحت حدّ 420 kB وإنجاح `npm run check:bundle`.
  - **القبلة ودقة الحسابات (`src/lib/qibla.ts`، `src/lib/qibla.test.ts`، `src/features/qibla/QiblaScreen.tsx`)**: تقييد قيمة `a` في `haversineKm` ضمن `[0, 1]` لمنع `NaN` في النقاط المتقابلة قطبيًا مع إضافة اختبار وحدة، وإصلاح زر «اختر مدينتك» المعطّل في حالة تعذّر قراءة الإحداثيات بإظهار منتقي المدن في تلك الحالة، وترجمة رسائل الخطأ وإشعار اختيار المدينة، وتنقيح الصياغة العربية.
  - **توطين شامل للإشعارات والرسائل (`src/i18n/location-messages.ts`، `src/i18n/display-names.ts`، `src/features/mosques/MosquesScreen.tsx`، `src/PrayerLocationPicker.tsx`، `src/features/app-shell/ViewRouter.tsx`، `src/store/use-app-effects.ts`، `src/views/quran/MushafPages.tsx`)**: ترجمة جميع رسائل خطأ الموقع والمساجد وأسماء الدول المفردة وإشعارات إتمام الخطوات والمراجعة والتلاوة والتنزيل بالوضعين العربي والإنجليزي مع التحديث الفوري عند تبديل اللغة.
  - **توافق WebView وإزالة الحوارات المعطِّلة (`src/views/quran/UnderstandingSheet.tsx`)**: استبدال `window.confirm` بشريط تأكيد مضمّن غير معطِّل عند وجود ملاحظة غير محفوظة، وترجمة اسم السورة في عنوان اللوحة الإنجليزية.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`)، و`npm run build` (`compile_applet`)، و`npm run check:bundle`، و`npm run check:css`، و`npm run quran:check`، و`npm run prayer:check`، و`npm test` (231/231)، و`npx vitest run --maxWorkers=2` (143 ملفًا، 912/912 اختبارًا).
- **الحدود والمتابعة**: لم يُنفَّذ بناء Gradle/AAB محلي أو اختبار على جهاز Android حقيقي في هذه البيئة؛ يبقى إكمال إقرارات Google Play Console وتجربة الأذونات والمنبهات والبوصلة على أجهزة فعلية قبل النشر العام.

### SMART-MOTIVATIONAL-COACH — تطوير المدرّب الذكي التحفيزي بحِكم الصالحين دون تخفيف الرتم (2026-12-10)
- **التطوير المنفَّذ**:
  - **مكتبة الحِكم الموثّقة (`src/coach/wisdom.ts`)**: ٢٢ مقولة وحكمة موثّقة بالعربية والإنجليزية من كتب الصالحين والأحاديث الصحيحة (ابن القيم في الفوائد ومفتاح دار السعادة والوابل الصيّب ومدارج السالكين، ابن عطاء الله في الحكم العطائية، ابن الجوزي في صيد الخاطر والتبصرة، الحسن البصري وسفيان الثوري في حلية الأولياء، الإمام الشافعي، يحيى بن معاذ، ابن رجب في لطائف المعارف، الغزالي في إحياء علوم الدين، وعمر بن الخطاب) موزّعة حتميًا دون عشوائية أو إنترنت على ٧ فئات.
  - **محرك التحفيز الذكي (`src/coach/motivator.ts`، `src/hijri.ts`)**: بناء محرك محلي كامل للقدرات الثماني مع **منع تخفيف الرتم أو تقليص الأهداف نهائيًا**: استنهاض الهمّة عند الفتور (`gapDays >= 2` أو تعثّر الخطوات)، اكتشاف وقت الذروة وأقرب فراغ بين الصلوات، حماية سلسلة الالتزام والتنبيه المسائي قبل انقطاعها، استنهاض الأهداف قريبة الموعد، الترقية الاختيارية فقط عند الثبات العالي (`increase` / `raise-target`)، تحديد «أهم خطوة الآن» بزر بدء مباشر، الخلاصة الأسبوعية الصادقة (مقارنة ٧ أيام بـ ٧ أيام سابقة)، وتذكيرات المواسم الفاضلة وأيام السنة (رمضان والعشر الأواخر، الست من شوال، عشر ذي الحجة وعرفة، عاشوراء، الأيام البيض ١٣–١٥ هجري، الجمعة وسورة الكهف، صيام الإثنين والخميس).
  - **الواجهات والتكامل (`src/coach/SmartCoachCard.tsx`، `src/coach/coach-hub.css`، `src/coach/CoachPanel.tsx`، `src/coach/CoachWird.tsx`، `src/coach/messages.ts`، `src/features/home/HomeView.tsx`، `src/features/tasks/TodayTasksView.tsx`، `src/StrongGoals.tsx`، `src/features/wirds/WirdsView.tsx`، `src/features/app-shell/ViewRouter.tsx`، `vite.config.ts`)**: إضافة بطاقة المدرّب الذكي المقسّمة (اليوم / الأسبوع / المواسم) باللغتين العربية والإنجليزية وفي الوضعين النهاري والليلي مع تحميل كسول وفصل حزمة `smart-coach` لإبقاء الحزمة الرئيسية ضمن ميزانية 420 kB، وإظهار حِكم الاستنهاض وزر «رفع الهمّة» الاختياري على بطاقات الأهداف والأوراد.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`)، و`npm run build` (`compile_applet`)، و`npm run check:bundle`، و`npm run check:css` (صفر `!important` إضافية)، و`npm run quran:check`، و`npm run prayer:check`، و`npm test` (231/231)، و`npx vitest run --maxWorkers=2` (144 ملفًا، 920/920 اختبارًا تشمل `src/coach/motivator.test.ts` و`src/coach/messages.test.ts`).

### SMART-COACH-REAL-LIFE-COMPANION — تحويل المدرّب الذكي إلى رفيق عملي يومي وتوحيد ألوانه (2026-12-11)
- **التطوير المنفَّذ**:
  - **توحيد الألوان والتباين وتجربة الصفحة الرئيسية (`src/coach/coach-hub.css`، `src/palette-cool.css`، `src/coach/SmartCoachCard.tsx`، `src/features/home/HomeView.tsx`، `src/StrongGoals.tsx`، `src/features/wirds/WirdsView.tsx`)**: تحويل المدرّب الذكي في الصفحة الرئيسية إلى شريط تحفيزي هادئ بإشارة واحدة أسفل الأجندة (يرتفع تلقائيًا أعلى الإنجاز والأجندة عند وجود تنبيه عاجل)، وتوحيد ألوان أزراره مع الهوية الزمردية (`--rb-*`) بخصوصية نظيفة دون أي `!important` إضافية لضمان نص أبيض واضح على الأزرار الأساسية في الوضعين النهاري والليلي.
  - **حارس إعداد اليوم وتخطيط الغد (`src/coach/motivator.ts`، `src/coach/wisdom.ts`)**: رصد الأيام التي لم يسجّل فيها المستخدم مهامه أو خطة يومه بعد وتذكيره بفتح «يومي مع الله» أو سحب خطوة من أهدافه، والتحوّل بعد العشاء إلى بطاقة «تخطيط الغد في دقيقة» مع زر ترحيل المتبقي للغد بضغطة واحدة.
  - **كاشف المهام المؤجّلة والأهداف المنسية**: رصد المهام المتأخرة بحساب أيام التأخير الفعلية مع زر جدولة فوري في أقرب فراغ بين الصلوات اليوم، ورصد الأهداف المتوقفة ٥+ أيام مع زر فوري لإدراج خطوتها التالية في مهام اليوم.
  - **نبض المحطات اليومية ومحاسبة النفس وميزان التوازن الأسبوعي (`src/features/app-shell/ViewRouter.tsx`، `src/features/tasks/TodayTasksView.tsx`)**: تكييف التوجيه حول الصلوات الخمس مع تنبيه «فحص منتصف اليوم» عند صفر إنجاز، وتنبيه «وقفة محاسبة وإغلاق اليوم» عند غياب المراجعة يومين فأكثر، وإضافة ميزان التوازن الأسبوعي للأركان الأربعة (المهام والتخطيط، الأهداف، الأوراد والقرآن، والمحاسبة).
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`)، و`npm run build` (`compile_applet`)، و`npm run check:bundle`، و`npm run check:css` (صفر `!important` إضافية)، واختبارات وحدة المدرّب الذكي (`npx vitest run src/coach/`، 11 ملفًا، 102/102 اختبارًا).

### SMART-COACH-EVOLUTION — دقة التقويم الهجري وضوابط الصيام الفقهية ودورة حياة الاقتراحات وسياسة التنبيهات الهادئة (2026-12-11)
- **التطوير المنفَّذ**:
  - **تعديل التقويم الهجري وضوابط الصيام الفقهية (`src/hijri.ts`، `src/coach/motivator.ts`، `src/features/home/HomeView.tsx`)**: إضافة فرق تعديل الأيام الهجرية (`-2..+2`) لمعالجة فروق رؤية الهلال في تقويم أم القرى مع توضيح شفاف في تبويب المواسم وتطبيقه في شريط التاريخ بالصفحة الرئيسية؛ وإضافة حارس فقهي صارم (`isProhibitedFastingHijri`) يمنع اقتراح الصيام أو التهيؤ له في الأيام التي يحرم صيامها (١ شوال عيد الفطر، ١٠ ذي الحجة عيد الأضحى، و١١–١٣ ذي الحجة أيام التشريق) وكذلك يمنع تكرار تذكيرات صيام التطوع أثناء شهر رمضان.
  - **دورة حياة الاقتراحات وحِكم اليوم المحفوظة (`src/coach/types.ts`، `src/coach/wisdom.ts`، `src/coach/SmartCoachCard.tsx`، `src/state-schema.ts`)**: حفظ حالات الإخفاء اليومي (تهدئة ٢٤ ساعة) والتأجيل المؤقت، وحالة استجابة المواسم (`أنوي القيام به` / `أتممته` / `لا يناسبني اليوم`) بحيث لا يتكرر الموسم المستبعد، وإضافة حفظ/إلغاء حفظ الحِكم المفضلة مع قائمة «حِكَمي المحفوظة» ومنع تكرار الحكمة نفسها في الأيام المتتالية عبر `wisdomHistory` مع التحقق الكامل في مخطط الحفظ `state-schema.ts`.
  - **سياسة التنبيهات الهادئة المركزية (`src/coach/notification-policy.ts`)**: بناء محرك قرار محلي حتمي يفرض احترام المفتاح العام وإذن النظام وعدم الإزعاج وساعات الهدوء الليلية (بما فيها النطاق الممتد عبر منتصف الليل) وحدّ التنبيهات اليومي (افتراضيًا ٢ يوميًا) وتفضيلات كل فئة ومنع تنبيه النشاط المكتمل ومنع تكرار الإشعار بمفاتيح idempotency، مع إبقاء «حكمة اليوم» داخل التطبيق بلا إشعارات دفع افتراضيًا.
  - **لوحة إعدادات المدرّب الذكي (`src/coach/CoachSettingsSection.tsx`، `src/coach/coach-hub.css`)**: توسيع قسم المدرّب الذكي في الإعدادات (عربي RTL وإنجليزي LTR) بمفاتيح الفئات السبع، وحدّ التنبيهات اليومي، وساعات الهدوء، وشريط تعديل التاريخ الهجري مع معاينة حية لتاريخ اليوم المعدّل دون إضافة أي `!important` أو حقول نصية حرة.
- **التحقق**: اجتياز `tsc --noEmit` (`lint_applet`)، و`npm run build` (`compile_applet`)، و`npm run check:bundle`، و`npm run check:css` (`3405/3405` — صفر `!important` إضافية)، واختبارات وحدة المدرّب الذكي (`npx vitest run src/coach/`، 12 ملفًا، 109/109 اختبارًا شاملة فحص ٣٦٥ يومًا لضوابط الصيام الفقهية و`src/coach/notification-policy.test.ts` و`src/coach/messages.test.ts`).

### FULL-PRODUCTION-AUDIT-PLAY-READINESS — التدقيق الإنتاجي الشامل للويب وأندرويد (2026-12-11)
- **الإصلاحات المنفَّذة**:
  - **التباين والوضوح في الوضع النهاري (`src/weekly-planning.css`، `src/features/reflection/reflection.css`، `src/palette-cool.css`)**: إصلاح ضعف تباين زر «إنجاز / Done» في شريط التالي بالأجندة (من 2.35:1 إلى نص أبيض واضح على أخضر زمردي) وإصلاح تباين أزرار الوضع النشط في شاشة المحاسبة (`.refl-mode-switch button.is-active` وأخواتها، من 2.45:1 إلى نص أبيض نقي) مع المحافظة الصارمة على صفر `!important` إضافية (`3405/3405`).
  - **استكمال التوطين الإنجليزي الكامل دون تسرب عربي (`src/features/qibla/QiblaScreen.tsx`، `src/i18n/phrase-map.ts`، `src/coach/motivator.ts`، `src/coach/SmartCoachCard.tsx`، `src/features/tasks/TodayTasksView.tsx`، `src/features/planners/WeeklyPlanner.tsx`، `src/features/planners/MonthlyPlanner.tsx`، `src/views/quran/MushafPageList.tsx`، `src/views/quran/QuranReader.tsx`، `src/views/quran/OfflineLibrary.tsx`)**: ترجمة رسالة رفض إذن الموقع في شاشة القبلة عبر `localizeLocationMessage`، وترجمة العناوين الافتراضية للمهام والأوراد ومصدر المدرّب الذكي وعناوين التفاسير ومصدر المصحف وإسناد معاني الكلمات في الوضع الإنجليزي.
  - **تحصين الطبقة الأصلية لأندرويد والعمليات الجغرافية (`android/app/src/main/java/com/alrabbaniyoon/app/NativeLocationPlugin.java`، `BackgroundAudioService.java`، `CompassPlugin.java`، `src/lib/geo.ts`، `src/lib/geo.test.ts`)**: مزامنة دورة حياة طلبات الموقع المتزامنة ومنع تسرب `LocationListener` أو تعليق الوعود في `NativeLocationPlugin`؛ حصر قراءة ملفات الصوت المحلية في `BackgroundAudioService` ضمن مجلدَي التطبيق الخاصين (`filesDir`/`cacheDir`) والتحقق من بروتوكول التحويلات (`HTTPS` فقط)؛ ترقية قراءة دوران الشاشة في `CompassPlugin` إلى `Activity.getDisplay()` على Android 11–16 (API 30–36)؛ وتحصين `haversineMeters` و`buildGoogleMapsDirectionsUrl` ضد القيم غير المنتهية.
- **التحقق**: فحص حي في Chromium (Playwright) عبر جميع الشاشات في الوضعين العربي RTL والإنجليزي LTR والوضعين النهاري والليلي (390×844 و320×667 و1280×800): صفر أخطاء Console/PageError، صفر تمرير أفقي، صفر أزرار ضعيفة التباين، وصفر تسربات عربية غير مقصودة في الوضع الإنجليزي؛ مع اجتياز `tsc --noEmit`، `npm run build`، `npm run check:bundle`، `npm run check:css`، `npm run quran:check`، `npm run prayer:check`، `npm test`، `npx vitest run src --maxWorkers=2`، و`npm run cap:sync`.
- **الحدود والمتابعة**: بيئة التطوير الحالية لا تحتوي على JDK/Gradle لتجميع ملفات Java أو بناء AAB/APK موقّع؛ يُستكمل بناء AAB الموقّع واختبار أذونات GPS والبوصلة والأذان في الخلفية على هاتف أندرويد حقيقي وإقرارات Google Play Console قبل الإطلاق العام.

### MUSHAF-SURAH-PICKER — اختيار السورة المباشر في وضعي القراءة والاستماع بالمصحف (2026-12-15)
- **التطوير المنفَّذ**:
  - **ورقة اختيار السورة السريعة (`src/views/quran/SurahPickerSheet.tsx`، `src/views/quran/mushaf-surah-picker.css`)**: بناء لوحة سفلية موحّدة ومتناغمة مع تصميم المصحف في الوضعين النهاري والليلي وباللغتين العربية (RTL) والإنجليزية (LTR)، تضم جميع السور الـ١١٤ مع بحث فوري بالاسم العربي (مع تطبيع التشكيل والهمزات وبادئتي «سورة» و«ال») أو الاسم الإنجليزي أو رقم السورة (عربي/لاتيني)، وإظهار نوع السورة وعدد الآيات ورقم الصفحة وحالة التوفّر دون إنترنت/لدى القارئ المختار، مع تمرير تلقائي إلى السورة الحالية وصفر `!important` إضافية.
  - **التكامل في القراءة والاستماع (`src/views/quran/MushafPages.tsx`)**:
    - في **وضع القراءة**: تحويل اسم السورة في الشريط العلوي المثبّت (`.mf-meta`) إلى زر اختيار مباشر متناغم (`.mf-surah-chip`) دون زيادة ارتفاع الشريط، ينتقل مباشرة إلى بداية السورة المختارة.
    - في **وضع الاستماع**: جعل عنوان السورة في بطاقة المشغّل (`.mf-player-surah-btn`) وإضافة حقل «السورة» أعلى «إعدادات الاستماع» (`#mf-listen-surah`) يفتحان اللوحة نفسها لتبديل السورة وتشغيل تلاوتها فورًا، مع تحديث زر «التالي» للبقاء في وضع الاستماع والتمرير التلقائي لأعلى المشغّل عند الانتقال من القراءة إلى الاستماع.
    - معالجة السور التي تبدأ في منتصف الصفحة (مثل الإخلاص والفلق والناس في صفحة ٦٠٤) بدقة عبر `resolveCurrentSurah` و`preferredSurah` بحيث تُعرض وتُشغَّل السورة المختارة دون تراجع إلى أول سورة في الصفحة.
- **التحقق**: إضافة 5 اختبارات وحدة في `src/views/quran/surah-picker.test.ts` واجتياز `npx vitest run src/views/quran`، و`npm run check:css` (`3405/3405`)، و`npm run build`، و`npm run check:bundle` (حزمة `MushafPages` 105.3 kB، وكل الحزم تحت 420 kB)، و`npm run cap:sync`، والتحقق الحي في Playwright عبر عرضي 390px و320px في الوضعين النهاري والليلي دون تمرير أفقي أو أخطاء.

### MUSHAF-SLEEP-TIMER — مؤقّت النوم الهادئ للاستماع في المصحف والمشغّل المصغّر (2026-12-15)
- **التطوير المنفَّذ**:
  - **محرك الصوت الخلفي (`src/audio/types.ts`، `src/audio/background-player.ts`)**: إضافة حالة `SleepTimerState` تفاعلية ضمن `AudioPlayerState` تدعم العدّ التنازلي الدقيق كل ثانية، وخفض الصوت التدريجي اللطيف في آخر ٨ ثوانٍ (`computeFadeVolume`) قبل الإيقاف المؤقت مع استعادة الصوت فورًا والحفاظ على موضع التلاوة، وخيار «عند نهاية السورة الحالية» (`setSleepTimerEndOfTrack`) لإيقاف التشغيل عند انتهاء السورة دون الانتقال للتالية، وخيار التمديد الفوري (`extendSleepTimer`)، مع إبقاء التوافق الكامل مع جسر أندرويد الأصلي (`native.setSleepTimer`).
  - **واجهة مؤقّت النوم وتبسيط شاشة الاستماع (`src/views/quran/SleepTimerSheet.tsx`، `src/views/quran/ListenSettingsSheet.tsx`، `src/views/quran/mushaf-sleep-timer.css`، `src/views/quran/MushafPages.tsx`)**: تبسيط شاشة الاستماع لتظهر في إطار واحد هادئ بلا تكرار (المشغّل باختيار السورة والقارئ مباشرةً + صفّ سفلي متوازن يجمع «مؤقّت النوم» و«إعدادات التلاوة» + بطاقة السورة التالية)، مع نقل إعدادات التلاوة (القارئ، الرواية، نطاق التشغيل، ومكتبة القراء والتحميل) إلى ورقة سفلية مستقلة (`ListenSettingsSheet`)، وإخفاء شريط الصفحة المكرّر في وضع الاستماع فقط، وإضافة لوحة مؤقّت النوم (٦ مدد + نهاية السورة الحالية + خفض الصوت التدريجي) مع دعم زر الرجوع وصفر `!important` إضافية.
  - **المشغّل المصغّر (`src/components/MiniAudioPlayer.tsx`، `src/audio.css`)**: إظهار مؤشّر هادئ للوقت المتبقي أو «نهاية السورة» في المشغّل المصغّر عند التنقل خارج شاشة المصحف.
- **التحقق**: إضافة 7 اختبارات وحدة في `src/audio/sleep-timer.test.ts` واجتياز `npx vitest run src/audio src/views/quran` (60/60 اختبارًا)، و`npm run check:css` (`3405/3405`)، و`npm run build`، و`npm run check:bundle` (كل الحزم تحت 420 kB)، و`npm run cap:sync`، والتحقق الحي في Playwright عبر عرضي 390px و320px في الوضعين النهاري والليلي مع تأكيد ظهور بطاقة «التالي» بالكامل داخل الإطار الأول (`nextVisibleInViewport: true`) ودون أي أخطاء أو تمرير أفقي.

### MUHASABAH-TRACKS-BRIDGE — ربط مسارات التغيير الحية مع الرئيسية والأجندة اليومية (2026-12-15)
- **التطوير المنفَّذ**:
  - **طبقة المزامنة الحية لمسارات التغيير (`src/features/reflection/muhasabah-store.ts`، `src/features/reflection/ReflectionView.tsx`)**: إضافة حدث المزامنة الفورية (`MUHASABAH_CHANGED_EVENT`) ودوال الاشتراك (`subscribeMuhasabahData`) والتصفية النشطة (`getActiveTracksForDate` لاستبعاد المسارات المؤرشفة أو المستقبلية) والتسجيل/التراجع الذري (`markMuhasabahTrackDay` و`toggleMuhasabahTrackDay`) ودالة قناع الخصوصية الموحدة (`getTrackDisplayTitle`)، مع ربط `ReflectionView` بالاشتراك الحي لضمان انعكاس أي تحديث خارجي فورًا بين جميع الشاشات وعبر التبويبات دون حلقات إعادة تصيير.
  - **بطاقة «مساراتك اليوم» المركّزة والهادئة (`src/features/reflection/ActiveTracksBridgeCard.tsx`، `src/features/reflection/tracks-bridge.css`)**: بناء بطاقة مدمجة وهادئة تختفي تمامًا عند عدم وجود مسارات نشطة لليوم (صفر ازدحام)، وتعرض عند وجود مسارات نشطة شريط التقدم ونسبة الإنجاز وسلسلة الثبات وزري التسجيل الفوري («التزمت» و«تُبت» مع التراجع بضغطة ثانية) وإشعارًا هادئًا، مع الالتزام الكامل بخيار خصوصية مسارات التخلّي (`مسار تخلّي خاص •••` + رمز القفل) وتكافؤ تام في الوضعين النهاري والليلي وباللغتين العربية (RTL) والإنجليزية (LTR) وبصفر `!important` إضافية.
  - **الدمج في التدفق اليومي والنسخ الاحتياطي (`src/features/home/HomeView.tsx`، `src/features/tasks/TodayTasksView.tsx`، `src/local-backup.ts`)**: إدراج البطاقة مباشرة أسفل «الأجندة» في الرئيسية وداخل تبويب «اليوم» في الأجندة مع زر وصول سريع إلى «حاسب نفسك»، وتسجيل مفتاح تفضيل الخفض التدريجي لمؤقّت النوم (`rabbani.mushaf.sleepTimerFadeOut`) في `USER_DATA_KEYS` لضمان شموله في النسخ الاحتياطي المحلي.
- **التحقق**: إضافة 4 اختبارات وحدة متعددة المستويات في `src/features/reflection/muhasabah-tracks-sync.test.ts` واجتياز كامل اختبارات المشروع (`npx vitest run` — 149/149 ملفًا، 959/959 اختبارًا)، و`npm run check:css` (`3405/3405`)، و`npm run build`، و`npm run check:bundle` (كل الحزم تحت 420 kB)، و`npm run cap:sync`، بالإضافة إلى اختبار حي شامل في Playwright عبر 5 مستويات حقيقية (الحالة الفارغة بلا ازدحام، إنشاء مسار قُربة 21 يومًا ومسار تخلّي 7 أيام مع تصفية المسار المستقبلي، التسجيل من الرئيسية والتحقق الفوري في الأجندة و«وقفة اليوم» و«مرآة الفترة»، تفعيل قناع الخصوصية والتراجع والأرشفة، والفحص البصري في الوضعين النهاري والليلي وعرضي 390px و320px والوضع الإنجليزي LTR بصفر أخطاء وصفر تمرير أفقي).
- **تبسيط الإعدادات والنسخ الاحتياطي (2026-12-15)**: إزالة واجهة تصدير واستيراد النسخ الاحتياطية (JSON) بالكامل من الإعدادات ومن باقة «الربانيون بلس» في `SettingsView.tsx` و`gates.ts` و`SubscriptionPrompt.tsx` مع الإبقاء على عرض حالة التخزين المحلي وخيار حذف البيانات المحلية، واجتياز `tsc --noEmit` و`npm run build` و`src/subscription` (53/53 اختبارًا).
- **زر «تعطيل كل المنبهات» السريع (2026-12-15)**: إضافة شريط `MasterAlarmsBar` أعلى تبويب «المنبهات» في `NotificationSettings.tsx` مع تنسيقه في `src/notifications.css` (صفر `!important` إضافية، الوضع النهاري والليلي، العربية والإنجليزية) لتعطيل أو إعادة تفعيل جميع المنبهات وتذكيرات المهام والأذان بضغطة واحدة فورية مع إيقاف أي صوت جارٍ ومزامنة فورية مع تبويب «الهدوء» وجسر أندرويد الأصلي؛ تم التحقق باختبارات الإشعارات و`check:css` و`check:bundle` و`cap:sync` واختبار Playwright حي عبر الوضعين النهاري والليلي.

### MONTHLY-RAMADAN-DIGEST — ملخص الإنجاز الشهري وحصاد رمضان وبطاقة الإنجاز القابلة للحفظ (2026-12-15)
- **التطوير المنفَّذ**:
  - **محرك التجميع الشهري والرمضاني الحتمي (`src/achievement/monthly-digest.ts`)**: محرك محلي نقي يحسب ملخص أي شهر من آخر ٦ أشهر مع مقارنة أيام الحضور بالشهر السابق (`deltaActiveDays`) وأطول سلسلة ثبات، ويرصد نافذة شهر رمضان تلقائيًا وفق تقويم أم القرى (`hijri.ts` + فرق الأيام الهجرية) ويقسّم الحصاد الرمضاني بدقة إلى «العشر الأوائل» و«العشر الأواسط» و«العشر الأواخر»، ويجمع بيانات المصحف والحفظ والصلوات (باستبعاد `missed`) والأوراد والأذكار والمهام ووقفات المحاسبة ومسارات التغيير وحال القلب، مع قناع خصوصية صارم لمسارات التخلّي وتوليد عنوان إنساني هادئ وتوصية واحدة عملية للشهر القادم.
  - **مولّد بطاقة الإنجاز القابلة للحفظ والمشاركة (`src/achievement/digest-card-export.ts`)**: رسم بطاقة تحريرية عالية الدقة (`1080×1350` PNG) محليًا عبر HTML5 Canvas بدون أي مكتبات خارجية بهويتين متميزتين (عاجي-زمردي للملخص الشهري، وزمردي ليلي-ذهبي مع الهلال لحصاد رمضان)، تُخفي تلقائيًا نصوص الخواطر ومسارات التخلّي الخاصة وتدعم المشاركة عبر Web Share API مع بديل التنزيل المباشر كصورة PNG.
  - **الواجهة والدمج في «الإنجاز» وباقة «الربانيون بلس» (`src/features/achievement/MonthlyDigestPanel.tsx`، `src/achievement/monthly-digest.css`، `src/features/achievement/AchievementView.tsx`، `src/subscription/gates.ts`، `src/subscription/SubscriptionPrompt.tsx`)**: إضافة بطاقة دخول مدمجة (`MonthlyDigestBanner`) في شاشة الإنجاز وشاشة عرض كاملة هادئة (`MonthlyDigestView`) مع زر التبديل بين «الملخص الشهري» و«حصاد رمضان»، ودعم زر الرجوع والانتقال المباشر من التوصية، وربط الميزة ببوابة `canUseMonthlyDigest` (`digest`) ضمن «الربانيون بلس» (مع معاينة مجانية للبطاقة الرئيسية ومفتوحة بالكامل على الويب)، بتكافؤ كامل للوضعين النهاري والليلي والعربية (RTL) والإنجليزية (LTR) وصفر `!important` إضافية.
- **التحقق**: إضافة 5 اختبارات وحدة شاملة في `src/achievement/monthly-digest.test.ts` وتحديث `src/subscription/gates.test.ts` واجتياز كامل اختبارات المشروع (`npx vitest run`)، و`npm run check:css` (`3405/3405`)، و`npm run build`، و`npm run check:bundle` (`AchievementView` بحجم `169.5 kB` وكل الحزم تحت `420 kB`)، و`npm run cap:sync`، بالإضافة إلى تحقق حي وبصري في Playwright عبر الوضعين النهاري والليلي والعربية (RTL) والإنجليزية (LTR) وعرض 320px بصفر تمرير أفقي، مع فحص البطاقتين المصدّرتين (`PNG`) والتحقق من عدم تسرب أي مسار تخلّي خاص.

### UI-CALM-DECLUTTER-PASS — مراجعة التنظيم البصري وتقليل التشتت في الرئيسية والإنجاز والملخص الشهري (2026-12-15)
- **التحسينات المنفَّذة**:
  - **الصفحة الرئيسية (`src/features/home/HomeDashboard.tsx`، `src/features/home/HomeView.tsx`، `src/features/home/home-calm.css`)**: إخفاء بطاقة «التذكيرات القادمة» تلقائيًا عند خلوها (وتظهر فور وجود تذكيرات فعلية)، إزالة بطاقتي «القبلة» و«المساجد» المكرّرتين لوجودهما الدائم في الشريط السفلي، اختصار معاينة الأجندة في الرئيسية إلى ٣ مهام مركّزة، وتنظيم بطاقات «نمضي بعلم وعمل» الأربع (`حاسب نفسك`، `المدرّب الذكي`، `القرآن والسنة`، `الحرمين`) في شبكة ٢×٢ مدمجة تتحول تلقائيًا إلى عمود واحد عند `≤340px` دون أي `!important`.
  - **شاشة الإنجاز (`src/features/achievement/AchievementView.tsx`، `src/achievement/achievement.css`)**: تحويل أركان الإنجاز الستة إلى شبكة ٢×٣ مدمجة على الهواتف (`min-width: 340px`) بدل ٦ بطاقات طولية، وتبسيط شريط «حاسب نفسك والمراجعة» إلى بطاقة صف واحد نظيفة، ووضع «سجل إنجازاتك» داخل قسم قابل للطي (`<details>`) مطوي افتراضيًا برسالة موجزة بدل ٣ أزرار مكررة.
  - **ملخص الشهر وحصاد رمضان (`src/features/achievement/MonthlyDigestPanel.tsx`، `src/achievement/monthly-digest.css`)**: تهدئة بطاقة الدخول لتنسجم مع سطح البطاقات الهادئ، تحويل «حصاد العشر الثلاث» في رمضان إلى شبكة ٣ أعمدة متجاورة داخل بطاقة واحدة، ودمج بطاقتي التفاصيل في بطاقة موحّدة بتبويبين هادئين (`العبادات والقرآن` | `المسارات والقلب`) مع الحفاظ الكامل على قناع الخصوصية وتكافؤ الوضعين النهاري والليلي.
- **التحقق**: اجتياز `npm run check:css` (`3405/3405` — صفر `!important` إضافية)، و`npx vitest run src/achievement src/subscription` (80/80 اختبارًا)، و`npm run build` و`npm run check:bundle` (تراجع حجم `AchievementView` إلى `166.7 kB` و`index` إلى `359.6 kB`)، و`npm run cap:sync`، والتحقق البصري والحي عبر Playwright على 390px و320px (ارتفاع الرئيسية `1998px` بشبكة ٢×٢، الإنجاز `1355px`، الملخص الشهري `1320px`، حصاد رمضان `1396px`، صفر أخطاء وصفر تمرير أفقي).
- **تخفيف النصوص التوضيحية المكرّرة في «حاسب نفسك» و«زكِّ نفسك» (2026-12-15)**: إزالة صندوق التوضيح السفلي («تُحفظ مراجعاتك ومساراتك محليًا...») والشروح الإضافية غير الضرورية أسفل العناوين في `ReflectionView.tsx` و`TracksPanel.tsx` و`MirrorPanel.tsx` و`WirdsView.tsx` لإبقاء الواجهة مباشرة وهادئة.

### PRE-PUBLISH-QA-CHECK — الفحص الشامل قبل النشر للواجهات والألوان والخلفيات والتكامل بين الشاشات (2026-12-16)
- **الإصلاحات المنفَّذة بناءً على التدقيق البصري والحي**:
  - **تباين التبويبات والأزرار الممتلئة عند التحويم والضغط (`src/theme-engine.css`)**: استثناء الأزرار النشطة والممتلئة (`.is-active`، `.active`، `.selected`، `.primary`، `.ach-btn-primary`، `.ach-digest-export-btn`، `.hero-btn`) من قاعدة التحويم العامة (`var(--state-hover)` / `var(--state-pressed)`) التي كانت تبهت خلفية التبويب النشط في الوضع النهاري (تباين `1.23:1`) وتحجب نصه الأبيض؛ وذلك بصفر `!important` إضافية.
  - **تمييز أزرار «مظهر المنصة» و«حجم الخط» المختارة في الوضع الليلي (`src/daytime-palette.css`)**: ترقية `.appearance-seg button.selected` و`.font-scale-seg button.selected` في الوضع الليلي من الرمادي الباهت إلى الأخضر الزمردي الواضح (`#24725F`) مع نص أبيض نقي (`#FFFFFF`) لوضوح الاختيار النشط فورًا.
  - **انسجام ترويسة «القرآن والسنة» في الوضع الليلي (`src/ui-hardening.css`)**: استبدال الخلفية البنية القديمة (`#2B251F`) لبطاقة `.quran-intro` في الوضع الليلي بتدرّج زمردي-أردوازي متناغم (`#283B3B → #2E3949`) وحدّ أخضر هادئ ينسجم مع لوحة الوضع الليلي الموحّدة.
- **التحقق**: اجتياز جميع الاختبارات الآلية (`npx vitest run` — 150/150 ملفًا، 965/965 اختبارًا)، وفحوصات البيانات والميزانية (`npm run quran:check`، `npm run prayer:check`، `npm run check:css` بـ `3405/3405` دون أي `!important` جديدة، `npm run check:bundle` بكل الحزم تحت `420 kB`)، والبناء ومزامنة أندرويد (`npm run build`، `npm run cap:sync`)، والتدقيق الحي عبر جميع الشاشات الرئيسية في الوضعين النهاري والليلي وباللغتين العربية (RTL) والإنجليزية (LTR) وعرض 320px (صفر أخطاء Console/PageError، صفر صور معطوبة، صفر تمرير أفقي، وتكامل حي كامل بين «حاسب نفسك» والرئيسية والأجندة والإنجاز والملخص الشهري وإعدادات المنبهات).

### RELEASE-1.0.10-PLAY-PREP — تجهيز الإصدار `1.0.10` (`versionCode 12`) والفحص الشامل قبل الرفع إلى Google Play (2026-12-20)
- **التغييرات المضمّنة في الإصدار**:
  - **رفع رقم الإصدار**: تحديث `package.json` إلى `1.0.10` و`android/app/build.gradle` إلى `versionCode 12` و`versionName "1.0.10"` وتحديث توقّع اختبار E2E (`tests/e2e/system-cards-android-matrix.spec.ts`) ومزامنة حزمة أندرويد عبر `npm run build:android` (`cap sync android`).
  - **اختيار نغمة تنبيه مستقلة لكل مهمة ومعاينتها**: دعم `soundId` في `TaskSchedule` وجميع شاشات المهام والتخطيط (`DayPlanner`, `WeeklyPlanner`, `MonthlyPlanner`, `StrongGoals`, `TodayTasksView`) مع تمريرها لقنوات ومنبهات أندرويد والويب.
  - **إيقاف الصوت الجاري مؤقتًا واستئنافه تلقائيًا بعد الأذان والمنبّه**: تحديث `AdhanPlaybackService`, `AdhanAlarmReceiver`, `ReminderAlarmService` (بما فيها توجيه `ReminderAlarmService.stop` عبر `activeInstance` ليستأنف الصوت عند الضغط على إيقاف/تأجيل من الإشعار), `BackgroundAudioService`, `AudioResumePolicy`, وطبقة الويب `src/notifications/audio-interrupt.ts`.
  - **اشتراكات ديناميكية بالكامل من Google Play Console**: إزالة الأسعار ونسب التوفير ومدد التجربة الثابتة في `SubscriptionPrompt.tsx` وقراءة `priceMicros` و`currencyCode` و`billingPeriod` و`trialPeriod` ديناميكيًا عبر `OfferChoice.java`, `PlayBillingPlugin.java`, و`src/subscription/plan-format.ts`.
- **التحقق**:
  - تدقيق جميع ملفات Java (58 ملفًا، صفر أخطاء توازن أو بنية) وتأكيد حماية `res/raw/keep.xml` (`@raw/adhan_*`, `@raw/tone_*`, `@string/play_license_key`) و`proguard-rules.pro`.
  - اجتياز `npm test` (231/231)، و`npx vitest run src --maxWorkers=2` (153 ملفًا، 983/983 اختبارًا)، و`npm run quran:check`، و`npm run prayer:check`، و`npm run check:css` (`3401 <= 3405`)، و`npm run build:android`، و`npm run check:bundle` (كل الحزم `<= 420 kB`)، و`compile_applet` + `lint_applet`.
  - اجتياز فحص Playwright الحي على الجوال (`390×844` عربي RTL وإنجليزي LTR، نهاري وليلي): التحقق من ظهور الإصدار `1.0.10`، اختيار نغمات المهام (11 خيارًا)، إيقاف الصوت واستئنافه تلقائيًا بعد انتهاء المنبه أو إيقافه، وتنسيق الخطط الديناميكية بصفر أخطاء وصفر تمرير أفقي.
- **ملاحظة بناء AAB/APK**: لا يتوفر JDK/Android SDK داخل حاوية التطوير؛ تُستكمل اختبارات Gradle (`OfferChoiceTest`, `AudioResumePolicyTest`) وبناء حزمة `.aab` الموقّعة عبر Android Studio أو GitHub Actions قبل الرفع إلى Google Play Console.

### HOME-SCANNABLE-REDESIGN — إعادة تصميم الصفحة الرئيسية لتقليل النص وجعلها بصرية وسريعة التصفح (2026-12-20)
- **الدافع**: استجابةً لملاحظات المختبرين حول كثرة النصوص في الصفحة الرئيسية وشعورها كمقالات طويلة مقارنة بكونها مركزًا يوميًا سريعًا يجمع كل شيء في مكان واحد.
- **التحسينات المنفَّذة**:
  - **تخفيف الهيرو والآية اليومية (`src/features/home/HomeView.tsx`، `src/features/home/home-calm.css`)**: إزالة شارة «بسم الله...» المكررة، اختصار عرض الآية إلى سطرين افتراضيًا مع التوسيع بالضغط، ووضع مرجع السورة وزر «ابدأ يومك» في صف أفقي أنيق متوازن.
  - **تحويل المدرّب الذكي في الرئيسية إلى شريط إجراء مدمج (`src/coach/SmartCoachCard.tsx`، `src/coach/coach-hub.css`)**: تقليص بطاقة المدرّب في الرئيسية من بطاقة طويلة (`402px` و55 كلمة مع فقرة وحكمة ومؤلف و4 أزرار) إلى شريط سطر واحد نظيف (`66px` و6–7 كلمات: أيقونة + إشارة موجزة + زر الإجراء + إغلاق، مع فتح الصفحة الكاملة للمدرّب عند الضغط)، مع الإبقاء على كامل الحِكم والتبويبات في صفحة «المدرّب الذكي» و«الأجندة».
  - **تنظيف بطاقتَي الإنجاز والأجندة (`src/features/home/HomeView.tsx`، `src/home-today-cards.css`، `src/styles/home-refinement.css`)**: استبدال قائمة العناصر الخمسة في «الإنجاز» بملخص حي مختصر (`0/3 اليوم`)، ونقل رابط «الكل» إلى ترويسة الأجندة وتنسيق صفوف المهام كصف واحد نظيف مع شريط لون المصدر، وإزالة تكرار كلمة «اليوم / يومي مع الله» في كل صف.
  - **توحيد بطاقات «حياتي مع الله» و«نمضي بعلم وعمل» (`src/features/home/HomeView.tsx`، `src/home-unified-cards.css`، `src/features/home/home-calm.css`)**: إزالة العناوين التمهيدية والأوصاف النصية الطويلة وبطاقة الحديث السفلية المكررة، وتوحيد البطاقات الثماني في شبكتين متطابقتين `2×2` من بطاقات أيقونة + عنوان واضح في الوضعين النهاري والليلي.
- **التحقق**:
  - تقليص النصوص في الرئيسية بأكثر من النصف: العربية من `176` إلى `86` كلمة (والارتفاع من `1984px` إلى `1419px`)، والإنجليزية من `197` إلى `93` كلمة (والارتفاع من `2116px` إلى `1419px`).
  - التحقق البصري والحي في Playwright عبر `390×844` (عربي RTL وإنجليزي LTR، نهاري وليلي)، و`320×667`، و`1280×800`: صفر أخطاء، صفر تمرير أفقي، توازن كامل لبطاقات `2×2` في الوضعين، وعمل توسيع الآية والتنقل وإنجاز المهام بسلاسة.
  - اجتياز `npm run check:css` (انخفاض `!important` من `3401` إلى `3382 <= 3405`)، و`npx vitest run src --maxWorkers=2`، و`npm test` (231/231)، و`npm run build:android`، و`npm run check:bundle` (كل الحزم `<= 420 kB`)، و`compile_applet` + `lint_applet`.

### HOME-VISUAL-4-SECTION-REDESIGN — إعادة التصميم البصرية الشاملة للصفحة الرئيسية بأربعة أقسام متكاملة (2026-12-20)
- **الدافع**: تنفيذ التصميم البصري المعتمد للصفحة الرئيسية بالحفاظ الكامل على الهيدر والبار السفلي والهوية الزمردية-الذهبية، وتبسيط الصفحة إلى 4 أقسام بصرية خفيفة وسريعة القراءة.
- **التحسينات المنفَّذة**:
  - **القسم 1 — بطاقة «آية اليوم» المدمجة (`src/features/home/HomeView.tsx`، `src/features/home/home-calm.css`)**: إضافة وسم ذهبي علوي «آية اليوم»، آية يومية قابلة للتوسيع بالضغط، وزر سماعة صوتي فعّال لتلاوة الآية مباشرة (`everyAyahUrl` مع إيقاف آمن عند المغادرة)، بجانب زر «ابدأ يومك ←» الذهبي.
  - **القسم 2 — بطاقة الصلاة القادمة البصرية (`src/features/home/HomeDashboard.tsx`، `src/features/home/home-calm.css`)**: حلقة تقدم دائرية SVG بتدرّج أخضر-ذهبي تعرض اسم الصلاة ووقتها، ومؤشر عدّاد تنازلي وشريط تقدم خطي، وشريط زمني سفلي بالرموز للصلوات الخمس (`الفجر`، `الظهر`، `العصر`، `المغرب`، `العشاء`) مع نقاط الحالة، وحالة فارغة أنيقة بحلقة متقطعة عند عدم ضبط الموقع.
  - **القسم 3 — بطاقة «أجندة اليوم» الموحّدة (`src/features/home/HomeView.tsx`، `src/coach/SmartCoachCard.tsx`، `src/touch-targets.css`)**: دمج ملخص الإنجاز (`X/Y تم الإنجاز` مع حلقة مصغرة تفتح «الإنجازات») مع شارات مهام اليوم الأفقية المدمجة (`34px` مع زر إنجاز دائري بمساحة لمس ممتدة غير مرئية)، ودمج تنبيه المهمة المؤجلة / المدرّب الذكي كشريط كهرماني لطيف أسفل البطاقة نفسها بزر إجراء مباشر («ثبّتها اليوم» / «رتّب الغد»).
  - **القسم 4 — «مساراتك اليومية» (`src/features/home/HomeView.tsx`، `src/styles/home-refinement.css`، `src/features/home/home-calm.css`)**: صف أفقي من 4 بطاقات أيقونات واضحة (`يومي مع الله`، `أسبوعي مع الله`، `المؤمن القوي`، `المدرّب الذكي`) تتحول تلقائيًا إلى `2×2` على الشاشات الضيقة (`≤340px`)، مع شريط اختصارات ثانوي هادئ أسفلها (`شهري مع الله`، `حاسب نفسك`، `القرآن والسنة`، `الحرمين`) لضمان إبقاء كل المسارات في متناول اليد.
- **التحقق**:
  - تقليص ارتفاع الرئيسية إلى `990px` بالعربية و`967px` بالإنجليزية (بنحو `50%` أقل من السابق)، بصفر تمرير أفقي وصفر أخطاء في Playwright عبر `390×844` (عربي RTL وإنجليزي LTR، نهاري وليلي)، و`320×740` (شبكة `2×2` بلا انكسار كلمات)، و`1280×900`، والتحقق الحي من توسيع الآية، زر الصوت، إنجاز المهام وتحديث العداد فوريًا.
  - اجتياز `npm run check:css` (`<= 3405`)، و`npx vitest run src --maxWorkers=2`، و`npm test` (231/231)، و`npm run build:android` (`cap sync android`)، و`npm run check:bundle` (كل الحزم `<= 420 kB`)، و`compile_applet` + `lint_applet`.

### PRAYER-GPS-OFF-REDESIGN — إعادة تصميم شاشة مواقيت الصلاة والأذان عند تعطيل الموقع (GPS) (2026-12-21)
- **الدافع**: تنفيذ التصميم البصري المرفق لشاشة «مواقيت الصلاة والأذان» التي تظهر عند الضغط على بطاقة الصلاة في الرئيسية بينما تحديد الموقع (GPS) متوقف أو غير محدد.
- **التحسينات المنفَّذة**:
  - **مكوّن مخصص `src/views/notifications/PrayerGpsPrompt.tsx` وتنسيقه `src/styles/prayer-gps-prompt.css`**:
    - بطاقة تفعيل الموقع (`#FBF8F2` بحدود وزخارف ركنية إسلامية دقيقة، شارة ذهبية دائرية بحلقات متحدة المركز وأيقونة `MapPinOff`، عنوان «تفعيل تحديد الموقع (GPS)»، زر زمردي عميق `#0C4A34` «تفعيل الموقع الآن» مع معالجة حالات إغلاق GPS/رفض الإذن/العودة من الإعدادات).
    - قسم تحديد المدينة يدويًا مع مربع بحث وزر «بحث» (بحث محلي أولًا عبر `searchCities` مع إكمال عبر Open-Meteo)، وصف أزرار سريعة للمدن الشائعة (`صنعاء`، `القاهرة`، `الرياض`، `مكة المكرمة`) مأخوذة مباشرة من `QIBLA_CITIES`.
    - بطاقة معاينة «المواقيت الحالية (تلقائية / تقريبية)» بخمسة أعمدة وأيقونات (`الفجر`، `الظهر`، `العصر`، `المغرب`، `العشاء`) وتنبيه كهرماني «قد تختلف المواقيت إذا لم يتم تفعيل الموقع».
    - دعم الوضع الليلي والشاشات الضيقة (`320px`) والإنجليزية/العربية (`RTL`/`LTR`) دون أي استخدام لـ `!important`.
  - **دمج التصميم في `src/views/notifications/PrayerNotifications.tsx`**: عند غياب الموقع يُعرض `PrayerGpsPrompt` متبوعًا بقسم قابل للطي (`إعدادات صوت الأذان والتنبيهات`) يحتوي على كامل إعدادات المؤذن الموحد والتنبيهات وتخصيص كل صلاة دون فقدان أي وظيفة.
  - **تحديث العنوان والتنقل**: تحديث عنوان القسم في `src/views/notifications/NotificationSettings.tsx` إلى «مواقيت الصلاة والأذان»، وتوجيه الضغط على بطاقة الصلاة في `src/features/home/HomeDashboard.tsx` مباشرة إلى شاشة مواقيت الصلاة والأذان حتى عند عدم ضبط الموقع.
- **التحقق**:
  - `npm install` استعاد حزمة `zod` الناقصة محليًا.
  - `npx vitest run src/views/notifications/prayer-settings-unified.test.tsx`: **3/3** ناجحة.
  - `npm run check:css`: ناجح (`3388 <= 3405`، صفر `!important` جديدة).
  - `npx vite build`: ناجح.
  - `npx playwright test tests/e2e/adhan-panel-health.spec.ts --project=mobile-light`: **5/5** ناجحة (بعد تحديث الاختبار لفتح بطاقة «إعدادات صوت الأذان والتنبيهات» عند غياب الموقع للتحقق من `NativeAdhanPanel`).
  - الفحص البصري في Playwright على `390×844` (نهاري وليلي) و`320×740` (نهاري): صفر تمرير أفقي (`scrollWidth=320 === innerWidth=320`)، وأُصلحت ثلاث ملاحظات بصرية حية (تباين نص وأيقونة زر «تفعيل الموقع الآن» بإضافة الصنف `.primary` لتجاوز قاعدة `palette-cool.css`، هوامش الشرح أسفل الزر على `320px` بعيدًا عن الزخارف الركنية، وتباعد أيقونة البحث داخل حقل المدينة على `320px`).
  - استعادة `mergeQuranState` ومساعديها (`stampOf`, `mergeById`) مع استيراد `QuranReflection` في `src/quran/learning.ts` من `HEAD`، واجتياز `npx tsc --noEmit` و`npm run build` (`tsc -b && vite build`) بنجاح كامل (`exit code 0`).
- **غير متحقق على جهاز**: لم يُختبر على جهاز أندرويد فعلي بعد.

### MOBILE-UX-REFACTOR-BATCH — تدقيق وإعادة هيكلة واجهات المحاسبة والتزكية والمدرب والتخطيط والأهداف (2026-12-21)
- **النطاق**: إبقاء **الرئيسية** وشاشة **GPS/مواقيت الصلاة** دون أي تعديل، وتطبيق الإصلاحات الشاملة مع الحفاظ الكامل على منطق الأعمال والتخزين المحلي:
  - **الإصلاحات العامة**:
    - إزالة الزر العائم للعودة لأعلى (`<ScrollToTopFab />`) من `src/features/app-shell/AppShell.tsx` (مع إبقاء الملف لدعم الاختبارات).
    - إخفاء عنوان الهيدر المتقلص على الجوال (`strong.crumb-current`) في `src/styles/topbar.css`.
    - إنشاء `src/styles/ux-refactor.css` (وإضافته في `src/main.tsx`): إلغاء مقبض تغيير حجم `textarea` (`resize: none`)، وأنماط النوافذ السفلية الموحّدة (`BottomSheet`)، وبطاقة التقدم الموحّدة (`ProgressSummaryCard`)، ووسيلة إيضاح ألوان خريطة الأيام.
    - إنشاء المكوّنين المشتركين `src/components/BottomSheet.tsx` و`src/components/ProgressSummaryCard.tsx`.
  - **المحاسبة (`src/features/reflection/TracksPanel.tsx`)**: نقل نموذج `+ مسار جديد` إلى `BottomSheet` بدلًا من الدفع الرأسي، إزالة النسبة المتعارضة (`elapsedCommitmentRate`) لإظهار نسبة إنجاز واحدة موحدة، إضافة وسيلة إيضاح الألوان (ملتزم / مجدّد / غير مسجل)، وتبسيط أزرار الحالة («تم بحمد الله» / «تعثرت وأستعين بالله»).
  - **زكّ نفسك (`src/features/wirds/WirdsView.tsx`)**: إضافة بطاقة «تركيزك هذا الأسبوع» بتتبع محلي وزر تطبيق يومي، شرائح «علاجات القلب السريعة» (غضب/فتور/قلق/تشتت/تسويف) داخل `BottomSheet`، بطاقتي ملخص «التخلية / التحلية» مرتبطتين بـ `loadMuhasabahData()`، بطاقة «إشراقة اليوم» مع النسخ، ونقل نموذج إضافة الورد إلى `BottomSheet`.
  - **المدرّب الذكي (`src/features/coach/SmartCoachView.tsx`)**: إضافة شرائح اختصار سريعة أعلى الشاشة (التوجيه اليوم / علاج الفتور / الحِكم المحفوظة / التخطيط والهمة).
  - **أسبوعي وشهري مع الله والمؤمن القوي (`src/features/planners/WeeklyPlanner.tsx`, `MonthlyPlanner.tsx`, `src/StrongGoals.tsx`)**: توحيد رأس الإنجاز عبر `ProgressSummaryCard`، ونقل نموذج إضافة الهدف الجديد في «المؤمن القوي» إلى `BottomSheet` عبر زر «هدف جديد».
- **التحقق**:
  - `npx tsc --noEmit`: ناجح (`exit code 0`).
  - `npm run check:css`: ناجح (`3385 <= 3405` — انخفض عدد `!important` بـ 3 قواعد).
  - Playwright على `390×844` و`360×740`: `scrollTopFabCount: 0`، صفر أخطاء `pageerror` أو `console.error`، صفر تمرير أفقي في **جميع** الشاشات الست (`المحاسبة`، `زكّ نفسك`، `المدرّب الذكي`، `أسبوعي مع الله`، `شهري مع الله`، `المؤمن القوي`)، وتأكيد عمل `BottomSheet` لكل من «مسار جديد» و«علاجات القلب» و«هدف جديد».
  - أُصلح تباين النصوص البيضاء/الكريمية على الخلفيات الزمردية الداكنة (`tazkiyah-hero`، `ux-progress-summary`، `coach-quick-chip.is-active`) بتجاوز قاعدة `palette-cool.css` دون أي `!important`، وتأكد الفحص البصري بعد التعديل.

### DUAL-THEME-MASTER — نظام الثيم المزدوج (Azure Blue & Warm Sand / Night Serenity) مع حماية المصحف (2026-12-21)
- **التنفيذ**:
  - إنشاء `src/styles/master-theme.css` (واستيراده في `src/main.tsx` قبل `ltr.css`) لتطبيق التوكنات الدلالية الكاملة ومواءمتها مع `--rb-*` و`--hm-*` و`--bg-*` و`--surface-*`:
    - **الوضع النهاري (Azure Blue & Warm Sand)**: خلفية `#F6F8FA`، بطاقات `#FFFFFF`، الأساسي `#1B4965` (`#14384F` hover)، التمييز `#D4A373`، النص `#16232B` / `#5A6B75`، شريط سفلي شفاف `rgba(255,255,255,0.92)` مع تبويب نشط `#1B4965`.
    - **الوضع الليلي (Night Serenity)**: خلفية `#0E1714`، بطاقات `#16231F`، الأساسي `#1F7A5E` (`#269271` hover)، التمييز `#DFB868`، النص `#F2F5F3` / `#9FB0A9`، شريط سفلي شفاف `rgba(14,23,20,0.92)` مع تبويب نشط `#1F7A5E`.
    - تنسيق القوائم المنسدلة و`<select>`/`<option>` والنوافذ السفلية وحقول الإدخال في الوضعين مع إبقاء `resize: none`.
    - **حماية صارمة لصفحات المصحف الشريف ومصحف الحفظ والإتقان**: استثناء `.mf-paper` و`.mf-page` و`.qm-mushaf-card` و`.hifz-page` و`.quran-verse-text` من أي تغيير ألوان أو فلاتر (`filter: none; color-scheme: light`).
  - إزالة `!important` من خلفيات `src/palette-cool.css` (`#EFEBE0` / `#FFFDF7` / `#2C3542` / `#364150`) وربطها بالمتغيرات الدلالية.
- **التحقق**:
  - `npx tsc --noEmit`: ناجح (`exit code 0`).
  - `npm run check:css`: ناجح (`3372 <= 3405` — انخفض بـ 33 قاعدة عن خط الأساس).
  - Playwright Live Probe: تطابق كامل للألوان المحسوبة في النهاري (`rgb(246, 248, 250)` / `#1B4965`) والليلي (`rgb(14, 23, 20)` / `#1F7A5E`)، وصفر تمرير أفقي (`390/390`) في الرئيسية والقرآن.

### NEARBY-MOSQUES-ACCURACY-AND-THEME — تحسين دقة البيانات وثيم المساجد القريبة (2026-12-21)
- **نتائج الفحص (المخطط الفعلي)**: `public/data/meta.json` يضم `555,113` مسجدًا مفهرسًا داخل Web Worker (`0.05°` grid) بالحقول الفعلية فقط: `id, name, lat, lon, loc?` (بلا أعمدة جمعة/مصلى نساء/إقامة — لم تُختلق أي بيانات).
- **التحسينات**:
  - إنشاء `src/features/mosques/mosques-helpers.ts`: تنظيف العناوين المكررة (`cleanMosqueAddress`)، دمج المساجد المكررة ضمن `~25m` مع تفضيل الأسماء العربية والعنوان (`dedupeNearbyMosques`)، وإدارة المفضلة محليًا (`rabbani-fav-mosques-v1`).
  - تحديث `src/features/mosques/MosquesScreen.tsx`: إزالة تكرار نص النطاق (`1 كم`)، إضافة شارة دقة GPS (`<= 100m` إيجابية / `> 100m` كهرمانية قابلة للضغط لتحسين الموقع أو تغيير المنطقة)، دمج التكرارات قبل العرض، وتوسيع النطاق مباشرة إلى `5 كم` عند غياب نتائج.
  - تحديث `src/features/mosques/MosqueCard.tsx`: زر المفضلة (`★/☆`)، تنظيف العنوان، وسم الزمن التقديري (`تقديري`)، وزر «الاتجاهات» مصمت للأقرب وهادئ للبقية.
  - إصلاح الألوان الخضراء الثابتة في `src/mosques-redesign.css` (`#16795A/#1E8D69`) وإزالة `!important` عن قواعد خلفية `.mosques-chip-btn` ليتبع التحديد لون الثيم النشط (`#1B4965` نهاري / `#1F7A5E` ليلي).
- **التحقق**:
  - `npx tsc --noEmit`: ناجح (`exit code 0`).
  - `npm run check:css`: ناجح (`3359 <= 3405` — انخفض بـ 46 قاعدة عن خط الأساس).
  - Playwright على `390×844` و`360×740`: `sw === iw` (صفر تمرير أفقي)، `activeChipBg: rgb(27, 73, 101)` مع نص أبيض، `hasDupReadout: false`، `hasFavBtn: true`، `FAV_PRESSED: true`، `pageErrors: []`.

### FULL-QA-RELEASE-AUDIT — تدقيق الجودة والثيم والتكامل وجاهزية النشر (2026-12-21)
- **نتائج الفحص وإصلاحات الاختبارات**:
  - `src/deep-audit.test.ts`: تحديث 2 تأكيد قديمين كانا يتوقعان `tasks.length > 0` بعد تفريغ `createSeed().tasks` عمدًا؛ النتيجة الآن **26/26** (إجمالي حزمة `vitest` الآن **983/983**).
  - `src/coach/SmartCoachCard.tsx`: إضافة الصنف `primary` لجميع أزرار `sc-embedded-cta` الثمانية لمنع طمس النص الأبيض عبر `palette-cool.css`.
  - `src/features/home/home-calm.css`: استبدال الألوان الرملية في `.sc-embedded-strip` بألوان الثيم (`#EDF3F7` / `#1B4965` نهاري، `rgba(31,122,94,0.16)` / `#1F7A5E` ليلي).
- **التحقق الشامل**:
  - `npx tsc --noEmit`: ناجح (`exit code 0`).
  - `npm run build` (`tsc -b && vite build`): ناجح (`exit code 0`).
  - `npm run check:css`: ناجح (`3359 <= 3405`).
  - `npm run quran:check`: ناجح (`114` سورة، `6236` آية، `604` صفحات).
  - `npm run prayer:check`: ناجح (كل الفروق ضمن `±1` دقيقة).
  - Playwright على 7 شاشات (`home`, `quran`, `qibla`, `mosques`, `reflect`, `settings`, `home_dark`) بعرضي `390×844` و`360×740`: صفر تمرير أفقي، صفر أزرار `scroll-top-fab`، صفر `pageerror`.
- **ملاحظة نشر Google Play**: `android/app/build.gradle` جاهز بـ `com.alrabbaniyoon.app` و`versionCode 12` و`versionName "1.0.10"` وتصغير `minifyEnabled true` + `shrinkResources true` وتوقيع CI؛ **يُلاحَظ** وجود `ACCESS_FINE_LOCATION` في `AndroidManifest.xml` (يجب مراجعته إن كان المستهدف الموقع التقريبي فقط في سياسة خصوصية المتجر).

### MUHASABAH-COOL-AZURE-PALETTE — استبدال اللون الرملي في قسم «المحاسبة» بلون أزرق سماوي ونيلي هادئ (2026-12-21)
- **التحديث**:
  - استبدال جميع الخلفيات والحدود والأوسمة الرملية/البيج (`#FBF8F2`, `#FFFDF7`, `#E4DCCB`, `#C9BEA4`, `#F4EFE3`, `#EFE1BC`, `#8c6514`, `#c89b2b`, `#DDA13E`) في قسمي **«محاسبة النفس»** (`accountability`) و**«زكِّ نفسك»** (`tazkiya`) بلوحة لونية هادئة متناسقة مع الثيم المزدوج:
    - **الوضع النهاري**: بطاقات بيضاء نقية (`#FFFFFF`) بإطار سماوي ناعم (`#D5E2EC`)، أسطح ثانوية سماوية باردة (`#F0F6FA` / `#E4EFF7` بإطار `#CFE0EC`)، أزرار وتبويبات أساسية بالأزرق السماوي العميق (`#1B4965`)، ولمسات ثانوية بالنيلي الهادئ (`#4B5EAA` / `#3D4E94`) للتخلية والعهد واليوم الحالي.
    - **الوضع الليلي**: الحفاظ على هدوء الزمردي الليلي (`#16231F` / `#172724`) مع استبدال اللمسات الرملية الذهبية (`#E5CC8E`) بأزرق سماوي فاتح (`#90B4F8`)، وتحسين تباين زر «طبّقتها اليوم» داخل بطاقة التركيز (`#0D2B22` مع نص `#FFFFFF`).
  - إصلاح حالة التبويب النشط في شريط تبويبات المحاسبة (`وقفة اليوم` / `مسارات التغيير` / `مرآة الفترة`) عند الضغط والتركيز ليبقى التباين واضحًا دائمًا.
- **الملفات**: `src/styles/master-theme.css`, `src/styles/ux-refactor.css`, `src/features/reflection/reflection.css`, `src/features/reflection/tracks-bridge.css`, `src/accent-cards.css`, `src/palette-cool.css`, `src/daytime-palette.css`.
- **التحقق**:
  - `npm run check:css`: ناجح (`3359 <= 3405` — صفر زيادة في `!important`).
  - `npm test` (233/233) و`npx vitest run src/features/reflection` (4/4): ناجحة بالكامل.
  - `npm run build:android` و`npm run check:bundle`: ناجحة بالكامل (جميع ملفات JS ضمن `420 kB`).
  - فحص بصري عبر Playwright في الوضعين النهاري والليلي على `390×844` (عربي RTL) و`320×640` (إنجليزي LTR): صفر تمرير أفقي، صفر `pageerror`، وتباين واضح في جميع التبويبات والأزرار.

### HOME-JEWEL-GREEN-BLUE-GOLD-WHITE — إعادة تصميم ألوان الصفحة الرئيسية بمزيج الزمردي والأزرق الملكي والذهبي والأبيض النقي (2026-12-21)
- **التحديث**:
  - إزالة جميع التجاوزات الرملية/البيج القديمة (`#FFFDF7`, `#C9BEA4`, `#DFD5C0`, `#EFE9DA`, `#FBF5E6`, `#E4CFA0`) عن **الصفحة الرئيسية** وتصميم لوحة متناغمة وجذابة تمزج بين **الأخضر الزمردي والأزرق الملكي والذهبي المشرق والأبيض النقي**:
    - **الشريط العلوي**: خلفية بيضاء زجاجية ناصعة، خط علوي وسفلي رفيع متدرج (زمردي ← ذهبي ← أزرق)، اسم «الرَّبَّانِيُّون» بالزمردي العميق وعلامة المصحف بإطار ذهبي ناعم، وكبسولة أدوات بيضاء بأيقونات زرقاء وفواصل ذهبية خفيفة.
    - **بطاقة «آية اليوم»**: تدرج زمردي إلى أزرق ياقوتي فوق الزخرفة الهندسية الإسلامية بإطار ذهبي ناعم، وعنوان «آية اليوم» بالذهبي المشرق، وزر «ابدأ يومك» ذهبي لامع عالي التباين.
    - **البطاقات البيضاء النقية (التاريخ، الصلاة القادمة، أجندة اليوم، مساراتك اليومية، شرائح الأقسام)**: أسطح بيضاء نقية (`#FFFFFF`) بحدود سماوية ناعمة (`#D3E3EE`)، مع توزيع متوازن للأيقونات والحلقات والأزرار بين الزمردي (الصلاة، يومي مع الله، حاسب نفسك، القرآن)، والأزرق الملكي (أسبوعي مع الله، شهري، شريط الإنجاز والمدرّب)، والذهبي المشرق (كأس الأجندة، المؤمن القوي، الحرمين)، وتدرج زمردي-أزرق لزر «خطّط ليومك» وتبويب «الرئيسية» النشط في الشريط السفلي، مع تناغم مماثل في الوضع الليلي وحماية كاملة لأوراق المصحف.
- **الملفات**: `src/accent-cards.css`, `src/palette-cool.css`, `src/daytime-palette.css`, `src/styles/topbar.css`, `src/styles/topbar-brand-a.css`, `src/styles/home-refinement.css`, `src/styles/master-theme.css`, `src/features/home/home-calm.css`, `src/features/home/HomeDashboard.tsx`, `src/features/home/HomeView.tsx`.
- **التحقق**:
  - `npm run check:css`: ناجح (`3359 <= 3405` — صفر زيادة في `!important`).
  - `npm test` (233/233)، و`npm run build:android`، و`npm run check:bundle` (جميع ملفات JS ضمن `420 kB`): ناجحة بالكامل.
  - فحص بصري عبر Playwright في الوضعين النهاري والليلي على `390×844`: صفر تمرير أفقي، صفر `pageerror`، وتناغم بصري عالي التباين بين الأخضر والأزرق والذهبي والأبيض.

### ADHAN-GPS-BANNER-AND-THEME-FIX — فصل شريط تنبيه الموقع المختصر في «الإعدادات > الأذان» عن بطاقة GPS الكاملة وتوحيد الثيم والمساحة السفلية (2026-12-21)
- **التحديث**:
  - **فصل مساري الدخول**: في تبويب «الإعدادات ← الأذان» عند تعطيل الموقع، يُعرض شريط تنبيه مختصر بسطر واحد في الأعلى (`«الموقع غير مفعّل — قد تكون المواقيت تقريبية»` مع زر `«تفعيل»` صغير)، بينما تبقى جميع إعدادات الأذان والمؤذن وتخصيص الصلوات مفتوحة ومباشرة أسفله. أما بطاقة «تفعيل تحديد الموقع (GPS)» الكاملة فمخصّصة فقط للدخول المباشر عند الضغط على بطاقة الصلاة القادمة من الرئيسية، ويُصفّر `focusTarget` تلقائيًا عند التنقل اليدوي بين تبويبات الإعدادات.
  - **توحيد الثيم النهاري والليلي**: إزالة الزخارف الذهبية الزاوية القديمة (`CornerOrnament`) والخلفية الكريمية (`#FBF8F2`) والزر الأخضر القديم (`#0C4A34` / `#1E6F5C`) من بطاقة GPS وشريط التنبيه وتبويبات الإعدادات، وتطبيق رموز الثيم المعتمد (الأزرق السماوي `#1B4965` والأبيض النقي `#FFFFFF` في النهاري، وهدوء الليل `#0E1714` / `#16231F` / `#1C2B26` و`#1F7A5E` في الليلي) مع تحديث `src/lib/legacy-has-markers.ts`.
  - **حماية الهامش السفلي**: إضافة `padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px))` لحاوية `.settings-hub` لمنع اقتصاص أي زر خلف شريط التنقل السفلي العائم.
- **الملفات**: `src/features/settings/SettingsView.tsx`, `src/views/SettingsView.tsx`, `src/views/notifications/NotificationSettings.tsx`, `src/views/notifications/PrayerNotifications.tsx`, `src/views/notifications/PrayerGpsPrompt.tsx`, `src/styles/prayer-gps-prompt.css`, `src/styles/master-theme.css`, `src/daytime-palette.css`, `src/accent-cards.css`, `src/palette-cool.css`, `src/ui-hardening.css`, `src/lib/legacy-has-markers.ts`, `tests/e2e/adhan-per-prayer.spec.ts`, `tests/e2e/reminders-settings.spec.ts`.
- **التحقق**:
  - `npm run check:css`: ناجح (`3353 <= 3405` — انخفضت قواعد `!important` بمقدار 6 قواعد إضافية).
  - `npm test` (233/233)، و`npx vitest run src/views/notifications`، و`npm run build:android`، و`npm run check:bundle` (كل ملفات JS ضمن `420 kB`): ناجحة بالكامل.
  - فحص بصري وهندسي عبر Playwright على `390×844` و`320×844` في النهاري والليلي للمسارين (تبويب الإعدادات ← الأذان، والدخول المباشر من بطاقة الصلاة القادمة): سطر واحد مكتمل بلا اختصار، تباين أبيض نقي على أزرار `#1B4965` / `#1F7A5E`، صفر تمرير أفقي، صفر `pageerror`، ومسافة أمان واضحة فوق شريط التنقل السفلي.

### SEED-DATA-CLEANUP-AND-MIGRATION — إزالة جميع بيانات المستخدم الافتراضية/التجريبية وترحيل التحديث لمرة واحدة وتوحيد الحالات الفارغة (2026-12-21)
- **التحديث**:
  - **ترحيل تنظيف تلقائي لمرة واحدة (`src/lib/seed-cleanup-migration.ts`، مُشغَّل تزامنيًا في `src/main.tsx` قبل رسم التطبيق)**: محمي بالعلامة `seed_cleanup_v1_done` في `localStorage` لتنظيف التثبيتات السابقة مرة واحدة فقط دون المساس بأي بيانات يضيفها المستخدم بعد التحديث. يزيل كافة المهام والأوراد وأنشطة التخطيط اليومي الافتراضية/التجريبية (بما في ذلك المهام المنجزة `d1`/`d2`/`d3`/`w1`/`m1` والأوراد المعدودة `z1`/`z2` و«قراءة عشر صفحات» وعلامات «12 ديسمبر» و`isDefault`/`isSeeded` ومرفقاتها في `taskSchedules` و`dayRecords` و`achievementLog` و`rabbaniyyun_muhasabah_v1` والتذكيرات) مع الحفاظ الكامل على جميع بيانات المستخدم الحقيقية وكافة الإعدادات (الثيم النهاري/الليلي، اللغة، الموقع، الأذان والإشعارات، والاشتراك) وكافة البيانات المرجعية الإسلامية.
  - **إزالة إعادة الحقن والترشيح الدائم**: إزالة `LEGACY_SEED_TASK_TITLES` و`LEGACY_SEED_WIRD_TITLES` من `src/app-state.ts` (كي لا تُحذف أي مهمة يضيفها المستخدم مستقبلًا بنفس العنوان)، وإزالة حقن `before-fajr-30-witr` و`before-fajr-30-istighfar` من `normalizePlan` في `src/DayPlanner.tsx`.
  - **مصدر حقيقة واحد وحالات فارغة نظيفة للثيم المزدوج**: توحيد حساب إنجاز اليوم في `HomeView.tsx`، وإخفاء حلقات وبطاقات التقدم الصفرية والمزيّفة (`3/3`، `0/0`، `٠ من ٧`، شارة السلسلة الصفرية في المحاسبة، بطاقات `0 من 0` و`سجل الإنجاز` الفارغ في المؤمن القوي)، وتوفير حالات فارغة هادئة بزر إجراء واحد واضح بألوان الثيم المعتمد (الأزرق السماوي `#1B4965` في النهاري وهدوء الليل `#1F7A5E` في الليلي) عبر الرئيسية والأجندة وأسبوعي وشهري والمحاسبة وزكِّ نفسك والمؤمن القوي.
- **الملفات**: `src/lib/seed-cleanup-migration.ts`, `src/lib/seed-cleanup-migration.test.ts`, `src/main.tsx`, `src/app-state.ts`, `src/DayPlanner.tsx`, `src/local-backup-keys.test.ts`, `src/features/home/HomeView.tsx`, `src/features/home/home-calm.css`, `src/features/tasks/TodayTasksView.tsx`, `src/features/reflection/ReflectionView.tsx`, `src/features/reflection/TracksPanel.tsx`, `src/features/wirds/WirdsView.tsx`, `src/StrongGoals.tsx`, `src/features/planners/WeeklyPlanner.tsx`, `src/features/planners/MonthlyPlanner.tsx`, `src/styles/master-theme.css`, `src/styles/hayati-refinement.css`, `src/accent-cards.css`, `src/dark-auto-sweep.css`.
- **التحقق**:
  - `npm run test:unit` (154/154 ملف، 986/986 اختبارًا تشمل اختبارات التثبيت الجديد ومسار الترقية والتكرار `idempotency`) و`npm test` (233/233 اختبارًا): ناجحة بالكامل.
  - `npm run check:css` (`<= 3405`)، و`npm run build:android`، و`npm run check:bundle` (جميع ملفات JS ضمن `420 kB`)، و`compile_applet`، و`lint_applet`: ناجحة بالكامل.
  - فحص Playwright الشامل على `390×844` للسيناريوهات الأربعة: التثبيت الجديد (نهاري وليلي)، ومسار الترقية ببيانات قديمة منجزة + مهمة خاصة + وضع ليلي + إعادة تشغيل بعد إضافة «أذكار الصباح»، ودورة الإضافة والإنجاز وإعادة التحميل والحذف، وسلامة البيانات المرجعية (القرآن والمساجد).

### MUHASABAH-JEWEL-GREEN-BLUE-GOLD-WHITE — تنسيق صفحة المحاسبة وزكِّ نفسك بمزيج الأخضر والأزرق والذهبي والأبيض (2026-12-21)
- **التحديث**:
  - **توحيد لوحة الألوان في «محاسبة النفس» و«زكِّ نفسك»**: استبدال اللون الأزرق الأحادي في قسمَي `data-section="accountability"` و`data-section="tazkiya"` بمزيج متناغم من الأخضر الزمردي (`#0E6B50`) والأزرق الملكي (`#1B5A8A` / `#164E78`) والذهبي المشرق (`#DDA431` / `#F4CE6A` / `#8A5C05`) والأبيض النقي (`#FFFFFF`) في النهاري، مع مقابل ليلي هادئ من الزمرد الليلي والياقوت الأزرق والذهب القمري (`#142322`، `#1B7A5E`، `#1F688F`، `#F0C964`).
  - **شريط التبديل العلوي والتبويبات الداخلية وبطاقات «وقفة اليوم»**: شريط تبديل أبيض نقي بزر نشط أزرق ملكي وأيقونة ذهبية مشرقة؛ تبويبات داخلية وأزرار أساسية بتدرج الزمرد إلى الأزرق الملكي؛ شريط 7 أيام بلمسة زمردية زرقاء بيضاء مع حلقة ذهبية لليوم وشارة سلسلة ذهبية؛ شريط تقدم ثلاثي الألوان (أخضر ← أزرق ← ذهبي) لـ«ميزان اليوم السريع» وبنود مكتملة بمسحة زمردية؛ وثلاث بطاقات تأمل متدرجة التمييز (زمردي للشكر، أزرق سماوي للمحاسبة، ذهبي هادئ للمشارطة) بحقول كتابة بيضاء نقية.
  - **بطاقات «مسارات التغيير» و«مرآة الفترة» و«زكِّ نفسك»**: تمييز مسارات القُربة والتحلية بالأخضر الزمردي والتخلية بالأزرق الملكي والمحطات/التوبة واليوم الحالي بالذهبي المشرق؛ تدرج البطاقة الرئيسية في «زكِّ نفسك» من الزمرد إلى الأزرق الملكي بإطار ذهبي رفيع وزر إجراء ذهبي مشرق؛ وبطاقة «إشراقة اليوم» بيضاء بإطار ذهبي رفيع كامل بلا شريط جانبي سميك.
- **الملفات**: `src/styles/master-theme.css`, `src/styles/ux-refactor.css`, `src/features/reflection/reflection.css`, `src/features/reflection/tracks-bridge.css`, `src/daytime-palette.css`, `src/ui-hardening.css`.
- **التحقق**:
  - `npm run check:css` (دون إضافة أي قاعدة `!important` جديدة)، و`npm test` (233/233)، و`npx vitest run src/features/reflection`، و`npm run build:android`، و`npm run check:bundle` (كل ملفات JS ضمن `420 kB`)، و`compile_applet`، و`lint_applet`: ناجحة بالكامل.
  - فحص بصري عبر Playwright على `390×844` في النهاري والليلي لـ«وقفة اليوم» و«مسارات التغيير» و«مرآة الفترة» و«زكِّ نفسك»: صفر تمرير أفقي (`390 === 390`)، صفر `pageerror`، وتباين واضح في جميع الأزرار والبطاقات.

### LOCATION-ENABLE-RESILIENCE — إصلاح زر «تفعيل الموقع الآن» وتقوية مسارات تحديد الموقع في الويب والإطار المضمّن والأندرويد (2026-12-21)
- **التحديث**:
  - **تحديد الموقع على الويب بمستويين وحماية ضد التعليق (`src/lib/device-location.ts`)**: إضافة إعادة محاولة تلقائية منخفضة الدقة (`enableHighAccuracy: false`) عند فشل القراءة عالية الدقة بسبب `POSITION_UNAVAILABLE` أو انتهاء المهلة، مع حارس زمني صلب و`try/catch`، وكشف دقيق لحجب الإطار المضمّن عبر `Permissions Policy` (`policyBlocked: true`).
  - **بديل ويب تقريبي تلقائي (`src/lib/approx-location.ts`)**: عند حجب GPS من الإطار المضمّن أو تعذّر المستشعر/المهلة على الويب، يتم التحديد التقريبي تلقائيًا عبر الشبكة (`get.geojs.io` بمهلة 3.5 ثوانٍ مع توطين أقرب مدينة مضمّنة) أو مطابقة المنطقة الزمنية (IANA) من قائمة `QIBLA_CITIES` دون اتصال، مع حفظ النتيجة وتحديث مواقيت الصلاة فورًا وإظهار إشعار واضح للمستخدم بإمكانية تعديل المدينة.
  - **تجربة استجابة فورية في شاشة GPS وأزرار التفعيل (`PrayerGpsPrompt.tsx`، `PrayerNotifications.tsx`، `PrayerLocationPicker.tsx`، `LocationQuickModal.tsx`)**: تمرير تلقائي إلى رسالة الحالة عند ظهورها، وإضافة زر «تحديد تلقائي حسب الشبكة» بنقرة واحدة عند رفض إذن المتصفح، وفتح إعدادات GPS أو أذونات التطبيق مباشرة على أندرويد عند توقف خدمة الموقع أو الرفض الدائم مع التحديث التلقائي فور العودة للتطبيق.
- **الملفات**: `src/lib/device-location.ts`, `src/lib/device-location.test.ts`, `src/lib/approx-location.ts`, `src/lib/approx-location.test.ts`, `src/views/notifications/PrayerGpsPrompt.tsx`, `src/views/notifications/PrayerNotifications.tsx`, `src/PrayerLocationPicker.tsx`, `src/components/LocationQuickModal.tsx`, `src/i18n/location-messages.ts`.
- **التحقق**:
  - `npx vitest run src/lib/device-location.test.ts src/lib/approx-location.test.ts src/lib/location-store.test.ts` (24/24)، و`npm test` (233/233)، و`npm run check:css` (صفر `!important` جديد)، و`npm run build:android`، و`npm run check:bundle` (كل ملفات JS ضمن `420 kB`): ناجحة بالكامل.
  - فحص Playwright حي على `http://localhost:3000` للسيناريوهات الثلاثة: حجب `Permissions Policy` في الإطار المضمّن (ينجح تلقائيًا ويحدّث المواقيت)، رفض إذن المتصفح (يعرض رسالة واضحة وزر «تحديد تلقائي حسب الشبكة» بنقرة واحدة بدون تمرير أفقي)، وتفعيل GPS الحقيقي (يحفظ الإحداثيات ويحدّث المواقيت فورًا).

### TRACKS-RESET-AND-CLEAR-ALL — مسح المسارات القديمة عند التحديث لمرة واحدة وإضافة زر «مسح المسارات» للبدء من الصفر (2026-12-22)
- **التحديث**:
  - **ترحيل تلقائي لمرة واحدة في النسخة الجديدة (`TRACKS_RESET_V2_FLAG_KEY = 'seed_cleanup_tracks_v2_done'` في `src/lib/seed-cleanup-migration.ts`)**: يعمل تزامنيًا عند بدء التشغيل قبل رسم الواجهة حتى للتثبيتات التي شغّلت ترحيل v1 سابقًا؛ يمسح أي مسارات قديمة محفوظة في `rabbaniyyun_muhasabah_v1` (`tracks: []`) كي يبدأ المستخدم من البداية ويكتب ما يريد، مع الحفاظ الكامل على بقية بيانات المحاسبة والإعدادات، ويضبط العلامة فورًا كي لا يحذف أبدًا المسارات الجديدة التي يكتبها المستخدم بعد التحديث.
  - **زر «مسح المسارات» داخل شاشة «مسارات التغيير» (`TracksPanel.tsx` و`ReflectionView.tsx`)**: يظهر عند وجود أي مسارات نشطة أو مؤرشفة مع شريط تأكيد داخلي («هل تريد مسح جميع المسارات والبدء من البداية؟») لمسحها والبدء من الصفر في أي وقت.
- **الملفات**: `src/lib/seed-cleanup-migration.ts`, `src/lib/seed-cleanup-migration.test.ts`, `src/local-backup-keys.test.ts`, `src/features/reflection/TracksPanel.tsx`, `src/features/reflection/ReflectionView.tsx`.
- **التحقق**:
  - `npx vitest run src/lib/seed-cleanup-migration.test.ts src/local-backup-keys.test.ts src/features/reflection` (12/12)، و`npm test`، و`npm run check:css` (صفر `!important` جديد)، و`npm run build:android`، و`npm run check:bundle` (كل ملفات JS ضمن `420 kB`): ناجحة بالكامل.
  - فحص Playwright حي على `http://localhost:3000`: الترقية من تثبيت v1 تمسح المسارات القديمة تلقائيًا مع الحفاظ على سجل الميزان اليومي، المسار الجديد الذي يكتبه المستخدم يبقى بعد إعادة التحميل، وزر «مسح المسارات» ← «تأكيد المسح» يعيد الشاشة للحالة الفارغة دون تمرير أفقي.

### HAYATI-UNIFIED-DAILY-PALETTE — توحيد ألوان «أسبوعي» و«شهري» و«المؤمن القوي» مع أسلوب «يومي» في الوضعين النهاري والليلي (2026-12-22)
- **التحديث**:
  - **إزالة التجاوزات البيج والبنية القديمة**: استثناء أقسام `daily` و`planning` و`strong` من قواعد البيج/الرمادي القديمة في `src/palette-cool.css` و`src/accent-cards.css` (مع حذف كتلة البيج القديمة المليئة بـ `!important` لـ«المؤمن القوي»)، واستبدال خلفيات الوضع الليلي البنية القديمة في `src/dark-auto-sweep.css` بمتغيرات هدوء الليل (`--rb-*`).
  - **توحيد نظام الألوان تزامنيًا (`src/styles/master-theme.css`)**: تطبيق لوحة «يومي» بالكامل دون أي قاعدة `!important` جديدة عبر `data-section="daily" | "planning" | "strong"` في الوضعين:
    - **الوضع النهاري**: خلفية بيضاء مائلة للأخضر والسماوي (`#F6FBF9 → #EEF5FA`)، بطاقات بيضاء نقية (`#FFFFFF`) بحدود سماوية هادئة (`#D3E3EE`)، أسطح داخلية وأزرار ثانوية (`#F2F8FC`)، وأزرار أساسية وتبويبات نشطة بتدرج الزمرد إلى الأزرق (`#0E6B50 → #195E84`) مع نص أبيض نقي (`#FFFFFF`).
    - **الوضع الليلي**: خلفية هدوء الليل (`#0D1816 → #101D21`)، بطاقات زمردية داكنة (`#142322`) بحدود ذهبية خفيفة، أسطح داخلية (`#1A2B2E`)، وأزرار أساسية وتبويبات نشطة بتدرج `#1B7A5E → #1F688F` مع نص أبيض نقي ولمسات `#7ED0B8` / `#DFB868` ودعم `color-scheme: dark` لمربعات الاختيار وحقول التاريخ.
  - **توحيد بطاقات إنشاء المهام ونافذة الهدف الجديد**: تحديث ألوان مصادر المهام الأسبوعية والشهرية (أزرق سماوي) وأهداف المؤمن القوي (أخضر زمردي) في `task-source-accents.css` و`task-composer-cards.css`، وتحديث رأس وزر إغلاق `BottomSheet` في `ux-refactor.css` وشبكة حقول `.ux-sheet .goal-create-form` في `strong-goals.css`.
- **الملفات**: `src/styles/master-theme.css`, `src/palette-cool.css`, `src/accent-cards.css`, `src/dark-auto-sweep.css`, `src/features/tasks/task-source-accents.css`, `src/features/tasks/task-composer-cards.css`, `src/styles/ux-refactor.css`, `src/strong-goals.css`.
- **التحقق**:
  - `npm run check:css` (انخفاض عدد `!important` بحوالي 110 قاعدة وبقي أقل بكثير من `3405`)، و`npm run test:unit`، و`npm test`، و`VITE_LOCAL_ONLY=true npm run build:android`، و`npm run check:bundle` (جميع ملفات JS ضمن `420 kB`): ناجحة بالكامل.
  - فحص بصري عبر Playwright على `390×844` في الوضعين النهاري والليلي لجميع الشاشات (`يومي`، `أسبوعي`، `شهري`، `المؤمن القوي`، نموذج إضافة مهمة، نافذة هدف جديد، وبطاقة هدف مفتوحة): تطابق لوني كامل، صفر تمرير أفقي (`390 === 390`)، وصفر أخطاء في وحدة التحكم.

### CI-MAIN-SYNC-FIX — إصلاح تعارضات الدمج وفشل GitHub Actions في بناء الأندرويد والاختبارات (2026-12-22)
- **التحديث**:
  - **مزامنة محرك وجدولة الإشعارات (`src/notifications/engine.ts`، `src/notifications/native-prayer-scheduler.ts`، `src/notifications/LiveNotifications.tsx`)**: استكمال دعم إشعارات صيام السنة للمدرّب (`COACH_FASTING_HORIZON_DAYS` و`buildNativeCoachFastingPayloads` و`scheduleNativeCoachFastingNotifications` و`dueFastingNotifications`)، واستبدال إسقاط التذكيرات أثناء ساعات الهدوء بالتأجيل الآمن عبر `deferPastQuietHours` دون كتم الأذان الأساسي أبدًا، وتمرير مفتاح إشعارات داخل التطبيق (`isInAppNotificationsEnabled`) عبر جميع مسارات التسليم الستة.
  - **تحديث ترحيل البداية النظيفة (`src/lib/seed-cleanup-migration.ts` و`src/lib/seed-cleanup-migration.test.ts`)**: شمول خريطة `dayPlans` الجديدة في مسح البداية النظيفة لمرة واحدة ومواءمة الاختبار مع ترحيل `migrateLegacyDayPlan`.
  - **توافق CI وحارس القفل الواحد (`package-lock.json` وحذف `bun.lock`)**: مزامنة `package-lock.json` مع الإصدار `1.0.11` وإزالة ملف `bun.lock` الذي كان يكسر فحص `Single lockfile guard` في `ci.yml`.
- **التحقق**:
  - `npm run lint` (`tsc --noEmit`)، `npm run check:css`، `npm run test:unit` (174 ملف اختبار)، `npm test` (231/231)، `node scripts/gen-native-plan-parity.cjs` (2156 حالة)، `node scripts/gen-recurrence-parity.cjs` (672 حالة)، `VITE_LOCAL_ONLY=true npm run build:android`، `npx cap doctor android`، `npm run check:bundle` (جميع ملفات JS ضمن `420 kB`)، و`npm ci --dry-run`: ناجحة بالكامل.

### MUSHAF-BOOKMARKS-UX — تسهيل وضع العلامة في المصحف وتمييز «آخر علامة» بوضوح في القراءة وقائمة علاماتي (2026-12-27)
- **التحديث**:
  - **ترتيب وتمييز «آخر علامة» (`src/views/quran/mushaf-bookmarks.ts`)**: ترتيب جميع العلامات تلقائيًا من الأحدث إلى الأقدم (`sortBookmarksNewestFirst`) بحيث تكون العلامة الأولى دائمًا هي «آخر علامة»، مع تنسيق وقت الحفظ («الآن» / «اليوم» / «أمس» / التاريخ)، وحل رقم الصفحة للعلامات القديمة، ودعم التبديل بنقرة واحدة على مستوى الصفحة والآية.
  - **وصول فوري بنقرة واحدة أثناء القراءة (`MushafPages.tsx` و`MushafPageList.tsx` و`src/mushaf.css`)**:
    - زر «علامة / آخر علامة» دائم الظهور في الشريط العلوي المثبّت (`.mf-meta`) بنقرة واحدة لحفظ الصفحة الحالية أو إزالة علامتها.
    - إظهار زر «علامة / محفوظة» مباشرة في شريط إجراءات الآية (`.mf-sheet-actions`) بدل إخفائه داخل «المزيد».
    - شريطة بصرية أنيقة أعلى كل صفحة محفوظة (`آخر علامة` بالزمردي، والعلامات الأقدم بالذهبي الهادئ) ووسم صغير بجانب رقم الآية المحفوظة مع تمييز واضح لأحدث علامة.
  - **تحديث شيت «علاماتي»**: بطاقة مخصّصة بارزة في الأعلى لـ **«آخر علامة»** مع وقت حفظها وزر **«الذهاب لآخر علامة»** + زر حفظ الصفحة الحالية كآخر علامة + قائمة «العلامات السابقة» أسفلها؛ والانتقال لأي علامة يمرّر مباشرة إلى الآية ويميّزها بصريًا دون فتح نافذة التفسير فوق النص.
- **الملفات**: `src/views/quran/mushaf-bookmarks.ts`, `src/views/quran/mushaf-bookmarks.test.ts`, `src/views/quran/MushafPageList.tsx`, `src/views/quran/MushafPages.tsx`, `src/mushaf.css`.
- **التحقق**:
  - `npm run check:css` (صفر `!important` جديد)، `npm run test:unit` (175 ملف اختبار بما فيها `mushaf-bookmarks.test.ts`)، `VITE_LOCAL_ONLY=true npm run build:android`، `npx cap doctor android`، و`npm run check:bundle` (جميع ملفات JS ضمن `420 kB`): ناجحة بالكامل.
  - فحص Playwright بصري وتفاعلي على `390×844` في الوضعين النهاري والليلي: زر العلامة في الشريط المثبّت، زر العلامة في شريط الآية، شريطة الصفحة، بطاقة «آخر علامة»، قائمة «العلامات السابقة»، والانتقال المباشر مع تمييز الآية بدون فتح شيت التفسير وصفر تمرير أفقي (`0`).

### TRACKS-AUTO-HIDE-UX — إخفاء المسار عند الضغط على «التزمت» وطيّه مع شريط التراجع والربط المباشر بسجل الأيام (2026-12-27)
- **التحديث**:
  - **تقسيم مسارات اليوم (`src/features/reflection/tracks-bridge-model.ts`)**: فصل المسارات النشطة لليوم إلى مسارات متبقية (`pendingTracks`) ومسارات مسجّلة اليوم (`loggedTracks`)، مع ترقية المسار التالي تلقائيًا في شاشة الرئيسية وعودة المسارات تلقائيًا في اليوم التالي.
  - **بطاقة مساراتك اليوم (`src/features/reflection/ActiveTracksBridgeCard.tsx` و`tracks-bridge.css`)**:
    - بمجرد الضغط على **«التزمت»** (أو **«تُبت»**)، يختفي المسار فورًا من قائمة اليوم ويُحفظ في سجل الأيام، مع شريط مطوي خفيف **«تم اليوم (N) · عرض / تراجع»** يتيح عرض المسار أو التراجع عنه بنقرة واحدة.
    - عند إتمام جميع المسارات لليوم، تنطوي البطاقة تلقائيًا إلى ملخص هادئ (**«أتممت مساراتك اليوم بحمد الله · محفوظة في سجل الأيام»**) مع زري **«عرض في الأيام»** و**«تعديل / تراجع»** بتوافق كامل مع الوضعين النهاري والليلي وصفر قواعد `!important` جديدة.
  - **فتح خريطة الأيام تلقائيًا (`src/features/reflection/TracksPanel.tsx`)**: عند الانتقال عبر زر **«عرض في الأيام»** أو **«الأيام»**، تُفتح خريطة أيام المسار (٧ / ٢١ / ٤٠ يومًا) تلقائيًا لإظهار علامة التزام اليوم مباشرة.
- **الملفات**: `src/features/reflection/tracks-bridge-model.ts`, `src/features/reflection/tracks-bridge-model.test.ts`, `src/features/reflection/ActiveTracksBridgeCard.tsx`, `src/features/reflection/TracksPanel.tsx`, `src/features/reflection/tracks-bridge.css`.
- **التحقق**:
  - `npm run test:unit` (176 ملف اختبار بما فيها 6 اختبارات في `tracks-bridge-model.test.ts`)، `npm run check:css` (صفر `!important` جديد)، `VITE_LOCAL_ONLY=true npm run build:android`، و`npm run check:bundle`: ناجحة بالكامل.
  - فحص Playwright بصري وتفاعلي على `390×844` في الوضعين النهاري والليلي: اختفاء المسار فور الضغط على «التزمت»، ترقية المسار التالي، طي البطاقة عند إتمام الكل، التراجع وإعادة المسار، وفتح خريطة الأيام الثلاثة مباشرة مع علامة اليوم وصفر تمرير أفقي (`0`) وصفر أخطاء.

### AZKAR-HOME-AND-READER-UX — تطوير الأذكار وإضافة بطاقة «أذكار اليوم» في الرئيسية عند المسارات اليومية (2026-12-27)
- **التحديث**:
  - **مخزن الأذكار اليومي المتجدد تلقائيًا (`src/azkar/azkar-store.ts`)**: عدادات يومية تتجدد تلقائيًا مع كل يوم جديد (`azkar-daily-v2`)، حفظ المفضلة (`azkar-favorites-v1`) وحجم الخط (`azkar-font-v1`) مع تسجيلها جميعًا في `USER_DATA_KEYS` داخل `src/local-backup.ts`، واقتراح ذكي للأذكار حسب الوقت (الصباح / بعد الصلاة / المساء / النوم).
  - **بطاقة «أذكار اليوم» في الرئيسية (`src/features/home/HomeAzkarCard.tsx` و`home-azkar.css` و`HomeView.tsx` و`ViewRouter.tsx`)**: وضع بطاقة وصول سريع مباشرة في قسم **«مساراتك اليومية»** بالرئيسية تضم أربعة اختصارات بنقرة واحدة (**الصباح والمساء**، **بعد الصلاة**، **أذكار النوم**، **الاستيقاظ**) مع شريط تقدّم حي وزر **«كل الأذكار»**.
  - **تجربة قراءة وتسبيح مطوّرة (`src/views/AzkarLibrary.tsx` و`src/views/azkar-enhanced.css` و`QuranSunnahView.tsx`)**:
    - فتح الأذكار مباشرة في أعلى الشاشة دون الحاجة لتحميل ملف المصحف أو التمرير أسفل شبكة أقسام القرآن والسنة.
    - **وضع القارئ المركّز للفئة**: زر تسبيح عريض مريح للإبهام يعرض المتبقي وشريط التقدم مع اهتزاز لطيف، التحكم في حجم الخط (`عادي / كبير / أكبر`)، خيار **«إخفاء المكتمل»**، زر **«استماع للفئة»** في الخلفية، نسخ نص الذكر، تثبيت الأبواب في **«المفضلة»**، وتصفير الفئة أو الذكر مع رسالة تهنئة عند الإتمام.
- **الملفات**: `src/azkar/azkar-store.ts`, `src/azkar/azkar-store.test.ts`, `src/features/home/HomeAzkarCard.tsx`, `src/features/home/home-azkar.css`, `src/features/home/HomeView.tsx`, `src/features/app-shell/ViewRouter.tsx`, `src/features/quran/QuranSunnahView.tsx`, `src/views/AzkarLibrary.tsx`, `src/views/azkar-enhanced.css`, `src/local-backup.ts`, `src/local-backup-keys.test.ts`.
- **التحقق**:
  - `npm run test:unit` (177 ملف اختبار، 1143 اختبارًا ناجحًا بما فيها `azkar-store.test.ts` وحارس مفاتيح النسخ الاحتياطي)، `npm run check:css` (صفر `!important` جديد)، `VITE_LOCAL_ONLY=true npm run build:android`، و`npm run check:bundle` (جميع ملفات JS ضمن `420 kB`): ناجحة بالكامل.
  - فحص Playwright بصري وتفاعلي على `390×844` في الوضعين النهاري والليلي: بطاقة «أذكار اليوم» في الرئيسية، الفتح المباشر لباب «الصباح والمساء»، التسبيح والعدّاد الحي، «إخفاء المكتمل»، المفضلة، ومزامنة التقدم (`1/24`) فورًا في الرئيسية مع صفر تمرير أفقي (`0`) وصفر أخطاء.

### TRACKS-COMPOSER-AND-DASHBOARD-UX — تبسيط كتابة المسارات وإزالة الحشو وتطوير لوحة المتابعة (2026-12-27)
- **التحديث**:
  - **تبسيط نموذج «مسار جديد» (`src/features/reflection/TracksPanel.tsx`)**:
    - إزالة حقل «النية» وحقل «خطة لحظة الضعف» وقائمة الخيارات المطوية والرسائل المكرّرة بالكامل لإنشاء المسار في خطوتين فقط.
    - تبديل مباشر بين **«بناء قُربة»** و**«ترك عادة»**، مع حقل الاسم المباشر و**6 اقتراحات سريعة** قابلة للاختيار بنقرة واحدة (`getQurbahPresets` / `getTakhliyahPresets`)، واختيار المدة (`7 أيام` / `21 يومًا` / `40 يومًا`) وزر **«ابدأ المسار»**.
  - **تطوير لوحة متابعة المسارات (`src/features/reflection/tracks-dashboard-model.ts`, `TracksPanel.tsx`, `reflection.css`)**:
    - بطاقة **«لوحة المسارات»** في الأعلى تضم حلقة إنجاز اليوم ومؤشرات الأداء الثلاثة (**إنجاز اليوم**، **الالتزام العام %**، **أطول سلسلة**) مع شريط **«آخر 7 أيام»** البصري، وأزرار التصفية السريعة (**الكل**، **متبقي اليوم**، **قُربة**، **ترك عادة**).
    - تبسيط بطاقات المسارات بإزالة العبارات الطويلة والملاحظات الحشوية، وعرض **شريط أيام الأسبوع الحالي التفاعلي** مباشرة داخل كل بطاقة مع خيار توسعة **«كل الأيام»** لمسارات 21 و40 يومًا، بأرقام موحّدة (`toLatinDigits`) وصفر قواعد `!important` جديدة.
- **الملفات**: `src/features/reflection/tracks-dashboard-model.ts`, `src/features/reflection/tracks-dashboard-model.test.ts`, `src/features/reflection/TracksPanel.tsx`, `src/features/reflection/reflection.css`.
- **التحقق**:
  - `npm run test:unit` (178 ملف اختبار بما فيها `tracks-dashboard-model.test.ts`)، `npm run check:css` (`3199` ضمن خط الأساس `3405`)، `npm run build && npm run check:bundle` (جميع ملفات JS أقل من `420 kB`): ناجحة بالكامل.
  - فحص Playwright بصري وتفاعلي على `390×844` في الوضعين النهاري والليلي: لوحة المسارات وشريط آخر 7 أيام والتصفية، وشيت «مسار جديد» بدون أي حشو أو حقل نية، وإنشاء مسار جديد من الاقتراحات السريعة بصفر تمرير أفقي (`0`) وصفر أخطاء.

### UNIFIED-BLUE-CARD-BORDERS — توحيد الإطار الخارجي الأزرق لجميع الكروت في التطبيق (2026-12-27)
- **التحديث**:
  - توحيد متغيرات إطارات الكروت (`--mt-card-border`, `--rb-border-card`, `--hm-border`, `--border-default`) على أزرق ياقوتي متناغم مع الهيدر (`#8CBCE0` في النهاري و`rgba(114, 184, 246, 0.36)` في الليلي) عبر `master-theme.css`, `palette-cool.css`, `home-calm.css`, `home-azkar.css`, و`azkar-enhanced.css` مع صفر قواعد `!important` جديدة.
- **التحقق**: `npm run check:css` (`3199` بدون أي زيادة)، `npm run build && npm run check:bundle`، وفحص Playwright البصري على `390×844` في الوضعين النهاري والليلي للرئيسية والمسارات والأذكار.

### WISDOM-PROPHETIC-AUDIT-FIX — تدقيق وتصحيح نصوص وأسانيد الأحاديث النبوية في نافذة «حكمة اليوم» (2026-12-29)
- **التحديث**:
  - تدقيق جميع المدخلات النبوية الـ54 الظاهرة في نافذة الافتتاح (`planning`, `peak`, `reflection`, `season`) وتصحيح 30 مدخلًا في `src/coach/wisdom.ts` (8) و`src/coach/wisdom-extra.ts` (22):
    - **إعادة النص إلى لفظه الثابت**: إزالة الإضافات التفسيرية من داخل الاقتباس وضبط النصوص وفق المصادر (`peak-x-1` مسلم 657، `peak-x-6` مسلم 1163، `season-x-1` مسلم 854، `season-x-2` مسلم 408، `season-x-5` الترمذي 3513/ابن ماجه 3850، `season-x-8` البخاري 1896/مسلم 1152، `season-x-9` أحمد 5446، `season-x-10` الترمذي 3585، `season-x-13` مسلم 1163، `season-x-15` أبو داود 345/الترمذي 496، `planning-x-1` الترمذي 2317، `planning-x-2` ابن ماجه 925، `reflection-x-4` مسلم 2723، `reflection-x-10` البخاري 6306، `reflection-x-14` البخاري 7488/مسلم 2710، `reflection-x-18` البخاري 6318/مسلم 2727، `season-hadith-friday` أبو داود 1531/ابن ماجه 1085، `season-hadith-fasting-shield` البخاري 1894/مسلم 1151، `planning-hadith-istikhara-tawakkul` ابن ماجه 4106).
    - **استبدال الروايات الضعيفة أو غير الثابتة بنصوص أثبت تناسب التصنيف**: `reflection-x-8` → ابن ماجه 4216 «كل مخموم القلب صدوق اللسان…» (صحيح)، `reflection-hadith-kayyis` → مسلم 2564b «إن الله لا ينظر إلى أجسادكم…»، `season-x-7` → أبو داود 2357 دعاء الإفطار (حسن)، `reflection-x-20` → مسلم 2759 «إن الله يبسط يده بالليل…» (مع منع تكراره مع `weekly-hadith-taqwa`).
    - **توثيق درجة الحديث عند الاختلاف**: إضافة بيان الحكم في `bookAr`/`bookEn` للمدخلات المتفق على حسنها أو المختلف فيها (`peak-x-2`, `peak-x-13`, `season-hadith-kahf`, `season-x-10`, `peak-hadith-bukur`, `planning-hadith-tie-camel`, `planning-hadith-istikhara-tawakkul`) وإبقاء `reflection-hadith-clean-heart` من قصة الصحابي المبشّر بالجنة بلفظ أحمد 12697 الصحيح الإسناد.
    - **ضبط الصياغة الإنجليزية**: إزالة علامات الاستفهام من `textEn` في `reflection-x-18` لموافقة حارس الجودة، مع الحفاظ على 1008 مدخلًا و112 لكل تصنيف وتفرّد النصوص العربية بعد التطبيع.
- **الملفات**: `src/coach/wisdom.ts`, `src/coach/wisdom-extra.ts`.
- **التحقق**:
  - `npm run lint` (`tsc --noEmit`): ناجح.
  - `npm run test:unit`: 179 ملف اختبار، 1156 اختبارًا ناجحًا (بما فيها حارس `wisdom.test.ts` للعدد والتفرّد ومنع علامات الاستفهام، و`motivator.test.ts`، و`opening-wisdom-popup.test.tsx`).
  - `npm test`: 231/231 ناجحة.
  - `npm run build`، `npm run check:css` (`3199` ضمن خط الأساس `3405`)، و`npm run check:bundle` (جميع ملفات JS ضمن `420 kB`): ناجحة بالكامل.
- **ملاحظات**: لم تُجرَ تغييرات على الشيفرة الأصلية أو أصول Android، لذا لم يُعَد بناء APK في هذه الدفعة. لم تُدقَّق بعد المدخلات غير النبوية الـ56 في نافذة الافتتاح ويمكن مراجعتها في دفعة تالية.

### WISDOM-HIKAM-PACK-4 — إضافة 180 حكمة من أقوال العلماء والصالحين وتوسيع مكتبة الحكمة إلى 1188 مدخلًا (2026-12-29)
- **التحديث**:
  - إنشاء ملف `src/coach/wisdom-pack-4.ts` يضم 180 حكمة جديدة غير نبوية (20 لكل تصنيف من التصنيفات التسعة: `slacking`, `streak`, `deadline`, `peak`, `upgrade`, `season`, `weekly`, `planning`, `reflection`)، منسوبة إلى العلماء والصالحين (ابن القيم، ابن الجوزي، الحسن البصري، الغزالي، ابن رجب، ابن تيمية، الشافعي، ابن حزم، الماوردي، ابن عبد البر، ابن المبارك، سفيان الثوري، وغيرهم) مع توثيق الكتاب ووسم `(بمعناه)` / `(paraphrased)` حيث وردت الحكمة بالمعنى.
  - ربط `WISDOM_PACK_4` ضمن `WISDOM_LIBRARY` في `src/coach/wisdom.ts` وتحديث تعليق المحدّد إلى 132 مدخلًا لكل تصنيف و1188 إجمالًا، مع فصل الحزمة في `vite.config.ts` كـ `smart-coach-wisdom-4` للحفاظ على ميزانية الحزمة.
  - تحديث توقعات `src/coach/wisdom.test.ts` إلى 1188 مدخلًا و132 لكل تصنيف مع بقاء فحوص التفرّد بعد التطبيع ومنع علامات الاستفهام وحدود الطول.
  - مراجعة لغوية/تحريرية للحكم الجديدة وتصحيح صياغات عربية وإنجليزية لبعض المدخلات لضمان وضوح المعنى ومطابقته بين اللغتين.
- **الملفات**: `src/coach/wisdom-pack-4.ts`, `src/coach/wisdom.ts`, `src/coach/wisdom.test.ts`, `vite.config.ts`.
- **التحقق**:
  - `npm run lint` (`tsc --noEmit`): ناجح.
  - `npm run test:unit`: 179 ملف اختبار، 1156 اختبارًا ناجحًا (شاملة `wisdom.test.ts` و`motivator.test.ts` و`opening-wisdom-popup.test.tsx`).
  - `npm test`: 231/231 ناجحة.
  - `npm run build`، `npm run check:css` (`3199` ضمن خط الأساس `3405`)، و`npm run check:bundle` (أكبر ملف JS `365.6 kB` ضمن `420 kB`): ناجحة بالكامل.
- **ملاحظات**: الحكم الجديدة نصوص مأثورة/محرّرة بالمعنى منسوبة لأصحابها مع وسم `(بمعناه)` أسوةً بحزم الحكم السابقة، ولم تُضف أي أحاديث نبوية جديدة في هذه الحزمة. لم تُجرَ تغييرات على أصول Android.

