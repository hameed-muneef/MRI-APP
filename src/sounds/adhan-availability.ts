// حالة توفّر صوت الأذان: لا تُنشأ قناة إشعار ولا يُجدَّل منبّه بصوت غير موجود محليًا.
// القناة في أندرويد تُثبَّت على صوتها لحظة إنشائها، فإن أُنشئت بلا صوت يبقى الإشعار ساكتًا للأبد.

import {BUNDLED_ADHAN_SOUNDS,EID_TAKBEERAT_SOUNDS,type AdhanCatalogEntry} from './adhan-catalog';

export type AdhanSoundState = 'bundled' | 'downloaded' | 'missing';

export type AdhanAvailability = {
  state: AdhanSoundState;
  /** الرسالة التي تُعرض للمستخدم عند رفض الاختيار. */
  reason?: string;
};

/** أسماء ملفات res/raw المضمَّنة. تُبنى من الكتالوج، وهي المصدر الوحيد للأذان العادي. */
export const BUNDLED_RAW_NAMES: readonly string[] = BUNDLED_ADHAN_SOUNDS.map(entry => entry.rawName);

const EID_RAW_NAMES = new Set(EID_TAKBEERAT_SOUNDS.map(entry => entry.rawName));

export function isEidTakbeer(rawName: string): boolean {
  return EID_RAW_NAMES.has(rawName);
}

/**
 * يحدّد حالة الصوت بلا أي أثر جانبي: مضمَّن في الحزمة، أو منزَّل إلى مجلد التطبيق، أو غائب.
 * `downloaded` هي قائمة أسماء الملفات الموجودة فعلًا على الجهاز (تأتي من الطبقة الأصلية).
 */
export function adhanSoundState(
  rawName: string,
  downloaded: readonly string[] = [],
  bundled: readonly string[] = BUNDLED_RAW_NAMES,
): AdhanSoundState {
  if (!rawName) return 'missing';
  if (bundled.includes(rawName)) return 'bundled';
  if (downloaded.includes(rawName)) return 'downloaded';
  return 'missing';
}

/**
 * هل يمكن اختيار هذا الصوت للأذان الآن؟ الغائب يُرفض برسالة واضحة بدل إنشاء قناة ساكتة،
 * وتكبيرات العيد لا تُستخدم أذانًا عاديًا مهما كانت حالتها.
 */
export function checkAdhanSelectable(
  entry: Pick<AdhanCatalogEntry, 'rawName' | 'name'>,
  downloaded: readonly string[] = [],
  bundled: readonly string[] = BUNDLED_RAW_NAMES,
): AdhanAvailability {
  if (isEidTakbeer(entry.rawName)) {
    return {state: 'missing', reason: 'تكبيرات العيد تُشغَّل من شاشتها، وليست صوت أذان للصلوات.'};
  }
  const state = adhanSoundState(entry.rawName, downloaded, bundled);
  if (state === 'missing') {
    return {state, reason: `صوت «${entry.name}» غير منزَّل على هذا الجهاز. نزّله أولًا ثم اختره.`};
  }
  return {state};
}
