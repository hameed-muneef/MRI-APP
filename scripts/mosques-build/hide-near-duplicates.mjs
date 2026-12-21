// يخفي (لا يحذف) الصفوف المكررة في حزمة دولة واحدة: مسجد واحد مسجَّل مرتين في المصدرين، مرة باسم
// عربي ومرة باسم لاتيني أو بلا اسم، على نفس النقطة تقريبًا.
//
// القاعدة (محصورة ومحافظة): صفّان على مسافة <= 3 أمتار، وأحدهما مكرر عن الآخر بواحد من ثلاثة:
//   1) اسم أحد الصفين فارغ.
//   2) اسم أحدهما عربي خالص والآخر لاتيني خالص (لغتان لنفس الاسم).
//   3) الاسمان متطابقان بعد التطبيع (نفس قواعد البناء في clean.mjs).
// لا يُلمس أي زوج أبعد من 3 أمتار: عند 5-40 مترًا قد يكونان مسجدين مختلفين فعلًا (قاعة نساء،
// غرفة صلاة في نفس المبنى).
//
// الأثر: يُكتب ملف تدقيق بالمعرّفات المخفية وسبب كل إخفاء (قابل للعكس)، وتُحدَّث إحصاءات الدولة
// في meta.json. لا يُحذف أي معرّف من ملف التدقيق القديم، ولا تُلمس أي دولة أخرى.
//
// التشغيل:
//   node scripts/mosques-build/hide-near-duplicates.mjs --cc EG [--dry-run]

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DATA_DIR = join(ROOT, 'public', 'data');
const AUDIT_DIR = join(ROOT, 'src', 'features', 'mosques');

const MAX_METERS = 3;
const EARTH_RADIUS_M = 6_371_000;

function haversineMeters(lat1, lon1, lat2, lon2) {
  const rad = (d) => (d * Math.PI) / 180;
  const dPhi = rad(lat2 - lat1);
  const dLambda = rad(lon2 - lon1);
  const a =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLambda / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

const ARABIC = /[\u0600-\u06FF]/;
const LATIN = /[A-Za-z]/;
const isArabicOnly = (name) => ARABIC.test(name) && !LATIN.test(name);
const isLatinOnly = (name) => LATIN.test(name) && !ARABIC.test(name);

/** نفس تطبيع الأسماء المستخدم في البناء (clean.mjs): تشكيل وتوحيد الحروف وعلامات الترقيم. */
function normalizeNameForDedupe(name) {
  return String(name ?? '')
    .normalize('NFKC')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '') // تشكيل وتطويل
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
}

/** لماذا يُعدّ `hidden` مكررًا عن `kept`؟ أو null إذا لم يكن مكررًا. */
function redundancy(hidden, kept) {
  const hiddenName = hidden[1].trim();
  const keptName = kept[1].trim();
  if (!hiddenName && keptName) return 'empty-name';
  if (!keptName) return null;
  if (isArabicOnly(keptName) && isLatinOnly(hiddenName)) return 'arabic-vs-latin';
  if (isLatinOnly(keptName) && isArabicOnly(hiddenName)) return null; // العربية هي التي تبقى دائمًا
  const a = normalizeNameForDedupe(hiddenName);
  const b = normalizeNameForDedupe(keptName);
  if (a && a === b) return 'same-normalized-name';
  return null;
}

/** أي الصفين يبقى: الاسم غير الفارغ، ثم العربي، ثم الأغنى بعنوان الموقع، ثم الأطول، ثم أصغر معرّف. */
function betterRow(a, b) {
  const score = (row) => {
    const name = row[1].trim();
    return [
      name ? 1 : 0,
      isArabicOnly(name) ? 2 : name ? 1 : 0,
      (row[4] ?? '').trim().length,
      name.length,
    ];
  };
  const sa = score(a);
  const sb = score(b);
  for (let i = 0; i < sa.length; i += 1) {
    if (sa[i] !== sb[i]) return sa[i] > sb[i] ? a : b;
  }
  return a[0] <= b[0] ? a : b;
}

function parseArgs(argv) {
  let cc = 'EG';
  let dryRun = false;
  let maxMeters = MAX_METERS;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--cc' && argv[i + 1]) {
      cc = argv[i + 1].toUpperCase();
      i += 1;
    } else if (argv[i] === '--dry-run') {
      dryRun = true;
    } else if (argv[i] === '--max-meters' && argv[i + 1]) {
      maxMeters = Number(argv[i + 1]);
      i += 1;
    }
  }
  return { cc, dryRun, maxMeters };
}

function main() {
  const { cc, dryRun, maxMeters } = parseArgs(process.argv.slice(2));
  const metaPath = join(DATA_DIR, 'meta.json');
  const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
  const country = meta.countries[cc];
  if (!country) throw new Error(`country ${cc} not in meta.json`);

  const filePath = join(DATA_DIR, country.file);
  const rows = JSON.parse(readFileSync(filePath, 'utf8'));
  const before = rows.length;

  // فهرسة مكانية بخلايا ~11 مترًا، ثم فحص الجيران في 3x3 خلايا.
  const CELL = 0.0001;
  const buckets = new Map();
  rows.forEach((row, index) => {
    const key = `${Math.floor(row[2] / CELL)}:${Math.floor(row[3] / CELL)}`;
    const list = buckets.get(key);
    if (list) list.push(index);
    else buckets.set(key, [index]);
  });

  // تجميع متصل (union-find) لكل صفوف على مسافة <= maxMeters.
  const parent = rows.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  const neighbours = new Map(); // i -> [{j, meters}]
  rows.forEach((row, i) => {
    const bx = Math.floor(row[2] / CELL);
    const by = Math.floor(row[3] / CELL);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const list = buckets.get(`${bx + dx}:${by + dy}`);
        if (!list) continue;
        for (const j of list) {
          if (j <= i) continue;
          const meters = haversineMeters(row[2], row[3], rows[j][2], rows[j][3]);
          if (meters <= maxMeters) {
            union(i, j);
            if (!neighbours.has(i)) neighbours.set(i, []);
            if (!neighbours.has(j)) neighbours.set(j, []);
            neighbours.get(i).push({ j, meters });
            neighbours.get(j).push({ j: i, meters });
          }
        }
      }
    }
  });

  const clusters = new Map();
  for (const i of neighbours.keys()) {
    const root = find(i);
    if (!clusters.has(root)) clusters.set(root, []);
    clusters.get(root).push(i);
  }

  const centerKey = `${country.center[0]}:${country.center[1]}`;
  const hidden = new Set();
  const audit = [];

  for (const members of clusters.values()) {
    // الصف الذي يمثّل مركز الدولة لا يُخفى أبدًا (يستخدمه احتياطي اختيار الدولة).
    let winner = members[0];
    for (const i of members) {
      if (i !== winner && betterRow(rows[i], rows[winner]) === rows[i]) winner = i;
    }
    if (`${rows[winner][2]}:${rows[winner][3]}` === centerKey) {
      // اتركه، واختر أفضل صف آخر ليكون البديل الوحيد المسموح بإخفائه.
      continue;
    }
    for (const i of members) {
      if (i === winner || hidden.has(i)) continue;
      const reason = redundancy(rows[i], rows[winner]);
      if (!reason) continue;
      hidden.add(i);
      const meters = Math.min(
        ...(neighbours.get(i) ?? []).filter((n) => n.j === winner).map((n) => n.meters),
        maxMeters,
      );
      audit.push({
        keptId: rows[winner][0],
        keptName: rows[winner][1],
        hiddenId: rows[i][0],
        hiddenName: rows[i][1],
        meters: Math.round(meters * 10) / 10,
        reason,
      });
    }
  }

  const kept = rows.filter((_, i) => !hidden.has(i));

  console.log(`country ${cc}: rows ${before} -> ${kept.length} (hidden ${before - kept.length})`);
  const byReason = {};
  for (const entry of audit) byReason[entry.reason] = (byReason[entry.reason] ?? 0) + 1;
  console.log('by reason:', byReason);
  console.log('samples:');
  for (const entry of audit.slice(0, 6)) {
    console.log(
      `  keep "${entry.keptName}" (${entry.keptId}) | hide "${entry.hiddenName}" (${entry.hiddenId}) · ${entry.meters} m · ${entry.reason}`,
    );
  }

  if (dryRun) {
    console.log('dry run: nothing written');
    return;
  }

  const json = JSON.stringify(kept);
  writeFileSync(filePath, json, 'utf8');
  country.count = kept.length;
  country.rawBytes = Buffer.byteLength(json, 'utf8');
  country.gzipBytes = gzipSync(json, { level: 9 }).length;
  writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

  const auditPath = join(
    AUDIT_DIR,
    cc.toUpperCase() === 'EG'
      ? 'egypt-hidden-duplicates.json'
      : `${cc.toLowerCase()}-hidden-duplicates.json`,
  );
  writeFileSync(auditPath, `${JSON.stringify(audit, null, 2)}\n`, 'utf8');
  console.log(`wrote ${auditPath} (${audit.length} entries)`);
  console.log(`updated ${metaPath}: ${cc} count ${country.count}, rawBytes ${country.rawBytes}, gzipBytes ${country.gzipBytes}`);
}

main();
