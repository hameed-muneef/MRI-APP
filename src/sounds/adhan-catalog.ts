// src/sounds/adhan-catalog.ts
// Authoritative local catalog of bundled Adhan MP3 recordings from Azan/.
// Eid Takbeerat is kept explicitly separate so it is never used as an ordinary prayer Adhan.

export interface AdhanCredit {
  author: string;
  title: string;
  licenseName: string;
  licenseUrl: string;
  sourceUrl: string;
  /** Arabic note of any trim, fade or format change, as the licences require. */
  changes: string;
}

export interface AdhanCatalogEntry {
  id: string;
  soundId: string;
  name: string;
  /** English display label for the English UI. */
  nameEn?: string;
  rawName: string;
  fileName: string;
  url: string;
  isEidTakbeer: boolean;
  /** Present on the openly licensed recordings added after the original Azan/ set. */
  credit?: AdhanCredit;
}

export const ADHAN_SELECTION_STORAGE_KEY = 'rabbani-adhan-id';
export const DEFAULT_ADHAN_ID = 'almulla';

export const BUNDLED_ADHAN_SOUNDS: readonly AdhanCatalogEntry[] = [
  {
    id: 'almulla',
    soundId: 'adhan:almulla',
    name: 'الملا',
    nameEn: "Al-Mulla",
    rawName: 'adhan_almulla',
    fileName: 'adhan_almulla.ogg',
    url: '/sounds/adhan/adhan_almulla.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'ahmad',
    soundId: 'adhan:ahmad',
    name: 'أحمد العمادي',
    nameEn: "Ahmed Al-Imadi",
    rawName: 'adhan_ahmad',
    fileName: 'adhan_ahmad.ogg',
    url: '/sounds/adhan/adhan_ahmad.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'madinah',
    soundId: 'adhan:madinah',
    name: 'أذان الحرم المدني',
    nameEn: "Adhan from the Prophet's Mosque",
    rawName: 'adhan_madinah',
    fileName: 'adhan_madinah.ogg',
    url: '/sounds/adhan/adhan_madinah.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'madinah2',
    soundId: 'adhan:madinah2',
    name: 'أذان الحرم المدني 2',
    nameEn: "Adhan from the Prophet's Mosque 2",
    rawName: 'adhan_madinah2',
    fileName: 'adhan_madinah2.ogg',
    url: '/sounds/adhan/adhan_madinah2.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'mohammed',
    soundId: 'adhan:mohammed',
    name: 'أذان محمد رمضان (الحرم)',
    nameEn: "Mohammed Ramadan (Haram)",
    rawName: 'adhan_mohammed',
    fileName: 'adhan_mohammed.ogg',
    url: '/sounds/adhan/adhan_mohammed.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'hamad',
    soundId: 'adhan:hamad',
    name: 'حمد الدغريري',
    nameEn: "Hamad Al-Dughriri",
    rawName: 'adhan_hamad',
    fileName: 'adhan_hamad.ogg',
    url: '/sounds/adhan/adhan_hamad.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'alafasy',
    soundId: 'adhan:alafasy',
    name: 'مشاري راشد العفاسي',
    nameEn: "Mishary Rashid Alafasy",
    rawName: 'adhan_alafasy',
    fileName: 'adhan_alafasy.ogg',
    url: '/sounds/adhan/adhan_alafasy.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'qatami',
    soundId: 'adhan:qatami',
    name: 'ناصر القطامي',
    nameEn: "Nasser Al-Qatami",
    rawName: 'adhan_qatami',
    fileName: 'adhan_qatami.ogg',
    url: '/sounds/adhan/adhan_qatami.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'hamathani',
    soundId: 'adhan:hamathani',
    name: 'ماجد الهمثاني',
    nameEn: "Majed Al-Hamathani",
    rawName: 'adhan_hamathani',
    fileName: 'adhan_hamathani.ogg',
    url: '/sounds/adhan/adhan_hamathani.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'aqsa',
    soundId: 'adhan:aqsa',
    name: 'أذان المسجد الأقصى',
    nameEn: "Adhan from Al-Aqsa Mosque",
    rawName: 'adhan_aqsa',
    fileName: 'adhan_aqsa.ogg',
    url: '/sounds/adhan/adhan_aqsa.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'nabawi',
    soundId: 'adhan:nabawi',
    name: 'المدينة المنورة، المسجد النبوي',
    nameEn: "Madinah, the Prophet's Mosque",
    rawName: 'adhan_nabawi',
    fileName: 'adhan_nabawi.ogg',
    url: '/sounds/adhan/adhan_nabawi.ogg',
    isEidTakbeer: false,
    credit: {
      author: 'ejaz215',
      title: 'Call to Prayer from the Prophet\'s Mosque',
      licenseName: 'CC BY 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:33937_ejaz215_call-to-prayer-from-the-prophet-s-mo.ogg',
      changes: 'حُوِّل إلى Ogg أحادي القناة.',
    },
  },
];

export const EID_TAKBEERAT_SOUND: AdhanCatalogEntry = {
  id: 'eid',
  soundId: 'takbeer:eid',
  name: 'تكبيرات العيد',
    nameEn: "Eid Takbeerat",
  rawName: 'takbeerat_eid',
  fileName: 'takbeerat_eid.ogg',
  url: '/sounds/adhan/takbeerat_eid.ogg',
  isEidTakbeer: true,
};

export const EID_TAKBEERAT_SOUNDS: readonly AdhanCatalogEntry[] = [
  EID_TAKBEERAT_SOUND,
];

/**
 * Resolves only ordinary prayer Adhan recordings (explicitly excludes Eid Takbeerat).
 */
export function findOrdinaryAdhan(idOrSoundId?: string): AdhanCatalogEntry | undefined {
  if (!idOrSoundId) return undefined;
  const trimmed = idOrSoundId.trim();
  if (EID_TAKBEERAT_SOUNDS.some((e) => trimmed === e.id || trimmed === e.soundId || trimmed === e.rawName)) {
    return undefined;
  }
  const normalized = trimmed.startsWith('adhan:') ? trimmed.slice('adhan:'.length) : trimmed;
  return BUNDLED_ADHAN_SOUNDS.find(
    (entry) => entry.id === normalized || entry.soundId === trimmed || entry.rawName === normalized,
  );
}

export function getSelectedDefaultAdhanId(): string {
  try {
    if (typeof window === 'undefined') return DEFAULT_ADHAN_ID;
    const saved = window.localStorage.getItem(ADHAN_SELECTION_STORAGE_KEY);
    const match = findOrdinaryAdhan(saved ?? undefined);
    return match ? match.id : DEFAULT_ADHAN_ID;
  } catch {
    return DEFAULT_ADHAN_ID;
  }
}

export function resolvePrayerAdhan(prayerSoundId?: string, selectedDefaultId?: string): AdhanCatalogEntry {
  return (
    findOrdinaryAdhan(prayerSoundId) ??
    findOrdinaryAdhan(selectedDefaultId ?? getSelectedDefaultAdhanId()) ??
    BUNDLED_ADHAN_SOUNDS[0]
  );
}
