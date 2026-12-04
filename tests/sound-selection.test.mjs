import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import ts from 'typescript';

const compile = code => ts.transpileModule(code, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}}).outputText;
const dataUrl = js => `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
// sound-selection.ts بيستورد كتالوج النغمات؛ الموديول ده بيتنقل لوحده لـdata URL،
// فلازم نستبدل الاستيراد النسبي بنسخة مترجمة من الكتالوج نفسه وإلا node بيفشل في حل المسار.
const tonesJs = compile(readFileSync(new URL('../src/sounds/notification-tones.ts', import.meta.url), 'utf8'));
const adhanJs = compile(readFileSync(new URL('../src/sounds/adhan-catalog.ts', import.meta.url), 'utf8'));
const selectionJs = compile(readFileSync(new URL('../src/notifications/sound-selection.ts', import.meta.url), 'utf8'))
  .replace(/from ['"]\.\.\/sounds\/notification-tones['"]/, `from '${dataUrl(tonesJs)}'`);
const {planSound, soundPlanForPrayer, soundPlanForReminder} = await import(dataUrl(selectionJs));
const {NOTIFICATION_TONES} = await import(dataUrl(tonesJs));
const {BUNDLED_ADHAN_SOUNDS, EID_TAKBEERAT_SOUND} = await import(dataUrl(adhanJs));

const library = [{id: 'cloud-1', url: 'https://x.supabase.co/storage/v1/object/public/adhan-audio/a.mp3'}, {id: 'bad', url: 'http://insecure/a.mp3'}];
const prefs = (adhan_type, sound_id) => ({prayer_settings: {'الفجر': {adhan_type, sound_id}}, reminder_settings: {default_sound_id: 'builtin:asc'}});

test('library adhan plays as a file; builtin plays as a tone; silent plays nothing', () => {
  assert.deepEqual(planSound('cloud-1', library, 'builtin:chime'), {mode: 'file', id: 'cloud-1', url: library[0].url});
  assert.deepEqual(planSound('builtin:asc', library, 'builtin:chime'), {mode: 'tone', id: 'builtin:asc'});
  assert.deepEqual(planSound('builtin:silent', library, 'builtin:chime'), {mode: 'none'});
});

test('missing, unknown or non-https sounds fall back to a tone instead of silence', () => {
  assert.deepEqual(planSound(undefined, library, 'builtin:chime'), {mode: 'tone', id: 'builtin:chime'});
  assert.deepEqual(planSound('gone', library, 'builtin:chime'), {mode: 'tone', id: 'builtin:chime'});
  assert.deepEqual(planSound('bad', library, 'builtin:chime'), {mode: 'tone', id: 'builtin:chime'});
});

test('prayer events honour the silent adhan type and the chosen sound', () => {
  const event = {prayer: 'الفجر', kind: 'at'};
  assert.deepEqual(soundPlanForPrayer(event, prefs('silent', 'cloud-1'), library), {mode: 'none'});
  assert.equal(soundPlanForPrayer(event, prefs('full', 'cloud-1'), library).mode, 'file');
  assert.deepEqual(soundPlanForPrayer({prayer: 'الفجر', kind: 'before'}, prefs('full'), library), {mode: 'tone', id: 'builtin:soft'});
});

test('reminders use their own sound, then the default sound', () => {
  assert.equal(soundPlanForReminder('cloud-1', prefs('full'), library).mode, 'file');
  assert.deepEqual(soundPlanForReminder(undefined, prefs('full'), library), {mode: 'tone', id: 'builtin:asc'});
});

test('bundled local Adhan IDs resolve offline to packaged /sounds/adhan/*.ogg files', () => {
  for (const entry of BUNDLED_ADHAN_SOUNDS) {
    for (const id of [entry.id, entry.soundId, entry.rawName]) {
      assert.deepEqual(planSound(id, [], 'builtin:chime'), {
        mode: 'file',
        id,
        url: entry.url,
      });
    }
    assert.equal(existsSync(new URL(`../public${entry.url}`, import.meta.url)), true);
  }
  for (const id of [EID_TAKBEERAT_SOUND.id, EID_TAKBEERAT_SOUND.soundId, EID_TAKBEERAT_SOUND.rawName]) {
    assert.deepEqual(planSound(id, [], 'builtin:chime'), {
      mode: 'file',
      id,
      url: EID_TAKBEERAT_SOUND.url,
    });
  }
  assert.equal(existsSync(new URL(`../public${EID_TAKBEERAT_SOUND.url}`, import.meta.url)), true);
  assert.deepEqual(soundPlanForPrayer({prayer: 'الفجر', kind: 'at'}, prefs('full', BUNDLED_ADHAN_SOUNDS[0].soundId), []), {
    mode: 'file',
    id: BUNDLED_ADHAN_SOUNDS[0].soundId,
    url: BUNDLED_ADHAN_SOUNDS[0].url,
  });
});

test('licensed notification tones play as packaged files and are never silent', () => {
  for (const tone of NOTIFICATION_TONES) {
    assert.deepEqual(planSound(tone.soundId, [], 'builtin:chime'), {
      mode: 'file',
      id: tone.soundId,
      url: tone.url,
    });
    assert.equal(existsSync(new URL(`../public${tone.url}`, import.meta.url)), true);
  }
});
