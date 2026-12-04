// يولّد قائمة الآيات اليومية من ملف القرآن المعتمد داخل التطبيق، فلا يُكتب أي نص بيد.
// التشغيل: node scripts/generate-daily-ayat.mjs
import {readFileSync, writeFileSync} from 'node:fs';

const REFS = [
  [2,45],[2,152],[2,153],[2,155],[2,156],[2,186],[2,216],[2,286],
  [3,31],[3,76],[3,139],[3,159],[3,173],[3,200],[4,86],[7,55],
  [7,205],[8,46],[11,3],[13,28],[14,7],[16,97],[17,9],[20,130],
  [25,70],[26,227],[29,69],[30,17],[33,41],[33,70],[35,29],[36,12],
  [39,53],[40,60],[41,30],[42,25],[48,29],[49,13],[50,16],[51,56],
  [54,17],[55,60],[57,20],[57,28],[59,7],[64,11],[65,7],[67,2],
  [68,4],[73,8],[76,9],[84,6],[87,14],[89,27],[91,9],[92,5],
  [93,5],[94,5],[95,4],[98,5],[103,1],[103,2],[103,3],[110,3],
];

const source = JSON.parse(readFileSync(new URL('../public/quran/quran-hafs-uthmani.json', import.meta.url), 'utf8'));
const names = new Map(source.surahs.map(s => [s.n, s.name]));
const verses = new Map(source.verses.map(v => [`${v.s}:${v.a}`, v]));
const toArabic = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);

const entries = REFS.map(([s, a]) => {
  const verse = verses.get(`${s}:${a}`);
  if (!verse) throw new Error(`آية غير موجودة: ${s}:${a}`);
  const surah = names.get(s);
  if (!surah) throw new Error(`سورة غير موجودة: ${s}`);
  // النص العثماني في الملف ينتهي برقم الآية داخل علامة؛ نزيلها لأن التطبيق يطبع المرجع منفصلًا.
  const text = verse.t.replace(/\s*[\u06DD\u06DE]?\s*[\u0660-\u0669]+\s*$/, '').trim();
  return {s, a, surah, ref: `${surah}: ${toArabic(a)}`, text};
});

const out = new URL('../src/features/home/daily-ayat.json', import.meta.url);
writeFileSync(out, JSON.stringify({source: source.source, version: source.version, entries}, null, 1) + '\n');
console.log(`كُتب ${entries.length} آية إلى src/features/home/daily-ayat.json`);
