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
    rawName: 'adhan_almulla',
    fileName: 'adhan_almulla.ogg',
    url: '/sounds/adhan/adhan_almulla.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'ahmad',
    soundId: 'adhan:ahmad',
    name: 'أحمد العمادي',
    rawName: 'adhan_ahmad',
    fileName: 'adhan_ahmad.ogg',
    url: '/sounds/adhan/adhan_ahmad.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'madinah',
    soundId: 'adhan:madinah',
    name: 'أذان الحرم المدني',
    rawName: 'adhan_madinah',
    fileName: 'adhan_madinah.ogg',
    url: '/sounds/adhan/adhan_madinah.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'madinah2',
    soundId: 'adhan:madinah2',
    name: 'أذان الحرم المدني 2',
    rawName: 'adhan_madinah2',
    fileName: 'adhan_madinah2.ogg',
    url: '/sounds/adhan/adhan_madinah2.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'mohammed',
    soundId: 'adhan:mohammed',
    name: 'أذان محمد رمضان (الحرم)',
    rawName: 'adhan_mohammed',
    fileName: 'adhan_mohammed.ogg',
    url: '/sounds/adhan/adhan_mohammed.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'hamad',
    soundId: 'adhan:hamad',
    name: 'حمد الدغريري',
    rawName: 'adhan_hamad',
    fileName: 'adhan_hamad.ogg',
    url: '/sounds/adhan/adhan_hamad.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'alafasy',
    soundId: 'adhan:alafasy',
    name: 'مشاري راشد العفاسي',
    rawName: 'adhan_alafasy',
    fileName: 'adhan_alafasy.ogg',
    url: '/sounds/adhan/adhan_alafasy.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'qatami',
    soundId: 'adhan:qatami',
    name: 'ناصر القطامي',
    rawName: 'adhan_qatami',
    fileName: 'adhan_qatami.ogg',
    url: '/sounds/adhan/adhan_qatami.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'hamathani',
    soundId: 'adhan:hamathani',
    name: 'ماجد الهمثاني',
    rawName: 'adhan_hamathani',
    fileName: 'adhan_hamathani.ogg',
    url: '/sounds/adhan/adhan_hamathani.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'hadrawi',
    soundId: 'adhan:hadrawi',
    name: 'فاروق حضراوي (الحرم المكي)',
    rawName: 'adhan_hadrawi',
    fileName: 'adhan_hadrawi.ogg',
    url: '/sounds/adhan/adhan_hadrawi.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'zubaidi',
    soundId: 'adhan:zubaidi',
    name: 'حسان زبيدي (الحرم المكي)',
    rawName: 'adhan_zubaidi',
    fileName: 'adhan_zubaidi.ogg',
    url: '/sounds/adhan/adhan_zubaidi.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'aqsa',
    soundId: 'adhan:aqsa',
    name: 'أذان المسجد الأقصى',
    rawName: 'adhan_aqsa',
    fileName: 'adhan_aqsa.ogg',
    url: '/sounds/adhan/adhan_aqsa.ogg',
    isEidTakbeer: false,
  },
  {
    id: 'nabawi',
    soundId: 'adhan:nabawi',
    name: 'المدينة المنورة، المسجد النبوي',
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
  {
    id: 'fajr_malmo',
    soundId: 'adhan:fajr_malmo',
    name: 'أذان الفجر، مسجد مالمو',
    rawName: 'adhan_fajr_malmo',
    fileName: 'adhan_fajr_malmo.ogg',
    url: '/sounds/adhan/adhan_fajr_malmo.ogg',
    isEidTakbeer: false,
    credit: {
      author: 'Islamic Center Malmö — المؤذن بسيم عازمي (Besim Azemi)',
      title: 'Eid al-Fitr Fajr azan at Malmö Mosque - 19 August 2012',
      licenseName: 'CC BY 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Eid_al-Fitr_Fajr_azan_at_Malm%C3%B6_Mosque_-_19_August_2012.webm',
      changes: 'استُخرج الصوت من الفيديو وحُوِّل إلى Ogg أحادي القناة.',
    },
  },
  {
    id: 'istanbul',
    soundId: 'adhan:istanbul',
    name: 'إسطنبول',
    rawName: 'adhan_istanbul',
    fileName: 'adhan_istanbul.ogg',
    url: '/sounds/adhan/adhan_istanbul.ogg',
    isEidTakbeer: false,
    credit: {
      author: 'Viceskeeni2',
      title: 'Adhan in Istanbul',
      licenseName: 'CC0 1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Adhan_in_Istanbul.webm',
      changes: 'استُخرج الصوت من الفيديو وحُوِّل إلى Ogg أحادي القناة.',
    },
  },
  {
    id: 'shalqar',
    soundId: 'adhan:shalqar',
    name: 'شالكار، كازاخستان',
    rawName: 'adhan_shalqar',
    fileName: 'adhan_shalqar.ogg',
    url: '/sounds/adhan/adhan_shalqar.ogg',
    isEidTakbeer: false,
    credit: {
      author: 'Esetok',
      title: 'Adhan in Shalqar mosque',
      licenseName: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Adhan_in_Shalqar_mosque.webm',
      changes: 'استُخرج الصوت من الفيديو وحُوِّل إلى Ogg أحادي القناة؛ الملف المعدَّل متاح بالرخصة نفسها (النص الكامل في LICENSE-CC-BY-SA-4.0.txt بجانب الصوت).',
    },
  },
  {
    id: 'classic',
    soundId: 'adhan:classic',
    name: 'الأذان الكلاسيكي',
    rawName: 'adhan_classic',
    fileName: 'adhan_classic.ogg',
    url: '/sounds/adhan/adhan_classic.ogg',
    isEidTakbeer: false,
    credit: {
      author: 'Andrewler',
      title: 'Azan',
      licenseName: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Azan.ogg',
      changes: 'حُوِّل إلى Ogg أحادي القناة؛ الملف المعدَّل متاح بالرخصة نفسها (النص الكامل في LICENSE-CC-BY-SA-4.0.txt بجانب الصوت).',
    },
  },
  {
    id: 'ghana',
    soundId: 'adhan:ghana',
    name: 'غانا',
    rawName: 'adhan_ghana',
    fileName: 'adhan_ghana.ogg',
    url: '/sounds/adhan/adhan_ghana.ogg',
    isEidTakbeer: false,
    credit: {
      author: 'daSupremo',
      title: 'Athan during Ramadan 2',
      licenseName: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Athan_during_Ramadan_2.wav',
      changes: 'حُوِّل إلى Ogg أحادي القناة؛ الملف المعدَّل متاح بالرخصة نفسها (النص الكامل في LICENSE-CC-BY-SA-4.0.txt بجانب الصوت).',
    },
  },
  {
    id: 'casablanca',
    soundId: 'adhan:casablanca',
    name: 'الدار البيضاء، مسجد الحسن الثاني',
    rawName: 'adhan_casablanca',
    fileName: 'adhan_casablanca.ogg',
    url: '/sounds/adhan/adhan_casablanca.ogg',
    isEidTakbeer: false,
    credit: {
      author: 'Fraguando',
      title: 'Llamada a oración Mezquita Hassan II',
      licenseName: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Llamada_a_oraci%C3%B3n_Mezquita_Hassan_II.wav',
      changes: 'حُوِّل إلى Ogg أحادي القناة؛ الملف المعدَّل متاح بالرخصة نفسها (النص الكامل في LICENSE-CC-BY-SA-4.0.txt بجانب الصوت). تسجيل ميداني بخلفية محيطية.',
    },
  },
];

export const EID_TAKBEERAT_SOUND: AdhanCatalogEntry = {
  id: 'eid',
  soundId: 'takbeer:eid',
  name: 'تكبيرات العيد',
  rawName: 'takbeerat_eid',
  fileName: 'takbeerat_eid.ogg',
  url: '/sounds/adhan/takbeerat_eid.ogg',
  isEidTakbeer: true,
};

export const MALMO_TAKBEERAT_SOUND: AdhanCatalogEntry = {
  id: 'eid_malmo',
  soundId: 'takbeer:eid_malmo',
  name: 'تكبيرات العيد، مسجد مالمو',
  rawName: 'takbeerat_malmo',
  fileName: 'takbeerat_malmo.ogg',
  url: '/sounds/adhan/takbeerat_malmo.ogg',
  isEidTakbeer: true,
  credit: {
    author: 'Islamic Center Malmö — المؤذن بسيم عازمي (Besim Azemi)',
    title: 'Eid al-Fitr Fajr azan at Malmö Mosque - 19 August 2012',
    licenseName: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Eid_al-Fitr_Fajr_azan_at_Malm%C3%B6_Mosque_-_19_August_2012.webm',
    changes: 'قُصَّت الثواني الثماني الأولى من التسجيل مع تلاشٍ خفيف في النهاية وحُوِّلت إلى Ogg أحادي القناة.',
  },
};

export const EID_TAKBEERAT_SOUNDS: readonly AdhanCatalogEntry[] = [
  EID_TAKBEERAT_SOUND,
  MALMO_TAKBEERAT_SOUND,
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
