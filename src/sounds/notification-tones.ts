// نغمات تنبيه إسلامية أصلية (6 مقاطع OGG) مُنتَجة ومولَّدة خصيصًا لهذا التطبيق (بدون أي تسجيلات طرف ثالث)،
// آمنة تمامًا للنشر على Google Play بلا أي قيود حقوق ملكية أو متطلبات نسبة.
// الملفات في public/sounds/tones/ وفي android/app/src/main/res/raw/ باسم tone_*.ogg.

export interface ToneCredit {
  author: string;
  title: string;
  licenseName: string;
  licenseUrl: string;
  sourceUrl: string;
  /** وصف التغيير على الملف كما تشترطه الرخصة. */
  changes: string;
}

export interface NotificationTone {
  /** معرّف الصوت المستخدم في التخزين (rabbani-*). */
  soundId: string;
  /** الاسم المختصر: يُستخدم كذلك كاسم ملف الويب. */
  id: string;
  name: string;
  /** English display label for the English UI. */
  nameEn?: string;
  description: string;
  /** English display description for the English UI. */
  descriptionEn?: string;
  durationSec: number;
  /** اسم مورد أندرويد في res/raw (حروف صغيرة وأرقام وأندر سكور فقط). */
  rawName: string;
  fileName: string;
  url: string;
  /** true للنغمات الأصلية المولَّدة خصيصًا للتطبيق بلا حقوق طرف ثالث. */
  isOriginal?: boolean;
  credit?: ToneCredit;
}

export const NOTIFICATION_TONES: readonly NotificationTone[] = [
  {
    soundId: 'tone:hijaz-dawn',
    id: 'hijaz-dawn',
    name: 'ندى الفجر',
    nameEn: "Dawn Dew",
    description: 'نسائم هادئة ولطيفة لبداية اليوم والتنبيهات الصباحية.',
    descriptionEn: 'Gentle morning air for the start of the day.',
    durationSec: 3.5,
    rawName: 'tone_hijaz_dawn',
    fileName: 'hijaz-dawn.ogg',
    url: '/sounds/tones/hijaz-dawn.ogg',
    isOriginal: true,
  },
  {
    soundId: 'tone:madinah-breeze',
    id: 'madinah-breeze',
    name: 'نسيم السحر',
    nameEn: "Night Breeze",
    description: 'رنّة دافئة ومريحة للتنبيهات اليومية والأذكار.',
    descriptionEn: 'A warm, comfortable chime for daily alerts and adhkar.',
    durationSec: 3.6,
    rawName: 'tone_madinah_breeze',
    fileName: 'madinah-breeze.ogg',
    url: '/sounds/tones/madinah-breeze.ogg',
    isOriginal: true,
  },
  {
    soundId: 'tone:dhikr-chime',
    id: 'dhikr-chime',
    name: 'رنين الهدوء',
    nameEn: "Calm Chime",
    description: 'رنين ناعم ومتوازن يناسب المهام والتذكيرات.',
    descriptionEn: 'A soft, even chime for tasks and reminders.',
    durationSec: 3.0,
    rawName: 'tone_dhikr_chime',
    fileName: 'dhikr-chime.ogg',
    url: '/sounds/tones/dhikr-chime.ogg',
    isOriginal: true,
  },
  {
    soundId: 'tone:quran-wird',
    id: 'quran-wird',
    name: 'إشراقة',
    nameEn: "Radiance",
    description: 'تنبيه رقيق ومهيب بوضوح لطيف دون إزعاج.',
    descriptionEn: 'A light, dignified alert that stays unobtrusive.',
    durationSec: 3.4,
    rawName: 'tone_quran_wird',
    fileName: 'quran-wird.ogg',
    url: '/sounds/tones/quran-wird.ogg',
    isOriginal: true,
  },
  {
    soundId: 'tone:qiyam-serene',
    id: 'qiyam-serene',
    name: 'طمأنينة',
    nameEn: "Serenity",
    description: 'همسة هادئة ومريحة جدًا للتنبيهات الليلية.',
    descriptionEn: 'A very calm whisper for night alerts.',
    durationSec: 3.8,
    rawName: 'tone_qiyam_serene',
    fileName: 'qiyam-serene.ogg',
    url: '/sounds/tones/qiyam-serene.ogg',
    isOriginal: true,
  },
  {
    soundId: 'tone:masjid-serenity',
    id: 'masjid-serenity',
    name: 'نور الصباح',
    nameEn: "Morning Light",
    description: 'رنّة قصيرة وصافية للتنبيهات السريعة والمنبهات.',
    descriptionEn: 'A short, clear chime for quick alerts and alarms.',
    durationSec: 2.7,
    rawName: 'tone_masjid_serenity',
    fileName: 'masjid-serenity.ogg',
    url: '/sounds/tones/masjid-serenity.ogg',
    isOriginal: true,
  },
];

/** يجد نغمة من معرّف الصوت (`tone:x`) أو الـid أو اسم مورد أندرويد. */
export function findNotificationTone(idOrSoundId?: string): NotificationTone | undefined {
  if (!idOrSoundId) return undefined;
  const key = idOrSoundId.trim();
  if (!key) return undefined;
  return NOTIFICATION_TONES.find(tone => tone.soundId === key || tone.id === key || tone.rawName === key);
}
