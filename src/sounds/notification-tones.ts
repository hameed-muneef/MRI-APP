// نغمات تنبيه مرخّصة (8 مقاطع OGG) تُشحن داخل التطبيق كخيارات صوت إشعار.
// البيانات (المصدر، الترخيص، المدة، sha256) من manifest.json المرفق بالحزمة،
// والملفات نفسها في public/sounds/tones/ وفي android res/raw باسم tone_*.
// رخصتان منها CC BY-SA وتحتاجان نسبة (credit)؛ الستة الباقية CC0 بلا نسبة.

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
  description: string;
  durationSec: number;
  /** اسم مورد أندرويد في res/raw (حروف صغيرة وأرقام وأندر سكور فقط). */
  rawName: string;
  fileName: string;
  url: string;
  credit?: ToneCredit;
}

const CHANGES = 'حُوّل إلى OGG Vorbis (q1) بقناة واحدة و44100 هرتز، ووُحّدت الذروة إلى نحو -1 dBFS، بلا قص أو حذف صمت.';

export const NOTIFICATION_TONES: readonly NotificationTone[] = [
  {
    soundId: 'tone:takbir-short',
    id: 'takbir-short',
    name: 'تكبيرة عربية قصيرة',
    description: 'تكبيرة بصوت عربي، ثانيتان ونصف.',
    durationSec: 2.55,
    rawName: 'tone_takbir_short',
    fileName: 'takbir-short.ogg',
    url: '/sounds/tones/takbir-short.ogg',
  },
  {
    soundId: 'tone:takbirat-al-ihram',
    id: 'takbirat-al-ihram',
    name: 'تكبيرة الإحرام',
    description: 'تسجيل قصير لتكبيرة الإحرام، أربع ثوان.',
    durationSec: 3.96,
    rawName: 'tone_takbirat_al_ihram',
    fileName: 'takbirat-al-ihram.ogg',
    url: '/sounds/tones/takbirat-al-ihram.ogg',
  },
  {
    soundId: 'tone:bismillah',
    id: 'bismillah',
    name: 'بسم الله الرحمن الرحيم',
    description: 'بسملة بصوت واضح، عشر ثوان تقريبًا.',
    durationSec: 9.69,
    rawName: 'tone_bismillah',
    fileName: 'bismillah.ogg',
    url: '/sounds/tones/bismillah.ogg',
  },
  {
    soundId: 'tone:allahu-akbar',
    id: 'allahu-akbar',
    name: 'الله أكبر',
    description: 'تكبير متصل، إحدى عشرة ثانية.',
    durationSec: 11.12,
    rawName: 'tone_allahu_akbar',
    fileName: 'allahu-akbar.ogg',
    url: '/sounds/tones/allahu-akbar.ogg',
  },
  {
    soundId: 'tone:dua-iftitah',
    id: 'dua-iftitah',
    name: 'دعاء الافتتاح',
    description: 'دعاء الافتتاح كاملًا، أربع وثلاثون ثانية.',
    durationSec: 34.55,
    rawName: 'tone_dua_iftitah',
    fileName: 'dua-iftitah.ogg',
    url: '/sounds/tones/dua-iftitah.ogg',
  },
  {
    soundId: 'tone:dua-between-sujud',
    id: 'dua-between-sujud',
    name: 'أدعية بين السجدتين',
    description: 'أدعية بين السجدتين، ثلاثون ثانية.',
    durationSec: 30.32,
    rawName: 'tone_dua_between_sujud',
    fileName: 'dua-between-sujud.ogg',
    url: '/sounds/tones/dua-between-sujud.ogg',
  },
  {
    soundId: 'tone:salawat-ibrahimiyya',
    id: 'salawat-ibrahimiyya',
    name: 'الصلاة الإبراهيمية',
    description: 'الصلاة الإبراهيمية، ست عشرة ثانية.',
    durationSec: 16.43,
    rawName: 'tone_salawat_ibrahimiyya',
    fileName: 'salawat-ibrahimiyya.ogg',
    url: '/sounds/tones/salawat-ibrahimiyya.ogg',
    credit: {
      author: 'أحمد ناجي',
      title: 'الصلاة الإبراهيمية',
      licenseName: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:%D8%A7%D9%84%D8%B5%D9%84%D8%A7%D8%A9_%D8%A7%D9%84%D8%A5%D8%A8%D8%B1%D8%A7%D9%87%D9%8A%D9%85%D9%8A%D8%A9.mp3',
      changes: CHANGES,
    },
  },
  {
    soundId: 'tone:shahada',
    id: 'shahada',
    name: 'الشهادة',
    description: 'تسجيل الشهادة، سبع ثوان.',
    durationSec: 6.92,
    rawName: 'tone_shahada',
    fileName: 'shahada.ogg',
    url: '/sounds/tones/shahada.ogg',
    credit: {
      author: 'iSurrender',
      title: 'Shahada',
      licenseName: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Shahadah.ogg',
      changes: CHANGES,
    },
  },
];

/** يجد نغمة من معرّف الصوت (`tone:x`) أو الـid أو اسم مورد أندرويد. */
export function findNotificationTone(idOrSoundId?: string): NotificationTone | undefined {
  if (!idOrSoundId) return undefined;
  const key = idOrSoundId.trim();
  if (!key) return undefined;
  return NOTIFICATION_TONES.find(tone => tone.soundId === key || tone.id === key || tone.rawName === key);
}
