import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

// الجهاز الأصلي فقط يعرض لوحة المنبهات، فنُحاكيه حتى نرى مخرجاتها.
vi.mock('../../notifications/native-prayer-scheduler', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../../notifications/native-prayer-scheduler');
  return {
    ...actual,
    isNativePlatform: () => true,
    getActiveAdhanChannelInfo: () => ({adhanChannelId: 'adhan', generalChannelId: 'general'}),
    checkPermissions: async () => ({display: 'granted', exact: 'granted'}),
    ensureChannels: async () => undefined,
  };
});
vi.mock('../../lib/settings-opener', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../../lib/settings-opener');
  return {
    ...actual,
    isNativePlatform: () => true,
    getAndroidEnvironmentStatus: async () => null,
    getNativeRecomputeState: async () => null,
  };
});

import NativeAdhanPanel from './NativeAdhanPanel';

const render = (embedded?: boolean) =>
  renderToStaticMarkup(<NativeAdhanPanel onNotify={() => undefined} {...(embedded === undefined ? {} : {embedded})} />);

describe('NativeAdhanPanel inside the notifications screen (PR-13)', () => {
  it('keeps every native control when embedded', () => {
    const html = render(true);
    for (const label of ['تفعيل تنبيهات الأذان', 'إعادة جدولة', 'تجربة إشعار الأذان', 'إلغاء الكل']) {
      expect(html).toContain(label);
    }
  });

  it('drops the duplicated heading when embedded, keeps it when standalone', () => {
    expect(render(true)).not.toContain('<h3>تنبيهات الأذان</h3>');
    expect(render()).toContain('<h3>تنبيهات الأذان</h3>');
  });
});
