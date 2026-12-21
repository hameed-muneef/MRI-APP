# فحوص يدوية (خارج CI)

هذه سكربتات فحص بصري وتجارب سيناريو تُشغَّل على جهاز أو خادم تطوير، وليست جزءًا من CI ولا من الحزمة.

## التشغيل

```bash
npm run dev            # خادم التطوير على 3000
export QA_EMAIL=...    # حساب فحص مخصّص، لا حساب حقيقي
export QA_PASSWORD=...
export QA_BASE=http://localhost:3000   # اختياري
node tests/manual/scan.mjs
```

- `scan.mjs`: كل الأقسام × الثيم × المقاسات، ويخرج لقطات في `tests/manual/shots/` و`results.json`.
- `scenarios.mjs`: سيناريوهات استخدام متسلسلة.
- `qa-*.mjs`: سكربتات فحص أحادية الغرض كانت في جذر المستودع.

## قواعد

- لا بيانات دخول في المستودع: تُقرأ من `QA_EMAIL` و`QA_PASSWORD` فقط.
- المخرجات (`shots/`، `results.json`، السجلات) مستثناة في `.gitignore`.
- هذه الملفات لا تُشحن مع التطبيق ولا تدخل `dist`.
