// نغمات التنبيه المرخّصة مقاطع قصيرة (2–6 ثوانٍ) تُشغَّل كصوت إشعار، فمش منطقية كصوت صلاة.
// منتقي «صوت الصلاة» في PrayerNotifications لازم يستبعدها (showTones={false})، وباقي المنتقيات تفضل فيها.
import {readFileSync} from 'node:fs';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {NOTIFICATION_TONES} from '../../sounds/notification-tones';
import {SoundSelectField} from './SoundPanel';

const render = (showTones?: boolean) => renderToStaticMarkup(
  <SoundSelectField value="" onChange={() => {}} showTones={showTones}/>,
);

describe('SoundSelectField — نغمات التنبيه المرخّصة', () => {
  it('تعرض النغمات الثماني في المنتقي العادي (تذكيرات/مهام/عام)', () => {
    const html = render();
    expect(NOTIFICATION_TONES).toHaveLength(8);
    for (const tone of NOTIFICATION_TONES) expect(html).toContain(`value="${tone.soundId}"`);
    expect(html).toContain('نغمات التنبيه المرخّصة');
  });

  it('تستبعدها بالكامل لما showTones={false} (صوت الأذان)', () => {
    const html = render(false);
    expect(html).not.toContain('tone:');
    expect(html).not.toContain('نغمات التنبيه المرخّصة');
    // باقي الأقسام زي ما هي
    expect(html).toContain('أذان');
    expect(html).toContain('نغمات عامة');
  });

  it('منتقي «صوت الصلاة» في PrayerNotifications هو الوحيد اللي بيستبعدها', () => {
    const prayer = readFileSync('src/views/notifications/PrayerNotifications.tsx', 'utf8');
    const usages = prayer.split('<SoundSelectField').slice(1);
    expect(usages.length).toBeGreaterThan(0);
    for (const usage of usages) {
      const block = usage.slice(0, usage.indexOf('/>'));
      expect(block).toContain('showTones={false}');
    }
  });
});
