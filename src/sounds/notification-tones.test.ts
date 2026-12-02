import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {NOTIFICATION_TONES, findNotificationTone} from './notification-tones';
import {planSound} from '../notifications/sound-selection';
import {channelIdForRawSound, resolveNativeReminderChannel, soundExtra, GENERAL_CHANNEL_ID} from '../notifications/native-prayer-scheduler';

describe('نغمات التنبيه المرخّصة', () => {
  it('ثماني نغمات بمعرّفات وأسماء موارد صحيحة', () => {
    expect(NOTIFICATION_TONES).toHaveLength(8);
    expect(new Set(NOTIFICATION_TONES.map(t => t.soundId)).size).toBe(8);
    expect(new Set(NOTIFICATION_TONES.map(t => t.rawName)).size).toBe(8);
    for (const tone of NOTIFICATION_TONES) {
      expect(tone.soundId).toBe(`tone:${tone.id}`);
      // اسم مورد أندرويد: حروف صغيرة وأرقام وأندر سكور، ويبدأ بحرف.
      expect(tone.rawName).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(tone.rawName.startsWith('tone_')).toBe(true);
      expect(tone.fileName).toBe(`${tone.id}.ogg`);
      expect(tone.url).toBe(`/sounds/tones/${tone.fileName}`);
      expect(tone.durationSec).toBeGreaterThan(0);
    }
  });

  it('الشرطات في الـslug مش صالحة لمورد أندرويد، والاسم المولّد بيحوّلها لأندر سكور', () => {
    const withDash = NOTIFICATION_TONES.filter(t => t.id.includes('-'));
    expect(withDash.length).toBeGreaterThan(0);
    for (const tone of withDash) {
      expect(tone.rawName).toBe(`tone_${tone.id.replace(/-/g, '_')}`);
    }
  });

  it('النسبة على المقطعين CC BY-SA بس', () => {
    const credited = NOTIFICATION_TONES.filter(t => t.credit);
    expect(credited.map(t => t.id).sort()).toEqual(['salawat-ibrahimiyya', 'shahada']);
    for (const tone of credited) {
      expect(tone.credit!.author.length).toBeGreaterThan(0);
      expect(tone.credit!.licenseName).toMatch(/^CC BY-SA/);
      expect(tone.credit!.licenseUrl).toMatch(/^https:\/\/creativecommons\.org\//);
      expect(tone.credit!.sourceUrl).toMatch(/^https:\/\//);
    }
  });

  it('البحث يقبل معرّف الصوت أو الـid أو اسم المورد', () => {
    expect(findNotificationTone('tone:shahada')?.id).toBe('shahada');
    expect(findNotificationTone('shahada')?.id).toBe('shahada');
    expect(findNotificationTone('tone_shahada')?.id).toBe('shahada');
    expect(findNotificationTone('tone:missing')).toBeUndefined();
    expect(findNotificationTone(undefined)).toBeUndefined();
  });

  it('خطة التشغيل تفتح ملف الصوت، والمجهول يرجع لنغمة افتراضية بدل الصمت', () => {
    expect(planSound('tone:bismillah', [], 'builtin:soft')).toEqual({mode: 'file', id: 'tone:bismillah', url: '/sounds/tones/bismillah.ogg'});
    expect(planSound('tone:missing', [], 'builtin:soft')).toEqual({mode: 'tone', id: 'builtin:soft'});
  });

  it('الإشعارات المجدولة تستهدف قناة النغمة نفسها اللي الجافا بتعملها', () => {
    for (const tone of NOTIFICATION_TONES) {
      expect(resolveNativeReminderChannel(tone.soundId, GENERAL_CHANNEL_ID)).toBe(channelIdForRawSound(tone.rawName));
      expect(channelIdForRawSound(tone.rawName)).toBe(`al-rabbani-adhan-${tone.rawName}-v2`);
    }
  });

  it('وضع المنبه يبعت اسم المورد الأصلي للصوت', () => {
    expect(soundExtra('tone:allahu-akbar', true)).toEqual({rawSound: 'tone_allahu_akbar'});
    expect(soundExtra('tone:allahu-akbar', false)).toEqual({});
  });
});

// البند الورقي: الـmanifest وملفات الترخيص لازم يكونوا في الريبو نفسه، وأي تعديل على ملف صوت
// لازم يظهر في الـsha256 وإلا الاختبار يفشل.
describe('أثر الترخيص داخل الريبو (manifest + licenses)', () => {
  const root = 'public/sounds/tones';
  const manifest = JSON.parse(readFileSync(`${root}/manifest.json`, 'utf8')) as {
    count: number;
    items: {slug: string; file: string; sha256: string; license: string; license_url: string; source: string; author: string; license_text_file: string}[];
  };

  it('الـmanifest فيه الثمانية وكل واحد بمصدره وترخيصه', () => {
    expect(manifest.count).toBe(8);
    expect(manifest.items).toHaveLength(8);
    expect(manifest.items.map(item => item.slug).sort()).toEqual(
      ['allahu-akbar', 'bismillah', 'dua-between-sujud', 'dua-iftitah', 'salawat-ibrahimiyya', 'shahada', 'takbir-short', 'takbirat-al-ihram'],
    );
    for (const item of manifest.items) {
      expect(item.source).toMatch(/^https:\/\//);
      expect(item.license_url).toMatch(/^https?:\/\//);
      expect(item.license.length).toBeGreaterThan(3);
      expect(item.author.length).toBeGreaterThan(1);
    }
  });

  it('مسار file في الـmanifest بيشاور على مكان الملف الحقيقي في الريبو', () => {
    for (const item of manifest.items) {
      expect(item.file, item.slug).toBe(`public/sounds/tones/${item.slug}.ogg`);
      expect(existsSync(item.file), item.file).toBe(true);
    }
  });

  it('sha256 في الـmanifest يطابق الملفات المشحونة فعلاً', () => {
    for (const item of manifest.items) {
      const shipped = createHash('sha256').update(readFileSync(`${root}/${item.slug}.ogg`)).digest('hex');
      expect(shipped, item.slug).toBe(item.sha256);
    }
  });

  it('كل نغمة ليها ملف ترخيص صغير موجود في الريبو', () => {
    for (const item of manifest.items) {
      expect(existsSync(`${root}/${item.license_text_file}`), item.license_text_file).toBe(true);
      expect(readFileSync(`${root}/${item.license_text_file}`, 'utf8').length).toBeGreaterThan(200);
    }
  });
});
