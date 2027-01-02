import type {ReactNode} from 'react';
import {BookOpen, FileText, Headphones, Landmark, MapPin, Scale} from 'lucide-react';
import {BUNDLED_ADHAN_SOUNDS, EID_TAKBEERAT_SOUNDS} from '../../sounds/adhan-catalog';
import {NOTIFICATION_TONES} from '../../sounds/notification-tones';
import {useLocale} from '../../i18n/locale';

type LicenseItem = {
  title: string;
  body: string;
  links?: {label: string; url: string}[];
};

function LicenseSection({icon, title, items, dir}: {icon: ReactNode; title: string; items: LicenseItem[]; dir: 'ltr' | 'rtl'}) {
  return (
    <section className="panel license-section" dir={dir}>
      <h2>{icon} {title}</h2>
      {items.map(item => (
        <div className="license-item" key={item.title}>
          <h3>{item.title}</h3>
          <p className="muted small">{item.body}</p>
          {item.links && item.links.length > 0 && (
            <p className="license-links small">
              {item.links.map(link => (
                <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a>
              ))}
            </p>
          )}
        </div>
      ))}
    </section>
  );
}

export default function LicensesView() {
  const isEn = useLocale() === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const recordings = [...BUNDLED_ADHAN_SOUNDS, ...EID_TAKBEERAT_SOUNDS].filter(sound => sound.credit);
  const privateRecordings = [...BUNDLED_ADHAN_SOUNDS, ...EID_TAKBEERAT_SOUNDS].filter(sound => !sound.credit);
  const thirdPartyTones = NOTIFICATION_TONES.filter(tone => !tone.isOriginal);
  const creditedTones = thirdPartyTones.filter(tone => tone.credit);
  const publicDomainTones = thirdPartyTones.filter(tone => !tone.credit);
  return (
    <div className="settings-hub licenses-view" dir={dir}>
      <div className="page-intro">
        <span className="eyebrow">{isEn ? 'Transparency & Sources' : 'الشفافية والمصادر'}</span>
        <h1>{isEn ? 'Licenses & Attributions' : 'التراخيص والمصادر'}</h1>
        <p className="muted">{isEn ? 'Content, datasets, fonts, and audio recordings powering the app, along with their licenses and sources.' : 'المحتوى والبيانات والتسجيلات التي يعتمد عليها التطبيق، وتراخيصها ومصادرها.'}</p>
      </div>

      <LicenseSection
        dir={dir}
        icon={<BookOpen size={18}/>}
        title={isEn ? 'Noble Quran' : 'القرآن الكريم'}
        items={isEn ? [
          {
            title: 'Mushaf Text',
            body: 'King Fahd Glorious Quran Printing Complex (Hafs an Asim, Uthmani Script, v3.0), verified against the Tanzil Project text (CC BY 3.0).',
            links: [
              {label: 'King Fahd Complex', url: 'https://qurancomplex.gov.sa'},
              {label: 'tanzil.net', url: 'https://tanzil.net'},
              {label: 'CC BY 3.0 License', url: 'https://creativecommons.org/licenses/by/3.0/'},
            ],
          },
          {
            title: 'Uthmani Script Font',
            body: 'KFGQPC HAFS Uthmanic Script font by the King Fahd Glorious Quran Printing Complex.',
            links: [{label: 'King Fahd Complex', url: 'https://qurancomplex.gov.sa'}],
          },
          {
            title: 'Mushaf Line Breaks',
            body: 'Page line layout data from Quran.com API v4.',
            links: [{label: 'Quran.com API', url: 'https://api-docs.quran.com'}],
          },
          {
            title: 'Audio Recitations',
            body: 'Recitations are streamed online via mp3quran.net; rights belong to their respective reciters.',
            links: [{label: 'mp3quran.net', url: 'https://mp3quran.net'}],
          },
        ] : [
          {
            title: 'نص المصحف',
            body: 'نص المصحف: مجمع الملك فهد لطباعة المصحف الشريف (حفص عن عاصم، الرسم العثماني، الإصدار 3.0). تم التحقق منه بمقارنته بنص مشروع Tanzil (CC BY 3.0).',
            links: [
              {label: 'مجمع الملك فهد', url: 'https://qurancomplex.gov.sa'},
              {label: 'tanzil.net', url: 'https://tanzil.net'},
              {label: 'رخصة CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/'},
            ],
          },
          {
            title: 'الخط العثماني',
            body: 'خط KFGQPC HAFS Uthmanic Script من مجمع الملك فهد لطباعة المصحف الشريف.',
            links: [{label: 'مجمع الملك فهد', url: 'https://qurancomplex.gov.sa'}],
          },
          {
            title: 'فواصل أسطر المصحف',
            body: 'ترتيب الأسطر في صفحات المصحف من Quran.com API v4.',
            links: [{label: 'Quran.com API', url: 'https://api-docs.quran.com'}],
          },
          {
            title: 'التلاوات الصوتية',
            body: 'تُبث التلاوات عبر الإنترنت من خوادم mp3quran.net، وحقوقها لقرّائها.',
            links: [{label: 'mp3quran.net', url: 'https://mp3quran.net'}],
          },
        ]}
      />

      <LicenseSection
        dir={dir}
        icon={<FileText size={18}/>}
        title={isEn ? 'Tafsir, Translations & Word Meanings' : 'التفاسير والترجمات ومعاني الكلمات'}
        items={isEn ? [
          {
            title: 'Tafsir & Translations',
            body: 'Tafsir editions (including Al-Tafsir Al-Muyassar) and English translations via Quran.com API v4.',
            links: [{label: 'Quran.com API', url: 'https://api-docs.quran.com'}],
          },
          {
            title: 'Word Meanings',
            body: 'Arabic word meanings from Tafsir Center for Quranic Studies (tafsir.net) — bundled offline under CC BY 4.0 with formatting adaptations.',
            links: [
              {label: 'tafsir.net', url: 'https://tafsir.net'},
              {label: 'CC BY 4.0 License', url: 'https://creativecommons.org/licenses/by/4.0/'},
            ],
          },
        ] : [
          {
            title: 'التفاسير والترجمات',
            body: 'التفاسير (ومنها التفسير الميسر) والترجمات عبر Quran.com API v4 (إصدار النص غير محدد من المزود).',
            links: [{label: 'Quran.com API', url: 'https://api-docs.quran.com'}],
          },
          {
            title: 'معاني الكلمات',
            body: 'معاني الكلمات من مركز تفسير للدراسات القرآنية (tafsir.net) — بيانات مدمجة على الجهاز بترخيص CC BY 4.0 مع تكييف التنسيق؛ وهي شروح عربية قد تتضمن ملاحظات نحوية وليست ترجمة آلية كلمة بكلمة.',
            links: [
              {label: 'tafsir.net', url: 'https://tafsir.net'},
              {label: 'رخصة CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/'},
            ],
          },
        ]}
      />

      <LicenseSection
        dir={dir}
        icon={<Landmark size={18}/>}
        title={isEn ? 'Hadith & Adhkar' : 'الأحاديث والأذكار'}
        items={isEn ? [
          {
            title: 'Hadith Collections',
            body: 'Sahih al-Bukhari and Sahih Muslim texts are bundled from fawazahmed0/hadith-api (repository license: Unlicense), with a related HuggingFace dataset (CC0 1.0). The classical matn of Bukhari and Muslim is public domain, but the rights to the digital edition and its chain of transmission are unverified: the repository author states the Arabic text came from sunnah.com, and no permission from that site was obtained. The repository license may not cover everything in this digital edition. The Arabic source files also omit narrator chains and grading verdicts.',
            links: [
              {label: 'hadith-api repo (Unlicense)', url: 'https://github.com/fawazahmed0/hadith-api'},
              {label: 'HuggingFace dataset (CC0)', url: 'https://huggingface.co/datasets/fawazahmed0/hadith-data'},
              {label: 'sunnah.com', url: 'https://sunnah.com'},
            ],
          },
          {
            title: 'Adhkar (Hisn al-Muslim)',
            body: 'Hisn al-Muslim by Sheikh Saeed al-Qahtani. Bundled from Islamic-Pro-azkar-API by Yousef I. M. Asalya (MIT License). Audio recited by Hamad al-Duraihim.',
            links: [
              {label: 'Repository', url: 'https://github.com/YousefAsalya/Islamic-Pro-azkar-API'},
              {label: 'MIT License', url: 'https://raw.githubusercontent.com/YousefAsalya/Islamic-Pro-azkar-API/main/LICENSE'},
            ],
          },
        ] : [
          {
            title: 'الأحاديث',
            body: 'نصوص صحيح البخاري وصحيح مسلم من مستودع fawazahmed0/hadith-api المنشور برخصة Unlicense (ملك عام)، ونسخة البيانات على HuggingFace بطاقة رخصتها CC0 1.0. متن البخاري ومسلم نفسه ملك عام. أما الطبعة الرقمية المستخدمة وسلسلة مصدرها فغير موثقة: يذكر صاحب المستودع أن النص العربي مصدره موقع sunnah.com، ولم نحصل على إذن منه. رخصة المستودع قد لا تغطي كل ما في هذه الطبعة الرقمية.',
            links: [
              {label: 'مستودع hadith-api (Unlicense)', url: 'https://github.com/fawazahmed0/hadith-api'},
              {label: 'بيانات HuggingFace (CC0)', url: 'https://huggingface.co/datasets/fawazahmed0/hadith-data'},
              {label: 'sunnah.com (المصدر المذكور)', url: 'https://sunnah.com'},
            ],
          },
          {
            title: 'الأذكار',
            body: 'حصن المسلم للشيخ سعيد القحطاني. البيانات المدمجة من مجموعة Islamic-Pro-azkar-API لـ Yousef I. M. Asalya بترخيص MIT، والأذكار نصوص دعاء وذكر وليست فتوى. الصوت بصوت حمد الدريهم ويُبث عبر الإنترنت من المستودع نفسه.',
            links: [
              {label: 'المستودع', url: 'https://github.com/YousefAsalya/Islamic-Pro-azkar-API'},
              {label: 'رخصة MIT', url: 'https://raw.githubusercontent.com/YousefAsalya/Islamic-Pro-azkar-API/main/LICENSE'},
            ],
          },
        ]}
      />

      <LicenseSection
        dir={dir}
        icon={<MapPin size={18}/>}
        title={isEn ? 'Mosques Data & Live Streams' : 'بيانات المساجد والبث المباشر'}
        items={isEn ? [
          {
            title: 'Mosque Locations',
            body: 'Mosque data combines multiple sources including OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0), Wikidata (CC0), and Overture Maps (CDLA-Permissive-2.0). Coverage may be incomplete.',
            links: [
              {label: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright'},
              {label: 'ODbL 1.0 License', url: 'https://opendatacommons.org/licenses/odbl/'},
              {label: 'Wikidata (CC0)', url: 'https://www.wikidata.org'},
              {label: 'CDLA-Permissive-2.0', url: 'https://cdla.dev/permissive-2-0/'},
              {label: 'Mosques dataset (ODbL)', url: 'https://github.com/hameed-muneef/MRI-APP/releases/tag/mosques-data-2026-12-01'},
            ],
          },
          {
            title: 'Haramain Live Streams',
            body: 'Quran TV (Makkah) and Sunnah TV (Madinah) streamed online from the Saudi Broadcasting Authority (Aloula).',
            links: [{label: 'aloula.sba.sa', url: 'https://aloula.sba.sa'}],
          },
        ] : [
          {
            title: 'مواقع المساجد',
            body: 'تتضمن بيانات المساجد بيانات من مصادر متعددة، منها OpenStreetMap (© مساهمو OpenStreetMap) وويكي بيانات (CC0) وOverture (CDLA-Permissive-2.0). الأجزاء المشتقة من OpenStreetMap متاحة تحت ODbL 1.0. قد تكون البيانات غير مكتملة.',
            links: [
              {label: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright'},
              {label: 'رخصة ODbL 1.0', url: 'https://opendatacommons.org/licenses/odbl/'},
              {label: 'ويكي بيانات (CC0)', url: 'https://www.wikidata.org'},
              {label: 'رخصة CDLA-Permissive-2.0', url: 'https://cdla.dev/permissive-2-0/'},
              {label: 'ملفات المساجد (ODbL)', url: 'https://github.com/hameed-muneef/MRI-APP/releases/tag/mosques-data-2026-12-01'},
            ],
          },
          {
            title: 'البث المباشر من الحرمين',
            body: 'قناتا القرآن الكريم والسنة النبوية من الهيئة السعودية للبث (منصة العولا)، وتُبثان عبر الإنترنت.',
            links: [{label: 'aloula.sba.sa', url: 'https://aloula.sba.sa'}],
          },
        ]}
      />

      <LicenseSection
        dir={dir}
        icon={<Scale size={18}/>}
        title={isEn ? 'Fonts, Icons & Open-Source Libraries' : 'الخطوط والأيقونات ومكتبات البرمجيات'}
        items={isEn ? [
          {
            title: 'Cairo & Amiri Fonts',
            body: 'Cairo font (© Cairo Project, 2009) and Amiri font (© Amiri Project, 2010–2017) under SIL Open Font License 1.1.',
            links: [
              {label: 'Cairo Project', url: 'https://github.com/Gue3bara/Cairo'},
              {label: 'Amiri Project', url: 'https://github.com/aliftype/amiri'},
              {label: 'OFL 1.1 License', url: 'https://openfontlicense.org'},
            ],
          },
          {
            title: 'Icons',
            body: 'Interface icons by Lucide under the ISC License.',
            links: [{label: 'lucide.dev', url: 'https://lucide.dev/license'}],
          },
          {
            title: 'Open-Source Libraries',
            body: 'React, Capacitor, Supabase JS, and Zod under MIT. hls.js and geomagnetism under Apache-2.0.',
            links: [
              {label: 'MIT', url: 'https://opensource.org/license/mit'},
              {label: 'Apache-2.0', url: 'https://www.apache.org/licenses/LICENSE-2.0'},
              {label: 'ISC', url: 'https://opensource.org/license/isc-license-txt'},
            ],
          },
        ] : [
          {
            title: 'خطا Cairo وAmiri',
            body: 'خط Cairo (حقوق مشروع Cairo، 2009) وخط Amiri (حقوق مشروع Amiri، 2010-2017) بترخيص SIL Open Font License 1.1. الملفات كما نُشرت دون تعديل، ونص الرخصة مرفق مع الخطوط.',
            links: [
              {label: 'مشروع Cairo', url: 'https://github.com/Gue3bara/Cairo'},
              {label: 'مشروع Amiri', url: 'https://github.com/aliftype/amiri'},
              {label: 'رخصة OFL 1.1', url: 'https://openfontlicense.org'},
            ],
          },
          {
            title: 'الأيقونات',
            body: 'أيقونات الواجهة من مكتبة Lucide بترخيص ISC.',
            links: [{label: 'lucide.dev', url: 'https://lucide.dev/license'}],
          },
          {
            title: 'مكتبات مفتوحة المصدر',
            body: 'React وCapacitor وSupabase JS وZod بترخيص MIT. hls.js وgeomagnetism بترخيص Apache-2.0.',
            links: [
              {label: 'MIT', url: 'https://opensource.org/license/mit'},
              {label: 'Apache-2.0', url: 'https://www.apache.org/licenses/LICENSE-2.0'},
              {label: 'ISC', url: 'https://opensource.org/license/isc-license-txt'},
            ],
          },
        ]}
      />

      <LicenseSection
        dir={dir}
        icon={<Scale size={18}/>}
        title={isEn ? 'Original Artwork, Logos & Tones' : 'الخلفيات والشعارات والنغمات الأصلية'}
        items={isEn ? [
          {
            title: 'Original In-House Creations',
            body: 'App backgrounds, themes, logos, icons, and built-in Islamic notification tones are original works created specifically for Al-Rabbaniyyun.',
          },
        ] : [
          {
            title: 'من عمل صاحب التطبيق',
            body: 'خلفيات التطبيق (ومنها خلفيات 2026 وخلفيات الثيم المدفوع) وشعارات التطبيق وأيقوناته، وكذلك النغمات الإسلامية المدمجة للتنبيهات، هي أعمال أصلية مُنتَجة ومولَّدة خصيصًا لهذا التطبيق وليست مأخوذة من أي مصدر خارجي.',
          },
        ]}
      />

      <section className="panel license-section" dir={dir}>
        <h2><Headphones size={18}/> {isEn ? 'Licensed Adhan Recordings' : 'تسجيلات الأذان المرخّصة'}</h2>
        <p className="muted small">
          {isEn
            ? 'The following recordings come from Wikimedia Commons under documented open licenses. Full license texts are bundled with the audio files.'
            : 'التسجيلات التالية من ويكيميديا كومنز برخص مفتوحة موثقة لكل تسجيل. النص الكامل للرخص مرفق داخل التطبيق بجانب ملفات الصوت.'}
        </p>
        <ul className="license-recordings">
          {recordings.map(sound => (
            <li key={sound.soundId}>
              <strong>{sound.name}</strong>: "{sound.credit!.title}" — {sound.credit!.author},{' '}
              <a href={sound.credit!.licenseUrl} target="_blank" rel="noopener noreferrer">{sound.credit!.licenseName}</a>,{' '}
              <a href={sound.credit!.sourceUrl} target="_blank" rel="noopener noreferrer">{isEn ? 'Source' : 'المصدر'}</a>. {sound.credit!.changes}
            </li>
          ))}
        </ul>
        {recordings.some(sound => sound.credit?.licenseName.includes('BY-SA')) && (
          <p className="muted small">
            <Scale size={13}/> {isEn
              ? 'Recordings licensed under CC BY-SA 4.0 are subject to ShareAlike; full license text is available via the links above.'
              : 'تخضع التسجيلات المرخّصة برخصة CC BY-SA 4.0 لشرط المشاركة بالمثل، ونص الرخصة متاح من روابط الاعتماد أعلاه.'}
          </p>
        )}
      </section>

      <section className="panel license-section private-recordings" dir={dir}>
        <h2><Headphones size={18}/> {isEn ? 'Private Recordings' : 'تسجيلات خاصة'}</h2>
        <p className="muted small">{isEn ? 'The following recordings are private recordings listed here for transparency.' : 'التسجيلات التالية تسجيلات خاصة، مُدرجة هنا للشفافية.'}</p>
        <ul className="license-recordings">
          {privateRecordings.map(sound => (
            <li key={sound.soundId}><strong>{sound.name}</strong></li>
          ))}
        </ul>
      </section>

      {thirdPartyTones.length > 0 && (
        <section className="panel license-section" dir={dir}>
          <h2><Headphones size={18}/> {isEn ? 'Licensed Notification Tones' : 'نغمات التنبيه المرخّصة'}</h2>
          <p className="muted small">
            {isEn
              ? 'Short tones used for notifications, each under its documented license, format-converted and peak-normalized.'
              : 'نغمات قصيرة تُشغَّل كصوت إشعار، كل واحدة بترخيصها الموثّق وقت الإضافة. الملفات بترخيصها الأصلي بعد تحويل الصيغة وتوحيد الذروة.'}
          </p>
          <ul className="license-recordings">
            {creditedTones.map(tone => (
              <li key={tone.soundId}>
                <strong>{tone.name}</strong>: "{tone.credit!.title}" — {tone.credit!.author},{' '}
                <a href={tone.credit!.licenseUrl} target="_blank" rel="noopener noreferrer">{tone.credit!.licenseName}</a>,{' '}
                <a href={tone.credit!.sourceUrl} target="_blank" rel="noopener noreferrer">{isEn ? 'Source' : 'المصدر'}</a>. {tone.credit!.changes}
              </li>
            ))}
            {publicDomainTones.length > 0 && (
              <li>
                <strong>{isEn ? `Others (${publicDomainTones.map(tone => tone.name).join(', ')})` : `الباقي (${publicDomainTones.map(tone => tone.name).join('، ')})`}</strong>:{' '}
                {isEn ? 'Released under CC0 / Public Domain Dedication. ' : 'مرفوعة برخصة CC0 / Public Domain Dedication، فلا تحتاج نسبة. '}
                <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener noreferrer">{isEn ? 'License text' : 'نص الرخصة'}</a>.
              </li>
            )}
          </ul>
          <p className="muted small">
            <Scale size={13}/> {isEn
              ? 'Clips licensed under CC BY-SA are subject to ShareAlike; full license text is available via the links above.'
              : 'المقطعان المرخّصان بـCC BY-SA يخضعان لشرط المشاركة بالمثل، ونص الرخصة الكامل متاح من روابط الاعتماد أعلاه.'}
          </p>
        </section>
      )}
    </div>
  );
}
