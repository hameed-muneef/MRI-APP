// src/views/quran/pending-range-key.ts
// مفتاح تخزين «النطاق المعلّق» في وضع مصحف الحفظ.
// المفتاح كان معرّف جوه HifzMushafMode.tsx (ملف ~86 kB)، وأي ملف بيعمل import للقيمة دي
// كان بيسحب الموديول كله للـentry chunk. مكانه هنا عشان الـimport يبقى لملف صغير.
export const PENDING_RANGE_KEY = 'rabbani-hifz-pending-range-v1';
