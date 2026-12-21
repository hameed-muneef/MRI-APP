// The location layer stores a ready-made Arabic message in app state. The UI localizes it at
// render time, so switching language updates the banner immediately instead of leaving a
// message stuck in the previous language.
const PAIRS: ReadonlyArray<readonly [string, string]> = [
  [
    'لم يُسمح بالوصول للموقع. يمكنك السماح به أو اختيار مدينتك يدويًا.',
    'Location access was not granted. You can allow it or choose your city manually.',
  ],
  [
    'لم يُسمح بالوصول للموقع. يمكنك اختيار مدينتك يدويًا.',
    'Location access was not granted. You can choose your city manually.',
  ],
  [
    'تعذر تحديد موقعك. تحقق من تفعيل GPS ثم أعد المحاولة.',
    'Could not determine your location. Check that GPS is on, then try again.',
  ],
  [
    'تعذر تحديد موقعك. تحقق من GPS ثم أعد المحاولة.',
    'Could not determine your location. Check that GPS is on, then try again.',
  ],
  ['انتهت مهلة تحديد الموقع. أعد المحاولة.', 'Locating your position timed out. Please try again.'],
  ['تعذر تحديد موقعك.', 'Could not determine your location.'],
  ['تحديد الموقع غير مدعوم في هذا المتصفح.', 'Geolocation is not supported in this browser.'],
  ['تحديد الموقع يتطلب اتصالًا آمنًا (HTTPS).', 'Geolocation requires a secure connection (HTTPS).'],
  [
    'تم رفض إذن الموقع. يمكنك فتح الإعدادات لتفعيله أو اختيار دولة ومدينة يدويًا.',
    'Location permission was denied. Open Settings to enable it or choose a country and city manually.',
  ],
  [
    'تعذر تحميل بيانات المساجد. تأكد من سلامة ملفات البيانات ثم أعد المحاولة.',
    'Could not load mosque data. Please check your connection or data files and try again.',
  ],
  [
    'حجب المتصفح المضمّن الوصول المباشر إلى GPS.',
    'The embedded browser blocked direct GPS access.',
  ],
];

const MAP = new Map(PAIRS);

export function localizeLocationMessage(message: string, isEn: boolean): string {
  if (!isEn || !message) return message;
  return MAP.get(message) ?? message;
}
