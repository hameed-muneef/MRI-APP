# تصليب الاستحقاق محليًا (PR-01)

> آخر تحقق مقابل الكود: 853cdac — 2026-12-02.

القرار: لا خادم. الصلاحية المدفوعة تُقرأ من Play وتُخزَّن مشفّرة على الجهاز، والقرار يُتخذ في الطبقة
الأصلية لا في JavaScript. هذا الملف يوضّح ما تغيّر، وما يوقفه فعلًا، وما لا يوقفه.

## ما تغيّر

| قبل | بعد |
| --- | --- |
| الصلاحية في `localStorage` تحت `rb.entitlement.v1` | سجل مشفّر في `SharedPreferences` بمفتاح AES-GCM داخل Android Keystore + HMAC لكشف التعديل |
| الواجهة تكتب الصلاحية (`writeEntitlement`) | الواجهة تقرأ فقط؛ الطبقة الأصلية وحدها تكتب بعد تحقق Play |
| `queryPurchases` يعيد الحالة بلا تحقق | تحقق توقيع الشراء محليًا بمفتاح Play العام، ويُرفض الشراء غير الموقّع |
| لا ربط بجهاز | الاستحقاق مربوط بمعرّف تثبيت؛ نسخ الملف إلى جهاز آخر لا يفتح الوصول |
| لا فحص للحزمة | مقارنة توقيع APK ببصمة متوقعة (عند تهيئتها)، وكشف مصحّح أخطاء/محاكي يقصّر المهلة |
| مهلة واحدة 72 ساعة | 72 ساعة في بيئة سليمة، وساعة واحدة عند وجود إشارة عبث |
| رمز الشراء لا يخرج من الغلاف | كما هو: الواجهة ترى بصمة الرمز (`tokenHash`) لا الرمز |

## الملفات

- `android/app/src/main/java/com/alrabbaniyoon/app/EntitlementStore.java` — التشفير وHMAC ومعرّف التثبيت.
- `android/app/src/main/java/com/alrabbaniyoon/app/EntitlementDecider.java` — قرار الوصول (دالة نقية).
- `android/app/src/main/java/com/alrabbaniyoon/app/AppIntegrity.java` — توقيع الحزمة وإشارات العبث.
- `android/app/src/main/java/com/alrabbaniyoon/app/EntitlementStorePlugin.java` — جسر قراءة فقط.
- `android/app/src/main/java/com/alrabbaniyoon/app/PlayBillingPlugin.java` — تحقق التوقيع + تخزين القرار.
- `src/subscription/secure-entitlement.ts` — قراءة القرار والتحقق منه في الواجهة.
- `src/subscription/billing.ts` · `useEntitlement.ts` — المسار الأندرويدي.

## متغيرات البناء

| المتغير | الأثر عند غيابه |
| --- | --- |
| `PLAY_LICENSE_PUBLIC_KEY` | لا تحقق توقيع؛ يُعتمد على ملكية Play وحدها. يظهر في القرار: `configured.playKey = false` |
| `EXPECTED_SIGNING_SHA256` | فحص توقيع الحزمة مغلق. يظهر في القرار: `configured.apkHash = false` |

لا يُخزَّن أي منهما في المستودع؛ يُحقنان وقت البناء من أسرار GitHub (CI secrets).
workflow ‏`android-build.yml` يحقنهما في خطوتي بناء الـdebug والـrelease، ويطبع في السجل
`playKey: configured|missing` و`apkHash: configured|missing` فقط — بلا قيم.

**صيغة `EXPECTED_SIGNING_SHA256`:** بصمة SHA-256 لشهادة توقيع التطبيق من Play Console ← App integrity،
لكن **بلا نقطتين وبلا مسافات** (64 حرفًا سداسيًا). الكود يقارنها بـ`equalsIgnoreCase` مع بصمة الشهادة،
فأي نقطتين تجعل الفحص يفشل دائمًا.

**الحد المعروف (قرار صاحب التطبيق، ديسمبر 2026):** التحقق من الاشتراك يبقى على الجهاز حتى أول تحصيل
حقيقي؛ بعده يُضاف تحقق خارجي (Play Developer API + إشعارات فورية). حتى ذلك الحين، من يفكّ الحزمة
ويحذف الفحوصات ويبني نسخة جديدة يصل إلى الميزات المدفوعة.

## ما يوقفه

- تعديل `localStorage` أو أي ملف نصي لفتح premium.
- نسخ ملف الصلاحية إلى جهاز آخر.
- شراء غير موقّع يُحقن في التخزين.
- تشغيل نسخة معاد توقيعها (عند تهيئة `EXPECTED_SIGNING_SHA256`).
- تمديد الوصول بتأخير ساعة الجهاز (`clock` ⇒ مجاني حتى فحص Play التالي).

## ما لا يوقفه

من يفكّ الحزمة، يحذف الفحوصات، ويبني نسخة جديدة سيصل إلى premium. الحماية الكاملة تحتاج تحققًا خارج
الجهاز (خادم أو Play Developer API). الهدف هنا رفع الكلفة من «تعديل ملف» إلى «بناء نسخة معدّلة»،
وتقليل الحالات العابرة، لا إغلاق الباب.

## الاختبار

- `android/app/src/test/java/.../EntitlementDeciderTest.java` — 11 حالة قرار (بلا Android).
- `src/subscription/secure-entitlement.test.ts` — تحقق الواجهة من القرار (11 حالة).
- فحص يدوي مطلوب على جهاز: شراء تجريبي، إعادة تشغيل، refund، وتعديل التخزين.

## ملاحظة CI

`ci.yml` على طلبات الدمج يشغّل tsc والاختبارات وبناء الويب فقط، ولا يبني أندرويد. قبل الدمج شغّل
`Android Build` (workflow_dispatch) على الفرع للتأكد من تجميع Java وتشغيل `testDebugUnitTest`.
