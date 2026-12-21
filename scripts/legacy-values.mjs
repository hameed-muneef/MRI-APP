// يضيف قيمة احتياطية قبل أي تصريح يستخدم clamp()/min()/max()، لأنها غير مدعومة قبل
// Chrome 79 — على WebView أندرويد 9 يُسقط المتصفح التصريح كله (مش بس الدالة)، فيضيع
// الحشو وارتفاع الـnav وحجم خط البراند.
// القيمة الاحتياطية = أصغر طول ثابت داخل الدالة (أو أول وسيط في clamp): آمنة من الفيض
// وثابتة عبر كل الأجهزة، والمتصفحات الحديثة تتجاهلها لأن التصريح الحديث يجي بعدها.
import postcss from 'postcss';

const LENGTH = /^-?(?:\d*\.)?\d+(?:px|rem|em|pt|pc|in|cm|mm|q|ch|ex)$/i;

function staticLengths(args) {
  return args
    .map((a) => a.trim())
    .filter((a) => LENGTH.test(a))
    .map((a) => ({raw: a, px: toPx(a)}));
}

function toPx(raw) {
  const n = parseFloat(raw);
  const unit = raw.replace(/^-?(?:\d*\.)?\d+/, '').toLowerCase();
  if (unit === 'rem' || unit === 'em') return n * 16;
  if (unit === 'pt') return n * 4 / 3;
  if (unit === 'pc') return n * 16;
  if (unit === 'in') return n * 96;
  if (unit === 'cm') return n * 96 / 2.54;
  if (unit === 'mm') return n * 96 / 25.4;
  if (unit === 'q') return n * 96 / 101.6;
  return n;
}

/** يستبدل كل دالة بـأصغر طول ثابت داخلها. يرجع null لو مفيش طول ثابت. */
function fallbackValue(value) {
  let out = '';
  let index = 0;
  let changed = false;
  while (index < value.length) {
    const match = /\b(clamp|min|max)\(/.exec(value.slice(index));
    if (!match) {
      out += value.slice(index);
      break;
    }
    const at = index + match.index;
    let depth = 1;
    let i = at + match[0].length;
    while (i < value.length && depth > 0) {
      if (value[i] === '(') depth += 1;
      else if (value[i] === ')') depth -= 1;
      i += 1;
    }
    const inner = value.slice(at + match[0].length, i - 1);
    const args = splitArgs(inner);
    const statics = staticLengths(args);
    let pick = null;
    if (match[1] === 'clamp') {
      pick = statics[0] ?? null;
    } else if (statics.length > 0) {
      pick = statics.reduce((a, b) => (b.px < a.px ? b : a));
    }
    if (!pick) return null;
    out += value.slice(index, at) + pick.raw;
    index = i;
    changed = true;
  }
  return changed ? out : null;
}

function splitArgs(inner) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(inner.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(inner.slice(start));
  return parts;
}

/** يضيف تصريحًا احتياطيًا قبل كل تصريح فيه clamp/min/max. */
export function addValueFallbacks(css) {
  const root = postcss.parse(css);
  let added = 0;
  root.walkDecls((decl) => {
    if (!/\b(clamp|min|max)\(/.test(decl.value)) return;
    const fallback = fallbackValue(decl.value);
    if (!fallback || fallback === decl.value) return;
    const clone = decl.cloneBefore({value: fallback});
    clone.raws.before = decl.raws.before;
    clone.raws.legacyFallback = true;
    added += 1;
  });
  return {css: root.toString(), added};
}
