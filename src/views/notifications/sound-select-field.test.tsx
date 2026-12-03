import {readFileSync} from 'node:fs';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {NOTIFICATION_TONES} from '../../sounds/notification-tones';
import {SoundSelectField} from './SoundPanel';

const render = (showTones?: boolean) => renderToStaticMarkup(
  <SoundSelectField value="" onChange={() => {}} showTones={showTones}/>,
);

describe('SoundSelectField — النغمات الإسلامية الأصلية', () => {
  it('تعرض النغمات الإسلامية الست في المنتقي العادي وتُبقي الأقسام الأخرى', () => {
    const html = render();
    expect(NOTIFICATION_TONES).toHaveLength(6);
    for (const tone of NOTIFICATION_TONES) expect(html).toContain(`value="${tone.soundId}"`);
    expect(html).toContain('نغمات إسلامية');
    expect(html).not.toContain('نغمات التنبيه المرخّصة');
    expect(html).toContain('أذان');
    expect(html).toContain('نغمات عامة');
  });

  it('تستبعد النغمات القصيرة لما showTones={false} (صوت الصلاة)', () => {
    const html = render(false);
    expect(html).not.toContain('tone:');
    expect(html).not.toContain('نغمات إسلامية');
    expect(html).toContain('أذان');
    expect(html).toContain('نغمات عامة');
  });

  it('منتقي «صوت الصلاة» في PrayerNotifications يستبعدها', () => {
    const prayer = readFileSync('src/views/notifications/PrayerNotifications.tsx', 'utf8');
    const usages = prayer.split('<SoundSelectField').slice(1);
    expect(usages.length).toBeGreaterThan(0);
    for (const usage of usages) {
      const block = usage.slice(0, usage.indexOf('/>'));
      expect(block).toContain('showTones={false}');
    }
  });

  it('لا تحتوي على الأذانات المحذوفة', () => {
    const html = render();
    for (const removed of ['hadrawi', 'zubaidi', 'fajr_malmo', 'istanbul', 'shalqar', 'classic', 'ghana', 'casablanca', 'eid_malmo']) {
      expect(html).not.toContain(removed);
    }
  });
});
