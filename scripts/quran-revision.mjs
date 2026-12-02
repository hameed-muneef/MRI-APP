// مراجعة ملف نص القرآن في Service Worker لازم تتغيّر لما الملف يتغيّر.
// كانت مكتوبة بالإيد في vite.config.ts؛ لو الملف اتحدّث من غير ما حد يعدّل النص،
// مستخدمي الـPWA يفضلوا يشوفوا النص القديم من الكاش للأبد.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const QURAN_HAFS_PATH = 'public/quran/quran-hafs-uthmani.json';

/** بصمة محتوى الملف: أول 16 حرفًا من sha256، ببادئة ثابتة للقراءة فقط. */
export function quranAssetRevision(filePath = QURAN_HAFS_PATH) {
  // من غير try/catch: لو الملف مش موجود البناء لازم يفشل بصوت عالي بدل ما يطلع نسخة قديمة.
  const bytes = readFileSync(filePath);
  return `kfgqpc-hafs-${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}`;
}
