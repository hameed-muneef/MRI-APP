// التاريخ الهجري وفق تقويم أم القرى، بحساب محلي كامل عبر Intl دون أي خدمة خارجية.
// ثبوت الشهر الرؤيتي قد يختلف بين البلدان؛ لذلك يعرض الهجري دائمًا بجوار الميلادي ولا يُعتمد عليه منفردًا.

// Names of the 12 Hijri months as the Umm al-Qura calendar formats them in Arabic (taken from a full-ICU engine).
const HIJRI_MONTHS=['محرم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
const HIJRI_MONTHS_EN=['Muharram','Safar','Rabi al-Awwal','Rabi al-Thani','Jumada al-Ula','Jumada al-Akhirah','Rajab','Shaban','Ramadan','Shawwal','Dhul Qadah','Dhul Hijjah'];

type Formatters={text:Intl.DateTimeFormat;numeric:Intl.DateTimeFormat};
const formatters=((): Formatters|undefined=>{
  try{
    const text=new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura-nu-latn',{day:'numeric',month:'long'});
    const numeric=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',{month:'numeric'});
    // Old system WebViews may ignore the calendar and format Gregorian. Only use the engine when it really applies Umm al-Qura.
    if(text.resolvedOptions().calendar!=='islamic-umalqura'||numeric.resolvedOptions().calendar!=='islamic-umalqura')return undefined;
    return {text,numeric};
  }catch{return undefined}
})();

// يقبل كائن Date أو نصًا ميلاديًا بصيغة YYYY-MM-DD أو رقمًا زمنيًا، ويعيد نصًا عربيًا أو إنجليزيًا أو undefined عند التعذر.
function resolveDefaultLocale():'ar'|'en'{
  if(typeof document!=='undefined'&&document.documentElement?.lang==='en')return 'en';
  try{
    if(typeof window!=='undefined'&&window.localStorage?.getItem('rb.locale.v1')==='en')return 'en';
  }catch{/* ignore */}
  return 'ar';
}

export function hijriDate(date:Date|string|number=new Date(),locale:'ar'|'en'=resolveDefaultLocale()):string|undefined{
  try{
    const parsed=date instanceof Date?date:typeof date==='number'?new Date(date):new Date(`${date}T12:00:00`);
    if(!formatters||!Number.isFinite(parsed.getTime()))return undefined;
    const parts=formatters.text.formatToParts(parsed);
    const day=parts.find(part=>part.type==='day')?.value;
    const month=parts.find(part=>part.type==='month')?.value;
    if(!day||!month)return undefined;
    if(locale==='en'){
      const idx=HIJRI_MONTHS.indexOf(month);
      if(idx>=0)return `${day} ${HIJRI_MONTHS_EN[idx]}`;
      const number=Number(formatters.numeric.format(parsed));
      const nameEn=HIJRI_MONTHS_EN[number-1];
      return Number.isInteger(number)&&nameEn?`${day} ${nameEn}`:undefined;
    }
    // Chrome 69-class engines apply the calendar correctly but fall back to GREGORIAN month names by index (month 6 shows
    // "يونيو"). The day and month number are right, so when the engine's name is not a Hijri month, name it from the number.
    if(HIJRI_MONTHS.includes(month))return formatters.text.format(parsed);
    const number=Number(formatters.numeric.format(parsed));
    const name=HIJRI_MONTHS[number-1];
    return Number.isInteger(number)&&name?`${day} ${name}`:undefined;
  }catch{return undefined}
}
