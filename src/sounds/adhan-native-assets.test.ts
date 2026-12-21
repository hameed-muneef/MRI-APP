// عقد بين كتالوج الأصوات في JS والملفات اللي بتوصل فعلًا للتطبيق الأصلي.
// لو صوت معروض في المنتقي مش موجود في res/raw أو اسمه مش في ALLOWED_ADHAN_RAW_NAMES،
// أندرويد بيرجع للصوت الافتراضي بصمت (المستخدم يختار أذان ويسمع الملا). الاختبار ده بيمنع تكرارها.
import {createHash} from 'node:crypto';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {BUNDLED_ADHAN_SOUNDS, EID_TAKBEERAT_SOUNDS} from './adhan-catalog';
import {NOTIFICATION_TONES} from './notification-tones';

const RAW_DIR = 'android/app/src/main/res/raw';
const JAVA = readFileSync('android/app/src/main/java/com/alrabbaniyoon/app/NativeAdhanStore.java', 'utf8');
const KEEP = readFileSync(`${RAW_DIR}/keep.xml`, 'utf8');

const sha256 = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

function allowedRawNames(): Set<string> {
  const block = /ALLOWED_ADHAN_RAW_NAMES\s*=\s*new HashSet<>\(Arrays\.asList\(([\s\S]*?)\)\);/.exec(JAVA);
  if (!block) throw new Error('ALLOWED_ADHAN_RAW_NAMES not found in NativeAdhanStore.java');
  return new Set([...block[1].matchAll(/"([a-z0-9_]+)"/g)].map(match => match[1]));
}

function keptRawPatterns(): string[] {
  const attr = /tools:keep="([^"]+)"/.exec(KEEP);
  if (!attr) throw new Error('tools:keep not found in keep.xml');
  return attr[1].split(',').map(entry => entry.trim());
}

function isKept(rawName: string): boolean {
  return keptRawPatterns().some(pattern => {
    const name = pattern.replace(/^@raw\//, '');
    return name === rawName || (name.endsWith('*') && rawName.startsWith(name.slice(0, -1)));
  });
}

const voices = [
  ...BUNDLED_ADHAN_SOUNDS.map(entry => ({...entry, group: 'أذان'})),
  ...EID_TAKBEERAT_SOUNDS.map(entry => ({...entry, group: 'تكبيرات'})),
];

describe('أصوات الأذان والتكبيرات: الكتالوج ↔ res/raw ↔ Java ↔ keep.xml', () => {
  it('كل صوت في الكتالوج له ملف في res/raw بنفس الاسم', () => {
    for (const voice of voices) {
      const rawPath = `${RAW_DIR}/${voice.rawName}.ogg`;
      expect(existsSync(rawPath), `${voice.group}: ${voice.rawName} → ${rawPath}`).toBe(true);
    }
  });

  it('ملف res/raw مطابق بايت ببايت للملف اللي بيشغّله الويب', () => {
    for (const voice of voices) {
      const webPath = `public/sounds/adhan/${voice.fileName}`;
      expect(existsSync(webPath), webPath).toBe(true);
      expect(sha256(`${RAW_DIR}/${voice.rawName}.ogg`), voice.rawName).toBe(sha256(webPath));
    }
  });

  it('اسم كل صوت مسموح في الجانب الأصلي (وإلا أندرويد بيرجع للافتراضي بصمت)', () => {
    const allowed = allowedRawNames();
    for (const voice of voices) {
      expect(allowed.has(voice.rawName), `${voice.group}: ${voice.rawName} مش في ALLOWED_ADHAN_RAW_NAMES`).toBe(true);
    }
  });

  it('كل صوت محمي من shrinkResources في keep.xml', () => {
    for (const voice of voices) {
      expect(isKept(voice.rawName), `${voice.rawName} مش مغطّى في keep.xml`).toBe(true);
    }
  });

  it('نغمات التنبيه المرخّصة بنفس العقد (ملف + اسم مسموح + keep)', () => {
    const allowed = allowedRawNames();
    for (const tone of NOTIFICATION_TONES) {
      expect(existsSync(`${RAW_DIR}/${tone.rawName}.ogg`), tone.rawName).toBe(true);
      expect(sha256(`${RAW_DIR}/${tone.rawName}.ogg`), tone.rawName).toBe(sha256(`public${tone.url}`));
      expect(allowed.has(tone.rawName), tone.rawName).toBe(true);
      expect(isKept(tone.rawName), tone.rawName).toBe(true);
    }
  });

  it('مفيش ملف صوت في res/raw خارج الكتالوج (ما عدا reminder_tone)', () => {
    const catalogNames = new Set([...voices.map(v => `${v.rawName}.ogg`), ...NOTIFICATION_TONES.map(t => `${t.rawName}.ogg`)]);
    const orphans = readdirSync(RAW_DIR)
      .filter(name => name.endsWith('.ogg') && name !== 'reminder_tone.ogg' && !catalogNames.has(name));
    expect(orphans).toEqual([]);
  });
});
