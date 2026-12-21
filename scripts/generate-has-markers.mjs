// يولّد src/lib/legacy-has-markers.ts من ملفات CSS نفسها.
// شغّله بعد أي تعديل CSS فيه :has( — واختبار tests/legacy-has.test.mjs يفشل لو الملف قديم.
//   node scripts/generate-has-markers.mjs
import {readdir, readFile, writeFile} from 'node:fs/promises';
import {expandCssSelectors} from './expand-selectors.mjs';
import {collectHasMarkers} from './legacy-has.mjs';

const SRC = new URL('../src/', import.meta.url);
const OUT = new URL('../src/lib/legacy-has-markers.ts', import.meta.url);

const entries = await readdir(SRC, {recursive: true, withFileTypes: true});
const files = entries
  .filter((e) => e.isFile() && e.name.endsWith('.css'))
  .map((e) => `${e.parentPath ?? e.path}/${e.name}`)
  .sort();

const texts = [];
for (const file of files) {
  const css = await readFile(file, 'utf8');
  texts.push(expandCssSelectors(css));
}

const markers = collectHasMarkers(texts);
const lines = Object.entries(markers).map(([cls, arg]) => `  '${cls}': ${JSON.stringify(arg)},`);
const body = `// مولَّد آليًا: node scripts/generate-has-markers.mjs — لا تُعدّله يدويًا.
// كل صنف هنا يقابل \`:has(<الوسيط>)\` في CSS؛ src/lib/legacy-has.ts يضيفه للعناصر المطابقة.
export const HAS_MARKERS: Record<string, string> = {
${lines.join('\n')}
};
`;
await writeFile(OUT, body, 'utf8');
console.log(`${Object.keys(markers).length} markers من ${files.length} ملف CSS`);
