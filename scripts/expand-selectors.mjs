// توسيع محددات CSS الحديثة إلى محددات يفهمها WebView القديم (Chrome 69 على Android 9).
// السبب: `:is()` و`:where()` و`:not(a, b)` غير مدعومة قبل Chrome 88، وأي قاعدة تحتويها
// تُسقط بالكامل — وهذا سبب انكسار تخطيط الواجهة الإنجليزية على أندرويد 9.
// التوسيع يحافظ على المعنى: `:is(a, b) x` ⇐ `a x, b x` و`:not(a, b)` ⇐ `:not(a):not(b)`.

const MAX_VARIANTS = 64;

function splitTopLevel(text) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim()).filter((p) => p.length > 0);
}

/** فهرس أول `:is(` أو `:where(` في السلسلة، أو -1. */
function findIs(selector) {
  for (let i = 0; i < selector.length; i += 1) {
    if (selector[i] !== ':') continue;
    if (selector.startsWith(':is(', i) || selector.startsWith(':where(', i)) {
      return { at: i, open: selector.indexOf('(', i) };
    }
  }
  return null;
}

/** فهرس أول `:not(` يحتوي فاصلة على مستواه الأعلى، أو null. */
function findNotWithList(selector) {
  let from = 0;
  while (true) {
    const at = selector.indexOf(':not(', from);
    if (at === -1) return null;
    const open = at + 4;
    let depth = 1;
    let i = open + 1;
    while (i < selector.length && depth > 0) {
      if (selector[i] === '(') depth += 1;
      else if (selector[i] === ')') depth -= 1;
      i += 1;
    }
    const inner = selector.slice(open + 1, i - 1);
    if (splitTopLevel(inner).length > 1) return { at, open, close: i - 1, inner };
    from = at + 1;
  }
}


/** `:not(:where(a, b))` أو `:not(:is(a, b))` → `:not(a):not(b)` (قانون دي مورغان).
 *  من غير دي الخطوة، `:not(:where(a, b))` كان بيتفكّ إلى بدائل منفصلة
 *  (`:not(a)` و`:not(b)`) وده معناه «أ أو ب» بدل «أ و ب» — فالقاعدة كانت
 *  تنطبق على العنصر المستثنى نفسه (مثال: أزرار .selected و.primary في الإعدادات). */
function findNotWrappingIs(selector) {
  let from = 0;
  while (true) {
    const at = selector.indexOf(':not(', from);
    if (at === -1) return null;
    const open = at + 4;
    const m = /^:(is|where)\(/.exec(selector.slice(open + 1));
    if (!m) { from = at + 1; continue; }
    const innerOpen = open + m[0].length;
    let depth = 1;
    let i = innerOpen + 1;
    while (i < selector.length && depth > 0) {
      if (selector[i] === '(') depth += 1;
      else if (selector[i] === ')') depth -= 1;
      i += 1;
    }
    const innerClose = i - 1;
    if (selector[innerClose + 1] !== ')') { from = at + 1; continue; }
    return { at, inner: selector.slice(innerOpen + 1, innerClose), closeNot: innerClose + 1 };
  }
}

/** يعيد قائمة المحددات المكافئة. */
export function expandSelector(selector, budget = { left: MAX_VARIANTS }) {
  const sel = selector.trim();
  if (!sel || budget.left <= 0) return [sel];

  const notIs = findNotWrappingIs(sel);
  if (notIs) {
    const args = splitTopLevel(notIs.inner);
    const negated = args.map((a) => `:not(${a})`).join('');
    const next = sel.slice(0, notIs.at) + negated + sel.slice(notIs.closeNot + 1);
    return expandSelector(next, budget);
  }

  const is = findIs(sel);
  if (is) {
    let depth = 1;
    let i = is.open + 1;
    while (i < sel.length && depth > 0) {
      if (sel[i] === '(') depth += 1;
      else if (sel[i] === ')') depth -= 1;
      i += 1;
    }
    const inner = sel.slice(is.open + 1, i - 1);
    const args = splitTopLevel(inner);
    const out = [];
    for (const arg of args) {
      const next = sel.slice(0, is.at) + arg + sel.slice(i);
      out.push(...expandSelector(next, budget));
      if (budget.left <= 0) break;
    }
    return out.length > 0 ? out : [sel];
  }

  const not = findNotWithList(sel);
  if (not) {
    const args = splitTopLevel(not.inner);
    const negated = args.map((a) => `:not(${a})`).join('');
    const next = sel.slice(0, not.at) + negated + sel.slice(not.close + 1);
    return expandSelector(next, budget);
  }

  budget.left -= 1;
  return [sel];
}

/** يوسّع محددات قاعدة واحدة (قد تكون قائمة مفصولة بفواصل). */
export function expandSelectorList(selectorList) {
  const out = [];
  for (const part of splitTopLevel(selectorList)) {
    // ميزانية مستقلة لكل محدد حتى لا تستهلكها المحددات الطويلة السابقة.
    out.push(...expandSelector(part, { left: MAX_VARIANTS }));
  }
  return Array.from(new Set(out));
}

/**
 * يمر على نص CSS ويعيد كتابته بمحددات موسّعة. لا يلمس نصوص القواعد ولا at-rules.
 * يتجاهل أي قاعدة ينتج عنها أكثر من MAX_VARIANTS محددًا (نادرة جدًا) حفاظًا على الحجم.
 */
export function expandCssSelectors(css) {
  let out = '';
  let index = 0;
  let preludeStart = 0;
  let depth = 0;
  while (index < css.length) {
    const ch = css[index];
    // التعليقات قد تحتوي `;` أو `{}`؛ نتجاوزها كاملة حتى لا تُعامل كفاصل قواعد.
    if (ch === '/' && css[index + 1] === '*') {
      const end = css.indexOf('*/', index + 2);
      index = end === -1 ? css.length : end + 2;
      continue;
    }
    if (ch === '{') {
      const prelude = css.slice(preludeStart, index);
      const trimmed = prelude.trim();
      const isAtRule = trimmed.startsWith('@');
      const hasModern = /:(is|where)\(|:not\([^)]*,/.test(trimmed);
      if (!isAtRule && hasModern) {
        // التعليقات داخل قائمة المحددات تُفصل أولًا ثم تُعاد في البداية، وإلا اختلطت بالمحدد.
        const comments = trimmed.match(/\/\*[\s\S]*?\*\//g) || [];
        const bare = trimmed.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\s+/g, ' ').trim();
        const expanded = expandSelectorList(bare);
        const prefix = comments.length > 0 ? comments.join(' ') + ' ' : '';
        out += prelude.replace(trimmed, prefix + expanded.join(', '));
      } else {
        out += prelude;
      }
      out += '{';
      depth += 1;
      index += 1;
      preludeStart = index;
      continue;
    }
    if (ch === '}') {
      out += css.slice(preludeStart, index) + '}';
      depth = Math.max(0, depth - 1);
      index += 1;
      preludeStart = index;
      continue;
    }
    if (ch === ';' && depth === 0) {
      out += css.slice(preludeStart, index + 1);
      index += 1;
      preludeStart = index;
      continue;
    }
    index += 1;
  }
  out += css.slice(preludeStart);
  return out;
}
