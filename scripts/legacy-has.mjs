// تحويل :has(...) إلى صنف عادي (has-xxxxxxxx) وقت البناء.
// السبب: :has() غير مدعوم قبل Chrome 105، فكل قاعدة تحتويه تُسقط بالكامل على WebView
// أندرويد 9 — ودي كانت سبب تراكب شريط التاريخ والـnav على API 28.
// لا يمكن توسيع :has في CSS نفسه (محتاج DOM)، فنستبدله بصنف يضيفه src/lib/legacy-has.ts
// على أي عنصر يحتوي العنصر المطلوب، بنفس معنى :has بالضبط.
import {createHash} from 'node:crypto';

/** اسم الصنف المقابل لوسيط :has — ثابت عبر الملفات حتى يتشارك نفس الوسيط نفس الصنف. */
export function hasClassName(arg) {
  const hash = createHash('sha1').update(arg.trim()).digest('hex').slice(0, 8);
  return `has-${hash}`;
}

/**
 * يستبدل كل `:has(args)` في موضع المحدد بصنف `has-xxxxxxxx`.
 * القيم داخل التصريحات (مثل content: ":has(x)") لا تُلمس.
 * @returns {{css: string, markers: Record<string, string>}} markers: اسم الصنف ← وسيط :has
 */
export function transformHas(css) {
  const markers = {};
  let out = '';
  let depth = 0;
  let declDepth = -1; // عمق أول كتلة تصريحات مفتوحة (أو -1 لو إحنا في موضع محدد)
  let preludeStart = 0;
  let index = 0;
  while (index < css.length) {
    const ch = css[index];
    if (ch === '{') {
      const prelude = css.slice(preludeStart, index).trim();
      if (!prelude.startsWith('@') && declDepth === -1) declDepth = depth + 1;
      depth += 1;
      out += css.slice(preludeStart, index + 1);
      index += 1;
      preludeStart = index;
      continue;
    }
    if (ch === '}') {
      if (declDepth === depth) declDepth = -1;
      depth = Math.max(0, depth - 1);
      out += css.slice(preludeStart, index + 1);
      index += 1;
      preludeStart = index;
      continue;
    }
    if (ch === ':' && declDepth === -1 && css.startsWith(':has(', index)) {
      let level = 1;
      let i = index + 5;
      while (i < css.length && level > 0) {
        if (css[i] === '(') level += 1;
        else if (css[i] === ')') level -= 1;
        i += 1;
      }
      const arg = css.slice(index + 5, i - 1);
      const cls = hasClassName(arg);
      markers[cls] = arg.trim();
      out += css.slice(preludeStart, index) + `.${cls}`;
      index = i;
      preludeStart = index;
      continue;
    }
    index += 1;
  }
  out += css.slice(preludeStart);
  return {css: out, markers};
}

/** يجمع كل الأصناف من عدة ملفات CSS في خريطة واحدة. */
export function collectHasMarkers(cssTexts) {
  const all = {};
  for (const text of cssTexts) {
    const {markers} = transformHas(text);
    Object.assign(all, markers);
  }
  return Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)));
}
