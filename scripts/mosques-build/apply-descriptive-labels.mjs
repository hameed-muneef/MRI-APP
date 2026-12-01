// Applies descriptive labels («مسجد في حي <area>» / «مسجد في <area>») to unnamed
// mosque rows that carry a usable area in their own loc field, following the
// shipped Egypt convention (~dl id suffix). Never invents an area: rows without
// a usable one are left untouched. Re-runnable.
// Usage:
//   node scripts/mosques-build/apply-descriptive-labels.mjs            (dry run, prints report)
//   node scripts/mosques-build/apply-descriptive-labels.mjs --write    (rewrites country files + meta byte sizes)

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DATA_DIR = join(ROOT, 'public', 'data');
const WRITE = process.argv.includes('--write');

const ARABIC_CHAR_RE = /[\u0600-\u06FF]/;
const PLUS_CODE_RE = /^[A-Z0-9]{4,8}\+[A-Z0-9]{2,4}$/i;
const ONLY_DIGITS_RE = /^\d+$/;
const TRAILING_POSTCODE_RE = /\s+\b\d{4,8}\b\s*$/;
const GENERIC_NAMES = new Set(['مسجد', 'جامع', 'المسجد', 'الجامع', 'mosque', 'masjid']);

// Area tokens that are streets/roads/routes, not places. «ميدان» is kept on
// purpose: it is a real district name in several cities.
const STREET_TOKEN_RE =
  /(^|\s)(شارع|ش\.|طريق|ط\.|خط|جادة|زقاق|درب|كوبري|نفق|ممر|شارعَ|الطريق|street|st\.?|road|rd\.?|avenue|ave\.?|lane|ln\.?|drive|dr\.?|boulevard|blvd\.?|highway|hwy\.?|rue|route|strasse|straße|str\.?|yolu|cadde?\.?|cde\.?|sokak|sok\.?|sk\.?|bridge|köprü[sü]?|geçidi|passage|alley|crossroad|çk\.?|bulvar[iı]?)(\s|$|[.:])/i;
const MOSQUE_WORD_RE = /(مسجد|جامع|مصلى|masjid|mosque|mosquée|cami|camii|djami|jami|jame|mescid|mescit)/i;
const HOUSE_NO_RE = /^(no|رقم)[:.]?\s*\d+$/i;
const UNNAMED_ROAD_RE = /^(unnamed|unknown)\b/i;
// Explicit neighbourhood markers in the source text itself. Only these justify
// the «حي» form; anything else is a city/village and gets the plain form.
const DISTRICT_MARKER_RE = /(^|\s)(حي|حيّ|حَي|mahalle(si)?|mah\.?|حارة|حَيّ)(\s|$)/i;

const NOISE_TOKENS = new Set([
  'egypt', 'saudi arabia', 'united arab emirates', 'uae', 'jordan', 'kuwait',
  'qatar', 'bahrain', 'oman', 'morocco', 'algeria', 'tunisia', 'libya', 'iraq',
  'yemen', 'lebanon', 'syria', 'palestine', 'sudan', 'mauritania', 'somalia',
  'djibouti', 'comoros', 'turkey', 'türkiye', 'pakistan', 'india', 'iran',
  'indonesia', 'malaysia', 'france', 'germany', 'spain', 'italy', 'greece',
  'russia', 'united kingdom', 'uk', 'united states', 'usa', 'canada',
  'مصر', 'المملكة العربية السعودية', 'السعودية', 'الإمارات العربية المتحدة',
  'الإمارات', 'الأردن', 'الكويت', 'قطر', 'البحرين', 'عمان', 'المغرب', 'الجزائر',
  'تونس', 'ليبيا', 'العراق', 'اليمن', 'لبنان', 'سوريا', 'فلسطين', 'السودان',
  'تركيا', 'باكستان', 'الهند', 'إيران', 'موريتانيا', 'الصومال', 'جيبوتي',
  'underconstruction', 'under construction',
]);

function normalizeKey(token) {
  return token.toLowerCase().replace(/\s+/g, ' ').trim();
}

function cleanToken(raw) {
  let token = raw;
  // Strip trailing postcodes only: a leading number is a house number, not a
  // postcode, and stripping it would turn a street line into a fake area.
  while (TRAILING_POSTCODE_RE.test(token)) {
    token = token.replace(TRAILING_POSTCODE_RE, '');
  }
  return token.replace(/\s+/g, ' ').trim();
}

/** Extracts the Arabic-script part of a mixed-script token, e.g. "Nouakchott نواكشوط" -> "نواكشوط".
 * Keeps digits: مدينة 6 أكتوبر loses its meaning without the 6. */
function arabicPart(token) {
  const cleaned = token
    .replace(/[A-Za-z]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return ARABIC_CHAR_RE.test(cleaned) ? cleaned : '';
}

/**
 * Picks a usable area string from the row's own loc field, or '' when the loc
 * carries no real place (streets, house numbers, plus codes, country names).
 * Mirrors the cleaning rules of src/features/mosques/location-format.ts, then
 * applies label-specific guards (no streets, no mosque words, Arabic preferred).
 */
export function pickArea(loc) {
  if (!loc || typeof loc !== 'string') return { area: '', district: false };

  const parts = loc
    .split(/[,،]+/)
    .map(cleanToken)
    .filter((token) => {
      if (!token) return false;
      if (PLUS_CODE_RE.test(token)) return false;
      if (ONLY_DIGITS_RE.test(token)) return false;
      return !NOISE_TOKENS.has(normalizeKey(token));
    });

  const seen = new Set();
  const candidates = [];
  for (const part of parts) {
    if (STREET_TOKEN_RE.test(part)) continue;
    if (MOSQUE_WORD_RE.test(part)) continue;
    if (HOUSE_NO_RE.test(part)) continue;
    if (UNNAMED_ROAD_RE.test(part)) continue;
    if (/^حيّ?$/.test(part)) continue; // bare حي placeholder, no district name
    if (/^\d+[\s\u0600-\u06FFA-Za-z]/.test(part)) continue; // national-address street lines ("2912 سعيد بن…")
    if (/^\d+[a-zA-Z]?$/.test(part)) continue; // house/box numbers like "7b"
    if (/^(?=.*\d)(?=.*[A-Za-z])[A-Z0-9]{4,}$/.test(part)) continue; // short-address codes like KGAG6752
    // Prefer the Arabic wording of a bilingual token ("Assa آسا" -> "آسا").
    let preferred = ARABIC_CHAR_RE.test(part) ? arabicPart(part) || part : part;
    // A mixed national-address token can leave a bare digit run after Latin removal.
    if (/^\d+\s/.test(preferred)) {
      const rest = preferred.replace(/^\d+\s+/, '').trim();
      preferred = rest || preferred;
    }
    if (!preferred || ONLY_DIGITS_RE.test(preferred)) continue;
    if (/^\d+[a-zA-Z]?$/.test(preferred)) continue;
    if (preferred.length < 2 || preferred.length > 48) continue;
    const key = normalizeKey(preferred);
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push(preferred);
  }

  if (candidates.length === 0) return { area: '', district: false };
  const arabic = candidates.find((c) => ARABIC_CHAR_RE.test(c));
  const area = arabic ?? candidates[0];
  const district = DISTRICT_MARKER_RE.test(area);
  return { area, district };
}

function buildLabel(area, district) {
  const clean = area.replace(/^حيّ?\s+/, '').trim();
  return district ? `مسجد في حي ${clean}` : `مسجد في ${clean}`;
}

function normalizeLabel(label) {
  return label
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function haversineMeters(aLat, aLon, bLat, bLon) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

const NEARBY_METERS = 10000;
const EASTERN_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const toEastern = (n) => String(n).replace(/\d/g, (d) => EASTERN_DIGITS[Number(d)]);

function main() {
  const meta = JSON.parse(readFileSync(join(DATA_DIR, 'meta.json'), 'utf8'));
  const report = {
    labeled: 0,
    districtForm: 0,
    plainForm: 0,
    suffixed: 0,
    maxSuffix: 0,
    noArea: 0,
    egyptRewritten: 0,
    perCountry: {},
    labelCollisionsResolved: 0,
  };

  for (const [cc, info] of Object.entries(meta.countries)) {
    const file = join(DATA_DIR, info.file);
    const rows = JSON.parse(readFileSync(file, 'utf8'));
    const ids = new Set(rows.map((r) => r[0]));
    let changed = false;
    let countryLabeled = 0;
    let countryNoArea = 0;

    for (const r of rows) {
      // 1) Rewrite the shipped Egypt «مسجد - <place>» labels to the new wording.
      if (r[0].endsWith('~dl') && typeof r[1] === 'string' && r[1].startsWith('مسجد - ')) {
        const place = r[1].slice('مسجد - '.length).trim();
        const district = DISTRICT_MARKER_RE.test(place);
        r[1] = buildLabel(place, district);
        report.egyptRewritten += 1;
        changed = true;
        continue;
      }
      if (r[0].endsWith('~dl')) continue;

      const name = (r[1] ?? '').trim();
      const unnamed = name === '' || GENERIC_NAMES.has(name.toLowerCase());
      if (!unnamed) continue;

      const loc = r.length > 4 ? r[4] : '';
      const { area, district } = pickArea(loc);
      if (!area) {
        report.noArea += 1;
        countryNoArea += 1;
        continue;
      }
      const newId = `${r[0]}~dl`;
      if (ids.has(newId)) {
        report.noArea += 1; // cannot mark the row safely; leave it
        countryNoArea += 1;
        continue;
      }
      r[0] = newId;
      r[1] = buildLabel(area, district);
      ids.add(newId);
      report.labeled += 1;
      countryLabeled += 1;
      if (district) report.districtForm += 1;
      else report.plainForm += 1;
      changed = true;
    }

    // 2) Distinguishing suffix: no two nearby rows may share a label.
    const byLabel = new Map();
    for (const r of rows) {
      if (!r[0].endsWith('~dl')) continue;
      const key = normalizeLabel(r[1]);
      if (!byLabel.has(key)) byLabel.set(key, []);
      byLabel.get(key).push(r);
    }
    for (const group of byLabel.values()) {
      if (group.length < 2) continue;
      // Union-find over pairs closer than NEARBY_METERS.
      const parent = group.map((_, i) => i);
      const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
      for (let i = 0; i < group.length; i += 1) {
        for (let j = i + 1; j < group.length; j += 1) {
          if (haversineMeters(group[i][2], group[i][3], group[j][2], group[j][3]) < NEARBY_METERS) {
            parent[find(i)] = find(j);
          }
        }
      }
      const clusters = new Map();
      group.forEach((r, i) => {
        const root = find(i);
        if (!clusters.has(root)) clusters.set(root, []);
        clusters.get(root).push(r);
      });
      for (const cluster of clusters.values()) {
        if (cluster.length < 2) continue;
        cluster.sort((a, b) => (a[0] < b[0] ? -1 : 1));
        cluster.forEach((r, idx) => {
          const n = idx + 1;
          r[1] = `${r[1]} ${toEastern(n)}`;
          report.suffixed += 1;
          if (n > report.maxSuffix) report.maxSuffix = n;
        });
        report.labelCollisionsResolved += 1;
        changed = true;
      }
    }

    if (countryLabeled > 0 || countryNoArea > 0) {
      report.perCountry[cc] = { labeled: countryLabeled, noArea: countryNoArea };
    }

    if (changed && WRITE) {
      const json = JSON.stringify(rows);
      writeFileSync(file, json, 'utf8');
      info.rawBytes = Buffer.byteLength(json, 'utf8');
      info.gzipBytes = gzipSync(json, { level: 9 }).length;
    }
  }

  if (WRITE) {
    meta.dataDate = new Date().toISOString().slice(0, 10);
    writeFileSync(join(DATA_DIR, 'meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
  }

  console.log(JSON.stringify(report, null, 2));
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main();
}
