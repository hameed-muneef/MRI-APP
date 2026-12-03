/**
 * أرقام الواجهة لاتينية (0-9) في كل التطبيق: الأوقات والتواريخ والعدادات والمدد وأرقام المهام.
 * الأرقام العربية-الهندية (٠-٩) تبقى فقط لنص القرآن وأرقام الصفحات، ومسؤوليتها في quran/content.ts.
 */
export const UI_NUMBER_LOCALE = 'ar-EG-u-nu-latn';

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';

/** يحوّل أي أرقام عربية-هندية في النص إلى لاتينية، ويترك أي شيء آخر كما هو. */
export const toLatinDigits = (value: string | number): string =>
  String(value).replace(/[٠-٩]/g, digit => String(ARABIC_INDIC.indexOf(digit)));
