import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const manifest = await readFile(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');

test('Android requests approximate location only', () => {
  assert.match(manifest, /android\.permission\.ACCESS_COARSE_LOCATION/);
  assert.doesNotMatch(manifest, /android\.permission\.ACCESS_FINE_LOCATION/);
});
