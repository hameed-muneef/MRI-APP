import {test,expect} from '@playwright/test';

const KEY='rabbani-local-notifications-v1';
const now=Date.now();
const rows=[
  {notification_id:'n1',notification_kind:'prayer',notification_title:'تنبيه صلاة غير مقروء',notification_body:'b',notification_link:'',notification_category:'reminder',read_at:null,created_at:new Date(now-60_000).toISOString()},
  {notification_id:'n2',notification_kind:'prayer',notification_title:'تنبيه صلاة مقروء',notification_body:'b',notification_link:'',notification_category:'reminder',read_at:new Date(now-30_000).toISOString(),created_at:new Date(now-120_000).toISOString()},
  {notification_id:'n3',notification_kind:'system',notification_title:'رسالة نظام مقروءة',notification_body:'b',notification_link:'',notification_category:'system',read_at:new Date(now-30_000).toISOString(),created_at:new Date(now-180_000).toISOString()},
];

test.describe('notification center: category and unread filters', () => {
  test.beforeEach(async ({page}) => {
    await page.addInitScript(([k,v]) => {
      // Mark the device as already migrated so the one-time clean-slate sweep keeps the fixture.
      localStorage.setItem('seed_cleanup_v1_done','true');
      localStorage.setItem('seed_cleanup_tracks_v2_done','true');
      localStorage.setItem('clean_slate_v3_done','true');
      if(!localStorage.getItem(k)) localStorage.setItem(k,v);
    },[KEY,JSON.stringify(rows)] as const);
    await page.goto('/');
    await page.locator('button[aria-label*="الإشعارات"],button[aria-label*="إشعار"]').first().click();
  });

  test('category tabs and unread-only filter select the expected items', async ({page}) => {
    const panel=page.locator('.notif-panel');
    await expect(panel.locator('.notif-filters')).toBeVisible();
    await expect(panel.getByRole('tab')).toHaveCount(3);
    await expect(panel.getByText('تنبيه صلاة غير مقروء')).toBeVisible();
    await expect(panel.getByText('رسالة نظام مقروءة')).toBeVisible();
    await panel.locator('.notif-unread-toggle input').check();
    await expect(panel.getByText('تنبيه صلاة غير مقروء')).toBeVisible();
    await expect(panel.getByText('تنبيه صلاة مقروء',{exact:true})).toHaveCount(0);
    await expect(panel.getByText('رسالة نظام مقروءة')).toHaveCount(0);
  });

  test('no horizontal overflow', async ({page}) => {
    const w=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    expect(w).toBeLessThanOrEqual(0);
  });
});
