// Build for the Android (mobile) variant: generates assets, builds the web bundle
// in LOCAL_ONLY mode, then syncs Capacitor.
import {spawnSync} from 'node:child_process';
import {existsSync, readdirSync, readFileSync, rmSync} from 'node:fs';

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, {stdio: 'inherit', env, shell: process.platform === 'win32'});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// مرحلة الاشتراك في هذا البناء — المفتاح الوحيد الذي يقرأه التطبيق (src/config.ts).
// 'test' (الافتراضي): كل المزايا مفتوحة للجميع، ولا بيع ولا استعادة.
// 'enforced': باقات وشراء واستعادة عبر Google Play، والبوابات مغلقة لمن لم يشترِ.
// للتفعيل: SUBSCRIPTIONS_PHASE=enforced npm run build:android
const SUBSCRIPTION_PHASE = process.env.SUBSCRIPTIONS_PHASE === 'enforced' ? 'enforced' : 'test';
if (SUBSCRIPTION_PHASE === 'enforced' && !process.env.PLAY_LICENSE_PUBLIC_KEY) {
  console.warn('WARNING: subscriptions are enforced but PLAY_LICENSE_PUBLIC_KEY is not set, so purchase signatures are not verified.');
}

run(process.execPath, ['scripts/generate-capacitor-assets.mjs']);
run('npm', ['run', 'build'], {...process.env, VITE_LOCAL_ONLY: 'true', VITE_EXCLUDE_ARCHIFY: 'true', VITE_SUBSCRIPTIONS_PHASE: SUBSCRIPTION_PHASE});
run('npx', ['cap', 'sync', 'android']);
stripDuplicatedAdhanAssets();
console.log('Android assets and Capacitor sync ready (chat uploads excluded).');

// Bundled adhan audio ships once in the APK, in res/raw (used by notification channels
// and AdhanPlaybackService). cap sync copies public/ into the app assets, duplicating
// every adhan ogg (~13 MB). Drop the synced copies that exist byte-for-byte in res/raw;
// the WebView preview bridges to the raw resource when the web asset is absent.
function stripDuplicatedAdhanAssets() {
  const soundsDir = 'android/app/src/main/assets/public/sounds/adhan';
  const rawDir = 'android/app/src/main/res/raw';
  let removed = 0;
  let freed = 0;
  let names = [];
  try {
    for (const entry of readdirSync(soundsDir)) {
      if (!entry.endsWith('.ogg')) continue;
      if (!existsSync(`${rawDir}/${entry}`)) continue;
      const a = readFileSync(`${soundsDir}/${entry}`);
      const b = readFileSync(`${rawDir}/${entry}`);
      if (!a.equals(b)) continue; // not a true duplicate: keep the web copy
      rmSync(`${soundsDir}/${entry}`);
      removed += 1;
      freed += a.length;
      names.push(entry);
    }
  } catch (err) {
    console.warn('stripDuplicatedAdhanAssets skipped:', err?.message ?? err);
    return;
  }
  console.log(`Stripped ${removed} duplicated adhan asset(s) (${(freed / 1048576).toFixed(1)} MB): ${names.join(', ')}`);
}
