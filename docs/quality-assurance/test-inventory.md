> آخر تحقق مقابل الكود: 2026-12-04 — أعداد الملفات والاختبارات من تشغيل محلي.

# جرد الاختبارات

## الأعداد والأوامر

| المجموعة | الملفات | الاختبارات/النتيجة | الأمر |
|---|---:|---:|---|
| Node tests | 46 | 196 ناجحًا | `npm test` |
| Vitest داخل `src/` | 124 | 786 ناجحًا | `npm run test:unit -- --maxWorkers=2 --reporter=dot` |
| Playwright E2E | 53 ملفًا | mobile-light: 192 اختبارًا مدرجًا؛ التشغيل الكامل الأخير أُوقف قبل اكتماله. 38/38 في مجموعتين موجّهتين + 4/4 ملفات مصفوفة | `npx playwright test --project=mobile-light` |

التشغيل الموجّه اجتاز التدفقات التي صُححت، لكنه لا يثبت نجاح المجموعة الكاملة. محاكاة viewport وuser-agent ليست تشغيلًا على جهاز Android فعلي.

## المجالات المغطاة

| المجال | أمثلة على الأدلة |
|---|---|
| استعادة الحالة والنسخ المحلي | `src/state-recovery.test.ts`, `src/local-backup.test.ts`, `src/deep-audit.test.ts` |
| التخطيط والمهام | `src/features/tasks/agenda-logic.test.ts`, `src/features/tasks/agenda-order.test.ts`, `tests/e2e/task-complete-plan.spec.ts` |
| الصلاة والتاريخ | `src/lib/prayer-schedule.test.ts`, `src/hijri.test.ts` |
| القرآن والحفظ | `src/quran/**`, `src/quran-mastery/**`, واختبارات محتوى القرآن |
| التذكيرات والصوت | `src/notifications/**`, `tests/sound-selection.test.mjs` |
| CSP ومحددات النشر | `src/csp.test.ts`, `tests/security-headers.test.mjs` |
| واجهات وتدفقات المستخدم | `tests/e2e/*.spec.ts` — 53 ملفًا، تشمل التنقل، المهام، المصحف، إعدادات الهاتف، والمظهر |

## التغطية غير المتاحة محليًا

- نشر حقيقي، حسابات/أدوار مستخدمين حية، ومزامنة أو عمليات دفع؛ التطبيق في `LOCAL_ONLY`.
- دقة مواقيت ميدانية، بث وصوت خارجي، تنبيهات على أجهزة Android فعلية.
- اختبار قارئ شاشة شامل، استعادة نسخة احتياطية على جهاز، حمل/تزامن، وقياسات زمن الاستجابة.

راجع [تقرير الانحدار](./regression-test-report.md) لنتائج التنفيذ والحدود، و[تقرير التدقيق](./system-audit-report.md) للتقييم.
