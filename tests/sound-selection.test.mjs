import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

const compile = code => ts.transpileModule(code, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}}).outputText;
const dataUrl = js => `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
// sound-selection.ts بيستورد كتالوج النغمات؛ الموديول ده بيتنقل لوحده لـdata URL،
// فلازم نستبدل الاستيراد النسبي بنسخة مترجمة من الكتالوج نفسه وإلا node بيفشل في حل المسار.
const tonesJs = compile(readFileSync(new URL('../src/sounds/notification-tones.ts', import.meta.url), 'utf8'));
const selectionJs = compile(readFileSync(new URL('../src/notifications/sound-selection.ts', import.meta.url), 'utf8'))
  .replace(/from ['"]\.\.\/sounds\/notification-tones['"]/, `from '${dataUrl(tonesJs)}'`);
const {planSound, soundPlanForPrayer, soundPlanForReminder} = await import(dataUrl(selectionJs));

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
  assert.deepEqual(planSound('adhan:almulla', [], 'builtin:chime'), {
    mode: 'file',
    id: 'adhan:almulla',
    url: '/sounds/adhan/adhan_almulla.ogg',
  });
  assert.deepEqual(planSound('adhan:madinah', [], 'builtin:chime'), {
    mode: 'file',
    id: 'adhan:madinah',
    url: '/sounds/adhan/adhan_madinah.ogg',
  });
  for (const id of [
    'alafasy',
    'qatami',
    'hamathani',
    'hadrawi',
    'zubaidi',
    'aqsa',
    'nabawi',
    'fajr_malmo',
    'istanbul',
    'shalqar',
    'classic',
    'ghana',
    'casablanca',
  ]) {
    assert.deepEqual(planSound(`adhan:${id}`, [], 'builtin:chime'), {
      mode: 'file',
      id: `adhan:${id}`,
      url: `/sounds/adhan/adhan_${id}.ogg`,
    });
  }
  assert.deepEqual(planSound('takbeer:eid_malmo', [], 'builtin:chime'), {
    mode: 'file',
    id: 'takbeer:eid_malmo',
    url: '/sounds/adhan/takbeerat_malmo.ogg',
  });
  assert.deepEqual(soundPlanForPrayer({prayer: 'الفجر', kind: 'at'}, prefs('full', 'adhan:hadrawi'), []), {
    mode: 'file',
    id: 'adhan:hadrawi',
    url: '/sounds/adhan/adhan_hadrawi.ogg',
  });
});

test('licensed notification tones play as packaged files and are never silent', () => {
  assert.deepEqual(planSound('tone:shahada', [], 'builtin:chime'), {
    mode: 'file',
    id: 'tone:shahada',
    url: '/sounds/tones/shahada.ogg',
  });
  assert.deepEqual(planSound('tone:dua-iftitah', [], 'builtin:chime'), {
    mode: 'file',
    id: 'tone:dua-iftitah',
    url: '/sounds/tones/dua-iftitah.ogg',
  });
});
