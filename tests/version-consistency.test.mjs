import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const gradle = readFileSync(join(root, 'android/app/build.gradle'), 'utf8');

test('إصدار التطبيق له مصدر واحد: package.json', () => {
  const name = gradle.match(/versionName\s+"([^"]+)"/)?.[1];
  assert.ok(name, 'versionName مفقود من build.gradle');
  assert.equal(name, pkg.version, 'versionName في أندرويد يجب أن يطابق package.json');
});

test('versionCode رقم صحيح ومتزايد', () => {
  const code = gradle.match(/versionCode\s+(\d+)/)?.[1];
  assert.ok(code, 'versionCode مفقود من build.gradle');
  assert.ok(Number(code) >= 3);
});

test('شاشات الإعدادات تعرض إصدار التطبيق من المصدر المشترك', () => {
  for (const path of ['src/views/SettingsView.tsx', 'src/features/settings/SettingsView.tsx']) {
    const source = readFileSync(join(root, path), 'utf8');
    const label = source.match(/<span ref=\{versionRef\}[^>]*>([\s\S]*?)<\/span>/)?.[1];
    assert.ok(label?.includes('__APP_VERSION__'), path);
  }
});

test('لا يوجد رقم إصدار مكتوب يدويًا في الشيفرة', () => {
  const hits = [];
  const walk = dir => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) { walk(full); continue; }
      if (!/\.(ts|tsx)$/.test(entry) || /\.test\./.test(entry)) continue;
      if (/إصدار (Android )?\d+\.\d+\.\d+/.test(readFileSync(full, 'utf8'))) hits.push(full.replace(root, ''));
    }
  };
  walk(join(root, 'src'));
  assert.deepEqual(hits, []);
});
