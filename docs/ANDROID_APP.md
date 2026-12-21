# تطبيق الأندرويد (Capacitor) — دليل البناء والنشر

> آخر تحقق مقابل الكود: 2026-12-04 — مراجعة محلية؛ لا تشمل جهاز Android فعليًا.

**نطاق المنصة:** هذا المستودع يحتوي تطبيق Android أصليًا عبر Capacitor، ولا يحتوي هدف iOS أو مجلد `ios/`. تجربة iOS غير مدعومة وغير متحققة حاليًا.

**الشبكة:** `android:usesCleartextTraffic` أُزيل، والسياسة في
`android/app/src/main/res/xml/network_security_config.xml` ترفض النص الصريح بلا استثناء نطاق في الإصدار
(نسخة debug وحدها تستثني localhost/10.0.2.2 للتطوير). أي رابط `http://` خارجي يُرفع إلى `https://` في
`src/audio/url-resolver.ts` و`BackgroundAudioService`/`BackgroundAudioPlugin`.

المشروع مُغَلِّف Capacitor حول نفس بناء Vite؛ كل الكود كما هو، والأيقونات وشاشة الإقلاع مولَّدة من `assets/logo.png` و `assets/splash.png`.

## البنية

| عنصر | المسار |
|---|---|
| إعداد Capacitor | `capacitor.config.ts` (appId: `com.alrabbaniyoon.app`) |
| مشروع الأندرويد | `android/` (تُدار عبر `npx cap sync`) |
| مصادر الأيقونة/الشاشة | `assets/logo.png`، `assets/splash.png` ← `scripts/generate-capacitor-assets.mjs` |
| بناء حزمة الويب | `npm run build:android` (يولّد الأصول، ويبني نسخة محلية، ثم يزامن Capacitor مع Android) |
| توليد أيقونات النظام | `npm run cap:assets` (بعد تعديل الشعار) |
| CI: بناء APK/AAB | `.github/workflows/android-build.yml` |

`npm run build:android` لا يضم كتب PDF ولا يعتمد على تخزين كتب في Supabase؛ مشروع قارئ الكتب وملفاته أزيلا من التطبيق.

## مسار GitHub Actions (الموصى به — بلا تثبيت محلي)

1. ارفع التغييرات إلى `main`.
2. من تبويب **Actions** شغّل «Android Build» يدويًا → حمّل `app-debug-apk` وجرّبه فورًا على هاتفك.
3. للنشر على متجر Play تحتاج ملف توقيع:
   - أنشئ مفتاحًا: `keytool -genkey -v -keystore release.keystore -alias alrabbaniyoon -keyalg RSA -keysize 2048 -validity 10000`
   - أضف أسرار المستودع: `KEYSTORE_BASE64` (ناتج `base64 -w0 release.keystore`) و`KEYSTORE_PASSWORD` و`KEY_ALIAS` و`KEY_PASSWORD`.
   - أعد تشغيل الـ workflow → سيُنتج `app-release.aab` موقَّعًا للرفع في Play Console.

## مسار Android Studio (محليًا)

1. ثبّت [Android Studio](https://developer.android.com/studio) (يشمل JDK وSDK).
2. `npm run build:android` ثم افتح مجلد `android/` في Android Studio.
3. Build → Generate Signed Bundle → اختر AAB واتبع معالج التوقيع.
4. للتجربة السريعة: شغّل على جهاز موصول بـ USB أو emulator.

## إصدار جديد (تحديث التطبيق)

1. عدّل `versionCode` و`versionName` في `android/app/build.gradle`.
2. `npm run build:android` ثم اتبع مسار CI أو Studio.
3. ارفع الـ AAB في Play Console → الإنتاج → إصدار جديد.
   (تحديث الويب يعمل تلقائيًا لأن الحزمة تُ rebuilt مع كل إصدار؛ لا حاجة لتحديث جانبي.)

## قائمة متجر Play (Play Console)

- اسم التطبيق + وصف قصير/كامل بالعربية.
- الأيقونة 512×512: `public/icons/icon-512.png`.
- لقحات شاشة (هاتف + 7 بوصة اختياري): صوّر الرئيسية والمصحف.
- سياسة الخصوصية: رابط صفحة موجودة على الموقع.
- تصنيف المحتوى (تعليمي، الجمهور العام).
- حساب Play Console (رسم لمرة واحدة 25$).

## ملاحظات معروفة

- روابط `/admin` و`/reset-password` تعمل داخل الويب فيو (SPA fallback).
- تشغيل الصوت بالخلفية له إضافة Android أصلية (`BackgroundAudioPlugin`)؛ يلزم التحقق من التشغيل الفعلي مع قفل الشاشة وتبديل الصوت والمكالمات على أجهزة مستهدفة.
- يستخدم Android الإشعارات المحلية وجدولة الأذان/التذكيرات؛ لا يوجد إعداد Firebase/Push مكتمل. وصول التنبيهات يتطلب اختبار صلاحيات النظام والقيود على البطارية على أجهزة فعلية.

## الخصوصية وجاهزية Google Play (2026-11-21)

- نسخة Android محلية بالكامل: لا حساب، ولا Supabase، ولا تحليلات. LOCAL_ONLY مفروض عند التشغيل الأصلي.
- المواقيت تُحسب على الجهاز عبر مكتبة `adhan`؛ لا تُرسل إحداثيات الموقع إلى أي خادم.
- صلاحية الموقع تقريبية فقط (ACCESS_COARSE_LOCATION) وتُستخدم لأوقات الصلاة والقبلة والمساجد القريبة.
- يطلب التطبيق دقة موقع غير عالية (`enableHighAccuracy: false`) حتى لا يطلب صلاحية الموقع الدقيقة. قد تكون المسافات واتجاه القبلة أقل دقة؛ يمكن استخدام المدينة أو الإحداثيات اليدوية.
- سياسة الخصوصية: `public/privacy.html` وتُربط داخل «الإعدادات ← الخصوصية» وفي Play Console. صفحة حذف حساب الويب: `public/delete-account.html`.
- لا تدخل ملفات كتب PDF ضمن حزمة Android؛ قارئ الكتب وملفاته أزيلا من التطبيق.
- التوقيع: لا يوجد fallback لمفتاح debug. يلزم ضبط `KEYSTORE_BASE64` و`KEYSTORE_PASSWORD` و`KEY_ALIAS` و`KEY_PASSWORD` في GitHub Actions قبل بناء AAB قابل للنشر.
- `versionCode` الحالي = 3 و`versionName` = 1.0.2. يجب زيادة `versionCode` وتحديث تسمية الإصدار الظاهرة داخل التطبيق قبل كل رفع إلى Play.
- قبل النشر: نشر صفحتي الخصوصية/الحذف، تعبئة Data safety (لا جمع بيانات)، إعلان الخدمة الأمامية والمنبّهات الدقيقة، تقييم المحتوى، ثم الاختبار المغلق (12 مختبرًا × 14 يومًا) وتقرير ما قبل الإطلاق.
## أقل إصدار أندرويد مدعوم

**الحد الأدنى المدعوم: أندرويد 9 (API 28).** هذا أقل مستوى يُختبر في CI على المحاكيات (28 و30 و34 و35 و36).

أندرويد 7 (API 24) **غير مدعوم**: الـWebView القديم فيه لا يقرأ كود حزمة الويب (SyntaxError) فلا يبدأ التطبيق. أُزيل من مصفوفة اختبار المحاكي في `android-emulator-smoke.yml`.

`minSdkVersion` في `android/variables.gradle` أصبح `26` (أندرويد 8.0)، فلا يظهر التطبيق ولا يُثبَّت على أندرويد 7. أندرويد 8.0 و8.1 (API 26 و27) داخل النطاق لكنهما غير مختبرين: أقل مستوى يُختبر في CI هو 28.

الاختبارات على محاكيات وليست أجهزة حقيقية.
