// تكبيرات العيد مقاطع قصيرة تُشغَّل كتنبيه، لكن الجدولة الأصلية بتحلّ الأذان بـfindOrdinaryAdhan
// اللي بيرجّع undefined للتكبيرات بقصد — فاختيارها في تذكير/مهمة/عام كان بيقع على القناة العامة
// بصمت (المستخدم يختار تكبيرات ويسمع صوت تاني). الحل: تخفيتها من المنتقيات دي زي منتقي الصلاة.
import {readFileSync} from 'node:fs';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {EID_TAKBEERAT_SOUNDS, findOrdinaryAdhan} from '../../sounds/adhan-catalog';
import {SoundSelectField} from './SoundPanel';

const render = (hideTakbeer?: boolean) => renderToStaticMarkup(
  <SoundSelectField value="" onChange={() => {}} hideTakbeer={hideTakbeer}/>,
);

describe('التكبيرات في منتقيات الصوت', () => {
  it('الجدولة الأصلية متحلّهاش كأذان عادي (سبب المشكلة)', () => {
    for (const sound of EID_TAKBEERAT_SOUNDS) {
      expect(findOrdinaryAdhan(sound.soundId)).toBeUndefined();
      expect(findOrdinaryAdhan(sound.rawName)).toBeUndefined();
    }
  });

  it('hideTakbeer تشيل خيارات التكبيرات من القائمة', () => {
    expect(render()).toContain('takbeer:eid');
    const html = render(true);
    for (const sound of EID_TAKBEERAT_SOUNDS) expect(html).not.toContain(sound.soundId);
    expect(html).not.toContain('تكبيرات');
  });

  it('كل منتقي صوت خارج منتقي الصلاة بيستبعد التكبيرات', () => {
    for (const file of ['RemindersPanel.tsx', 'TaskNotificationsPanel.tsx', 'GeneralNotifications.tsx']) {
      const source = readFileSync(new URL(file, import.meta.url), 'utf8');
      const usages = source.split('<SoundSelectField').slice(1);
      expect(usages.length, file).toBeGreaterThan(0);
      for (const usage of usages) {
        const block = usage.slice(0, usage.indexOf('/>'));
        expect(block, `${file} لازم تمرّر hideTakbeer`).toContain('hideTakbeer');
      }
    }
  });
});
