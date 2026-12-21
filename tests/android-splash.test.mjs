import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';

const base = new URL('../android/app/src/main/res/values/styles.xml', import.meta.url);
const v31 = new URL('../android/app/src/main/res/values-v31/styles.xml', import.meta.url);

test('شاشة البداية على Android 12+ بتستخدم لون البراند #173F35 وبترجع لثيم التطبيق بعدها', async () => {
  assert.ok(existsSync(v31), 'لازم يكون فيه values-v31/styles.xml لإعداد شاشة البداية على Android 12+');
  const xml = await readFile(v31, 'utf8');
  assert.match(xml, /<style name="AppTheme\.NoActionBarLaunch"/);
  assert.match(xml, /<item name="android:windowSplashScreenBackground">@color\/colorPrimary<\/item>/);
  assert.match(xml, /<item name="postSplashScreenTheme">@style\/AppTheme\.NoActionBar<\/item>/);
});

test('ثيم الإطلاق الأساسي بيربط postSplashScreenTheme وخلفية شاشة البداية بلون البراند', async () => {
  const xml = await readFile(base, 'utf8');
  const launch = xml.slice(xml.indexOf('AppTheme.NoActionBarLaunch'));
  assert.match(launch, /<item name="postSplashScreenTheme">@style\/AppTheme\.NoActionBar<\/item>/);
  assert.match(launch, /<item name="windowSplashScreenBackground">@color\/colorPrimary<\/item>/);
  // مسار الصورة القديم (API 26–30) ما زال موجودًا
  assert.match(launch, /<item name="android:background">@drawable\/splash<\/item>/);
});

test('لون البراند colorPrimary هو #173F35', async () => {
  const xml = await readFile(new URL('../android/app/src/main/res/values/colors.xml', import.meta.url), 'utf8');
  assert.match(xml, /<color name="colorPrimary">#173F35<\/color>/);
});
