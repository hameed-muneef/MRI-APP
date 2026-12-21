// فهرس كلمات «غريب القرآن» للعرض النهاري في المصحف:
// يعتمد حصريًا على قاعدة معاني الكلمات المدمجة (مركز تفسير للدراسات القرآنية — tafsir.net، CC BY 4.0)
// ويختار الكلمات النادرة/الغريبة ذات الشرح المعجمي الحقيقي دون المساس بحرف واحد من النص العثماني.
import {loadAllWordMeanings, type WordMeaningsData} from './content-api';

export type GharibEntry = {
  word: string;
  meaning: string;
};

/** خريطة: "سورة:آية" -> (فهرس الكلمة داخل الآية -> الشرح). */
export type GharibIndex = ReadonlyMap<string, ReadonlyMap<number, GharibEntry>>;

export type AyahSegment = {
  text: string;
  gharib?: GharibEntry;
};

const ARABIC_LETTER_RE = /[\u0621-\u064A\u0671]/;
const DIACRITICS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const NON_ARABIC_LETTERS_RE = /[^\u0621-\u064A]/g;

// استبعاد الشروح النحوية المحضة (حروف الجر، أسماء الإشارة، الضمائر، أدوات الاستفهام والشرط)
const GRAMMAR_DEF_RE = /^(حرف|اسم موصول|اسم إشارة|ضمير|ظرف|أداة|يا:|على:|من:|في:|إلى:|عن:|كان:|ما:|أن:|إن:|لا:|لم:|قد:|بل:|ثم:|أو:|أم:|هل:|لو:|إذا:|إذ:|الباء|الواو|الفاء|اللام|الكاف|فعل|مثنى|جمع|لفظ الجلالة)/;

// ألفاظ متكررة شائعة لا تُعد من الغريب حتى لو قلّت صيغتها المشتقة
const COMMON_STEMS = new Set([
  'الله', 'الرحمن', 'الرحيم', 'ربك', 'ربهم', 'ربكم', 'ربنا', 'رسول', 'رسوله',
  'مؤمنون', 'مؤمنين', 'كافرون', 'كافرين', 'مسلمون', 'مسلمين', 'العالمين',
  'السموات', 'السماء', 'الارض', 'اليوم', 'الاخره', 'الدنيا', 'الكتاب', 'القران',
]);

// حد التكرار في المصحف لتحديد الغريب (~11% من الكلمات، بمعدل 1–2 كلمة في السطر)
const MAX_GHARIB_FREQUENCY = 3;
const MIN_MEANING_LENGTH = 12;

export function normalizeGharibStem(word: string): string {
  let clean = word
    .replace(DIACRITICS_RE, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(NON_ARABIC_LETTERS_RE, '');
  clean = clean.replace(/^[وفبل]+(?=.{3,})/, '');
  clean = clean.replace(/^ال(?=.{3,})/, '');
  return clean;
}

export function buildGharibIndex(data: WordMeaningsData): GharibIndex {
  const freq = new Map<string, number>();
  for (const rows of Object.values(data)) {
    for (const [word] of rows) {
      const stem = normalizeGharibStem(word);
      if (stem) freq.set(stem, (freq.get(stem) ?? 0) + 1);
    }
  }

  const index = new Map<string, Map<number, GharibEntry>>();
  for (const [verseKey, rows] of Object.entries(data)) {
    let verseMap: Map<number, GharibEntry> | null = null;
    for (let i = 0; i < rows.length; i += 1) {
      const [word, meaning] = rows[i];
      const trimmedMeaning = meaning?.trim() ?? '';
      if (trimmedMeaning.length < MIN_MEANING_LENGTH) continue;
      if (GRAMMAR_DEF_RE.test(trimmedMeaning)) continue;
      const stem = normalizeGharibStem(word);
      if (stem.length < 3 || COMMON_STEMS.has(stem)) continue;
      if ((freq.get(stem) ?? 0) > MAX_GHARIB_FREQUENCY) continue;
      if (!verseMap) verseMap = new Map<number, GharibEntry>();
      verseMap.set(i, {word, meaning: trimmedMeaning});
    }
    if (verseMap && verseMap.size > 0) {
      index.set(verseKey, verseMap);
    }
  }
  return index;
}

/**
 * تقسيم نص الآية العثماني إلى مقاطع مع الحفاظ التام (حرفًا بحرف ومسافةً بمسافة) على النص الأصلي.
 * تُربط كل كلمة عثمانية بفهرسها المطابق 1:1 في بيانات معاني الكلمات دون تعديل أي تشكيل.
 */
export function tokenizeAyahWithGharib(
  body: string,
  verseGharib?: ReadonlyMap<number, GharibEntry> | null,
): AyahSegment[] {
  if (!verseGharib || verseGharib.size === 0) {
    return [{text: body}];
  }
  const tokens = body.split(/(\s+)/);
  const segments: AyahSegment[] = [];
  let wordIndex = 0;
  let plainBuffer = '';

  for (const token of tokens) {
    if (!token) continue;
    if (ARABIC_LETTER_RE.test(token)) {
      const entry = verseGharib.get(wordIndex);
      wordIndex += 1;
      if (entry) {
        if (plainBuffer) {
          segments.push({text: plainBuffer});
          plainBuffer = '';
        }
        segments.push({text: token, gharib: entry});
      } else {
        plainBuffer += token;
      }
    } else {
      plainBuffer += token;
    }
  }
  if (plainBuffer) segments.push({text: plainBuffer});
  return segments;
}

let cachedIndexPromise: Promise<GharibIndex> | null = null;

export function loadGharibIndex(): Promise<GharibIndex> {
  if (!cachedIndexPromise) {
    cachedIndexPromise = loadAllWordMeanings()
      .then((data) => buildGharibIndex(data))
      .catch((err) => {
        cachedIndexPromise = null;
        throw err;
      });
  }
  return cachedIndexPromise;
}
